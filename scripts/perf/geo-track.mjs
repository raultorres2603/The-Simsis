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
  window.__renderers = []; window.__THREE_DEVTOOLS__ = new EventTarget(); window.__THREE_DEVTOOLS__.addEventListener('observe', (e) => { if (e.detail && e.detail.info) window.__renderers.push(e.detail);  });
  window.__tex = new Map(); window.__texPhase = 'boot';
  for (const C of [WebGLRenderingContext, WebGL2RenderingContext]) {
    const c0 = C.prototype.createTexture, d0 = C.prototype.deleteTexture;
    C.prototype.createTexture = function () { const t = c0.call(this); window.__tex.set(t, { phase: window.__texPhase, stack: (new Error().stack || '').split('\\n').slice(2, 14).map((l) => l.trim().replace(/https?:[/][/][^/]+/, '').replace(/[?]v=[^:]+/, '')).join(' < ') }); return t; };
    C.prototype.deleteTexture = function (t) { window.__tex.delete(t); return d0.call(this, t); };
    const b0 = C.prototype.bindTexture; C.prototype.bindTexture = function (tg, t) { this.__bound = t; return b0.call(this, tg, t); };
    const desc = (a) => { for (const x of a) { if (x && typeof x === 'object' && !(x instanceof WebGLTexture)) { if (x instanceof HTMLImageElement) return 'img ' + (x.src || '').replace(/^https?:[/][/][^/]+/, '').slice(0, 120); if (x instanceof HTMLCanvasElement) return 'canvas ' + x.width + 'x' + x.height; if (typeof ImageBitmap !== 'undefined' && x instanceof ImageBitmap) return 'bitmap ' + x.width + 'x' + x.height; if (ArrayBuffer.isView(x)) return 'data ' + x.constructor.name + ' ' + x.length; } } return 'storage ' + a.slice(1, 5).join('x'); };
    { const s0 = C.prototype.texSubImage2D; C.prototype.texSubImage2D = function (...a) { const e = window.__tex.get(this.__bound); if (e && (!e.sub)) e.sub = desc(a); return s0.apply(this, a); }; }
    for (const fn of ['texImage2D', 'texStorage2D', 'compressedTexImage2D', 'texImage3D', 'texStorage3D']) { const f0 = C.prototype[fn]; if (!f0) continue; C.prototype[fn] = function (...a) { const e = window.__tex.get(this.__bound); if (e && !e.src) e.src = fn + ' ' + desc(a); return f0.apply(this, a); }; }
  }
  try { const k='the-simsis-preferences'; const p=JSON.parse(localStorage.getItem(k)||'{"state":{}}'); p.state=p.state||{}; p.state.graphics=${JSON.stringify(tier)}; p.state.graphicsAdapter='integrated'; p.version=p.version??1; localStorage.setItem(k, JSON.stringify(p)); } catch {}
})();`,
});
await send('Page.navigate', { url });
for (let i = 0; i < 60 && !(await ev('!!window.__simsisTravel')); i++) await sleep(1000);
const { INSTALL, SET_PHASE, REPORT } = await import('./geometry-tracker.mjs');
await sleep(8000);
console.log('install', await ev(INSTALL));
const trips = Number(process.env.TRIPS ?? 3);
for (let n = 1; n <= trips; n++) {
  for (const target of ['mall', 'plaza']) {
    await ev(SET_PHASE(`trip${n}-${target}`));
    const r = await ev(
      `Promise.race([window.__simsisTravel('${target}').then(() => 'ok', (e) => 'err ' + String(e)), new Promise((res) => setTimeout(() => { window.__probeFinish && window.__probeFinish(); setTimeout(() => res('finished-by-probe'), 2000); }, 20000))])`,
    );
    await sleep(5000);
    console.log(
      n,
      target,
      r,
      await ev('window.__renderers[0].info.memory.geometries'),
      await ev('window.__geoTracker.size'),
    );
  }
}
console.log(JSON.stringify(await ev(REPORT), null, 1));
ws.close();
process.exit(0);
