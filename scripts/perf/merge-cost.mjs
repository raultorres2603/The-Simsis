#!/usr/bin/env node
// Scene geometry breakdown via the dev-only __simsisVisualFidelity hook.

// Usage: node breakdown.mjs <url> <tier> [depth]
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [url, tier = 'high', _depth = '2'] = process.argv.slice(2);
const bin =
  process.env.CHROMIUM_BIN ||
  `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`;
const profile = mkdtempSync(join(tmpdir(), 'stall-'));
const chrome = spawn(
  bin,
  [
    '--headless=new',
    '--window-size=1440,900',
    '--hide-scrollbars',
    '--use-angle=gl',
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--disable-dev-shm-usage',
    '--force-device-scale-factor=2',
    '--js-flags=--expose-gc',
    `--user-data-dir=${profile}`,
    '--remote-debugging-port=0',
    'about:blank',
  ],
  { stdio: ['ignore', 'pipe', 'pipe'] },
);
const cleanup = () => {
  try {
    chrome.kill('SIGKILL');
  } catch {
    /* best-effort: ignore errors */
  }
  try {
    rmSync(profile, { recursive: true, force: true });
  } catch {
    /* best-effort: ignore errors */
  }
};
process.on('exit', cleanup);
const wsBrowser = await new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error('no devtools url')), 15000);
  chrome.stderr.on('data', (c) => {
    const m = c.toString().match(/DevTools listening on (ws:\/\/\S+)/);
    if (m) {
      clearTimeout(t);
      res(m[1]);
    }
  });
});
const port = new URL(wsBrowser).port;
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0;
const pending = new Map();
const errors = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  }
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error')
    errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
});
const send = (method, params = {}) =>
  new Promise((r) => {
    const i = ++id;
    pending.set(i, (m) => r(m.result ?? m));
    ws.send(JSON.stringify({ id: i, method, params }));
  });
const ev = async (expression) =>
  (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }))?.result
    ?.value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await send('Page.enable');
await send('Runtime.enable');
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `(() => {
  window.__renderers = []; window.__THREE_DEVTOOLS__ = new EventTarget(); window.__THREE_DEVTOOLS__.addEventListener('observe', (e) => { if (e.detail && e.detail.info) window.__renderers.push(e.detail); if (e.detail && e.detail.isScene) (window.__scenes=window.__scenes||[]).push(e.detail); });
  try { const k='the-simsis-preferences'; const p=JSON.parse(localStorage.getItem(k)||'{"state":{}}'); p.state=p.state||{}; p.state.graphics=${JSON.stringify(tier)}; p.state.graphicsAdapter='integrated'; p.version=p.version??1; localStorage.setItem(k, JSON.stringify(p)); } catch {}
})();`,
});
await send('Page.navigate', { url });

for (let i = 0; i < 60 && !(await ev('!!window.__simsisVisualFidelity')); i++) await sleep(1000);
await sleep(Number(process.env.WAIT_MS ?? 8000));
const out = await ev(`(() => {
  const roots = []; for (const sc of window.__scenes||[]) sc.traverse((o) => { if (o.name === 'static-merge-root') roots.push(o); });
  const r = roots[0]; let hidden = 0, nodes = 0; const hid = [];
  r.traverse((o) => { nodes++; if (o.isMesh && !o.visible) { hidden++; hid.push(o); } });
  const M = r.matrixWorld.constructor; const inv = new M(), t = new M();
  const times = [];
  for (let k = 0; k < 20; k++) { const s0 = performance.now();
    for (const m of hid) { inv.copy(r.matrixWorld).invert(); t.multiplyMatrices(inv, m.matrixWorld); }
    const set = new Set(hid); let c = 0; r.traverse((o) => { if (o.isMesh && (o.visible || set.has(o))) c++; });
    times.push(performance.now() - s0); }
  times.sort((a,b)=>a-b);
  return { nodes, hidden, medianMs: times[10], maxMs: times[19] };
})()`);
console.log(JSON.stringify(out));
ws.close();
process.exit(0);
