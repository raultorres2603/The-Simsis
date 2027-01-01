#!/usr/bin/env node
// Profiles long frames in The Simsis: LoAF entries + V8 CPU profile, attributes
// CPU samples inside frames longer than a threshold to their top functions.
// Usage: node stall-profile.mjs <url> <tier> <outPrefix> [seconds] [thresholdMs]
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [url, tier = 'high', out = '/tmp/stall', secs = '25', thr = '250'] = process.argv.slice(2);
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
await send('Profiler.enable');
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `(() => {
  try { const k='the-simsis-preferences'; const p=JSON.parse(localStorage.getItem(k)||'{"state":{}}'); p.state=p.state||{}; p.state.graphics=${JSON.stringify(tier)}; p.state.graphicsAdapter='integrated'; p.version=p.version??1; localStorage.setItem(k, JSON.stringify(p)); } catch {}
  window.__links = [];
  try { const P = WebGL2RenderingContext.prototype; const src = new WeakMap(); const oS = P.shaderSource; P.shaderSource = function (sh, code) { src.set(sh, code); return oS.call(this, sh, code); };
    const oA = P.attachShader; const att = new WeakMap(); P.attachShader = function (pr, sh) { (att.get(pr) || att.set(pr, []).get(pr)).push(sh); return oA.call(this, pr, sh); };
    const oD = P.deleteProgram; window.__dels = []; Error.stackTraceLimit = 60; P.deleteProgram = function (pr) { window.__dels.push({ t: performance.now(), stack: (new Error().stack || '').split(String.fromCharCode(10)).slice(2, 60).map((l) => l.trim().split('?v=')[0] + ' ' + (l.split(':').slice(-2).join(':'))).join(' < ') }); return oD.call(this, pr); };
    const oL = P.linkProgram; P.linkProgram = function (pr) { const codes = (att.get(pr) || []).map((sh) => src.get(sh) || ''); const frag = codes[1] || ''; const name = (frag.match(/#define SHADER_NAME (.*)/) || [])[1] || '?'; const defs = (frag.match(/#define [A-Z_]+/g) || []).map((d) => d.slice(8)).filter((d) => /^USE_|^USE|INSTANC|SKINN|MORPH|FOG|SHADOW/.test(d)).slice(0, 14).join(','); window.__links.push({ t: performance.now(), name, len: frag.length, defs, stack: /Ch21|Bodymat/.test(name) ? (new Error().stack || '').split(String.fromCharCode(10)).slice(2, 40).map((l) => l.trim().replace(/[?]v=[^:]+/, '')).join(' < ') : undefined }); return oL.call(this, pr); }; } catch (e) { window.__linkErr = String(e); }
  window.__loaf = [];
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__loaf.push({ start: e.startTime, dur: e.duration, block: e.blockingDuration, renderStart: e.renderStart, styleStart: e.styleAndLayoutStart, scripts: (e.scripts||[]).map(s => ({ inv: s.invoker, type: s.invokerType, src: s.sourceURL, fn: s.sourceFunctionName, dur: s.duration, start: s.startTime, forced: s.forcedStyleAndLayoutDuration })) }); }).observe({ type: 'long-animation-frame', buffered: true }); } catch (e) { window.__loafErr = String(e); }
})();`,
});
await send('Page.navigate', { url });
for (let i = 0; i < 60; i++) {
  if (await ev(`!!document.querySelector('canvas') && document.querySelector('canvas').width>0`))
    break;
  await sleep(500);
}
await ev(
  `(() => { const s=document.createElement('style'); s.textContent='.scene-layer,.scene-layer--blurred{filter:none!important}.scene-canvas{filter:none!important;transform:none!important}.app-root>:not(.scene-layer){visibility:hidden!important}'; document.head.appendChild(s); })()`,
);
await sleep(Number(process.env.WARM_MS ?? 5000));
await ev(
  `(() => { window.__fr = []; let last = performance.now(); const loop = () => { const n = performance.now(); window.__fr.push([n, n - last]); last = n; if (!window.__frStop) requestAnimationFrame(loop); }; requestAnimationFrame(loop); window.__loaf.length = 0; })()`,
);
await send('Profiler.setSamplingInterval', { interval: 500 });
await send('Profiler.start');
const pStart = await ev('performance.now()');
// benchmark scenario: walk 1/3, (chat no-op when signed out), 1/3, zoom in, 1/6, zoom out, rest
const S = Number(secs) * 1000;
const marks = {};
const wheel = (dy) =>
  send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 720, y: 450, deltaX: 0, deltaY: dy });
await send('Input.dispatchKeyEvent', {
  type: 'keyDown',
  code: 'KeyW',
  key: 'w',
  windowsVirtualKeyCode: 87,
});
await sleep(S / 3);
await send('Input.dispatchKeyEvent', {
  type: 'keyUp',
  code: 'KeyW',
  key: 'w',
  windowsVirtualKeyCode: 87,
});
marks.chat = (await ev('performance.now()')) - pStart;
marks.chatButton = await ev(`!!document.querySelector('#hud-chat-button')`);
await sleep(S / 3);
marks.zoomIn = (await ev('performance.now()')) - pStart;
await wheel(-120);
await sleep(S / 6);
marks.zoomOut = (await ev('performance.now()')) - pStart;
await wheel(120);
await sleep(S / 6);
const { profile: prof } = await send('Profiler.stop');
const data = await ev(
  `(() => { window.__frStop = true; return { fr: window.__fr, loaf: window.__loaf, loafErr: window.__loafErr ?? null, heap: performance.memory ? performance.memory.usedJSHeapSize : null, links: window.__links, dels: window.__dels }; })()`,
);

// map samples to page time
const nodes = new Map(prof.nodes.map((n) => [n.id, n]));
const parent = new Map();
for (const n of prof.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
const label = (n) =>
  `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}`;
let t = 0;
const samples = [];
for (let i = 0; i < prof.samples.length; i++) {
  t += prof.timeDeltas[i];
  samples.push([pStart + t / 1000, prof.samples[i]]);
}
const stalls = data.fr
  .filter(([, d]) => d > Number(thr))
  .map(([end, d]) => ({ start: end - d, end, dur: d }));
const report = {
  marks,
  dels: (data.dels || []).map((d) => ({ t: +(d.t - pStart).toFixed(0), stack: d.stack })),
  linksTotal: data.links.length,
  linksTimeline: data.links.map((k) => [+(k.t - pStart).toFixed(0), k.name, k.defs, k.stack]),
  url,
  tier,
  frames: data.fr.length,
  heap: data.heap,
  loafErr: data.loafErr,
  errors,
  stalls: [],
};
for (const s of stalls) {
  const self = new Map();
  const incl = new Map();
  let n = 0;
  for (const [ts, nid] of samples) {
    if (ts < s.start || ts > s.end) continue;
    n++;
    const node = nodes.get(nid);
    self.set(label(node), (self.get(label(node)) ?? 0) + 1);
    const seen = new Set();
    let cur = nid;
    while (cur !== undefined) {
      const l = label(nodes.get(cur));
      if (!seen.has(l)) {
        seen.add(l);
        incl.set(l, (incl.get(l) ?? 0) + 1);
      }
      cur = parent.get(cur);
    }
  }
  const top = (m, k) =>
    [...m.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, k)
      .map(([l, c]) => `${(c * 0.5).toFixed(0)}ms ${l}`);
  const loaf = data.loaf.filter((l) => l.start < s.end && l.start + l.dur > s.start);
  const links = data.links
    .filter((k) => k.t >= s.start - 5 && k.t <= s.end)
    .map((k) => `${k.name}[${k.defs}]`);
  report.stalls.push({
    links,
    at: +(s.start - pStart).toFixed(0),
    dur: +s.dur.toFixed(0),
    samples: n,
    topSelf: top(self, 12),
    topInclusive: top(incl, 25),
    loaf,
  });
}
writeFileSync(`${out}.json`, JSON.stringify(report, null, 1));
writeFileSync(`${out}.cpuprofile`, JSON.stringify(prof));
console.log(JSON.stringify(marks));
console.log(
  `frames=${data.fr.length} stalls>${thr}ms=${stalls.length} at=${report.stalls.map((s) => `${s.at}(+${s.dur})`).join(' ')} errors=${errors.length}`,
);
ws.close();
cleanup();
process.exit(0);
