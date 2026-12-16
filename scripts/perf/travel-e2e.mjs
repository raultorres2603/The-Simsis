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
  try { const k='the-simsis-preferences'; const p=JSON.parse(localStorage.getItem(k)||'{"state":{}}'); p.state=p.state||{}; p.state.graphics=${JSON.stringify(tier)}; p.state.graphicsAdapter='integrated'; p.version=p.version??1; localStorage.setItem(k, JSON.stringify(p)); } catch {}
})();`,
});
await send('Page.navigate', { url });
for (let i = 0; i < 60 && !(await ev('!!window.__simsisTravel')); i++) await sleep(1000);
// Test-only: a local fake sign-in through the dev module graph (same store instance).
await ev(
  `import('/src/auth/useAuthStore.ts').then((m) => { m.useAuthStore.getState().setSignedIn({ id: 'e2e-local', email: null }); return true; })`,
);
await sleep(15000);
const out = [];
for (const map of ['mall', 'plaza', 'mall', 'plaza', 'plaza']) {
  const r = await ev(
    `(async () => { const t = performance.now(); try { await window.__simsisTravel(${JSON.stringify(map)}); return { ok: true, ms: Math.round(performance.now() - t) }; } catch (e) { return { ok: false, err: String(e) }; } })()`,
  );
  out.push({ map, ...r });
}
const bad = await ev(`window.__simsisTravel('mall1').then(() => 'resolved', (e) => String(e))`);
console.log(JSON.stringify({ trips: out, plazaToMall1: bad, errors: errors.slice(0, 5) }, null, 1));
ws.close();
process.exit(0);
