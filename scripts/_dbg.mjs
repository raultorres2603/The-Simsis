#!/usr/bin/env node

/**
 * Zero-dependency Chromium/CDP capture for the DEV character lab (TASK-059).
 *
 * Opens `?characterProbe=1&...` once per shot in one browser, seeds the graphics tier, waits
 * until the lab has run for `wait` seconds (or froze), then writes a PNG and the renderer
 * counters. With `measure` it also samples frame times for that many seconds.
 *
 * Usage:
 *   node scripts/capture-character.mjs --url http://localhost:5173/ --out <dir> --plan plan.json
 *
 * plan.json: [{ "name": "remy-idle-front", "tier": "high", "query": "model=remy&cam=front",
 *               "wait": 4, "measure": 0 }]
 *
 * `gait: <seconds>` writes the feet recorded by `motion=route` to `<name>.gait.json` (see
 * `gait-metrics.mjs`), and `strip: { "count": 12, "every": 80 }` takes that many pictures with that
 * many milliseconds in between, as `<name>-00.png` and so on.
 *
 * A shot can require `expectBackend` (webgl2, webgpu, or webgpu-webgl2-fallback)
 * and/or `expectClip` (the first character's active overlay, such as Sitting).
 *
 * Environment: CHROMIUM_BIN overrides the browser binary. No secrets are read or written.
 */

import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { resolve } from 'node:path';

const args = { url: 'http://localhost:5173/', out: null, plan: null, width: 1280, height: 800 };
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i += 1) {
  const [flag, inline] = argv[i].split(/=(.*)/s);
  const next = () => inline ?? argv[++i];
  if (flag === '--url') args.url = next();
  else if (flag === '--out') args.out = next();
  else if (flag === '--plan') args.plan = next();
  else if (flag === '--width') args.width = Number(next());
  else if (flag === '--height') args.height = Number(next());
}
if (!args.out || !args.plan) throw new Error('--out <dir> and --plan <file> are required');
const plan = JSON.parse(readFileSync(resolve(args.plan), 'utf8'));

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
      if (!entry.startsWith('chromium-')) continue;
      for (const sub of ['chrome-linux64', 'chrome-linux']) {
        const candidate = resolve(base, entry, sub, 'chrome');
        if (existsSync(candidate)) return candidate;
      }
    }
  }
  throw new Error('No Chromium binary found. Set CHROMIUM_BIN.');
}

const profile = resolve(tmpdir(), `simsis-character-${Date.now()}-${process.pid}`);
const chrome = spawn(
  findChromium(),
  [
    '--headless=new',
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
let errors = [];
ws.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    const { ok, fail } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) fail(new Error(message.error.message));
    else ok(message.result);
  } else if (message.method === 'Runtime.exceptionThrown') {
    errors.push(message.params.exceptionDetails?.exception?.description ?? 'exception');
  } else if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
    errors.push(message.params.args.map((arg) => arg.value ?? arg.description).join(' '));
  } else if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') {
    errors.push(message.params.entry.text);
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
await send('Log.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: args.width,
  height: args.height,
  deviceScaleFactor: 1,
  mobile: false,
});

await mkdir(args.out, { recursive: true });
const results = [];
let seedId = null;
for (const shot of plan) {
  if (seedId) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: seedId });
  const seed = `(() => {
    try {
      const key = 'the-simsis-preferences';
      const parsed = JSON.parse(localStorage.getItem(key) ?? '{"state":{}}');
      parsed.state = { ...(parsed.state ?? {}), graphics: ${JSON.stringify(shot.tier ?? 'high')} };
      parsed.version = parsed.version ?? 1;
      localStorage.setItem(key, JSON.stringify(parsed));
    } catch {}
  })();`;
  seedId = (await send('Page.addScriptToEvaluateOnNewDocument', { source: seed })).identifier;
  errors = [];
  const url = new URL(args.url);
  url.search = `characterProbe=1&${shot.query ?? ''}`;
  await send('Page.navigate', { url: url.toString() });

  const wait = Number(shot.wait ?? 4);
  const started = Date.now();
  let ready = false;
  while (Date.now() - started < 120000) {
    const shotReady = await evaluate(`(() => {
      if ((window.__simsisCharacterProbe?.elapsed() ?? -1) < ${JSON.stringify(wait)}) return false;
      if (!${Boolean(shot.expectBackend || shot.expectClip)}) return true;
      const rig = window.__simsisCharacterDebug?.get('probe:probe-0');
      return rig?.lod === 'full' &&
        (!${Boolean(shot.expectClip)} || rig.clip === ${JSON.stringify(shot.expectClip ?? null)});
    })()`);
    if (shotReady) {
      ready = true;
      break;
    }
    await sleep(250);
  }
  let frames = null;
  if (ready && shot.measure) {
    await evaluate(`new Promise((done) => setTimeout(done, ${Number(shot.measure) * 1000}))`);
    const times = await evaluate(`window.__simsisCharacterProbe.frameTimes()`);
    const recent = times.slice(-Math.round(Number(shot.measure) * 60));
    const sorted = [...recent].sort((a, b) => a - b);
    const pick = (q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
    const mean = recent.reduce((sum, value) => sum + value, 0) / Math.max(1, recent.length);
    frames = {
      samples: recent.length,
      meanMs: mean,
      fps: 1000 / mean,
      p50: pick(0.5),
      p95: pick(0.95),
    };
  } else {
    await sleep(400);
  }
  if (ready && shot.gait) {
    await evaluate(`window.__simsisGait.length = 0`);
    await sleep(Number(shot.gait) * 1000);
    const samples = await evaluate(`[...window.__simsisGait]`);
    await writeFile(resolve(args.out, `${shot.name}.gait.json`), JSON.stringify(samples));
  }
  for (let i = 0; ready && i < (shot.strip?.count ?? 0); i += 1) {
    const taken = Date.now();
    const picture = await send('Page.captureScreenshot', { format: 'png' });
    const number = String(i).padStart(2, '0');
    await writeFile(
      resolve(args.out, `${shot.name}-${number}.png`),
      Buffer.from(picture.data, 'base64'),
    );
    await sleep(Math.max(0, shot.strip.every - (Date.now() - taken)));
  }
  for (let i = 0; i < 14; i++) {
    console.log(JSON.stringify(await evaluate(readFileSync('/tmp/expr.js', 'utf8'))));
    await sleep(900);
  }
  const info = ready ? await evaluate(`window.__simsisCharacterProbe.info()`) : null;
  const character = ready
    ? await evaluate(`(() => {
        const rig = window.__simsisCharacterDebug?.get('probe:probe-0');
        return rig ? { lod: rig.lod, clip: rig.clip } : null;
      })()`)
    : null;
  const motion = ready ? await evaluate(`window.__simsisSecondaryMotion?.stats?.() ?? null`) : null;
  const file = resolve(args.out, `${shot.name}.png`);
  const image = await send('Page.captureScreenshot', { format: 'png' });
  await writeFile(file, Buffer.from(image.data, 'base64'));
  const entry = {
    name: shot.name,
    tier: shot.tier,
    query: shot.query,
    ready,
    info,
    frames,
    clip: character?.clip ?? null,
    characterLod: character?.lod ?? null,
    motion,
    errors,
  };
  results.push(entry);
  console.log(JSON.stringify(entry));
}

const renderer = await evaluate(`(() => {
  const gl = document.createElement('canvas').getContext('webgl2');
  const ext = gl?.getExtension('WEBGL_debug_renderer_info');
  return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null;
})()`);
await writeFile(
  resolve(args.out, 'capture-results.json'),
  `${JSON.stringify({ renderer, results }, null, 2)}\n`,
);
for (const [index, shot] of plan.entries()) {
  if (!shot.expectBackend && !shot.expectClip) continue;
  const result = results[index];
  if (
    !result.ready ||
    result.characterLod !== 'full' ||
    !result.info?.triangles ||
    result.errors.length > 0 ||
    (shot.expectBackend && result.info.backend !== shot.expectBackend) ||
    (shot.expectClip && result.clip !== shot.expectClip)
  ) {
    console.error(`${shot.name}: render or requested backend/clip assertion failed`);
    process.exitCode = 1;
  }
}
console.log(process.exitCode ? 'ASSERTIONS FAILED' : 'ALL DONE');
ws.close();
cleanup();
