#!/usr/bin/env node

/**
 * Zero-dependency Chromium/CDP screenshot capture for the signed-in plaza.
 *
 * Seeds the graphics tier and a stored Supabase session, waits for the HUD,
 * optionally zooms and clicks to walk the player, then writes PNG files.
 *
 * Usage:
 *   node scripts/capture-plaza.mjs --url http://localhost:5173/ \
 *     --session /tmp/session.json --tier high --out docs/reviews/TASK-038/after \
 *     [--name plaza] [--dpr 1] [--width 1440] [--height 900] [--headed] \
 *     [--click 700,420] [--keys ArrowUp:2500] [--hide-hud] [--shot label=wheelSteps ...]
 *
 * Each `--shot` is `label=wheelSteps` and is captured after the optional
 * `--click` walk and `--keys key:holdMs` walk (movement keys such as ArrowUp or w).
 * `--hide-hud` hides the HTML overlay so only the 3D scene is captured. Environment: CHROMIUM_BIN overrides the browser binary,
 * CHROME_FLAGS appends space-separated flags. No secrets are written; the
 * session file is only read and injected into the page's localStorage.
 */

import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { resolve } from 'node:path';

const args = {
  url: 'http://localhost:5173/',
  session: null,
  tier: 'high',
  out: null,
  name: 'plaza',
  dpr: 1,
  width: 1440,
  height: 900,
  headed: false,
  clicks: [],
  shots: [],
  extra: [],
  settle: 3500,
  hideHud: false,
  keys: [],
};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i += 1) {
  const [flag, inline] = argv[i].split(/=(.*)/s);
  const next = () => inline ?? argv[++i];
  if (flag === '--url') args.url = next();
  else if (flag === '--session') args.session = next();
  else if (flag === '--tier') args.tier = next();
  else if (flag === '--out') args.out = next();
  else if (flag === '--name') args.name = next();
  else if (flag === '--dpr') args.dpr = Number(next());
  else if (flag === '--width') args.width = Number(next());
  else if (flag === '--height') args.height = Number(next());
  else if (flag === '--settle') args.settle = Number(next());
  else if (flag === '--headed') args.headed = true;
  else if (flag === '--hide-hud') args.hideHud = true;
  else if (flag === '--keys') args.keys.push(next());
  else if (flag === '--click') args.clicks.push(next().split(',').map(Number));
  else if (flag === '--shot') {
    const [label, steps] = next().split('=');
    args.shots.push({ label, steps: Number(steps ?? 0) });
  } else if (flag === '--chrome-arg') args.extra.push(next());
}
if (!args.out) throw new Error('--out <dir> is required');
if (args.shots.length === 0) args.shots.push({ label: args.name, steps: 0 });

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

function findChromium() {
  if (process.env.CHROMIUM_BIN && existsSync(process.env.CHROMIUM_BIN)) {
    return process.env.CHROMIUM_BIN;
  }
  for (const name of ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable']) {
    try {
      return execFileSync('which', [name], { stdio: ['ignore', 'pipe', 'ignore'] })
        .toString()
        .trim();
    } catch {
      // try the next name
    }
  }
  const base = resolve(homedir(), '.cache', 'ms-playwright');
  if (existsSync(base)) {
    for (const entry of readdirSync(base)) {
      if (!entry.startsWith('chromium')) continue;
      for (const sub of ['chrome-linux64', 'chrome-linux']) {
        const candidate = resolve(base, entry, sub, 'chrome');
        if (existsSync(candidate)) return candidate;
      }
    }
  }
  throw new Error('No Chromium binary found. Set CHROMIUM_BIN.');
}

const profile = resolve(tmpdir(), `simsis-capture-${Date.now()}-${process.pid}`);
const chrome = spawn(
  findChromium(),
  [
    ...(args.headed ? [] : ['--headless=new']),
    `--window-size=${args.width},${args.height}`,
    '--hide-scrollbars',
    '--use-angle=gl',
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-dev-shm-usage',
    `--user-data-dir=${profile}`,
    '--remote-debugging-port=0',
    ...(process.env.CHROME_FLAGS ? process.env.CHROME_FLAGS.split(' ') : []),
    ...args.extra,
    'about:blank',
  ],
  { stdio: ['ignore', 'pipe', 'pipe'] },
);

function cleanup() {
  try {
    chrome.kill('SIGKILL');
  } catch {
    // already gone
  }
  try {
    rmSync(profile, { recursive: true, force: true });
  } catch {
    // best effort
  }
}
process.on('exit', cleanup);
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    cleanup();
    process.exit(1);
  });
}

const endpoint = await new Promise((done) => {
  const timer = setTimeout(() => done(null), 15000);
  chrome.stderr.on('data', (chunk) => {
    const match = chunk.toString().match(/DevTools listening on (ws:\/\/[^\s]+)/);
    if (match) {
      clearTimeout(timer);
      done(match[1]);
    }
  });
});
if (!endpoint) throw new Error('Chromium did not expose a DevTools endpoint');

const target = await (
  await fetch(`http://127.0.0.1:${new URL(endpoint).port}/json/new?about:blank`, { method: 'PUT' })
).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((ok, fail) => {
  ws.addEventListener('open', ok, { once: true });
  ws.addEventListener('error', fail, { once: true });
});
let nextId = 1;
const pending = new Map();
const consoleErrors = [];
ws.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    const { ok, fail } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) fail(new Error(message.error.message));
    else ok(message.result);
  } else if (message.method === 'Runtime.exceptionThrown') {
    consoleErrors.push(message.params.exceptionDetails?.text ?? 'exception');
  }
});
const send = (method, params = {}) =>
  new Promise((ok, fail) => {
    const id = nextId++;
    pending.set(id, { ok, fail });
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) =>
  (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result
    .value;

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: args.width,
  height: args.height,
  deviceScaleFactor: args.dpr,
  mobile: false,
});
const seed = `(() => {
  try {
    const key = 'the-simsis-preferences';
    const parsed = JSON.parse(localStorage.getItem(key) ?? '{"state":{}}');
    parsed.state = { ...(parsed.state ?? {}), graphics: ${JSON.stringify(args.tier)} };
    parsed.version = parsed.version ?? 1;
    localStorage.setItem(key, JSON.stringify(parsed));
    ${
      args.session
        ? `localStorage.setItem('the-simsis-auth', ${JSON.stringify(readFileSync(resolve(args.session), 'utf8'))});`
        : ''
    }
  } catch {}
})();`;
await send('Page.addScriptToEvaluateOnNewDocument', { source: seed });
await send('Page.navigate', { url: args.url });

const started = Date.now();
let hudAt = null;
while (Date.now() - started < 90000) {
  if (await evaluate(`Boolean(document.querySelector('.hud-layer'))`)) {
    hudAt = Date.now() - started;
    break;
  }
  await sleep(300);
}
if (hudAt === null) throw new Error('HUD never mounted; check the session and the local stack');
await sleep(args.settle);

const renderer = await evaluate(`(() => {
  const gl = document.createElement('canvas').getContext('webgl2');
  const ext = gl?.getExtension('WEBGL_debug_renderer_info');
  return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null;
})()`);

const click = async (x, y) => {
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
    await send('Input.dispatchMouseEvent', {
      type,
      x,
      y,
      button: type === 'mouseMoved' ? 'none' : 'left',
      clickCount: type === 'mouseMoved' ? 0 : 1,
    });
  }
};
for (const [x, y] of args.clicks) {
  await click(x, y);
  await sleep(6000);
}

for (const spec of args.keys) {
  const [key, hold] = spec.split(':');
  const code = key.length === 1 ? `Key${key.toUpperCase()}` : key;
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code });
  await sleep(Number(hold ?? 1000));
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code });
  await sleep(800);
}
if (args.hideHud) {
  await evaluate(`(() => {
    const style = document.createElement('style');
    style.textContent = '.hud-layer, .hud-layer * { visibility: hidden !important; }';
    document.head.appendChild(style);
  })()`);
}

await mkdir(args.out, { recursive: true });
const written = [];
for (const shot of args.shots) {
  for (let step = 0; step < shot.steps; step += 1) {
    await send('Input.dispatchMouseEvent', {
      type: 'mouseWheel',
      x: args.width / 2,
      y: args.height / 2,
      deltaX: 0,
      deltaY: -100,
    });
    await sleep(120);
  }
  await sleep(1800);
  const file = resolve(args.out, `${shot.label}-${args.tier}.png`);
  const image = await send('Page.captureScreenshot', { format: 'png' });
  await writeFile(file, Buffer.from(image.data, 'base64'));
  written.push(file);
}
console.log(JSON.stringify({ hudAt, renderer, tier: args.tier, written, consoleErrors }, null, 2));
ws.close();
cleanup();
