#!/usr/bin/env node

/**
 * Zero-dependency Chromium/CDP FPS and frame-time benchmark harness.
 *
 * Usage:
 *   node scripts/benchmark-fps.mjs \
 *     --url http://127.0.0.1:4173/ \
 *     --tier medium --tier high \
 *     --dpr 1 --dpr 2 \
 *     --adapter integrated \
 *     [--out docs/reviews/TASK-005/bench-intel.json] \
 *     [--idle] \
 *     [--require-hardware] \
 *     [--session <json>] \
 *     [--chrome-arg=--no-sandbox] \
 *     [--map <plaza|mall|mall1|street|house>] [--no-blur] [--prefs '<json>'] \
 *     [--screenshot <file.png>] [--repeat <n>] [--counters] \
 *     [--probe '<js expr>'] [--warmup-seconds <n>] [--sample-seconds <n>] [--gpu-cost]
 *
 * --gpu-cost adds `cost`: GPU and CPU time of a frame, draw calls, triangles, programs, textures
 * and memory, from production builds too (`scripts/perf/gl-cost.js`).
 * --probe evaluates a page expression after sampling (repeatable). Results go
 * to `probes`; any error or undefined value is recorded as null.
 * --sample-seconds sets the sampling window (integer >= 6, default 30).
 * --help prints usage without launching Chromium.
 *
 * --tier all expands to low, medium, high, ultra.
 * --map appends ?map=<id> to the URL (omitted: URL unchanged, app default map).
 * --no-blur injects CSS that removes scene blur/backdrop filters and hides the
 * login/boot overlay (everything under .app-root except .scene-layer) before warmup.
 * --prefs shallow-merges JSON keys into the seeded the-simsis-preferences state.
 * --screenshot captures a PNG after the sampling window. With more than one
 * scenario, the tier, dpr and run number are added before the file extension.
 * Without ?renderer= in --url it measures WebGL (?renderer=webgl), as older evidence did.
 * ?renderer=webgpu in --url measures the WebGPU back end (Linux Chromium needs
 * CHROME_FLAGS="--enable-unsafe-webgpu --enable-features=Vulkan"). With
 * --require-hardware the run fails unless the page runs native WebGPU.
 * --counters reads window.__simsisVisualFidelity (dev builds with ?debugFps=1).
 *
 * Environment variables:
 *   CHROMIUM_BIN   Override the Chromium/Chrome binary path.
 *   BENCH_CHROME_LAUNCH_TIMEOUT_MS  Wait for Chromium to start (default 45000).
 *   CHROME_FLAGS   Extra space-separated Chrome flags.
 *   process.env is inherited so PRIME offload variables work.
 *
 * The harness launches Chromium headless, connects via CDP over WebSocket,
 * drives the page through a 30 s walk/chat/zoom scenario, and records FPS,
 * p50/p95/max frame times, the actual renderer, and console errors.
 */

import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { tmpdir, homedir } from 'node:os';
import { withDefaultRenderer } from './lib/rendererUrl.mjs';

// ---------------------------------------------------------------------------
// Chromium process cleanup
// ---------------------------------------------------------------------------

// A leaked headless Chromium keeps rendering the scene and skews later runs.
// Ensure the browser is killed even when the script exits through an
// unhandled error path, not only through the normal per-scenario kill.
let activeChromeProcess = null;

// Each run gets its own Chromium profile directory. Left behind, they filled
// the /tmp tmpfs (100 MB+ per profile, 58 directories observed), so every
// profile is registered here and removed on any exit path.
const createdProfiles = new Set();

function registerProfile(dir) {
  createdProfiles.add(dir);
  return dir;
}

function removeAllProfiles() {
  for (const dir of createdProfiles) {
    try {
      rmSync(dir, { recursive: true, force: true });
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

const VALID_TIERS = ['low', 'medium', 'high', 'ultra'];
const VALID_ADAPTERS = ['auto', 'discrete', 'integrated'];
const VALID_MAPS = ['plaza', 'mall', 'mall1', 'street', 'house'];

function parseArgs(argv) {
  const args = {
    url: null,
    tiers: [],
    dprs: [],
    adapter: 'auto',
    out: null,
    idle: false,
    requireHardware: false,
    headed: false,
    extraChromeArgs: [],
    session: null,
    map: null,
    noBlur: false,
    prefs: null,
    screenshot: null,
    repeat: 1,
    counters: false,
    gpuCost: false,
    probes: [],
    warmupSeconds: 3,
    sampleSeconds: 30,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--url') args.url = argv[++i];
    else if (a.startsWith('--url=')) args.url = a.slice('--url='.length);
    else if (a === '--tier') args.tiers.push(argv[++i]);
    else if (a.startsWith('--tier=')) args.tiers.push(a.slice('--tier='.length));
    else if (a === '--map') args.map = argv[++i];
    else if (a.startsWith('--map=')) args.map = a.slice('--map='.length);
    else if (a === '--no-blur') args.noBlur = true;
    else if (a === '--prefs') args.prefs = argv[++i];
    else if (a.startsWith('--prefs=')) args.prefs = a.slice('--prefs='.length);
    else if (a === '--screenshot') args.screenshot = argv[++i];
    else if (a.startsWith('--screenshot=')) args.screenshot = a.slice('--screenshot='.length);
    else if (a === '--repeat') args.repeat = Number(argv[++i]);
    else if (a.startsWith('--repeat=')) args.repeat = Number(a.slice('--repeat='.length));
    else if (a === '--counters') args.counters = true;
    else if (a === '--gpu-cost') args.gpuCost = true;
    else if (a === '--probe') args.probes.push(argv[++i]);
    else if (a.startsWith('--probe=')) args.probes.push(a.slice('--probe='.length));
    else if (a === '--warmup-seconds') args.warmupSeconds = Number(argv[++i]);
    else if (a.startsWith('--warmup-seconds='))
      args.warmupSeconds = Number(a.slice('--warmup-seconds='.length));
    else if (a === '--sample-seconds') args.sampleSeconds = Number(argv[++i]);
    else if (a.startsWith('--sample-seconds='))
      args.sampleSeconds = Number(a.slice('--sample-seconds='.length));
    else if (a === '--help' || a === '-h') args.help = true;
    else if (a === '--dpr') args.dprs.push(Number(argv[++i]));
    else if (a.startsWith('--dpr=')) args.dprs.push(Number(a.slice('--dpr='.length)));
    else if (a === '--adapter') args.adapter = argv[++i];
    else if (a.startsWith('--adapter=')) args.adapter = a.slice('--adapter='.length);
    else if (a === '--out') args.out = argv[++i];
    else if (a.startsWith('--out=')) args.out = a.slice('--out='.length);
    else if (a === '--idle') args.idle = true;
    else if (a === '--require-hardware') args.requireHardware = true;
    else if (a === '--headed') args.headed = true;
    else if (a === '--session') args.session = argv[++i];
    else if (a.startsWith('--session=')) args.session = a.slice('--session='.length);
    else if (a.startsWith('--chrome-arg='))
      args.extraChromeArgs.push(a.slice('--chrome-arg='.length));
  }
  return args;
}

function validateArgs(args) {
  if (!args.url) {
    console.error('Error: --url is required.');
    process.exit(2);
  }
  if (args.tiers.length === 0) args.tiers = ['medium'];
  if (args.tiers.includes('all')) args.tiers = [...VALID_TIERS];
  for (const t of args.tiers) {
    if (!VALID_TIERS.includes(t)) {
      console.error(`Error: --tier must be one of ${VALID_TIERS.join(', ')}; got "${t}".`);
      process.exit(2);
    }
  }
  if (args.dprs.length === 0) args.dprs = [2];
  for (const d of args.dprs) {
    if (!Number.isFinite(d) || d <= 0) {
      console.error(`Error: --dpr must be a positive number; got "${d}".`);
      process.exit(2);
    }
  }
  if (!VALID_ADAPTERS.includes(args.adapter)) {
    console.error(
      `Error: --adapter must be one of ${VALID_ADAPTERS.join(', ')}; got "${args.adapter}".`,
    );
    process.exit(2);
  }
  if (args.map !== null && !VALID_MAPS.includes(args.map)) {
    console.error(`Error: --map must be one of ${VALID_MAPS.join(', ')}; got "${args.map}".`);
    process.exit(2);
  }
  if (args.prefs !== null) {
    let parsedPrefs;
    try {
      parsedPrefs = JSON.parse(args.prefs);
    } catch {
      parsedPrefs = undefined;
    }
    if (!parsedPrefs || typeof parsedPrefs !== 'object' || Array.isArray(parsedPrefs)) {
      console.error('Error: --prefs must be a JSON object.');
      process.exit(2);
    }
    args.prefs = parsedPrefs;
  }
  if (!Number.isInteger(args.repeat) || args.repeat < 1) {
    console.error(`Error: --repeat must be an integer >= 1; got "${args.repeat}".`);
    process.exit(2);
  }
  if (!Number.isInteger(args.warmupSeconds) || args.warmupSeconds < 0) {
    console.error(`Error: --warmup-seconds must be an integer >= 0; got "${args.warmupSeconds}".`);
    process.exit(2);
  }
  if (!Number.isInteger(args.sampleSeconds) || args.sampleSeconds < 6) {
    console.error(`Error: --sample-seconds must be an integer >= 6; got "${args.sampleSeconds}".`);
    process.exit(2);
  }
  for (const p of args.probes) {
    if (typeof p !== 'string' || p.trim() === '') {
      console.error('Error: --probe needs a non-empty JavaScript expression.');
      process.exit(2);
    }
  }
}

function printHelp() {
  console.log(`Usage: node scripts/benchmark-fps.mjs --url <url> [options]

Options:
  --url <url>              Page to benchmark (required)
  --tier <low|medium|high|ultra|all>   Repeatable (default: medium)
  --dpr <n>                Repeatable device scale factor (default: 2)
  --adapter <auto|discrete|integrated> (default: auto)
  --out <file>             Write JSON results
  --idle                   Sample without input for the window
  --require-hardware       Fail on software renderers
  --headed                 Run a visible browser
  --session <file>         Seed auth state from a JSON file
  --chrome-arg=<arg>       Extra Chromium argument (repeatable)
  --map <id>               Append ?map=: plaza, mall, mall1, street or house
  --no-blur                Remove scene blur and hide the login overlay
  --prefs '<json>'         Shallow-merge into saved preferences
  --screenshot <file.png>  Capture a PNG after sampling
  --repeat <n>             Repeat each scenario n times (default: 1)
  --counters               Record __simsisVisualFidelity counters
  --gpu-cost               Record GPU and CPU frame time, draws, programs, textures
  --probe '<js expr>'      Repeatable; evaluate after sampling (errors -> null)
  --warmup-seconds <n>     Settle after canvas startup (default: 3)
  --sample-seconds <n>     Sampling window in seconds, integer >= 6 (default: 30)
  -h, --help               Show this help`);
}

// Adds a run label before the extension when several scenarios share --screenshot.
function screenshotPathFor(base, tier, dpr, run, total) {
  const abs = resolve(base);
  if (total === 1) return abs;
  const dot = abs.lastIndexOf('.');
  const hasExt = dot > abs.lastIndexOf('/');
  const stem = hasExt ? abs.slice(0, dot) : abs;
  const ext = hasExt ? abs.slice(dot) : '.png';
  return `${stem}-${tier}-dpr${dpr}-run${run}${ext}`;
}

// ---------------------------------------------------------------------------
// Chromium discovery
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

async function findChromiumBin() {
  if (process.env.CHROMIUM_BIN && existsSync(process.env.CHROMIUM_BIN)) {
    return process.env.CHROMIUM_BIN;
  }
  for (const name of CHROMIUM_CANDIDATES) {
    const found = whichSync(name);
    if (found) return found;
  }
  // Playwright Chromium cache
  const home = homedir();
  if (home) {
    const pwBase = resolve(home, '.cache', 'ms-playwright');
    if (existsSync(pwBase)) {
      try {
        for (const entry of readdirSync(pwBase)) {
          if (entry.startsWith('chromium')) {
            const candidates = [
              resolve(pwBase, entry, 'chrome-linux64', 'chrome'),
              resolve(pwBase, entry, 'chrome-linux', 'chrome'),
              resolve(pwBase, entry, 'chrome-headless-shell-linux64', 'chrome-headless-shell'),
              resolve(pwBase, entry, 'chrome-headless-shell-linux', 'chrome-headless-shell'),
            ];
            for (const c of candidates) {
              if (existsSync(c)) return c;
            }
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
// CDP client (minimal, zero-dependency)
// ---------------------------------------------------------------------------

class CdpClient {
  constructor(ws, onEvent) {
    this.ws = ws;
    this.onEvent = onEvent;
    this.id = 1;
    this.pending = new Map();
    // Node 24 global WebSocket uses the DOM event API (addEventListener /
    // onmessage) and delivers text frames as strings on event.data. It does
    // not implement the `ws` package's `.on()` emitter API.
    ws.addEventListener('message', (event) => this.handleMessage(event.data));
    ws.addEventListener('close', () => {
      for (const [, rej] of this.pending) rej(new Error('WebSocket closed'));
      this.pending.clear();
    });
    ws.addEventListener('error', () => {
      for (const [, rej] of this.pending) rej(new Error('WebSocket error'));
      this.pending.clear();
    });
  }

  handleMessage(data) {
    let msg;
    try {
      const text = typeof data === 'string' ? data : data.toString();
      msg = JSON.parse(text);
    } catch {
      return;
    }
    if (msg.id && this.pending.has(msg.id)) {
      const { resolve: res, reject: rej } = this.pending.get(msg.id);
      this.pending.delete(msg.id);
      if (msg.error) rej(new Error(msg.error.message));
      else res(msg.result);
    } else if (msg.method && this.onEvent) {
      this.onEvent(msg.method, msg.params);
    }
  }

  send(method, params) {
    const id = this.id++;
    return new Promise((resolvePromise, rejectPromise) => {
      this.pending.set(id, { resolve: resolvePromise, reject: rejectPromise });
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

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// The browser-level DevTools endpoint cannot serve Page/Runtime. Query the
// HTTP target list and return the page target's WebSocket URL.
async function resolvePageDebuggerUrl(browserWsUrl, appUrl) {
  const { host } = new URL(browserWsUrl);
  const origin = `http://${host}`;
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      const res = await fetch(`${origin}/json/list`);
      if (res.ok) {
        const targets = await res.json();
        const pages = targets.filter((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (pages.length > 0) {
          const match = appUrl
            ? pages.find((t) => typeof t.url === 'string' && t.url.startsWith(appUrl))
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
// Main
// ---------------------------------------------------------------------------

async function main() {
  const rawArgs = parseArgs(process.argv.slice(2));
  if (rawArgs.help) {
    printHelp();
    return;
  }
  validateArgs(rawArgs);

  const chromiumBin = await findChromiumBin();
  if (!chromiumBin) {
    console.error('Error: No Chromium/Chrome binary found. Set CHROMIUM_BIN or install chromium.');
    process.exit(2);
  }

  console.log(`Using Chromium: ${chromiumBin}`);

  const results = [];

  // --map is applied by merging ?map= into the URL.
  // The game caps itself at 30 FPS (TASK-075). The cap is lifted so the numbers show what the machine
  // can draw; an explicit ?fpsCap= in the URL wins.
  const u = new URL(withDefaultRenderer(rawArgs.url));
  if (rawArgs.map !== null) u.searchParams.set('map', rawArgs.map);
  if (!u.searchParams.has('fpsCap')) u.searchParams.set('fpsCap', '0');
  const url = u.toString();

  const total = rawArgs.tiers.length * rawArgs.dprs.length * rawArgs.repeat;

  for (const tier of rawArgs.tiers) {
    for (const dpr of rawArgs.dprs) {
      for (let run = 1; run <= rawArgs.repeat; run++) {
        console.log(
          `\n--- Running tier=${tier} dpr=${dpr} adapter=${rawArgs.adapter}` +
            `${rawArgs.repeat > 1 ? ` run=${run}/${rawArgs.repeat}` : ''} ---`,
        );
        const result = await runScenario({
          url,
          tier,
          dpr,
          adapter: rawArgs.adapter,
          idle: rawArgs.idle,
          requireHardware: rawArgs.requireHardware,
          headed: rawArgs.headed,
          chromiumBin,
          extraChromeArgs: rawArgs.extraChromeArgs,
          session: rawArgs.session,
          map: rawArgs.map,
          noBlur: rawArgs.noBlur,
          prefs: rawArgs.prefs,
          screenshot: rawArgs.screenshot
            ? screenshotPathFor(rawArgs.screenshot, tier, dpr, run, total)
            : null,
          counters: rawArgs.counters,
          gpuCost: rawArgs.gpuCost,
          probes: rawArgs.probes,
          warmupSeconds: rawArgs.warmupSeconds,
          sampleSeconds: rawArgs.sampleSeconds,
          run,
        });
        results.push(result);
        if (result.exitCode !== 0) {
          console.error(`Scenario failed for tier=${tier} dpr=${dpr}: ${result.errorMessage}`);
          if (rawArgs.out) await writeOutput(rawArgs.out, results);
          process.exit(result.exitCode);
        }
        console.log(
          `  avgFps=${result.avgFps} p50Ms=${result.p50Ms} p95Ms=${result.p95Ms} maxMs=${result.maxMs}`,
        );
        console.log(`  renderer=${result.renderer?.slice(0, 80) ?? 'unknown'}`);
        if (result.screenshot) console.log(`  screenshot=${result.screenshot}`);
      }
    }
  }

  if (rawArgs.out) {
    await writeOutput(rawArgs.out, results);
  }

  // Print compact summary
  console.log('\n=== Summary ===');
  for (const r of results) {
    console.log(
      `tier=${r.tier} dpr=${r.deviceScaleFactor} adapter=${r.adapter} ` +
        `avgFps=${r.avgFps} p50Ms=${r.p50Ms} p95Ms=${r.p95Ms} maxMs=${r.maxMs} ` +
        `frames=${r.frames} durationMs=${r.durationMs}`,
    );
  }
}

async function writeOutput(outPath, results) {
  const absPath = resolve(outPath);
  await mkdir(dirname(absPath), { recursive: true });
  const payload = results.length === 1 ? results[0] : results;
  await writeFile(absPath, JSON.stringify(payload, null, 2), 'utf8');
  console.log(`\nWrote ${absPath}`);
}

async function runScenario(opts) {
  const {
    url,
    tier,
    dpr,
    adapter,
    idle,
    requireHardware,
    headed,
    chromiumBin,
    extraChromeArgs,
    session,
    map,
    noBlur,
    prefs,
    screenshot,
    counters: wantCounters,
    gpuCost,
    probes,
    warmupSeconds,
    sampleSeconds,
    run,
  } = opts;
  const sampleMs = sampleSeconds * 1000;

  const powerPreference = adapter === 'integrated' ? 'low-power' : 'high-performance';

  const profileDir = registerProfile(
    resolve(tmpdir(), `simsis-bench-${Date.now()}-${Math.random().toString(36).slice(2)}`),
  );

  const chromeFlags = [
    ...(headed ? [] : ['--headless=new']),
    '--window-size=1440,900',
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
  chromeFlags.push(...envFlags, ...extraChromeArgs);

  const envLabels = [];
  if (process.env.__NV_PRIME_RENDER_OFFLOAD) envLabels.push('__NV_PRIME_RENDER_OFFLOAD=1');
  if (process.env.__GLX_VENDOR_LIBRARY_NAME)
    envLabels.push(`__GLX_VENDOR_LIBRARY_NAME=${process.env.__GLX_VENDOR_LIBRARY_NAME}`);

  const chromeProcess = spawn(chromiumBin, [...chromeFlags, url], {
    env: process.env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  activeChromeProcess = chromeProcess;

  let debuggerUrl = null;

  // A cold Chromium start on a shared CI runner can take well over 10 s, and the
  // "DevTools listening" line can arrive split across stderr chunks (TASK-051).
  const launchTimeoutMs = Number(process.env.BENCH_CHROME_LAUNCH_TIMEOUT_MS) || 45000;
  let stderrText = '';

  await new Promise((resolveWait) => {
    const timer = setTimeout(() => resolveWait(), launchTimeoutMs);

    chromeProcess.stderr.on('data', (chunk) => {
      if (debuggerUrl) return;
      stderrText = (stderrText + chunk.toString()).slice(-8192);
      const match = stderrText.match(/DevTools listening on (ws:\/\/[^\s]+)/);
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
    killActiveChrome();
    return {
      exitCode: 3,
      errorMessage: 'Failed to obtain DevTools WebSocket URL from Chromium.',
    };
  }

  // The stderr line advertises the browser-level endpoint, which does not
  // expose Page/Runtime. Resolve the page target's own WebSocket endpoint and
  // connect to that instead.
  const pageWsUrl = await resolvePageDebuggerUrl(debuggerUrl, url);
  if (!pageWsUrl) {
    killActiveChrome();
    return {
      exitCode: 3,
      errorMessage: 'Failed to resolve the DevTools page target WebSocket URL.',
    };
  }

  // Connect via WebSocket (Node 24 global, DOM event API)
  let ws;
  try {
    ws = new WebSocket(pageWsUrl);
    await new Promise((resolveConnect, rejectConnect) => {
      ws.addEventListener('open', () => resolveConnect(), { once: true });
      ws.addEventListener(
        'error',
        (event) => rejectConnect(new Error(event?.message ?? 'WebSocket error')),
        { once: true },
      );
    });
  } catch (err) {
    killActiveChrome();
    return {
      exitCode: 3,
      errorMessage: `WebSocket connection failed: ${err.message}`,
    };
  }

  const consoleErrors = [];
  const cdp = new CdpClient(ws, (method, params) => {
    if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
      const text = params.args?.map((a) => a.value ?? a.description ?? '').join(' ');
      if (text) consoleErrors.push(text);
    }
  });

  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  await cdp.send('Page.bringToFront');
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });

  // Set device metrics
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: dpr,
    mobile: false,
  });

  // Seed the tier/adapter before the app bundle runs. Writing localStorage
  // from the already-loaded page is unreliable because the target may still be
  // on about:blank and the app persists its own defaults afterwards. This
  // document-start script merges into any existing saved state and runs on the
  // next navigation, so the store hydrates with the requested values.
  const prefsKey = 'the-simsis-preferences';
  const seedSource = `(() => {
    try {
      const key = ${JSON.stringify(prefsKey)};
      const raw = localStorage.getItem(key);
      let parsed = raw ? JSON.parse(raw) : { state: {} };
      if (!parsed || typeof parsed !== 'object') parsed = { state: {} };
      if (!parsed.state || typeof parsed.state !== 'object') parsed.state = {};
      ${prefs ? `Object.assign(parsed.state, ${JSON.stringify(prefs)});` : ''}
      parsed.state.graphics = ${JSON.stringify(tier)};
      parsed.state.graphicsAdapter = ${JSON.stringify(adapter)};
      parsed.version = parsed.version ?? 1;
      localStorage.setItem(key, JSON.stringify(parsed));
    } catch {
      // localStorage may be unavailable; the validation below will fail loudly.
    }
  })();`;
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: seedSource });
  if (gpuCost) {
    const source = readFileSync(new URL('./perf/gl-cost.js', import.meta.url), 'utf8');
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source });
  }
  if (session) {
    const stored = readFileSync(resolve(session), 'utf8');
    const sessionSource = `(() => {
      try {
        localStorage.setItem('the-simsis-auth', ${JSON.stringify(stored)});
      } catch {}
    })();`;
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: sessionSource });
  }
  await cdp.send('Page.navigate', { url });

  // Wait for canvas
  const startWait = Date.now();
  let canvasInfo = null;
  while (Date.now() - startWait < 15000) {
    try {
      const result = await cdp.send('Runtime.evaluate', {
        expression: `(() => {
          const c = document.querySelector('canvas');
          if (!c || c.width <= 0) return null;
          return { width: c.width, height: c.height, dpr: window.devicePixelRatio };
        })()`,
        returnByValue: true,
      });
      if (result?.result?.value) {
        canvasInfo = result.result.value;
        break;
      }
    } catch {
      // Execution context is being replaced during navigation; retry.
    }
    await sleep(500);
  }

  if (!canvasInfo) {
    cdp.close();
    killActiveChrome();
    return {
      exitCode: 4,
      errorMessage: 'Canvas did not appear within 15 s.',
      consoleErrors,
    };
  }

  // Fail loudly if the requested tier/adapter did not reach the store; a
  // silently mislabeled run would produce evidence for the wrong tier.
  const persistedState = await cdp.send('Runtime.evaluate', {
    expression: `(() => {
      try {
        const raw = localStorage.getItem(${JSON.stringify(prefsKey)});
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return {
          graphics: parsed?.state?.graphics ?? null,
          adapter: parsed?.state?.graphicsAdapter ?? null,
        };
      } catch {
        return null;
      }
    })()`,
    returnByValue: true,
  });
  const persisted = persistedState?.result?.value ?? null;
  if (!persisted || persisted.graphics !== tier || persisted.adapter !== adapter) {
    cdp.close();
    killActiveChrome();
    return {
      exitCode: 7,
      errorMessage:
        'Persisted preferences do not match the request ' +
        `(tier=${persisted?.graphics ?? 'n/a'}, adapter=${persisted?.adapter ?? 'n/a'}; ` +
        `expected tier=${tier}, adapter=${adapter}).`,
      consoleErrors,
    };
  }

  // Read renderer info. With ?renderer=webgpu, never call getContext() on the
  // page canvas: if the app is still loading, the probe would claim the canvas
  // as WebGL and the WebGPU scene would stay blank. Wait for the back end that
  // the app reports, then read the adapter.
  const wantsWebGPU = new URL(url).searchParams.get('renderer') === 'webgpu';
  const rendererInfo = await cdp.send('Runtime.evaluate', {
    expression: wantsWebGPU
      ? `(async () => {
      const end = performance.now() + 30000;
      let backend;
      while (!(backend = document.querySelector('canvas')?.dataset.renderer)) {
        if (performance.now() > end) return { renderer: null, vendor: null };
        await new Promise((r) => setTimeout(r, 100));
      }
      const adapter = await navigator.gpu?.requestAdapter({
        powerPreference: ${JSON.stringify(powerPreference)},
      });
      const info = adapter?.info;
      const kind = !info ? 'no adapter' : info.isFallbackAdapter ? 'software' : info.architecture;
      return {
        renderer: backend + ' (' + (info?.vendor ?? 'unknown') + ', ' + kind + ')',
        vendor: info?.vendor ?? null,
        native: backend === 'webgpu' && !!info && !info.isFallbackAdapter,
      };
    })()`
      : `(() => {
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
    awaitPromise: true,
  });
  const renderer = rendererInfo?.result?.value?.renderer ?? null;
  const vendor = rendererInfo?.result?.value?.vendor ?? null;
  const hardware =
    !!(renderer && !/swiftshader|llvmpipe|software|mesa.*soft/i.test(renderer)) &&
    (!wantsWebGPU || rendererInfo.result.value.native);

  if (requireHardware && !hardware) {
    cdp.close();
    killActiveChrome();
    return {
      exitCode: 5,
      errorMessage: wantsWebGPU
        ? `--require-hardware set but the page does not run native WebGPU: ${renderer}`
        : `--require-hardware set but renderer is software: ${renderer}`,
      renderer,
      vendor,
      hardware,
      consoleErrors,
    };
  }

  // Chrome version
  let chromeVersion = 'unknown';
  try {
    const versionInfo = await cdp.send('Browser.getVersion');
    chromeVersion = versionInfo?.product ?? 'unknown';
  } catch {
    // ignore
  }

  // --no-blur: drop the login backdrop's blur and hide the overlay so it does
  // not composite. The style is document-level, so it survives re-renders.
  if (noBlur) {
    await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const style = document.createElement('style');
        style.setAttribute('data-bench-no-blur', '');
        style.textContent = \`
          .scene-layer, .scene-layer--blurred {
            filter: none !important;
            backdrop-filter: none !important;
          }
          .scene-layer--blurred .scene-canvas, .scene-canvas {
            filter: none !important;
            transform: none !important;
          }
          .app-root > :not(.scene-layer) {
            visibility: hidden !important;
          }
        \`;
        document.head.appendChild(style);
      })()`,
    });
  }

  await sleep(warmupSeconds * 1000);

  // Re-read the canvas backing after hydration settles so the recorded size is
  // the one used during sampling, not a pre-hydration default.
  try {
    const finalCanvas = await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const c = document.querySelector('canvas');
        if (!c || c.width <= 0) return null;
        return { width: c.width, height: c.height, dpr: window.devicePixelRatio };
      })()`,
      returnByValue: true,
    });
    if (finalCanvas?.result?.value) canvasInfo = finalCanvas.result.value;
  } catch {
    // keep the earlier sample
  }

  if (gpuCost) await cdp.send('Runtime.evaluate', { expression: '__glCost.start()' });

  // Inject sampler
  await cdp.send('Runtime.evaluate', {
    expression: `(() => {
      window.__simsis_bench = { frames: 0, times: [], last: performance.now(), running: true };
      const b = window.__simsis_bench;
      function loop() {
        if (!b.running) return;
        const now = performance.now();
        b.times.push(now - b.last);
        b.last = now;
        b.frames++;
        requestAnimationFrame(loop);
      }
      requestAnimationFrame(loop);
    })()`,
  });

  const benchStart = Date.now();

  if (!idle) {
    // 0–10 s: hold KeyW
    await cdp.send('Input.dispatchKeyEvent', {
      type: 'keyDown',
      code: 'KeyW',
      key: 'w',
      windowsVirtualKeyCode: 87,
      nativeVirtualKeyCode: 87,
    });

    await sleep(sampleMs / 3);

    await cdp.send('Input.dispatchKeyEvent', {
      type: 'keyUp',
      code: 'KeyW',
      key: 'w',
      windowsVirtualKeyCode: 87,
      nativeVirtualKeyCode: 87,
    });

    // 10–20 s: chat
    await cdp.send('Runtime.evaluate', {
      // The chat starts closed since TASK-106; a baseline from before has it open.
      expression: `(async () => {
        if (!document.querySelector('.chat-input')) {
          document.querySelector('#hud-chat-button')?.click();
          await new Promise((done) => setTimeout(done, 100));
        }
        document.querySelector('.chat-input')?.focus();
      })()`,
      awaitPromise: true,
    });
    await cdp.send('Input.insertText', { text: 'hi neighbors' });
    await cdp.send('Input.dispatchKeyEvent', {
      type: 'keyDown',
      code: 'Enter',
      key: 'Enter',
      windowsVirtualKeyCode: 13,
      nativeVirtualKeyCode: 13,
    });
    await cdp.send('Input.dispatchKeyEvent', {
      type: 'keyUp',
      code: 'Enter',
      key: 'Enter',
      windowsVirtualKeyCode: 13,
      nativeVirtualKeyCode: 13,
    });
    await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const el = document.querySelector('.chat-input');
        if (el) el.blur();
      })()`,
    });

    await sleep(sampleMs / 3);

    // final third: zoom
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mouseWheel',
      x: 720,
      y: 450,
      deltaX: 0,
      deltaY: -120,
    });

    await sleep(sampleMs / 6);

    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mouseWheel',
      x: 720,
      y: 450,
      deltaX: 0,
      deltaY: 120,
    });

    // Wait until 30 s total
    const elapsed = Date.now() - benchStart;
    if (elapsed < sampleMs) await sleep(sampleMs - elapsed);
  } else {
    await sleep(sampleMs);
  }

  // Stop sampler and collect results
  const sampleResult = await cdp.send('Runtime.evaluate', {
    expression: `(() => {
      const b = window.__simsis_bench;
      if (!b) return null;
      b.running = false;
      const times = b.times.slice();
      times.sort((a, c) => a - c);
      const n = times.length;
      if (n === 0) return { frames: 0, durationMs: 0, avgFps: 0, p50Ms: 0, p95Ms: 0, maxMs: 0 };
      const sum = times.reduce((a, c) => a + c, 0);
      const avgMs = sum / n;
      const p50 = times[Math.floor(n * 0.5)];
      const p95 = times[Math.floor(n * 0.95)];
      const max = times[n - 1];
      return {
        frames: b.frames,
        durationMs: sum,
        avgFps: 1000 / avgMs,
        p50Ms: p50,
        p95Ms: p95,
        maxMs: max,
      };
    })()`,
    returnByValue: true,
  });

  const sample = sampleResult?.result?.value;

  // --counters: dev-only hook; production builds expose nothing, so null.
  let countersValue = null;
  if (wantCounters) {
    try {
      const snap = await cdp.send('Runtime.evaluate', {
        expression: `(() => {
          const f = window.__simsisVisualFidelity;
          if (!f || typeof f.getSnapshot !== 'function') return null;
          const s = f.getSnapshot();
          return s ? { calls: s.calls, triangles: s.triangles, textures: s.textures } : null;
        })()`,
        returnByValue: true,
      });
      countersValue = snap?.result?.value ?? null;
    } catch {
      countersValue = null;
    }
  }

  const cost = gpuCost
    ? ((
        await cdp.send('Runtime.evaluate', {
          expression: '__glCost.report()',
          returnByValue: true,
        })
      )?.result?.value ?? null)
    : null;

  // --probe: evaluate each expression in the page after sampling. Any error,
  // exception or undefined result is recorded as null and never fails the run.
  const probeResults = probes && probes.length > 0 ? {} : null;
  if (probeResults) {
    for (const expr of probes) {
      let value = null;
      try {
        const res = await cdp.send('Runtime.evaluate', {
          expression: `(() => { try { return (${expr}); } catch { return null; } })()`,
          returnByValue: true,
        });
        if (!res?.exceptionDetails && res?.result?.value !== undefined) {
          value = res.result.value;
        }
      } catch {
        value = null;
      }
      probeResults[expr] = value;
    }
  }

  // --screenshot: capture after the sampling window (style already applied).
  let screenshotPath = null;
  if (screenshot && sample && sample.frames > 0) {
    try {
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
      await mkdir(dirname(screenshot), { recursive: true });
      await writeFile(screenshot, Buffer.from(shot.data, 'base64'));
      screenshotPath = screenshot;
    } catch (err) {
      cdp.close();
      killActiveChrome();
      return {
        exitCode: 8,
        errorMessage: `Screenshot failed: ${err.message}`,
        consoleErrors,
      };
    }
  }

  cdp.close();
  killActiveChrome();

  if (!sample || sample.frames === 0) {
    return {
      exitCode: 6,
      errorMessage: 'No frames produced during the sampling window.',
      renderer,
      vendor,
      hardware,
      consoleErrors,
    };
  }

  return {
    exitCode: 0,
    date: new Date().toISOString(),
    url,
    map: map ?? null,
    noBlur: !!noBlur,
    prefs: prefs ?? null,
    counters: countersValue,
    probes: probeResults,
    cost,
    warmupSeconds,
    sampleSeconds,
    screenshot: screenshotPath,
    run,
    chromeVersion,
    flags: chromeFlags,
    env: envLabels,
    renderer,
    vendor,
    hardware,
    adapter,
    requestedPowerPreference: powerPreference,
    headed,
    tier,
    css: [1440, 900],
    deviceScaleFactor: dpr,
    canvas: [canvasInfo.width, canvasInfo.height],
    devicePixelRatio: canvasInfo.dpr,
    scenario: idle ? ['idle'] : ['walk', 'chat', 'zoom'],
    frames: sample.frames,
    durationMs: Math.round(sample.durationMs),
    avgFps: Number(sample.avgFps.toFixed(1)),
    p50Ms: Number(sample.p50Ms.toFixed(1)),
    p95Ms: Number(sample.p95Ms.toFixed(1)),
    maxMs: Number(sample.maxMs.toFixed(1)),
    consoleErrors,
  };
}

main().catch((err) => {
  console.error('Unhandled error:', err);
  process.exit(1);
});
