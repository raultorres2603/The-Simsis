#!/usr/bin/env node
// Scene geometry breakdown via the dev-only __simsisVisualFidelity hook.

// Usage: node breakdown.mjs <url> <tier> [depth]
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import * as require_fs from 'node:fs';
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
  window.__renderers = []; window.__THREE_DEVTOOLS__ = new EventTarget(); window.__THREE_DEVTOOLS__.addEventListener('observe', (e) => { if (e.detail && e.detail.info) window.__renderers.push(e.detail); if (e.detail && e.detail.isScene) (window.__scenes = window.__scenes || []).push(e.detail); });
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
const _probe = `Promise.all([import('/src/auth/useAuthStore.ts'), import('/src/state/useWorldStore.ts'), import('/src/boot/bootStore.ts')]).then(([a, w, b]) => { const ws = w.useWorldStore.getState(); return JSON.stringify({ auth: a.useAuthStore.getState().status, map: ws.mapId, busy: ws.busy, reveal: ws.revealPending, cover: ws.cover, boot: Object.fromEntries(Object.entries(b.useBootStore.getState()).filter(([, v]) => typeof v !== 'function')) }); })`;
const signIn = `import('/src/auth/useAuthStore.ts').then((m) => { m.useAuthStore.getState().setSignedIn({ id: 'e2e-local', email: null }); return true; })`;
const mapNow = `import('/src/state/useWorldStore.ts').then((w) => w.useWorldStore.getState().mapId)`;
const live = `(() => { const gl = window.__renderers[0]; return { three: gl ? gl.info.memory.textures : -1, geos: gl ? gl.info.memory.geometries : -1, tracked: window.__geo ? window.__geo.size : -1, heapMiB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : -1 }; })()`;
await ev(signIn);
await sleep(Number(process.env.WAIT_MS ?? 15000));

const hookGeo = `(() => { if (window.__geoHooked) return 'already'; let g = null; for (const sc of window.__scenes || []) { sc.traverse((o) => { if (!g && o.geometry && o.geometry.isBufferGeometry) g = o.geometry; }); if (g) break; }
  if (!g) return 'no geometry';
  let p = Object.getPrototypeOf(g); while (p && !Object.prototype.hasOwnProperty.call(p, 'computeBoundingBox')) p = Object.getPrototypeOf(p);
  const ED = Object.getPrototypeOf(p); const add0 = ED.addEventListener; const disp0 = p.dispose;
  window.__geo = new Map();
  ED.addEventListener = function (type, fn) { if (type === 'dispose' && this.isBufferGeometry && !window.__geo.has(this)) { const pos = this.attributes && this.attributes.position; window.__geo.set(this, { phase: window.__texPhase, type: this.type, name: this.name, verts: pos ? pos.count : -1, idx: this.index ? this.index.count : 0, attrs: Object.keys(this.attributes || {}).join(','), inst: !!this.isInstancedBufferGeometry, ud: JSON.stringify(this.userData || {}).slice(0, 80) }); } return add0.call(this, type, fn); };
  p.dispose = function () { window.__geo.delete(this); return disp0.call(this); };
  window.__geoHooked = true; return 'hooked ' + p.constructor.name; })()`;
console.log('geo hook', await ev(hookGeo));
console.log('boot', JSON.stringify(await ev(live)));

async function heapSummary(label) {
  await send('HeapProfiler.enable');
  await send('HeapProfiler.collectGarbage');
  const chunks = [];
  const onMsg = (e) => {
    const m = JSON.parse(e.data);
    if (m.method === 'HeapProfiler.addHeapSnapshotChunk') chunks.push(m.params.chunk);
  };
  ws.addEventListener('message', onMsg);
  await send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
  ws.removeEventListener('message', onMsg);
  const raw = chunks.join('');
  if (process.env.SAVE_RAW)
    require_fs.writeFileSync('/tmp/simsis-ev/raw-' + label + '.heapsnapshot', raw);
  const snap = JSON.parse(raw);
  const f = snap.snapshot.meta.node_fields,
    types = snap.snapshot.meta.node_types[0];
  const n = f.length,
    iT = f.indexOf('type'),
    iN = f.indexOf('name'),
    iS = f.indexOf('self_size');
  const agg = {};
  for (let i = 0; i < snap.nodes.length; i += n) {
    const t = types[snap.nodes[i + iT]];
    if (t !== 'object' && t !== 'closure' && t !== 'array' && t !== 'native') continue;
    const k = t + ':' + String(snap.strings[snap.nodes[i + iN]]).slice(0, 80);
    const a = agg[k] || (agg[k] = [0, 0]);
    a[0]++;
    a[1] += snap.nodes[i + iS];
  }
  require_fs.writeFileSync('/tmp/simsis-ev/heap-' + label + '.json', JSON.stringify(agg));
  console.log('heap snapshot', label, Object.keys(agg).length, 'kinds');
}
const trips = Number(process.env.TRIPS ?? 4);
for (let n = 1; n <= trips; n++) {
  for (const target of ['mall', 'plaza']) {
    await ev(`window.__texPhase = 'trip${n}-${target}'`);
    ev(`window.__simsisTravel('${target}').then(() => 'ok', (e) => String(e))`).then((r) => {
      if (r !== 'ok') console.log('travel', target, r);
    });
    for (let i = 0; i < 60 && (await ev(mapNow)) !== target; i++) await sleep(500);
    await ev(`import('/src/game/world/travel.ts').then((t) => { t.finishTravel(); return true; })`);
    await sleep(6000);
    await ev('window.gc && window.gc()');
    console.log(n, target, await ev(mapNow), JSON.stringify(await ev(live)));
    if (target === 'plaza' && (n === 2 || n === trips)) await heapSummary('plaza-trip' + n);
  }
}
const geoGroups = await ev(
  `(() => { const live = new Set(); for (const sc of window.__scenes || []) sc.traverse((o) => { if (o.geometry) live.add(o.geometry); }); const g = {}; for (const [geo, v] of window.__geo) { const k = (live.has(geo) ? 'IN-SCENE ' : 'DETACHED ') + v.phase.replace(/trip\\d+-/, 'trip*-') + ' ' + v.type + ' ' + v.name + ' v' + v.verts + ' i' + v.idx + ' [' + v.attrs + ']' + (v.inst ? ' inst' : '') + ' ' + v.ud; g[k] = (g[k] || 0) + 1; } return Object.entries(g).filter(([k]) => k.startsWith('DETACHED')).sort((a, b) => b[1] - a[1]).slice(0, 40); })()`,
);
console.log('--- detached live geometries');
for (const [k, c] of geoGroups || []) console.log(c, k);
const groups = await ev(
  `(() => { const g = {}; for (const v of window.__tex.values()) { if (v.phase === 'boot' || (v.src||'').includes('x20x20')) continue; const k = (v.src || 'nosrc') + ' ' + (v.sub || '') + ' | ' + (v.stack.includes('initTexture (') && v.stack.includes('drei') ? 'drei-initTexture' : v.stack.includes('setupRenderTarget') ? 'renderTarget' : 'render'); g[k] = (g[k] || 0) + 1; } return Object.entries(g).sort((a, b) => b[1] - a[1]).slice(0, 40); })()`,
);
for (const [k, c] of groups) console.log(c, k.slice(0, 900));
console.log(errors.slice(0, 5));
ws.close();
process.exit(0);
