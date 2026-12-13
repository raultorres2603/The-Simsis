#!/usr/bin/env node

/**
 * Zero-dependency Chromium/CDP entry measurement.
 *
 * Measures what happens between navigation and the first steady gameplay
 * frames: paint marks, canvas mount, long tasks, asset transfer, and frame
 * intervals. It is the companion to `benchmark-fps.mjs`, which measures the
 * steady-state scenario only.
 *
 * Usage:
 *   node scripts/measure-entry.mjs \
 *     --url http://127.0.0.1:4173/ \
 *     --tier high --dpr 1 \
 *     [--headed] [--cold] [--warm-reload] \
 *     --out docs/reviews/TASK-034/boot-before.json
 *
 * Flags:
 *   --headed       Use a real window (hardware acceleration) instead of
 *                  `--headless=new`. The frame numbers in the evidence use
 *                  headed runs.
 *   --cold         Disable the HTTP cache before the first navigation.
 *   --warm-reload  Navigate once to warm the cache, then reload and measure.
 *   --boot-ms      Boot window length (default 15000).
 *   --total-ms     Total sampling length (default 30000).
 *
 * The harness writes JSON and exits non-zero when the renderer is software
 * (`--require-hardware`) or when no frames arrive. It leaves no browser
 * process behind.
 */

import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { homedir, tmpdir } from 'node:os';

let activeChrome = null;
const profiles = new Set();

function killChrome() {
  if (!activeChrome) return;
  try {
    activeChrome.kill('SIGKILL');
  } catch {
    // already gone
  }
  activeChrome = null;
}

function removeProfiles() {
  for (const dir of profiles) {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      // best effort
    }
  }
  profiles.clear();
}

process.on('exit', () => {
  killChrome();
  removeProfiles();
});
process.on('SIGINT', () => {
  killChrome();
  removeProfiles();
  process.exit(130);
});
process.on('SIGTERM', () => {
  killChrome();
  removeProfiles();
  process.exit(143);
});

function parseArgs(argv) {
  const args = {
    url: null,
    out: null,
    tier: 'medium',
    dpr: 1,
    headed: false,
    cold: false,
    warmReload: false,
    requireHardware: false,
    bootMs: 15000,
    totalMs: 30000,
    extraChromeArgs: [],
    cpuProfile: null,
    probeTextures: false,
    session: null,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--url') args.url = argv[++i];
    else if (a.startsWith('--url=')) args.url = a.slice('--url='.length);
    else if (a === '--out') args.out = argv[++i];
    else if (a.startsWith('--out=')) args.out = a.slice('--out='.length);
    else if (a === '--tier') args.tier = argv[++i];
    else if (a.startsWith('--tier=')) args.tier = a.slice('--tier='.length);
    else if (a === '--dpr') args.dpr = Number(argv[++i]);
    else if (a.startsWith('--dpr=')) args.dpr = Number(a.slice('--dpr='.length));
    else if (a === '--headed') args.headed = true;
    else if (a === '--cold') args.cold = true;
    else if (a === '--warm-reload') args.warmReload = true;
    else if (a === '--require-hardware') args.requireHardware = true;
    else if (a === '--boot-ms') args.bootMs = Number(argv[++i]);
    else if (a.startsWith('--boot-ms=')) args.bootMs = Number(a.slice('--boot-ms='.length));
    else if (a === '--total-ms') args.totalMs = Number(argv[++i]);
    else if (a.startsWith('--total-ms=')) args.totalMs = Number(a.slice('--total-ms='.length));
    else if (a === '--cpu-profile') args.cpuProfile = argv[++i];
    else if (a.startsWith('--cpu-profile=')) args.cpuProfile = a.slice('--cpu-profile='.length);
    else if (a === '--probe-textures') args.probeTextures = true;
    else if (a === '--session') args.session = argv[++i];
    else if (a.startsWith('--session=')) args.session = a.slice('--session='.length);
    else if (a === '--chrome-arg') args.extraChromeArgs.push(argv[++i]);
    else if (a.startsWith('--chrome-arg='))
      args.extraChromeArgs.push(a.slice('--chrome-arg='.length));
  }
  if (!args.url) {
    console.error('Error: --url is required.');
    process.exit(2);
  }
  return args;
}

function whichSync(name) {
  try {
    return execFileSync('which', [name], { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return null;
  }
}

function findChromium() {
  if (process.env.CHROMIUM_BIN && existsSync(process.env.CHROMIUM_BIN)) {
    return process.env.CHROMIUM_BIN;
  }
  for (const name of ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable']) {
    const found = whichSync(name);
    if (found) return found;
  }
  const base = resolve(homedir(), '.cache', 'ms-playwright');
  if (existsSync(base)) {
    try {
      for (const entry of readdirSync(base)) {
        if (!entry.startsWith('chromium')) continue;
        for (const candidate of [
          resolve(base, entry, 'chrome-linux64', 'chrome'),
          resolve(base, entry, 'chrome-linux', 'chrome'),
        ]) {
          if (existsSync(candidate)) return candidate;
        }
      }
    } catch {
      // ignore
    }
  }
  return null;
}

class CdpClient {
  constructor(ws, onEvent) {
    this.ws = ws;
    this.onEvent = onEvent;
    this.id = 1;
    this.pending = new Map();
    ws.addEventListener('message', (event) => this.handle(event.data));
    ws.addEventListener('close', () => {
      for (const [, reject] of this.pending) reject(new Error('WebSocket closed'));
      this.pending.clear();
    });
  }

  handle(data) {
    let message;
    try {
      message = JSON.parse(typeof data === 'string' ? data : data.toString());
    } catch {
      return;
    }
    if (message.id && this.pending.has(message.id)) {
      const { resolve: res, reject } = this.pending.get(message.id);
      this.pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else res(message.result);
    } else if (message.method && this.onEvent) {
      this.onEvent(message.method, message.params);
    }
  }

  send(method, params) {
    const id = this.id++;
    return new Promise((res, rej) => {
      this.pending.set(id, { resolve: res, reject: rej });
      this.ws.send(JSON.stringify({ id, method, params: params ?? {} }));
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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function pageTarget(browserWs, url) {
  const { host } = new URL(browserWs);
  const origin = `http://${host}`;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(`${origin}/json/list`);
      if (response.ok) {
        const targets = await response.json();
        const pages = targets.filter(
          (target) => target.type === 'page' && target.webSocketDebuggerUrl,
        );
        const match = pages.find(
          (target) => typeof target.url === 'string' && target.url.startsWith(url),
        );
        return (match ?? pages[0])?.webSocketDebuggerUrl ?? null;
      }
    } catch {
      // not ready
    }
    await sleep(250);
  }
  return null;
}

const INSTRUMENT = `(() => {
  const boot = { frames: [], longTasks: [], canvasAt: null, hudAt: null, startedAt: performance.now() };
  window.__simsisEntry = boot;
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        boot.longTasks.push({ start: entry.startTime, duration: entry.duration, name: entry.name });
      }
    }).observe({ type: 'longtask', buffered: true });
  } catch {}
  const probe = () => {
    if (boot.canvasAt === null && document.querySelector('canvas')) {
      boot.canvasAt = performance.now();
    }
    if (boot.hudAt === null && document.querySelector('.hud-layer')) {
      boot.hudAt = performance.now();
    }
  };
  new MutationObserver(probe).observe(document, { childList: true, subtree: true });
  const loop = (time) => {
    boot.frames.push(time);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
})();`;

function percentile(sorted, fraction) {
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * fraction))];
}

function frameStats(timestamps, fromMs, toMs) {
  const intervals = [];
  for (let i = 1; i < timestamps.length; i += 1) {
    const at = timestamps[i];
    if (at < fromMs || at >= toMs) continue;
    const delta = timestamps[i] - timestamps[i - 1];
    if (delta > 0 && delta < 2000) intervals.push(delta);
  }
  if (intervals.length === 0) {
    return { frames: 0, durationMs: 0, avgFps: 0, p50Ms: 0, p95Ms: 0, maxMs: 0 };
  }
  const sorted = [...intervals].sort((a, b) => a - b);
  const sum = sorted.reduce((a, b) => a + b, 0);
  return {
    frames: sorted.length,
    durationMs: Math.round(sum),
    avgFps: Number((1000 / (sum / sorted.length)).toFixed(1)),
    p50Ms: Number(percentile(sorted, 0.5).toFixed(1)),
    p95Ms: Number(percentile(sorted, 0.95).toFixed(1)),
    maxMs: Number(sorted[sorted.length - 1].toFixed(1)),
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const chromium = findChromium();
  if (!chromium) {
    console.error('Error: no Chromium/Chrome binary found. Set CHROMIUM_BIN.');
    process.exit(2);
  }

  const profile = resolve(
    tmpdir(),
    `simsis-entry-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  profiles.add(profile);

  const flags = [
    ...(args.headed ? [] : ['--headless=new']),
    '--window-size=1440,900',
    '--hide-scrollbars',
    '--use-angle=gl',
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--disable-dev-shm-usage',
    `--user-data-dir=${profile}`,
    '--remote-debugging-port=0',
    ...args.extraChromeArgs,
  ];

  const chrome = spawn(chromium, [...flags, 'about:blank'], {
    env: process.env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  activeChrome = chrome;

  let debuggerUrl = null;
  await new Promise((resolveWait) => {
    const timer = setTimeout(resolveWait, 10000);
    chrome.stderr.on('data', (chunk) => {
      const match = chunk.toString().match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) {
        debuggerUrl = match[1];
        clearTimeout(timer);
        resolveWait();
      }
    });
    chrome.on('exit', () => {
      clearTimeout(timer);
      resolveWait();
    });
  });

  if (!debuggerUrl) {
    killChrome();
    console.error('Error: failed to obtain the DevTools endpoint.');
    process.exit(3);
  }

  const wsUrl = await pageTarget(debuggerUrl, args.url);
  if (!wsUrl) {
    killChrome();
    console.error('Error: failed to resolve the page target.');
    process.exit(3);
  }

  const consoleErrors = [];
  const ws = new WebSocket(wsUrl);
  const cdp = new CdpClient(ws, (method, params) => {
    if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
      const text = params.args?.map((a) => a.value ?? a.description ?? '').join(' ');
      if (text) consoleErrors.push(text);
    }
  });
  await new Promise((res, rej) => {
    ws.addEventListener('open', () => res(), { once: true });
    ws.addEventListener('error', () => rej(new Error('WebSocket error')), { once: true });
  });

  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  await cdp.send('Page.bringToFront');
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: args.dpr,
    mobile: false,
  });

  const prefsKey = 'the-simsis-preferences';
  const authStorage = args.session ? await readFile(args.session, 'utf8') : null;
  const seedSource = `(() => {
    try {
      const raw = localStorage.getItem(${JSON.stringify(prefsKey)});
      let parsed = raw ? JSON.parse(raw) : { state: {} };
      if (!parsed || typeof parsed !== 'object') parsed = { state: {} };
      if (!parsed.state || typeof parsed.state !== 'object') parsed.state = {};
      parsed.state.graphics = ${JSON.stringify(args.tier)};
      parsed.state.graphicsAdapter = 'auto';
      parsed.version = parsed.version ?? 1;
      localStorage.setItem(${JSON.stringify(prefsKey)}, JSON.stringify(parsed));
      ${
        authStorage
          ? `localStorage.setItem('the-simsis-auth', ${JSON.stringify(authStorage)});`
          : ''
      }
    } catch {}
  })();`;
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: seedSource });
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: INSTRUMENT });

  if (args.cold) {
    // Clear a fresh profile's store, then keep the HTTP cache enabled. A real
    // first visit can store what it downloads; disabling the cache outright
    // would make a preload fetch every file twice and understate the fix.
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: false });
    await cdp.send('Network.clearBrowserCache');
  }

  if (args.cpuProfile) {
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
    await cdp.send('Profiler.start');
  }

  if (args.warmReload) {
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: false });
    await cdp.send('Page.navigate', { url: args.url });
    await sleep(12000);
    await cdp.send('Page.reload', { ignoreCache: false });
  } else {
    await cdp.send('Page.navigate', { url: args.url });
  }

  const navigationStart = Date.now();
  await sleep(args.totalMs);

  let cpuProfile = null;
  if (args.cpuProfile) {
    try {
      cpuProfile = await cdp.send('Profiler.stop');
    } catch {
      cpuProfile = null;
    }
  }

  const collected = await cdp.send('Runtime.evaluate', {
    expression: `(() => {
      const boot = window.__simsisEntry ?? { frames: [], longTasks: [], canvasAt: null, hudAt: null };
      const nav = performance.getEntriesByType('navigation')[0];
      const paints = performance.getEntriesByType('paint').map((entry) => ({
        name: entry.name,
        startTime: Math.round(entry.startTime),
      }));
      const resources = performance
        .getEntriesByType('resource')
        .filter((entry) => /\\/assets\\//.test(entry.name))
        .map((entry) => ({
          name: entry.name.replace(location.origin, ''),
          startTime: Math.round(entry.startTime),
          responseEnd: Math.round(entry.responseEnd),
          duration: Math.round(entry.duration),
          transferSize: entry.transferSize,
          decodedBodySize: entry.decodedBodySize,
        }));
      return {
        frames: boot.frames,
        longTasks: boot.longTasks,
        canvasAt: boot.canvasAt,
        hudAt: boot.hudAt,
        paints,
        resources,
        navigation: nav
          ? {
              domContentLoaded: Math.round(nav.domContentLoadedEventEnd),
              loadEventEnd: Math.round(nav.loadEventEnd),
              responseEnd: Math.round(nav.responseEnd),
              transferSize: nav.transferSize,
              encodedBodySize: nav.encodedBodySize,
            }
          : null,
      };
    })()`,
    returnByValue: true,
  });
  const page = collected?.result?.value ?? {};

  const rendererInfo = await cdp.send('Runtime.evaluate', {
    expression: `(() => {
      const c = document.querySelector('canvas');
      if (!c) return { renderer: null, vendor: null };
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) return { renderer: null, vendor: null };
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (!ext) return { renderer: null, vendor: null };
      return {
        renderer: gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || null,
        vendor: gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) || null,
      };
    })()`,
    returnByValue: true,
  });
  const renderer = rendererInfo?.result?.value?.renderer ?? null;
  const vendor = rendererInfo?.result?.value?.vendor ?? null;
  const hardware = Boolean(renderer && !/swiftshader|llvmpipe|software|mesa.*soft/i.test(renderer));

  // Dev only: time the procedural canvas texture generators from the live
  // module so boot attribution separates generation from decode/upload.
  let textureProbe = null;
  if (args.probeTextures) {
    const probe = await cdp.send('Runtime.evaluate', {
      expression: `(async () => {
        const module = await import('/src/game/textures.ts');
        const jobs = [
          ['pavement', () => module.createPavementTextures(512, 8, 7)],
          ['plaster', () => module.createPlasterTextures(256, 8, 11)],
          ['shingle', () => module.createShingleTextures(256, 8, 13)],
          ['stone', () => module.createStoneTextures(256, 8, 17)],
          ['waterNormal', () => module.createWaterNormalTexture(256, 4)],
          ['grass', () => module.createGrassTexture()],
        ];
        const results = [];
        for (const [name, make] of jobs) {
          const samples = [];
          for (let i = 0; i < 3; i += 1) {
            const start = performance.now();
            const made = make();
            samples.push(performance.now() - start);
            (made.dispose ? made : made).dispose?.();
          }
          samples.sort((a, b) => a - b);
          results.push({ name, medianMs: Number(samples[1].toFixed(2)), samplesMs: samples.map((v) => Number(v.toFixed(2))) });
        }
        return results;
      })()`,
      awaitPromise: true,
      returnByValue: true,
    });
    textureProbe = probe?.result?.value ?? null;
  }

  let chromeVersion = 'unknown';
  try {
    chromeVersion = (await cdp.send('Browser.getVersion'))?.product ?? 'unknown';
  } catch {
    // ignore
  }

  cdp.close();
  killChrome();

  if (args.requireHardware && !hardware) {
    console.error(`Error: renderer is software: ${renderer}`);
    process.exit(5);
  }
  if (!page.frames || page.frames.length === 0) {
    console.error('Error: no frames were produced.');
    process.exit(6);
  }

  const boot = frameStats(page.frames, 0, args.bootMs);
  const steady = frameStats(page.frames, args.bootMs, args.totalMs);
  const bootLongTasks = (page.longTasks ?? []).filter((task) => task.start < args.bootMs);
  const longTaskTotal = bootLongTasks.reduce((sum, task) => sum + task.duration, 0);
  const longestTask = bootLongTasks.reduce((max, task) => Math.max(max, task.duration), 0);
  const lastAsset = (page.resources ?? []).reduce(
    (max, resource) => Math.max(max, resource.responseEnd),
    0,
  );

  const result = {
    exitCode: 0,
    date: new Date().toISOString(),
    url: args.url,
    renderer,
    vendor,
    hardware,
    headed: args.headed,
    cold: args.cold,
    warmReload: args.warmReload,
    chromeVersion,
    flags,
    textureProbe,
    viewport: { css: [1440, 900], deviceScaleFactor: args.dpr },
    tier: args.tier,
    bootMs: args.bootMs,
    totalMs: args.totalMs,
    canvasAtMs: page.canvasAt === null ? null : Math.round(page.canvasAt),
    hudAtMs: page.hudAt === null ? null : Math.round(page.hudAt),
    paints: page.paints ?? [],
    navigation: page.navigation ?? null,
    resources: {
      count: (page.resources ?? []).length,
      transferBytes: (page.resources ?? []).reduce((sum, r) => sum + (r.transferSize || 0), 0),
      decodedBytes: (page.resources ?? []).reduce((sum, r) => sum + (r.decodedBodySize || 0), 0),
      lastResponseEndMs: Math.round(lastAsset),
      slowest: [...(page.resources ?? [])].sort((a, b) => b.duration - a.duration).slice(0, 12),
    },
    longTasks: {
      count: bootLongTasks.length,
      totalMs: Math.round(longTaskTotal),
      longestMs: Math.round(longestTask),
      top: [...bootLongTasks]
        .sort((a, b) => b.duration - a.duration)
        .slice(0, 12)
        .map((task) => ({ start: Math.round(task.start), duration: Math.round(task.duration) })),
    },
    boot,
    steady,
    sampledWallMs: Date.now() - navigationStart,
    consoleErrors,
  };

  if (args.out) {
    const absolute = resolve(args.out);
    await mkdir(dirname(absolute), { recursive: true });
    await writeFile(absolute, JSON.stringify(result, null, 2), 'utf8');
    console.log(`Wrote ${absolute}`);
  }

  if (args.cpuProfile && cpuProfile?.profile) {
    const absolute = resolve(args.cpuProfile);
    await mkdir(dirname(absolute), { recursive: true });
    await writeFile(absolute, JSON.stringify(cpuProfile.profile), 'utf8');
    console.log(`Wrote ${absolute}`);
  }

  console.log(
    `entry renderer=${renderer}\n` +
      `  canvasAt=${result.canvasAtMs}ms hudAt=${result.hudAtMs}ms lastAsset=${result.resources.lastResponseEndMs}ms\n` +
      `  boot avgFps=${boot.avgFps} p50=${boot.p50Ms} p95=${boot.p95Ms} max=${boot.maxMs}\n` +
      `  steady avgFps=${steady.avgFps} p50=${steady.p50Ms} p95=${steady.p95Ms} max=${steady.maxMs}\n` +
      `  longTasks=${result.longTasks.count} total=${result.longTasks.totalMs}ms longest=${result.longTasks.longestMs}ms`,
  );
  process.exit(0);
}

main().catch((error) => {
  killChrome();
  removeProfiles();
  console.error('Unhandled error:', error);
  process.exit(1);
});
