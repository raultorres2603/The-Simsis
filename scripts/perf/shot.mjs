#!/usr/bin/env node
// Throwaway CDP screenshot helper for matched reference captures (not part of the repo).
// Usage: node shot.mjs <url> <tier> <out.png> [dpr] [waitMs] [prefsJson]
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join } from 'node:path';

const [url, tier, out, dprArg = '1', waitArg = '14000', extraPrefs = '{}'] = process.argv.slice(2);
const bin =
  process.env.CHROMIUM_BIN ??
  join(homedir(), '.cache/ms-playwright/chromium-1255/chrome-linux64/chrome');
const profile = mkdtempSync(join(tmpdir(), 'simsis-shot-'));
const chrome = spawn(
  bin,
  [
    '--headless=new',
    '--window-size=1440,900',
    '--hide-scrollbars',
    '--use-angle=gl',
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--disable-dev-shm-usage',
    `--user-data-dir=${profile}`,
    '--remote-debugging-port=0',
    'about:blank',
  ],
  { stdio: ['ignore', 'ignore', 'pipe'] },
);
const cleanup = () => {
  try {
    chrome.kill('SIGKILL');
  } catch {
    /* best-effort: ignore errors */
  }
  rmSync(profile, { recursive: true, force: true });
};
process.on('exit', cleanup);

const wsUrl = await new Promise((res, rej) => {
  let buf = '';
  chrome.stderr.on('data', (d) => {
    buf += d;
    const m = buf.match(/ws:\/\/[^\s]+/);
    if (m) res(m[0]);
  });
  setTimeout(() => rej(new Error('no devtools url')), 15000);
});
const port = new URL(wsUrl).port;
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const page = targets.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0;
const pending = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  }
});
const send = (method, params = {}) =>
  new Promise((r) => {
    const i = ++id;
    pending.set(i, r);
    ws.send(JSON.stringify({ id: i, method, params }));
  });

await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: 1440,
  height: 900,
  deviceScaleFactor: Number(dprArg),
  mobile: false,
});
const extra = JSON.parse(extraPrefs);
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `(() => { try {
  const k='the-simsis-preferences'; const raw=localStorage.getItem(k); const p=raw?JSON.parse(raw):{state:{}};
  p.state=Object.assign(p.state||{}, {graphics:${JSON.stringify(tier)}, graphicsAdapter:'integrated'}, ${JSON.stringify(extra)});
  p.version=p.version??1; localStorage.setItem(k, JSON.stringify(p)); } catch {} })();`,
});
await send('Page.navigate', { url });
await new Promise((r) => setTimeout(r, Number(waitArg)));
// Hide the HTML overlay (login card / HUD) so only the 3D scene is captured.
await send('Runtime.evaluate', {
  expression: `(() => { const s=document.createElement('style'); s.textContent='body *:not(canvas){visibility:hidden !important} canvas{visibility:visible !important}'; document.head.appendChild(s); })()`,
});
await new Promise((r) => setTimeout(r, 600));
const shot = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
console.log(`wrote ${out}`);
ws.close();
process.exit(0);
