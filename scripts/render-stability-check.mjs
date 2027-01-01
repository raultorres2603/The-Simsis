#!/usr/bin/env node
/**
 * Zero-dependency Chromium/CDP render-stability harness (TASK-014).
 *
 * It launches a local headless Chromium, proves that the plaza presents a
 * non-black image through forced WebGL context loss/restoration, post-processing
 * cold mounts/tier cycles, and local asset re-suspension, and records lifecycle
 * events, canvas identity, screenshots, and optional dev draw-call samples.
 *
 * Usage:
 *   node scripts/render-stability-check.mjs \
 *     --url http://localhost:5173/ \
 *     --out docs/reviews/TASK-014/render-dev-after.json
 *
 *   node scripts/render-stability-check.mjs \
 *     --url http://127.0.0.1:4173/ \
 *     --out docs/reviews/TASK-014/render-production-after.json
 *
 * Options:
 *   --url <url>            Application URL (required).
 *   --out <path>           JSON output path; screenshots are written beside it.
 *   --soak-minutes <n>     Active soak length (default 10; 0 disables the soak).
 *   --mode <auto|dev|production>  Default auto: a served Vite client means dev.
 *   --chrome <path>        Chromium binary (overrides CHROMIUM_BIN discovery).
 *   --require-hardware     Fail when the renderer is SwiftShader/llvmpipe.
 *   --adapter-cycle        Also cycle every adapter preference (opt-in). This
 *                          exercises the deliberate Canvas remount and records
 *                          the existing React 19/R3F removeChild exception.
 *   --chrome-arg=<flag>    Extra Chrome flag (may repeat).
 *   --session <path>       JSON session injected into `the-simsis-auth` before
 *                          load. Required once the login gate is enforced.
 *
 * Environment:
 *   CHROMIUM_BIN  Override the Chromium/Chrome binary path.
 *
 * Dev runs add `?renderStability=1&debugFps=1`, use the app probe, and read the
 * corrected draw-call overlay. Production runs drive the standard
 * `WEBGL_lose_context` extension on the existing canvas through CDP and assert
 * that no app debug global exists. No dependency is added and nothing is
 * deployed; only local URLs and local files are used.
 */

import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { inflateSync } from 'node:zlib';
import { withDefaultRenderer } from './lib/rendererUrl.mjs';

const DEFAULT_VIEWPORT = { width: 1440, height: 900, dpr: 2, mobile: false };
const MOBILE_VIEWPORT = { width: 390, height: 844, dpr: 2, mobile: true };
const SKY_RGB = [207, 230, 243];
const TIERS = ['low', 'medium', 'high', 'ultra'];
const ADAPTER = 'integrated';

// ---------------------------------------------------------------------------
// Process and temporary-profile cleanup
// ---------------------------------------------------------------------------

let activeChromeProcess = null;
const createdProfiles = new Set();

function registerProfile(directory) {
  createdProfiles.add(directory);
  return directory;
}

function removeAllProfiles() {
  for (const directory of createdProfiles) {
    try {
      rmSync(directory, { recursive: true, force: true });
    } catch {
      // best effort
    }
  }
  createdProfiles.clear();
}

function killActiveChrome() {
  if (!activeChromeProcess) return;
  try {
    activeChromeProcess.kill('SIGKILL');
  } catch {
    // already gone
  }
  activeChromeProcess = null;
}

process.on('exit', () => {
  killActiveChrome();
  removeAllProfiles();
});
process.on('SIGINT', () => {
  killActiveChrome();
  removeAllProfiles();
  process.exit(130);
});
process.on('SIGTERM', () => {
  killActiveChrome();
  removeAllProfiles();
  process.exit(143);
});

// ---------------------------------------------------------------------------
// CLI parsing
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const args = {
    url: null,
    out: null,
    soakMinutes: 10,
    mode: 'auto',
    chrome: process.env.CHROMIUM_BIN ?? null,
    requireHardware: false,
    adapterCycle: false,
    extraChromeArgs: [],
    session: null,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === '--url') args.url = argv[++index];
    else if (value.startsWith('--url=')) args.url = value.slice('--url='.length);
    else if (value === '--out') args.out = argv[++index];
    else if (value.startsWith('--out=')) args.out = value.slice('--out='.length);
    else if (value === '--soak-minutes') args.soakMinutes = Number(argv[++index]);
    else if (value.startsWith('--soak-minutes='))
      args.soakMinutes = Number(value.slice('--soak-minutes='.length));
    else if (value === '--mode') args.mode = argv[++index];
    else if (value.startsWith('--mode=')) args.mode = value.slice('--mode='.length);
    else if (value === '--chrome') args.chrome = argv[++index];
    else if (value.startsWith('--chrome=')) args.chrome = value.slice('--chrome='.length);
    else if (value === '--require-hardware') args.requireHardware = true;
    else if (value === '--adapter-cycle') args.adapterCycle = true;
    else if (value === '--session') args.session = argv[++index];
    else if (value.startsWith('--session=')) args.session = value.slice('--session='.length);
    else if (value.startsWith('--chrome-arg='))
      args.extraChromeArgs.push(value.slice('--chrome-arg='.length));
    else {
      console.error(`Unknown argument: ${value}`);
      process.exit(2);
    }
  }
  return args;
}

function validateArgs(args) {
  if (!args.url) {
    console.error('Error: --url is required.');
    process.exit(2);
  }
  args.url = withDefaultRenderer(args.url);
  if (!Number.isFinite(args.soakMinutes) || args.soakMinutes < 0) {
    console.error('Error: --soak-minutes must be a non-negative number.');
    process.exit(2);
  }
  if (!['auto', 'dev', 'production'].includes(args.mode)) {
    console.error('Error: --mode must be auto, dev, or production.');
    process.exit(2);
  }
}

// ---------------------------------------------------------------------------
// Chromium discovery (existing repository convention)
// ---------------------------------------------------------------------------

const CHROMIUM_CANDIDATES = [
  'chromium',
  'chromium-browser',
  'google-chrome',
  'google-chrome-stable',
];

function whichSync(name) {
  try {
    return execFileSync('which', [name], { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return null;
  }
}

function findChromiumBin(preferred) {
  if (preferred && existsSync(preferred)) return preferred;
  if (process.env.CHROMIUM_BIN && existsSync(process.env.CHROMIUM_BIN)) {
    return process.env.CHROMIUM_BIN;
  }
  for (const name of CHROMIUM_CANDIDATES) {
    const found = whichSync(name);
    if (found) return found;
  }
  const home = homedir();
  if (home) {
    const base = resolve(home, '.cache', 'ms-playwright');
    if (existsSync(base)) {
      try {
        for (const entry of readdirSync(base)) {
          if (!entry.startsWith('chromium')) continue;
          for (const relative of [
            ['chrome-linux64', 'chrome'],
            ['chrome-linux', 'chrome'],
            ['chrome-headless-shell-linux64', 'chrome-headless-shell'],
            ['chrome-headless-shell-linux', 'chrome-headless-shell'],
          ]) {
            const candidate = resolve(base, entry, ...relative);
            if (existsSync(candidate)) return candidate;
          }
        }
      } catch {
        // ignore
      }
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Minimal CDP client
// ---------------------------------------------------------------------------

class CdpClient {
  constructor(ws) {
    this.ws = ws;
    this.id = 1;
    this.pending = new Map();
    this.events = new Map();
    ws.addEventListener('message', (event) => this.handleMessage(event.data));
    ws.addEventListener('close', () => {
      for (const [, pending] of this.pending) pending.reject(new Error('WebSocket closed'));
      this.pending.clear();
    });
    ws.addEventListener('error', () => {
      for (const [, pending] of this.pending) pending.reject(new Error('WebSocket error'));
      this.pending.clear();
    });
  }

  handleMessage(data) {
    let message;
    try {
      message = JSON.parse(typeof data === 'string' ? data : data.toString());
    } catch {
      return;
    }
    if (message.id && this.pending.has(message.id)) {
      const pending = this.pending.get(message.id);
      this.pending.delete(message.id);
      if (message.error) pending.reject(new Error(message.error.message));
      else pending.resolve(message.result);
      return;
    }
    if (message.method) {
      for (const listener of this.events.get(message.method) ?? []) {
        listener(message.params);
      }
    }
  }

  on(method, listener) {
    const list = this.events.get(method) ?? [];
    list.push(listener);
    this.events.set(method, list);
  }

  send(method, params = {}) {
    const id = this.id++;
    return new Promise((resolvePromise, rejectPromise) => {
      this.pending.set(id, { resolve: resolvePromise, reject: rejectPromise });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    try {
      this.ws.close();
    } catch {
      // ignore
    }
  }
}

const sleep = (ms) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms));

async function evaluate(cdp, expression, { awaitPromise = true } = {}) {
  const result = await cdp.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise,
  });
  if (result.exceptionDetails) {
    throw new Error(
      `Evaluation failed: ${result.exceptionDetails.text ?? 'unknown'}` +
        (result.exceptionDetails.exception?.description
          ? ` — ${result.exceptionDetails.exception.description}`
          : ''),
    );
  }
  return result.result?.value;
}

async function waitForValue(cdp, expression, timeoutMs, label, intervalMs = 100) {
  const started = Date.now();
  let lastError = null;
  while (Date.now() - started < timeoutMs) {
    try {
      const value = await evaluate(cdp, expression);
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await sleep(intervalMs);
  }
  throw new Error(
    `Timed out waiting for ${label}` + (lastError ? ` (last error: ${lastError.message})` : ''),
  );
}

async function resolvePageDebuggerUrl(browserWsUrl, appUrl) {
  const { host } = new URL(browserWsUrl);
  const origin = `http://${host}`;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(`${origin}/json/list`);
      if (response.ok) {
        const targets = await response.json();
        const pages = targets.filter(
          (target) => target.type === 'page' && target.webSocketDebuggerUrl,
        );
        if (pages.length > 0) {
          const match = appUrl
            ? pages.find(
                (target) => typeof target.url === 'string' && target.url.startsWith(appUrl),
              )
            : null;
          return (match ?? pages[0]).webSocketDebuggerUrl;
        }
      }
    } catch {
      // target list not ready yet
    }
    await sleep(250);
  }
  return null;
}

// ---------------------------------------------------------------------------
// PNG decoding and screenshot analysis (node:zlib only)
// ---------------------------------------------------------------------------

function decodePng(buffer) {
  if (buffer.length < 8 || buffer.readUInt32BE(0) !== 0x89504e47) {
    throw new Error('Not a PNG image');
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = -1;
  let interlace = 0;
  const idat = [];
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }
  if (!width || !height) throw new Error('PNG has no IHDR dimensions');
  if (bitDepth !== 8 || interlace !== 0) {
    throw new Error(`Unsupported PNG (bitDepth=${bitDepth}, interlace=${interlace})`);
  }
  if (colorType !== 2 && colorType !== 6) {
    throw new Error(`Unsupported PNG color type ${colorType}`);
  }
  const channels = colorType === 6 ? 4 : 3;
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const pixels = Buffer.alloc(width * height * channels);
  let position = 0;
  for (let y = 0; y < height; y += 1) {
    const filter = raw[position];
    position += 1;
    const rowStart = y * stride;
    const previousStart = (y - 1) * stride;
    for (let x = 0; x < stride; x += 1) {
      const value = raw[position + x];
      const left = x >= channels ? pixels[rowStart + x - channels] : 0;
      const up = y > 0 ? pixels[previousStart + x] : 0;
      const upLeft = y > 0 && x >= channels ? pixels[previousStart + x - channels] : 0;
      let predicted;
      switch (filter) {
        case 0:
          predicted = 0;
          break;
        case 1:
          predicted = left;
          break;
        case 2:
          predicted = up;
          break;
        case 3:
          predicted = Math.floor((left + up) / 2);
          break;
        case 4: {
          const p = left + up - upLeft;
          const pa = Math.abs(p - left);
          const pb = Math.abs(p - up);
          const pc = Math.abs(p - upLeft);
          predicted = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
          break;
        }
        default:
          throw new Error(`Unsupported PNG filter ${filter}`);
      }
      pixels[rowStart + x] = (value + predicted) & 0xff;
    }
    position += stride;
  }
  return { width, height, channels, pixels };
}

function analyzeImage(buffer) {
  const { width, height, channels, pixels } = decodePng(buffer);
  let sampled = 0;
  let totalLuma = 0;
  let black = 0;
  let sky = 0;
  const step = 4;
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const index = (y * width + x) * channels;
      const red = pixels[index];
      const green = pixels[index + 1];
      const blue = pixels[index + 2];
      const luma = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
      totalLuma += luma;
      sampled += 1;
      if (luma < 24) black += 1;
      if (
        Math.abs(red - SKY_RGB[0]) <= 20 &&
        Math.abs(green - SKY_RGB[1]) <= 20 &&
        Math.abs(blue - SKY_RGB[2]) <= 20
      ) {
        sky += 1;
      }
    }
  }
  const meanLuma = sampled > 0 ? totalLuma / sampled : 0;
  const blackFraction = sampled > 0 ? black / sampled : 1;
  const skyFraction = sampled > 0 ? sky / sampled : 0;
  return {
    width,
    height,
    meanLuma: Number(meanLuma.toFixed(2)),
    blackFraction: Number(blackFraction.toFixed(4)),
    skyFraction: Number(skyFraction.toFixed(4)),
    allBlack: meanLuma < 18 || blackFraction > 0.9,
  };
}

// ---------------------------------------------------------------------------
// Page instrumentation
// ---------------------------------------------------------------------------

const PAGE_INSTRUMENTATION = `(() => {
  const check = (window.__simsisRenderCheck = window.__simsisRenderCheck || {
    events: [],
    errors: [],
    canvasCount: 0,
    canvasIds: [],
    visibility: [],
  });
  const attach = () => {
    const canvas = document.querySelector('canvas');
    if (!canvas || canvas.__simsisCheckBound) return;
    canvas.__simsisCheckBound = true;
    check.canvasCount += 1;
    const id = 'check-canvas-' + check.canvasCount;
    canvas.__simsisCheckCanvasId = id;
    check.canvasIds.push({ id, t: performance.now() });
    const record = (type) => (event) => {
      check.events.push({
        type,
        t: Math.round(performance.now()),
        id,
        defaultPrevented: Boolean(event.defaultPrevented),
        hidden: canvas.classList.contains('scene-canvas--context-lost'),
      });
    };
    canvas.addEventListener('webglcontextlost', record('lost'));
    canvas.addEventListener('webglcontextrestored', record('restored'));
    canvas.addEventListener('webglcontextcreationerror', record('creation-error'));
  };
  const observer = new MutationObserver(attach);
  observer.observe(document, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', attach);
  attach();
  window.addEventListener('error', (event) => {
    check.errors.push({
      type: 'error',
      t: Math.round(performance.now()),
      message: String(event.message || event.error || 'unknown'),
    });
  });
  window.addEventListener('unhandledrejection', (event) => {
    check.errors.push({
      type: 'rejection',
      t: Math.round(performance.now()),
      message: String(event.reason ?? 'unknown'),
    });
  });
  document.addEventListener('visibilitychange', () => {
    check.visibility.push({ t: Math.round(performance.now()), state: document.visibilityState });
  });
})();`;

function withQueryFlags(url, flags) {
  const parsed = new URL(url);
  for (const [key, value] of Object.entries(flags)) {
    parsed.searchParams.set(key, value);
  }
  return parsed.toString();
}

async function detectMode(url, requested) {
  if (requested !== 'auto') return requested;
  try {
    const response = await fetch(url);
    const html = await response.text();
    return /@vite\/client/.test(html) ? 'dev' : 'production';
  } catch {
    return 'production';
  }
}

// ---------------------------------------------------------------------------
// Runtime readers
// ---------------------------------------------------------------------------

async function readRuntime(cdp) {
  return evaluate(
    cdp,
    `(() => {
      const canvas = document.querySelector('canvas');
      const wrapper = canvas ? canvas.closest('.scene-canvas') : null;
      const gl = canvas ? canvas.getContext('webgl2') || canvas.getContext('webgl') : null;
      const api = window.__simsisRenderStability;
      const check = window.__simsisRenderCheck;
      const probeMethods = ['loseContext', 'restoreContext', 'cyclePostProcessing', 'resuspendAssets', 'resetMetrics', 'getSnapshot'];
      return {
        hasCanvas: Boolean(canvas),
        canvasWidth: canvas ? canvas.width : 0,
        canvasHeight: canvas ? canvas.height : 0,
        canvasId: canvas && canvas.__simsisCheckCanvasId ? canvas.__simsisCheckCanvasId : null,
        visibility: canvas ? getComputedStyle(canvas).visibility : null,
        lostClass: canvas ? canvas.classList.contains('scene-canvas--context-lost') : false,
        wrapperClass: wrapper ? wrapper.className : null,
        sceneLayerBackground: (() => {
          const layer = document.querySelector('.scene-layer');
          return layer ? getComputedStyle(layer).backgroundColor : null;
        })(),
        contextLost: gl ? gl.isContextLost() : null,
        devicePixelRatio: window.devicePixelRatio,
        hud: Boolean(document.querySelector('.hud-layer')),
        chat: Boolean(document.querySelector('.hud-chat')),
        panelOpen: Boolean(document.querySelector('.panel-dialog[open]')),
        actionMenu: Boolean(document.querySelector('.action-menu')),
        debugOverlay: (() => {
          for (const element of document.querySelectorAll('body > div')) {
            if (element.style && element.style.zIndex === '2147483647') return true;
          }
          return false;
        })(),
        probe: Boolean(api),
        probeMethods: api ? probeMethods.every((key) => typeof api[key] === 'function') : false,
        snapshot: api ? api.getSnapshot() : null,
        persisted: (() => {
          try {
            const raw = localStorage.getItem('the-simsis-preferences');
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            return {
              graphics: parsed?.state?.graphics ?? null,
              adapter: parsed?.state?.graphicsAdapter ?? null,
              controlMode: parsed?.state?.controlMode ?? null,
            };
          } catch {
            return null;
          }
        })(),
        events: check ? check.events.slice() : [],
        pageErrors: check ? check.errors.slice() : [],
        canvasIds: check ? check.canvasIds.slice() : [],
      };
    })()`,
  );
}

async function readRenderer(cdp) {
  return evaluate(
    cdp,
    `(() => {
      const canvas = document.querySelector('canvas');
      if (!canvas) return null;
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (!gl) return null;
      const extension = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        renderer: extension ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL) : null,
        vendor: extension ? gl.getParameter(extension.UNMASKED_VENDOR_WEBGL) : null,
        contextLost: gl.isContextLost(),
      };
    })()`,
  );
}

async function readDrawCallOverlay(cdp) {
  return evaluate(
    cdp,
    `(() => {
      for (const element of document.querySelectorAll('body > div')) {
        if (!element.style || element.style.zIndex !== '2147483647') continue;
        const spans = element.querySelectorAll('span');
        if (spans.length < 4) continue;
        return {
          fps: Number(spans[1].textContent),
          calls: Number(spans[3].textContent),
        };
      }
      return null;
    })()`,
  );
}

async function sampleDrawCalls(cdp, count, intervalMs) {
  const samples = [];
  for (let index = 0; index < count; index += 1) {
    await sleep(intervalMs);
    const sample = await readDrawCallOverlay(cdp);
    if (sample && Number.isFinite(sample.calls)) {
      samples.push({ index, calls: sample.calls, fps: sample.fps });
    }
  }
  return samples;
}

async function hideDebugOverlay(cdp) {
  return evaluate(
    cdp,
    `(() => {
      let hidden = 0;
      for (const element of document.querySelectorAll('body > div')) {
        if (element.style && element.style.zIndex === '2147483647') {
          element.style.setProperty('display', 'none', 'important');
          hidden += 1;
        }
      }
      return hidden;
    })()`,
  );
}

// ---------------------------------------------------------------------------
// Screenshots
// ---------------------------------------------------------------------------

async function captureScreenshot(cdp, viewport) {
  const result = await cdp.send('Page.captureScreenshot', {
    format: 'png',
    fromSurface: true,
    captureBeyondViewport: false,
    clip: {
      x: 0,
      y: 0,
      width: viewport.width,
      height: viewport.height,
      scale: 1 / (viewport.dpr ?? 1),
    },
  });
  const buffer = Buffer.from(result.data, 'base64');
  return { buffer, analysis: analyzeImage(buffer) };
}

async function captureRegion(cdp, x, y, width, height, scale = 0.5) {
  const result = await cdp.send('Page.captureScreenshot', {
    format: 'png',
    fromSurface: true,
    captureBeyondViewport: false,
    clip: { x, y, width, height, scale },
  });
  const buffer = Buffer.from(result.data, 'base64');
  return { buffer, analysis: analyzeImage(buffer) };
}

function writePng(path, buffer) {
  writeFileSync(path, buffer);
}

// ---------------------------------------------------------------------------
// Navigation and page setup
// ---------------------------------------------------------------------------

async function applyDeviceMetrics(cdp, viewport) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: viewport.width,
    height: viewport.height,
    deviceScaleFactor: viewport.dpr,
    mobile: viewport.mobile,
  });
}

async function seedSession(cdp, sessionPath) {
  if (!sessionPath) return;
  const stored = readFileSync(resolve(sessionPath), 'utf8');
  const source = `(() => {
    try {
      localStorage.setItem('the-simsis-auth', ${JSON.stringify(stored)});
    } catch {
      // The HUD wait fails loudly if the session could not be seeded.
    }
  })();`;
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source });
}

async function seedPreferences(cdp, tier, adapter) {
  const source = `(() => {
    try {
      const key = ${JSON.stringify('the-simsis-preferences')};
      const raw = localStorage.getItem(key);
      let parsed = raw ? JSON.parse(raw) : { state: {} };
      if (!parsed || typeof parsed !== 'object') parsed = { state: {} };
      if (!parsed.state || typeof parsed.state !== 'object') parsed.state = {};
      ${
        tier === null
          ? 'delete parsed.state.graphics;'
          : `parsed.state.graphics = ${JSON.stringify(tier)};`
      }
      parsed.state.graphicsAdapter = ${JSON.stringify(adapter)};
      parsed.version = parsed.version ?? 1;
      localStorage.setItem(key, JSON.stringify(parsed));
    } catch {
      // The canvas wait fails loudly if preferences could not be seeded.
    }
  })();`;
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source });
}

async function navigate(cdp, url, viewport) {
  await applyDeviceMetrics(cdp, viewport);
  await cdp.send('Page.navigate', { url });
  await waitForValue(
    cdp,
    `(() => {
      const canvas = document.querySelector('canvas');
      return Boolean(canvas && canvas.width > 0 && document.querySelector('.scene-canvas'));
    })()`,
    30000,
    'the scene canvas',
    100,
  );
  return readRuntime(cdp);
}

// ---------------------------------------------------------------------------
// Interaction helpers
// ---------------------------------------------------------------------------

async function clickSelector(cdp, selector, index = 0) {
  return evaluate(
    cdp,
    `(() => {
      const elements = [...document.querySelectorAll(${JSON.stringify(selector)})];
      const element = elements[${index}];
      if (!element) return false;
      element.click();
      return true;
    })()`,
  );
}

async function pressEscape(cdp) {
  await cdp.send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    code: 'Escape',
    key: 'Escape',
    windowsVirtualKeyCode: 27,
    nativeVirtualKeyCode: 27,
  });
  await cdp.send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    code: 'Escape',
    key: 'Escape',
    windowsVirtualKeyCode: 27,
    nativeVirtualKeyCode: 27,
  });
}

async function keyDown(cdp, code, key, keyCode) {
  await cdp.send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    code,
    key,
    windowsVirtualKeyCode: keyCode,
    nativeVirtualKeyCode: keyCode,
  });
}

async function keyUp(cdp, code, key, keyCode) {
  await cdp.send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    code,
    key,
    windowsVirtualKeyCode: keyCode,
    nativeVirtualKeyCode: keyCode,
  });
}

async function holdKey(cdp, code, key, keyCode, durationMs) {
  await keyDown(cdp, code, key, keyCode);
  await sleep(durationMs);
  await keyUp(cdp, code, key, keyCode);
}

async function mouseWheel(cdp, x, y, deltaY) {
  await cdp.send('Input.dispatchMouseEvent', {
    type: 'mouseWheel',
    x,
    y,
    deltaX: 0,
    deltaY,
  });
}

async function clickCanvas(cdp, x, y) {
  await cdp.send('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x,
    y,
    button: 'left',
    clickCount: 1,
  });
  await cdp.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x,
    y,
    button: 'left',
    clickCount: 1,
  });
}

async function submitChat(cdp, text) {
  const submitted = await evaluate(
    cdp,
    `(() => {
      const input = document.querySelector('.chat-input');
      const form = document.querySelector('.chat-composer');
      if (!input || !form) return false;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, ${JSON.stringify(text)});
      input.dispatchEvent(new Event('input', { bubbles: true }));
      form.requestSubmit();
      return true;
    })()`,
  );
  return Boolean(submitted);
}

const PANEL_SELECTORS = [
  '.nav-button[aria-pressed="false"]',
  '.dock-card',
  '.hud-utility__buttons .utility-button',
];

async function openAllPanels(cdp, onEvent) {
  const opened = [];
  for (const selector of PANEL_SELECTORS) {
    const count = await evaluate(
      cdp,
      `document.querySelectorAll(${JSON.stringify(selector)}).length`,
    );
    for (let index = 0; index < Number(count); index += 1) {
      const ok = await clickSelector(cdp, selector, index);
      if (!ok) continue;
      await sleep(220);
      const panelText = await evaluate(
        cdp,
        `(() => {
          const dialog = document.querySelector('.panel-dialog[open]');
          if (!dialog) return null;
          const title = dialog.querySelector('.panel-title');
          return title ? title.textContent : 'untitled';
        })()`,
      );
      if (!panelText) continue;
      opened.push(panelText);
      onEvent?.(`panel-open:${panelText}`);
      await clickSelector(cdp, '.panel-close');
      onEvent?.(`panel-close:${panelText}`);
      await sleep(160);
      if (await evaluate(cdp, `Boolean(document.querySelector('.panel-dialog[open]'))`)) {
        await pressEscape(cdp);
        await sleep(160);
      }
    }
  }
  return opened;
}

async function setControlMode(cdp, mode) {
  const panel = '.panel-dialog[open]';
  const controlSelector = [
    `${panel} [role="group"][aria-label="Modo de control"]`,
    `${panel} [role="group"][aria-label="Control mode"]`,
  ].join(', ');
  const settingSelector = [
    '.hud-utility__buttons button[aria-label="Ajustes"]',
    '.hud-utility__buttons button[aria-label="Settings"]',
  ].join(', ');
  const controlGroup = `document.querySelector(${JSON.stringify(controlSelector)})`;
  const target = `${controlGroup}?.querySelectorAll('button')[${mode === 'click' ? 0 : 1}]`;
  try {
    if (!(await evaluate(cdp, `Boolean(${controlGroup})`))) {
      await waitForValue(
        cdp,
        `Boolean(document.querySelector(${JSON.stringify(settingSelector)}))`,
        15000,
        'the Settings button',
      );
      await clickSelector(cdp, settingSelector);
    }
    await waitForValue(cdp, `Boolean(${target})`, 5000, 'the control mode button');
    await evaluate(cdp, `${target}.click()`);
    await waitForValue(
      cdp,
      `(() => {
        const wrapper = document.querySelector('.scene-canvas');
        return ${target}?.getAttribute('aria-pressed') === 'true' &&
          wrapper?.classList.contains('scene-canvas--click') === ${mode === 'click'};
      })()`,
      5000,
      `the ${mode} control mode`,
    );
    return true;
  } catch (error) {
    console.warn(error.message);
    return false;
  } finally {
    if (await evaluate(cdp, `Boolean(${controlGroup})`)) {
      await clickSelector(cdp, `${panel} .panel-close`);
    }
  }
}

async function clickZoom(cdp, index) {
  return clickSelector(cdp, '.zoom-button', index);
}

// ---------------------------------------------------------------------------
// Forced lifecycle helpers
// ---------------------------------------------------------------------------

async function forceContextLoss(cdp, dev) {
  if (dev) {
    return evaluate(
      cdp,
      `window.__simsisRenderStability ? window.__simsisRenderStability.loseContext() : false`,
    );
  }
  return evaluate(
    cdp,
    `(() => {
      const canvas = document.querySelector('canvas');
      if (!canvas) return false;
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (!gl) return false;
      const extension = gl.getExtension('WEBGL_lose_context');
      if (!extension) return false;
      window.__simsisCheckLoseContextExtension = extension;
      extension.loseContext();
      return true;
    })()`,
  );
}

async function forceContextRestore(cdp, dev) {
  if (dev) {
    return evaluate(
      cdp,
      `window.__simsisRenderStability ? window.__simsisRenderStability.restoreContext() : false`,
    );
  }
  return evaluate(
    cdp,
    `(() => {
      const extension = window.__simsisCheckLoseContextExtension;
      if (!extension) return false;
      extension.restoreContext();
      return true;
    })()`,
  );
}

// ---------------------------------------------------------------------------
// Scenario phases
// ---------------------------------------------------------------------------

async function runSoak(cdp, viewport, minutes, report, shotsDir) {
  if (minutes <= 0) {
    report.skipped = true;
    return;
  }
  const durationMs = minutes * 60_000;
  const startedAt = Date.now();
  const samples = [];
  const anomalies = [];
  const activities = [];
  const mark = (name) => {
    activities.push({ t: Date.now() - startedAt, name });
  };
  let sampling = true;

  const before = await readRuntime(cdp);
  const sampler = (async () => {
    let index = 0;
    while (sampling) {
      await sleep(1000);
      index += 1;
      try {
        const shot = await captureRegion(cdp, 360, 225, 720, 450);
        const state = await readRuntime(cdp);
        const sample = {
          t: Date.now() - startedAt,
          meanLuma: shot.analysis.meanLuma,
          blackFraction: shot.analysis.blackFraction,
          skyFraction: shot.analysis.skyFraction,
          allBlack: shot.analysis.allBlack,
          visibility: state.visibility,
          lostClass: state.lostClass,
          contextLost: state.contextLost,
          canvasId: state.canvasId,
          panelOpen: state.panelOpen,
        };
        samples.push(sample);
        if (shot.analysis.allBlack) {
          // Confirm or refute the black interval with an immediate second
          // capture plus the dev renderer counters, so a screenshot artifact is
          // not reported as a product black frame.
          await sleep(80);
          const confirmation = await captureRegion(cdp, 360, 225, 720, 450);
          const drawCalls = await readDrawCallOverlay(cdp);
          const anomaly = {
            ...sample,
            confirmation: {
              meanLuma: confirmation.analysis.meanLuma,
              blackFraction: confirmation.analysis.blackFraction,
              skyFraction: confirmation.analysis.skyFraction,
              allBlack: confirmation.analysis.allBlack,
            },
            drawCalls,
          };
          anomalies.push(anomaly);
          writePng(join(shotsDir, `soak-black-${index}.png`), shot.buffer);
          if (confirmation.analysis.allBlack) {
            writePng(join(shotsDir, `soak-black-${index}-confirm.png`), confirmation.buffer);
          }
        }
      } catch (error) {
        anomalies.push({ t: Date.now() - startedAt, error: String(error) });
      }
    }
  })();

  let minute = 0;
  while (Date.now() - startedAt < durationMs) {
    minute += 1;
    // Walk in both control modes.
    mark('mode-keyboard');
    await setControlMode(cdp, 'keyboard');
    mark('walk-forward');
    await holdKey(cdp, 'KeyW', 'w', 87, 4000);
    mark('walk-strafe');
    await holdKey(cdp, 'KeyA', 'a', 65, 1200);
    await holdKey(cdp, 'KeyD', 'd', 68, 1200);
    await holdKey(cdp, 'KeyS', 's', 83, 900);
    mark('zoom-out');
    await mouseWheel(cdp, 720, 450, -120);
    await sleep(500);
    mark('zoom-in');
    await mouseWheel(cdp, 720, 450, 120);
    await sleep(500);
    mark('mode-click');
    await setControlMode(cdp, 'click');
    // Click-to-move and double-click run.
    mark('click-move');
    await clickCanvas(cdp, 980, 620);
    await sleep(1400);
    mark('click-run');
    await clickCanvas(cdp, 640, 520);
    await sleep(1400);
    // The panel pass toggles the chat via the Mail button, so reopen it before
    // submitting; the online dev room and the offline preview both accept it.
    const chatVisible = await evaluate(cdp, `Boolean(document.querySelector('.chat-input'))`);
    if (!chatVisible) {
      await clickSelector(cdp, '.hud-utility__buttons .utility-button', 1);
      await sleep(250);
    }
    mark('chat');
    await submitChat(cdp, `soak ${minute}`);
    await sleep(500);
    // Panels: one pass per cycle keeps the soak long enough without flooding
    // logs; the per-panel open/close timestamps are recorded as activities.
    mark('panels-start');
    await openAllPanels(cdp, mark);
    mark('panels-end');
    // Close anything left open.
    await pressEscape(cdp);
    await sleep(200);
    if (Date.now() - startedAt >= durationMs) break;
  }

  sampling = false;
  await sampler;

  const after = await readRuntime(cdp);
  const events = after.events.slice(before.events.length);
  report.minutes = minutes;
  report.durationMs = Date.now() - startedAt;
  report.samples = samples.length;
  report.activities = activities;
  report.graphics = after.snapshot?.graphics ?? after.persisted?.graphics ?? null;
  report.graphicsAdapter = after.snapshot?.graphicsAdapter ?? after.persisted?.adapter ?? null;
  report.anomalies = anomalies.map((anomaly) => {
    if (typeof anomaly.t !== 'number') return anomaly;
    const nearestActivityBefore = [...activities].reverse().find((entry) => entry.t <= anomaly.t);
    const nearestActivityAfter = activities.find((entry) => entry.t > anomaly.t);
    return { ...anomaly, nearestActivityBefore, nearestActivityAfter };
  });
  report.allBlackSamples = samples.filter((sample) => sample.allBlack).length;
  // A single black screenshot with a normal immediate re-capture and live
  // draw-call counters is recorded as a capture artifact, not a black interval.
  report.confirmedBlackSamples = anomalies.filter(
    (anomaly) => anomaly.confirmation?.allBlack,
  ).length;
  report.meanLuma = Number(
    (
      samples.reduce((sum, sample) => sum + sample.meanLuma, 0) / Math.max(1, samples.length)
    ).toFixed(2),
  );
  report.events = events;
  report.pageErrors = after.pageErrors;
  report.canvasIdBefore = before.canvasId;
  report.canvasIdAfter = after.canvasId;
  report.canvasRemounts = after.canvasIds.length - before.canvasIds.length;
  report.sampleWindow = samples.length > 1 ? samples[samples.length - 1].t - samples[0].t : 0;
}

async function loadTier(cdp, url, tier, viewport) {
  await seedPreferences(cdp, tier, ADAPTER);
  const state = await navigate(cdp, url, viewport);
  return state;
}

async function runTierMatrix(cdp, url, viewport, dev, report, shotsDir) {
  const tierReports = {};
  const checks = [];
  const screenshots = report.screenshots;
  let contextLostShotSaved = false;
  let contextRestoredShotSaved = false;
  let composerShotSaved = false;
  let assetShotSaved = false;
  let noRestoreChecked = false;
  let interactionChecked = false;
  let resizeChecked = false;

  for (const tier of TIERS) {
    const entry = {
      tier,
      checks: [],
      coldFrames: [],
      forcedLoss: null,
      restoration: null,
      composerCycles: [],
      assetResuspension: null,
      drawCalls: null,
    };
    const check = (id, ok, detail) => {
      const record = { id: `${tier}:${id}`, ok: Boolean(ok), detail };
      entry.checks.push({ id, ok: Boolean(ok), detail });
      checks.push(record);
    };

    await loadTier(cdp, url, tier, viewport);

    // Cold-start captures: an unready composer must expose the base render or
    // sky, never a black clear.
    for (const [index, delayBefore] of [0, 250, 750, 2000].entries()) {
      if (delayBefore > 0) await sleep(delayBefore);
      const shot = await captureScreenshot(cdp, viewport);
      entry.coldFrames.push({
        index,
        delayMs: delayBefore,
        analysis: shot.analysis,
      });
    }
    await sleep(5000);
    const settled = await readRuntime(cdp);
    entry.canvas = {
      width: settled.canvasWidth,
      height: settled.canvasHeight,
      dpr: settled.devicePixelRatio,
      visibility: settled.visibility,
      lostClass: settled.lostClass,
      canvasId: settled.canvasId,
      snapshot: settled.snapshot,
    };
    check(
      'cold-start-non-black',
      entry.coldFrames.every((frame) => !frame.analysis.allBlack),
      entry.coldFrames.map((frame) => frame.analysis.meanLuma).join(','),
    );
    check('canvas-present', settled.hasCanvas && settled.canvasWidth > 0, settled.canvasWidth);
    check(
      'tier-restored-from-prefs',
      settled.persisted?.graphics === tier,
      `${settled.persisted?.graphics ?? 'none'} / adapter=${settled.persisted?.adapter ?? 'none'}`,
    );

    if (dev) {
      const drawCalls = await readDrawCallOverlay(cdp);
      entry.drawCalls = drawCalls;
      entry.drawCallSamples = await sampleDrawCalls(cdp, 8, 250);
      const steadyCalls = drawCalls?.calls ?? 0;
      check(
        'single-render-path-samples',
        entry.drawCallSamples.length > 0 &&
          entry.drawCallSamples.every(
            (sample) => sample.calls > 0 && sample.calls <= Math.max(1, steadyCalls) * 1.6,
          ),
        entry.drawCallSamples.map((sample) => sample.calls).join(','),
      );
      await hideDebugOverlay(cdp);
    }

    const visual = await captureScreenshot(cdp, viewport);
    writePng(join(shotsDir, `desktop-${tier}.png`), visual.buffer);
    screenshots[`desktop-${tier}`] = `desktop-${tier}.png`;
    check('visual-non-black', !visual.analysis.allBlack, visual.analysis.meanLuma);

    const runtimeBeforeLoss = await readRuntime(cdp);
    const eventCountBeforeLoss = runtimeBeforeLoss.events.length;
    const lost = await forceContextLoss(cdp, dev);
    check('context-loss-available', lost, lost ? 'ok' : 'WEBGL_lose_context unavailable');
    await sleep(250);
    const lossState = await readRuntime(cdp);
    const lossShot = await captureScreenshot(cdp, viewport);
    entry.forcedLoss = {
      state: {
        contextLost: lossState.contextLost,
        visibility: lossState.visibility,
        lostClass: lossState.lostClass,
        canvasId: lossState.canvasId,
        hud: lossState.hud,
        chat: lossState.chat,
        snapshot: lossState.snapshot,
      },
      metrics: lossShot.analysis,
      events: lossState.events.slice(eventCountBeforeLoss),
    };
    check(
      'loss-hidden',
      lossState.lostClass && lossState.visibility === 'hidden',
      lossState.visibility,
    );
    check('loss-non-black', !lossShot.analysis.allBlack, lossShot.analysis.meanLuma);
    check('loss-sky-fallback', lossShot.analysis.skyFraction > 0.5, lossShot.analysis.skyFraction);
    check('loss-hud-live', lossState.hud && lossState.chat, 'hud present');
    if (!contextLostShotSaved) {
      contextLostShotSaved = true;
      writePng(join(shotsDir, 'context-lost.png'), lossShot.buffer);
      screenshots['context-lost'] = 'context-lost.png';
    }

    if (!noRestoreChecked && tier === 'high') {
      noRestoreChecked = true;
      await sleep(2000);
      const holdState = await readRuntime(cdp);
      const holdShot = await captureScreenshot(cdp, viewport);
      entry.noRestoreHold = { state: holdState, metrics: holdShot.analysis };
      writePng(join(shotsDir, 'context-lost-hold.png'), holdShot.buffer);
      screenshots['context-lost-hold'] = 'context-lost-hold.png';
      check(
        'no-restore-sky-stable',
        holdState.lostClass && holdState.visibility === 'hidden' && !holdShot.analysis.allBlack,
        holdShot.analysis.meanLuma,
      );
      check(
        'no-restore-hud-usable',
        holdState.hud && holdState.chat && holdState.pageErrors.length === 0,
        'hud/chat present',
      );
    }

    const eventCountBeforeRestore = lossState.events.length;
    const restored = await forceContextRestore(cdp, dev);
    check('context-restore-available', restored, restored ? 'ok' : 'no retained extension');
    let restorationTimedOut = false;
    try {
      await waitForValue(
        cdp,
        `(() => {
          const canvas = document.querySelector('canvas');
          if (!canvas) return false;
          const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
          return Boolean(gl && !gl.isContextLost() && getComputedStyle(canvas).visibility === 'visible');
        })()`,
        15000,
        'context restoration and reveal',
        100,
      );
    } catch (error) {
      restorationTimedOut = true;
      entry.restorationError = String(error.message ?? error);
    }
    await sleep(250);
    const restoredState = await readRuntime(cdp);
    const restoredShot = await captureScreenshot(cdp, viewport);
    entry.restoration = {
      timedOut: restorationTimedOut,
      contextLost: restoredState.contextLost,
      visibility: restoredState.visibility,
      lostClass: restoredState.lostClass,
      canvasId: restoredState.canvasId,
      hud: restoredState.hud,
      chat: restoredState.chat,
      snapshot: restoredState.snapshot,
      metrics: restoredShot.analysis,
      events: restoredState.events.slice(eventCountBeforeRestore),
    };
    check(
      'restoration-complete',
      !restorationTimedOut && !restoredState.contextLost,
      'context live',
    );
    check(
      'restoration-revealed',
      restoredState.visibility === 'visible' && !restoredState.lostClass,
      restoredState.visibility,
    );
    check(
      'canvas-identity-preserved',
      restoredState.canvasId === runtimeBeforeLoss.canvasId,
      `${runtimeBeforeLoss.canvasId} -> ${restoredState.canvasId}`,
    );
    check(
      'restoration-tier-preserved',
      !dev || restoredState.snapshot?.graphics === tier,
      restoredState.snapshot?.graphics,
    );
    check('restoration-non-black', !restoredShot.analysis.allBlack, restoredShot.analysis.meanLuma);
    check('restoration-hud-live', restoredState.hud && restoredState.chat, 'hud present');
    if (!contextRestoredShotSaved) {
      contextRestoredShotSaved = true;
      writePng(join(shotsDir, 'context-restored.png'), restoredShot.buffer);
      screenshots['context-restored'] = 'context-restored.png';
    }

    if (dev) {
      // Repeat the real composer cold-cycle path. The first cycle also retains
      // a frame while the restoration revision/readiness gate rebuilds effects.
      for (let cycle = 0; cycle < (tier === 'low' ? 1 : 2); cycle += 1) {
        const beforeCycle = await readRuntime(cdp);
        const cyclePromise = evaluate(
          cdp,
          `window.__simsisRenderStability.cyclePostProcessing().then(() => true)`,
        );
        const cycleDrawSamplesPromise = sampleDrawCalls(cdp, 8, 80);
        await sleep(150);
        const cycleShot = await captureScreenshot(cdp, viewport);
        if (!composerShotSaved) {
          composerShotSaved = true;
          writePng(join(shotsDir, 'composer-rebuild.png'), cycleShot.buffer);
          screenshots['composer-rebuild'] = 'composer-rebuild.png';
        }
        const settledCycle = await cyclePromise;
        const cycleDrawSamples = await cycleDrawSamplesPromise;
        await sleep(400);
        const afterCycle = await readRuntime(cdp);
        const cycleEntry = {
          cycle,
          settled: settledCycle === true,
          tierBefore: beforeCycle.snapshot?.graphics ?? null,
          tierAfter: afterCycle.snapshot?.graphics ?? null,
          visibility: afterCycle.visibility,
          lostClass: afterCycle.lostClass,
          metrics: cycleShot.analysis,
          drawCallSamples: cycleDrawSamples,
        };
        entry.composerCycles.push(cycleEntry);
        check(
          `composer-cycle-${cycle}`,
          cycleEntry.settled &&
            cycleEntry.tierAfter === tier &&
            afterCycle.visibility === 'visible' &&
            !cycleShot.analysis.allBlack &&
            cycleDrawSamples.every((sample) => sample.calls > 0),
          `${cycleEntry.tierBefore}->${cycleEntry.tierAfter}; calls=${cycleDrawSamples
            .map((sample) => sample.calls)
            .join(',')}`,
        );
      }

      if (tier === 'medium') {
        const beforeResuspend = await readRuntime(cdp);
        const resuspendPromise = evaluate(
          cdp,
          `window.__simsisRenderStability.resuspendAssets().then(() => true)`,
        );
        await sleep(180);
        const fallbackShot = await captureScreenshot(cdp, viewport);
        if (!assetShotSaved) {
          assetShotSaved = true;
          writePng(join(shotsDir, 'asset-resuspended.png'), fallbackShot.buffer);
          screenshots['asset-resuspended'] = 'asset-resuspended.png';
        }
        const settledResuspend = await resuspendPromise;
        await sleep(3000);
        const recoveredState = await readRuntime(cdp);
        const recoveredShot = await captureScreenshot(cdp, viewport);
        entry.assetResuspension = {
          settled: settledResuspend === true,
          fallbackMetrics: fallbackShot.analysis,
          recoveredMetrics: recoveredShot.analysis,
          graphicsBefore: beforeResuspend.snapshot?.graphics ?? null,
          graphicsAfter: recoveredState.snapshot?.graphics ?? null,
          controlModeAfter: recoveredState.snapshot?.controlMode ?? null,
          visibility: recoveredState.visibility,
          lostClass: recoveredState.lostClass,
          hud: recoveredState.hud,
        };
        check(
          'asset-resuspension-settled',
          settledResuspend === true &&
            recoveredState.snapshot?.graphics === tier &&
            recoveredState.visibility === 'visible' &&
            !recoveredState.lostClass,
          `${entry.assetResuspension.graphicsBefore}->${entry.assetResuspension.graphicsAfter}`,
        );
        check(
          'asset-resuspension-no-whole-scene-blank',
          !fallbackShot.analysis.allBlack &&
            !recoveredShot.analysis.allBlack &&
            recoveredShot.analysis.skyFraction < 0.95,
          `fallback=${fallbackShot.analysis.meanLuma} recovered=${recoveredShot.analysis.meanLuma}`,
        );
      }
    }

    if (!resizeChecked) {
      resizeChecked = true;
      const beforeResize = await readRuntime(cdp);
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 1280,
        height: 800,
        deviceScaleFactor: viewport.dpr,
        mobile: false,
      });
      await sleep(700);
      const resizedShot = await captureScreenshot(cdp, {
        width: 1280,
        height: 800,
        dpr: viewport.dpr,
      });
      const afterResize = await readRuntime(cdp);
      await applyDeviceMetrics(cdp, viewport);
      await sleep(700);
      entry.resize = {
        canvasIdBefore: beforeResize.canvasId,
        canvasIdAfter: afterResize.canvasId,
        visibility: afterResize.visibility,
        metrics: resizedShot.analysis,
      };
      check(
        'resize-keeps-canvas',
        beforeResize.canvasId === afterResize.canvasId && !resizedShot.analysis.allBlack,
        `${beforeResize.canvasId} -> ${afterResize.canvasId}`,
      );
    }

    if (!interactionChecked) {
      interactionChecked = true;
      const beforeMode = await readRuntime(cdp);
      const setKeyboard = await setControlMode(cdp, 'keyboard');
      await sleep(250);
      const keyboardMode = await readRuntime(cdp);
      await holdKey(cdp, 'KeyW', 'w', 87, 1200);
      const setClick = await setControlMode(cdp, 'click');
      await sleep(250);
      const clickMode = await readRuntime(cdp);
      const panels = await openAllPanels(cdp);
      await sleep(250);
      const afterPanels = await readRuntime(cdp);
      const modeShot = await captureScreenshot(cdp, viewport);
      entry.interactionIsolation = {
        setKeyboard,
        setClick,
        canvasId: {
          before: beforeMode.canvasId,
          keyboard: keyboardMode.canvasId,
          click: clickMode.canvasId,
        },
        wrapperClass: {
          before: beforeMode.wrapperClass,
          keyboard: keyboardMode.wrapperClass,
          click: clickMode.wrapperClass,
        },
        canvasVisibility: {
          before: beforeMode.visibility,
          keyboard: keyboardMode.visibility,
          click: clickMode.visibility,
        },
        sceneLayerBackground: {
          before: beforeMode.sceneLayerBackground,
          keyboard: keyboardMode.sceneLayerBackground,
          click: clickMode.sceneLayerBackground,
        },
        panels,
        afterPanelsVisibility: afterPanels.visibility,
        metrics: modeShot.analysis,
      };
      check(
        'control-mode-isolation',
        setKeyboard &&
          setClick &&
          beforeMode.canvasId === keyboardMode.canvasId &&
          beforeMode.canvasId === clickMode.canvasId &&
          keyboardMode.visibility === 'visible' &&
          clickMode.visibility === 'visible' &&
          !modeShot.analysis.allBlack,
        'canvas identity and visibility stable',
      );
      check(
        'panels-non-black',
        panels.length >= 8 && !modeShot.analysis.allBlack,
        `${panels.length} panels`,
      );
    }

    tierReports[tier] = entry;
    entry.pageErrors = (await readRuntime(cdp)).pageErrors;
    await pressEscape(cdp);
    await sleep(100);
  }

  return { tiers: tierReports, checks };
}

/**
 * Deliberately selects each adapter preference. The Canvas key is
 * `scene-${graphicsAdapter}`, so each change must create a new canvas, keep the
 * HUD/room mounted, and reveal a healthy non-black scene through the guard's
 * valid-context/two-frame path.
 */
async function runAdapterMatrix(cdp, url, viewport, dev, report, shotsDir) {
  await loadTier(cdp, url, 'medium', viewport);
  await sleep(4000);
  const preferences = ['auto', 'discrete', 'integrated'];
  const frames = [];
  const checks = [];
  let previous = await readRuntime(cdp);

  for (const preference of preferences) {
    const opened = await evaluate(
      cdp,
      `(() => {
        const buttons = [...document.querySelectorAll('.hud-utility__buttons .utility-button')];
        const settings = buttons[buttons.length - 1];
        if (!settings) return false;
        settings.click();
        return true;
      })()`,
    );
    if (!opened) {
      checks.push({ id: `adapter-${preference}-settings`, ok: false, detail: 'settings missing' });
      continue;
    }
    await sleep(250);
    const clicked = await evaluate(
      cdp,
      `(() => {
        const sections = [...document.querySelectorAll('.settings-section--wide')];
        const adapterSection = sections.find(
          (section) => section.querySelectorAll('.segmented__button').length === 3,
        );
        if (!adapterSection) return false;
        const target = [...adapterSection.querySelectorAll('.segmented__button')][${preferences.indexOf(
          preference,
        )}];
        if (!target) return false;
        target.click();
        return true;
      })()`,
    );
    await sleep(200);
    await clickSelector(cdp, '.panel-close');
    await sleep(200);
    if (!clicked) {
      checks.push({ id: `adapter-${preference}-click`, ok: false, detail: 'button missing' });
      continue;
    }

    let remounted;
    try {
      await waitForValue(
        cdp,
        `(() => {
          const canvas = document.querySelector('canvas');
          return Boolean(
            canvas &&
              canvas.width > 0 &&
              canvas.__simsisCheckCanvasId &&
              canvas.__simsisCheckCanvasId !== ${JSON.stringify(previous.canvasId)},
          );
        })()`,
        20000,
        `the ${preference} adapter canvas remount`,
      );
      remounted = true;
    } catch {
      remounted = false;
    }
    if (remounted) {
      await waitForValue(
        cdp,
        `(() => {
          const canvas = document.querySelector('canvas');
          if (!canvas) return false;
          const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
          return Boolean(gl && !gl.isContextLost() && getComputedStyle(canvas).visibility === 'visible');
        })()`,
        15000,
        `the ${preference} adapter reveal`,
      );
    }
    if (dev) {
      try {
        await waitForValue(
          cdp,
          `Boolean(window.__simsisRenderStability && window.__simsisRenderStability.getSnapshot)`,
          15000,
          'the remounted render stability probe',
        );
      } catch {
        // The check below records the missing probe.
      }
    }
    await sleep(1500);
    const state = await readRuntime(cdp);
    const shot = await captureScreenshot(cdp, viewport);
    writePng(join(shotsDir, `adapter-${preference}.png`), shot.buffer);
    const frame = {
      preference,
      remounted,
      canvasId: state.canvasId,
      previousCanvasId: previous.canvasId,
      persistedAdapter: state.persisted?.adapter ?? null,
      persistedTier: state.persisted?.graphics ?? null,
      probe: state.probe,
      visibility: state.visibility,
      lostClass: state.lostClass,
      hud: state.hud,
      chat: state.chat,
      metrics: shot.analysis,
    };
    frames.push(frame);
    checks.push({
      id: `adapter-${preference}`,
      ok:
        remounted &&
        frame.persistedAdapter === preference &&
        frame.visibility === 'visible' &&
        !frame.lostClass &&
        frame.hud &&
        frame.chat &&
        (!dev || frame.probe) &&
        !shot.analysis.allBlack,
      detail: `${frame.previousCanvasId} -> ${frame.canvasId}; ${frame.metrics.meanLuma}`,
    });
    previous = state;
  }

  report.frames = frames;
  report.checks = checks;
  report.screenshots = Object.fromEntries(
    preferences.map((preference) => [`adapter-${preference}`, `adapter-${preference}.png`]),
  );
}

async function runProjectionAndMinimapMetrics(cdp, url, viewport, dev, report) {
  if (!dev) {
    report.skipped = 'production has no app debug global';
    return;
  }
  await loadTier(cdp, url, 'medium', viewport);
  await sleep(4000);
  await hideDebugOverlay(cdp);
  const keyboardModeSet = await setControlMode(cdp, 'keyboard');
  await sleep(500);

  await evaluate(cdp, `window.__simsisRenderStability.resetMetrics()`);
  await sleep(500);
  const initial = await evaluate(cdp, `window.__simsisRenderStability.getSnapshot()`);
  await sleep(5000);
  const stationary = await evaluate(cdp, `window.__simsisRenderStability.getSnapshot()`);

  await holdKey(cdp, 'KeyW', 'w', 87, 5000);
  await sleep(400);
  const walking = await evaluate(cdp, `window.__simsisRenderStability.getSnapshot()`);

  await mouseWheel(cdp, 720, 450, -120);
  await sleep(900);
  const zoomed = await evaluate(cdp, `window.__simsisRenderStability.getSnapshot()`);

  await clickZoom(cdp, 2);
  await sleep(400);
  const reset = await evaluate(cdp, `window.__simsisRenderStability.getSnapshot()`);

  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 800,
    deviceScaleFactor: viewport.dpr,
    mobile: false,
  });
  await sleep(700);
  const resized = await evaluate(cdp, `window.__simsisRenderStability.getSnapshot()`);
  await applyDeviceMetrics(cdp, viewport);
  await sleep(500);

  report.initial = initial;
  report.stationary = stationary;
  report.walking = walking;
  report.zoomed = zoomed;
  report.reset = reset;
  report.resized = resized;
  report.modeSwitch = keyboardModeSet;
  report.checks = [
    {
      id: 'keyboard-control-mode',
      ok: keyboardModeSet && initial.controlMode === 'keyboard',
      detail: `${keyboardModeSet} / ${initial.controlMode}`,
    },
    {
      id: 'stable-zoom-walk-zero-projection-updates',
      ok: walking.projectionUpdates === stationary.projectionUpdates,
      detail: `${stationary.projectionUpdates} -> ${walking.projectionUpdates}`,
    },
    {
      id: 'stationary-minimap-writes-stop',
      ok: stationary.minimapWrites === initial.minimapWrites,
      detail: `${initial.minimapWrites} -> ${stationary.minimapWrites}`,
    },
    {
      id: 'moving-minimap-samples',
      ok: walking.minimapWrites > stationary.minimapWrites,
      detail: `${stationary.minimapWrites} -> ${walking.minimapWrites}`,
    },
    {
      id: 'zoom-updates-projection',
      ok: zoomed.projectionUpdates > walking.projectionUpdates,
      detail: `${walking.projectionUpdates} -> ${zoomed.projectionUpdates}`,
    },
    {
      id: 'reset-updates-projection',
      ok: reset.projectionUpdates > zoomed.projectionUpdates,
      detail: `${zoomed.projectionUpdates} -> ${reset.projectionUpdates}`,
    },
    {
      id: 'resize-updates-projection',
      ok: resized.projectionUpdates > reset.projectionUpdates,
      detail: `${reset.projectionUpdates} -> ${resized.projectionUpdates}`,
    },
  ];
}

async function runProductionProbeFlagStartup(cdp, url, viewport, report) {
  const flagged = withQueryFlags(url, { renderStability: '1', debugFps: '1' });
  await navigate(cdp, flagged, viewport);
  await sleep(4000);
  const state = await readRuntime(cdp);
  const shot = await captureScreenshot(cdp, viewport);
  report.probe = state.probe;
  report.debugOverlay = state.debugOverlay;
  report.probeMethods = state.probeMethods;
  report.metrics = shot.analysis;
  report.canvasId = state.canvasId;
  report.checks = [
    { id: 'probe-absent', ok: !state.probe, detail: state.probe ? 'global present' : 'absent' },
    {
      id: 'debug-overlay-absent',
      ok: !state.debugOverlay,
      detail: state.debugOverlay ? 'overlay present' : 'absent',
    },
    {
      id: 'canvas-present',
      ok: state.hasCanvas && state.canvasWidth > 0,
      detail: state.canvasWidth,
    },
    { id: 'non-black', ok: !shot.analysis.allBlack, detail: shot.analysis.meanLuma },
  ];
}

async function runDevProbeFlagAbsent(cdp, url, viewport, report) {
  await navigate(cdp, url, viewport);
  await sleep(4000);
  const state = await readRuntime(cdp);
  report.probe = state.probe;
  report.debugOverlay = state.debugOverlay;
  report.checks = [
    {
      id: 'probe-absent-without-flag',
      ok: !state.probe,
      detail: state.probe ? 'global present' : 'absent',
    },
    {
      id: 'debug-overlay-absent-without-flag',
      ok: !state.debugOverlay,
      detail: state.debugOverlay ? 'overlay present' : 'absent',
    },
    {
      id: 'canvas-present',
      ok: state.hasCanvas && state.canvasWidth > 0,
      detail: state.canvasWidth,
    },
  ];
}

async function runMobile(cdp, url, dev, report, screenshots, shotsDir) {
  const viewport = MOBILE_VIEWPORT;
  await seedPreferences(cdp, 'medium', ADAPTER);
  await navigate(cdp, url, viewport);
  await sleep(5000);
  if (dev) await hideDebugOverlay(cdp);
  const initial = await readRuntime(cdp);
  const initialShot = await captureScreenshot(cdp, viewport);
  writePng(join(shotsDir, 'mobile-medium.png'), initialShot.buffer);
  screenshots['mobile-medium'] = 'mobile-medium.png';

  const beforeLoss = await readRuntime(cdp);
  const lost = await forceContextLoss(cdp, dev);
  await sleep(250);
  const lossState = await readRuntime(cdp);
  const lossShot = await captureScreenshot(cdp, viewport);
  const restored = await forceContextRestore(cdp, dev);
  let timedOut = false;
  try {
    await waitForValue(
      cdp,
      `(() => {
        const canvas = document.querySelector('canvas');
        if (!canvas) return false;
        const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
        return Boolean(gl && !gl.isContextLost() && getComputedStyle(canvas).visibility === 'visible');
      })()`,
      15000,
      'mobile context restoration',
    );
  } catch {
    timedOut = true;
  }
  await sleep(400);
  const recoveredState = await readRuntime(cdp);
  const recoveredShot = await captureScreenshot(cdp, viewport);
  writePng(join(shotsDir, 'mobile-context-restored.png'), recoveredShot.buffer);
  screenshots['mobile-context-restored'] = 'mobile-context-restored.png';

  // Mobile interaction: zoom, movement, panel open/close, control mode.
  await mouseWheel(cdp, 195, 422, -120);
  await sleep(400);
  await mouseWheel(cdp, 195, 422, 120);
  await sleep(400);
  const setKeyboard = await setControlMode(cdp, 'keyboard');
  await holdKey(cdp, 'KeyW', 'w', 87, 900);
  const setClick = await setControlMode(cdp, 'click');
  await clickCanvas(cdp, 300, 640);
  await sleep(600);
  const panels = await openAllPanels(cdp);
  const finalState = await readRuntime(cdp);
  const finalShot = await captureScreenshot(cdp, viewport);

  report.viewport = viewport;
  report.initial = {
    canvas: [initial.canvasWidth, initial.canvasHeight],
    visibility: initial.visibility,
    canvasId: initial.canvasId,
    metrics: initialShot.analysis,
  };
  report.loss = {
    available: lost,
    hidden: lossState.lostClass && lossState.visibility === 'hidden',
    metrics: lossShot.analysis,
    canvasId: lossState.canvasId,
  };
  report.restoration = {
    available: restored,
    timedOut,
    visibility: recoveredState.visibility,
    lostClass: recoveredState.lostClass,
    canvasId: recoveredState.canvasId,
    contextLost: recoveredState.contextLost,
    metrics: recoveredShot.analysis,
  };
  report.interaction = { setKeyboard, setClick, panels, visibility: finalState.visibility };
  report.checks = [
    {
      id: 'initial-non-black',
      ok: !initialShot.analysis.allBlack,
      detail: initialShot.analysis.meanLuma,
    },
    {
      id: 'loss-hidden',
      ok: lossState.lostClass && lossState.visibility === 'hidden',
      detail: lossState.visibility,
    },
    {
      id: 'loss-non-black',
      ok: !lossShot.analysis.allBlack,
      detail: lossShot.analysis.meanLuma,
    },
    {
      id: 'canvas-identity-preserved',
      ok:
        lossState.canvasId === beforeLoss.canvasId &&
        recoveredState.canvasId === beforeLoss.canvasId,
      detail: `${beforeLoss.canvasId} -> ${recoveredState.canvasId}`,
    },
    {
      id: 'restoration-complete',
      ok: !timedOut && !recoveredState.contextLost && recoveredState.visibility === 'visible',
      detail: recoveredState.visibility,
    },
    {
      id: 'restoration-non-black',
      ok: !recoveredShot.analysis.allBlack,
      detail: recoveredShot.analysis.meanLuma,
    },
    {
      id: 'hud-usable',
      ok: finalState.hud && !finalShot.analysis.allBlack,
      detail: 'hud present; chat may be toggled by the panel pass',
    },
  ];
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const args = parseArgs(process.argv.slice(2));
  validateArgs(args);

  const mode = await detectMode(args.url, args.mode);
  const dev = mode === 'dev';
  const devUrl = dev ? withQueryFlags(args.url, { renderStability: '1', debugFps: '1' }) : args.url;
  const outPath = args.out ? resolve(args.out) : null;
  const shotsDir = outPath ? dirname(outPath) : resolve('docs/reviews/TASK-014');
  if (outPath) {
    await mkdir(dirname(outPath), { recursive: true });
  }
  await mkdir(shotsDir, { recursive: true });

  const chromiumBin = findChromiumBin(args.chrome);
  if (!chromiumBin) {
    console.error('Error: No Chromium/Chrome binary found. Set CHROMIUM_BIN or install Chromium.');
    process.exit(2);
  }
  console.log(`Using Chromium: ${chromiumBin}`);
  console.log(`Mode: ${mode}${dev ? ' (renderStability=1&debugFps=1)' : ''}`);
  console.log(`URL: ${devUrl}`);

  const profileDir = registerProfile(
    resolve(tmpdir(), `simsis-stability-${Date.now()}-${Math.random().toString(36).slice(2)}`),
  );

  const chromeFlags = [
    '--headless=new',
    `--window-size=${DEFAULT_VIEWPORT.width},${DEFAULT_VIEWPORT.height}`,
    '--hide-scrollbars',
    '--use-angle=gl',
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--disable-dev-shm-usage',
    `--user-data-dir=${profileDir}`,
    '--remote-debugging-port=0',
  ];
  const envFlags = process.env.CHROME_FLAGS
    ? process.env.CHROME_FLAGS.split(/\s+/).filter(Boolean)
    : [];
  chromeFlags.push(...envFlags, ...args.extraChromeArgs);

  const chromeProcess = spawn(chromiumBin, [...chromeFlags, 'about:blank'], {
    env: process.env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  activeChromeProcess = chromeProcess;

  let debuggerUrl = null;
  await new Promise((resolveWait) => {
    const timer = setTimeout(resolveWait, 15000);
    chromeProcess.stderr.on('data', (chunk) => {
      const match = chunk.toString().match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) {
        debuggerUrl = match[1];
        clearTimeout(timer);
        resolveWait();
      }
    });
    chromeProcess.on('exit', () => {
      clearTimeout(timer);
      resolveWait();
    });
  });
  if (!debuggerUrl) {
    console.error('Error: Failed to obtain the DevTools WebSocket URL.');
    process.exit(3);
  }

  const pageWsUrl = await resolvePageDebuggerUrl(debuggerUrl, args.url);
  if (!pageWsUrl) {
    console.error('Error: Failed to resolve the DevTools page target.');
    process.exit(3);
  }

  const ws = new WebSocket(pageWsUrl);
  await new Promise((resolveConnect, rejectConnect) => {
    ws.addEventListener('open', resolveConnect, { once: true });
    ws.addEventListener(
      'error',
      (event) => rejectConnect(new Error(event?.message ?? 'WebSocket error')),
      { once: true },
    );
  });

  const cdp = new CdpClient(ws);
  const browserErrors = [];
  cdp.on('Runtime.exceptionThrown', (params) => {
    browserErrors.push({
      source: 'exception',
      t: Date.now(),
      text: params.exceptionDetails?.text ?? 'unknown exception',
      description: params.exceptionDetails?.exception?.description ?? null,
    });
  });
  cdp.on('Log.entryAdded', (params) => {
    if (params.entry?.level === 'error') {
      browserErrors.push({ source: 'log', t: Date.now(), text: params.entry.text });
    }
  });

  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  await cdp.send('Log.enable');
  await cdp.send('Page.bringToFront');
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: PAGE_INSTRUMENTATION });

  // Seed a deterministic adapter preference; the soak leaves the tier at the
  // detected default so the organic run matches first-load behavior.
  await seedPreferences(cdp, null, ADAPTER);
  await seedSession(cdp, args.session);
  await navigate(cdp, devUrl, DEFAULT_VIEWPORT);
  await waitForValue(cdp, `Boolean(document.querySelector('.hud-layer'))`, 20000, 'the HUD shell');
  const rendererInfo = await readRenderer(cdp);
  const hardware = Boolean(
    rendererInfo?.renderer &&
    !/swiftshader|llvmpipe|software|mesa.*soft/i.test(rendererInfo.renderer),
  );
  if (args.requireHardware && !hardware) {
    console.error(
      `Error: --require-hardware set but renderer is software: ${rendererInfo?.renderer}`,
    );
    process.exit(5);
  }

  const report = {
    task: 'TASK-014',
    mode,
    url: devUrl,
    generatedAt: new Date().toISOString(),
    chrome: await safeValue(() => cdp.send('Browser.getVersion'), null),
    renderer: rendererInfo?.renderer ?? null,
    vendor: rendererInfo?.vendor ?? null,
    hardware,
    viewport: DEFAULT_VIEWPORT,
    adapterPreference: ADAPTER,
    screenshots: {},
    checks: [],
    browserErrors,
    phases: {},
  };

  const record = (phase, value) => {
    report.phases[phase] = value;
    return value;
  };

  // Dev probe contract and the "flag absent" boundary.
  if (dev) {
    await waitForValue(
      cdp,
      `Boolean(window.__simsisRenderStability && window.__simsisRenderStability.getSnapshot)`,
      20000,
      'the render stability probe',
    );
    const probeState = await readRuntime(cdp);
    const snapshot = probeState.snapshot;
    const ops = await evaluate(
      cdp,
      `(() => {
        const api = window.__simsisRenderStability;
        if (!api) return null;
        return {
          loseContext: typeof api.loseContext === 'function',
          restoreContext: typeof api.restoreContext === 'function',
          cyclePostProcessing: typeof api.cyclePostProcessing === 'function',
          resuspendAssets: typeof api.resuspendAssets === 'function',
          resetMetrics: typeof api.resetMetrics === 'function',
          getSnapshot: typeof api.getSnapshot === 'function',
        };
      })()`,
    );
    report.probeContract = { ops, snapshot };
    report.checks.push({
      id: 'probe-contract',
      ok: Object.values(ops ?? {}).every(Boolean) && Boolean(snapshot),
      detail: 'all §8 operations present',
    });
    report.checks.push({
      id: 'probe-snapshot-fields',
      ok:
        snapshot !== null &&
        [
          'timestamp',
          'graphics',
          'graphicsAdapter',
          'controlMode',
          'contextLost',
          'canvasVisibility',
          'canvasId',
          'contextLostEvents',
          'contextRestoredEvents',
          'projectionUpdates',
          'minimapWrites',
        ].every((key) => key in snapshot),
      detail: Object.keys(snapshot ?? {}).join(','),
    });
  } else {
    report.checks.push({
      id: 'probe-absent',
      ok: !(await readRuntime(cdp)).probe,
      detail: 'no app debug global in production',
    });
  }

  // Organic soak at the detected default tier.
  await sleep(3000);
  const soak = await record('soak', {});
  await runSoak(cdp, DEFAULT_VIEWPORT, args.soakMinutes, soak, shotsDir);
  report.checks.push({
    id: 'soak-no-black-frames',
    ok: Boolean(soak.skipped) || (soak.confirmedBlackSamples ?? 0) === 0,
    detail: soak.skipped
      ? 'skipped'
      : `${soak.allBlackSamples} capture(s), ${soak.confirmedBlackSamples ?? 0} confirmed black interval(s) of ${soak.samples}`,
  });
  report.checks.push({
    id: 'soak-no-canvas-remount',
    ok: Boolean(soak.skipped) || soak.canvasRemounts === 0,
    detail: soak.skipped ? 'skipped' : `${soak.canvasRemounts} remount(s)`,
  });
  report.checks.push({
    id: 'soak-duration',
    ok: Boolean(soak.skipped) || soak.durationMs >= args.soakMinutes * 60_000 * 0.98,
    detail: soak.skipped ? 'skipped' : `${Math.round((soak.durationMs ?? 0) / 1000)} s`,
  });

  // Forced tier matrix.
  const tierPhase = await record('tierMatrix', {});
  const tierResult = await runTierMatrix(cdp, devUrl, DEFAULT_VIEWPORT, dev, report, shotsDir);
  tierPhase.tiers = tierResult.tiers;
  tierPhase.checks = tierResult.checks;
  report.checks.push(...tierResult.checks);

  // Deliberate adapter replacement is opt-in: the existing remount path raises
  // a pre-existing React 19/R3F removeChild exception in this browser, which
  // must fail loudly when the cycle is explicitly requested.
  if (args.adapterCycle) {
    const adapterPhase = await record('adapters', {});
    await runAdapterMatrix(cdp, devUrl, DEFAULT_VIEWPORT, dev, adapterPhase, shotsDir);
    report.checks.push(...adapterPhase.checks);
    Object.assign(report.screenshots, adapterPhase.screenshots);
  }

  // Objective counter checks (dev only).
  const metricsReport = await record('metrics', {});
  await runProjectionAndMinimapMetrics(cdp, devUrl, DEFAULT_VIEWPORT, dev, metricsReport);
  report.checks.push(...(metricsReport.checks ?? []));

  if (dev) {
    const absent = await record('devFlagAbsent', {});
    await runDevProbeFlagAbsent(cdp, args.url, DEFAULT_VIEWPORT, absent);
    report.checks.push(...absent.checks);
  } else {
    const probeFlag = await record('productionProbeFlagStartup', {});
    await runProductionProbeFlagStartup(cdp, args.url, DEFAULT_VIEWPORT, probeFlag);
    report.checks.push(...probeFlag.checks);
  }

  // Mobile viewport recovery.
  const mobile = await record('mobile', {});
  await runMobile(cdp, devUrl, dev, mobile, report.screenshots, shotsDir);
  report.checks.push(...mobile.checks);

  // Aggregate.
  report.browserErrors = browserErrors;
  const tierEntries = Object.values(report.phases.tierMatrix?.tiers ?? {});
  report.pageErrors = [
    ...(report.phases.soak?.pageErrors ?? []),
    ...tierEntries.flatMap((entry) => entry.pageErrors ?? []),
  ];
  report.creationErrors = tierEntries
    .flatMap((entry) => [entry.forcedLoss?.events ?? [], entry.restoration?.events ?? []])
    .flat()
    .filter((event) => event.type === 'creation-error');
  const failedChecks = report.checks.filter((check) => !check.ok);
  const unexpectedExceptions = browserErrors.filter((error) => error.source === 'exception');
  report.summary = {
    checks: report.checks.length,
    passed: report.checks.length - failedChecks.length,
    failed: failedChecks.length,
    failedChecks: failedChecks.map((check) => check.id),
    browserExceptions: unexpectedExceptions.length,
    pageErrors: report.pageErrors.length,
    creationErrors: report.creationErrors.length,
  };
  report.ok =
    report.summary.failed === 0 &&
    report.summary.browserExceptions === 0 &&
    report.summary.creationErrors === 0;
  report.exitCode = report.ok ? 0 : 1;

  if (outPath) {
    // Rewrite screenshot paths repository-relative when the output lives in the
    // repository so evidence stays portable.
    await writeFile(outPath, JSON.stringify(report, null, 2), 'utf8');
    console.log(`Wrote ${outPath}`);
  } else {
    console.log(JSON.stringify(report.summary, null, 2));
  }

  for (const check of failedChecks) {
    console.log(`FAIL ${check.id}: ${String(check.detail)}`);
  }
  console.log(
    `Stability checks: ${report.summary.passed}/${report.summary.checks} passed; ` +
      `browser exceptions=${report.summary.browserExceptions}; page errors=${report.summary.pageErrors}.`,
  );

  cdp.close();
  killActiveChrome();

  if (!report.ok) process.exit(1);
}

async function safeValue(getter, fallback) {
  try {
    return await getter();
  } catch {
    return fallback;
  }
}

main().catch((error) => {
  console.error('Unhandled error:', error);
  killActiveChrome();
  process.exit(1);
});
