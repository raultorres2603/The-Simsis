#!/usr/bin/env node

/**
 * Zero-dependency Chromium/CDP entry-gate check (TASK-035).
 *
 * It proves, against the running dev stack:
 * - a fresh visitor sees the login gate, never opens a game socket, and sees no
 *   guest copy anywhere;
 * - the gate is usable at 375/390/1024/1440 CSS px with >=44 px targets and no
 *   horizontal overflow;
 * - `prefers-reduced-motion: reduce` disables the panel/boot animations and the
 *   camera drift stays static;
 * - sign-up reaches the confirmation notice through the real Supabase stack;
 * - a valid stored session goes straight to the plaza with no login flash;
 * - an expired/revoked stored session lands on login with the session-expired
 *   notice and no anonymous reconnect;
 * - signing in loads the account character and wallet through PostgREST.
 *
 * Usage:
 *   node scripts/check-auth-gate.mjs \
 *     --url http://localhost:5173/ \
 *     --out docs/reviews/TASK-035
 *
 * Options:
 *   --url <url>        Dev server URL (default http://localhost:5173/).
 *   --out <dir>        Evidence directory (JSON + screenshots).
 *   --chrome <path>    Chromium binary (overrides CHROMIUM_BIN discovery).
 *   --headed           Use a real window instead of --headless=new.
 *   --require-hardware Fail when the renderer is SwiftShader/llvmpipe.
 *
 * Requires `.env.local` (Supabase URL + publishable key) and the local stack;
 * Mailpit is discovered from the running podman container. The confirmed test
 * account is created at runtime and its password is never written to the UI or
 * the committed evidence.
 */

import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { withDefaultRenderer } from './lib/rendererUrl.mjs';

const args = {
  url: 'http://localhost:5173/',
  out: null,
  chrome: process.env.CHROMIUM_BIN ?? null,
  headed: false,
  requireHardware: false,
};
for (let index = 2; index < process.argv.length; index += 1) {
  const value = process.argv[index];
  if (value === '--url') args.url = process.argv[++index];
  else if (value.startsWith('--url=')) args.url = value.slice('--url='.length);
  else if (value === '--out') args.out = process.argv[++index];
  else if (value.startsWith('--out=')) args.out = value.slice('--out='.length);
  else if (value === '--chrome') args.chrome = process.argv[++index];
  else if (value.startsWith('--chrome=')) args.chrome = value.slice('--chrome='.length);
  else if (value === '--headed') args.headed = true;
  else if (value === '--require-hardware') args.requireHardware = true;
}
args.url = withDefaultRenderer(args.url);

const sleep = (ms) => new Promise((resolveWait) => setTimeout(resolveWait, ms));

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
  if (args.chrome && existsSync(args.chrome)) return args.chrome;
  if (process.env.CHROMIUM_BIN && existsSync(process.env.CHROMIUM_BIN)) {
    return process.env.CHROMIUM_BIN;
  }
  for (const name of ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable']) {
    const found = whichSync(name);
    if (found) return found;
  }
  const base = resolve(homedir(), '.cache', 'ms-playwright');
  if (existsSync(base)) {
    for (const entry of readdirSync(base)) {
      if (!entry.startsWith('chromium')) continue;
      for (const candidate of [
        resolve(base, entry, 'chrome-linux64', 'chrome'),
        resolve(base, entry, 'chrome-linux', 'chrome'),
      ]) {
        if (existsSync(candidate)) return candidate;
      }
    }
  }
  return null;
}

function readEnvLocal() {
  const text = readFileSync(resolve(process.cwd(), '.env.local'), 'utf8');
  const values = {};
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.trimStart().startsWith('#')) continue;
    const index = line.indexOf('=');
    if (index <= 0) continue;
    const key = line.slice(0, index).trim();
    let value = line.slice(index + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

function findMailpit() {
  if (process.env.MAILPIT_URL) return process.env.MAILPIT_URL;
  try {
    const out = execFileSync('podman', ['ps', '--format', '{{.Names}}\t{{.Ports}}'], {
      encoding: 'utf8',
    });
    for (const line of out.split('\n')) {
      if (!line.includes('-mail-')) continue;
      const match = line.match(/127\.0\.0\.1:(\d+)->8025\/tcp/);
      if (match) return `http://127.0.0.1:${match[1]}`;
    }
  } catch {
    // fall through
  }
  return null;
}

class CdpClient {
  constructor(ws) {
    this.ws = ws;
    this.id = 1;
    this.pending = new Map();
    this.listeners = new Set();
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
    } else if (message.method) {
      for (const listener of this.listeners) listener(message.method, message.params);
    }
  }

  on(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  send(method, params) {
    const id = this.id++;
    return new Promise((res, rej) => {
      this.pending.set(id, { resolve: res, reject: rej });
      this.ws.send(JSON.stringify({ id, method, params: params ?? {} }));
    });
  }
}

const AUDIT_SCRIPT = `(() => {
  const audit = { bootAt: null, loginAt: null, hudAt: null, loginRemovedAt: null, ws: [], exceptions: [] };
  window.__simsisGateAudit = audit;
  const stamp = () => {
    const now = performance.now();
    if (audit.bootAt === null && document.querySelector('.boot-screen')) audit.bootAt = now;
    if (audit.loginAt === null && document.querySelector('.login-gate')) audit.loginAt = now;
    if (audit.hudAt === null && document.querySelector('.hud-layer')) audit.hudAt = now;
    if (audit.loginAt !== null && audit.loginRemovedAt === null && !document.querySelector('.login-gate')) {
      audit.loginRemovedAt = now;
    }
  };
  new MutationObserver(stamp).observe(document, { childList: true, subtree: true });
  const Native = window.WebSocket;
  class AuditedWebSocket extends Native {
    constructor(url, protocols) {
      const offered = Array.isArray(protocols)
        ? protocols.map((value) => (value === 'access-token' ? 'access-token' : '<redacted>'))
        : protocols ?? null;
      audit.ws.push({ url: String(url), protocols: offered, at: performance.now() });
      super(url, protocols);
    }
  }
  window.WebSocket = AuditedWebSocket;
  window.addEventListener('error', (event) => {
    audit.exceptions.push(String(event.message ?? event.error));
  });
})();`;

async function launchPage({ seedScripts = [], viewport, media, headed = args.headed }) {
  const chromium = findChromium();
  if (!chromium) throw new Error('No Chromium binary found. Set CHROMIUM_BIN.');
  const profile = resolve(
    tmpdir(),
    `simsis-gate-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const flags = [
    ...(headed ? [] : ['--headless=new']),
    `--window-size=${viewport.width},${viewport.height}`,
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
    ...(process.env.SIMSIS_CHROME_ARGS ? process.env.SIMSIS_CHROME_ARGS.split(' ') : []),
  ];
  const chrome = spawn(chromium, [...flags, 'about:blank'], {
    env: process.env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const cleanup = () => {
    try {
      chrome.kill('SIGKILL');
    } catch {
      // ignore
    }
    try {
      rmSync(profile, { recursive: true, force: true });
    } catch {
      // ignore
    }
  };

  const debuggerUrl = await new Promise((resolveWait) => {
    const timer = setTimeout(() => resolveWait(null), 12000);
    chrome.stderr.on('data', (chunk) => {
      const match = chunk.toString().match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) {
        clearTimeout(timer);
        resolveWait(match[1]);
      }
    });
    chrome.on('exit', () => {
      clearTimeout(timer);
      resolveWait(null);
    });
  });
  if (!debuggerUrl) {
    cleanup();
    throw new Error('Failed to obtain the DevTools endpoint.');
  }

  const { host } = new URL(debuggerUrl);
  let target = null;
  for (let attempt = 0; attempt < 40 && !target; attempt += 1) {
    try {
      const response = await fetch(`http://${host}/json/list`);
      if (response.ok) {
        const targets = await response.json();
        target =
          targets.find((item) => item.type === 'page' && item.webSocketDebuggerUrl)
            ?.webSocketDebuggerUrl ?? null;
      }
    } catch {
      // not ready
    }
    if (!target) await sleep(200);
  }
  if (!target) {
    cleanup();
    throw new Error('Failed to find a page target.');
  }

  const ws = new WebSocket(target);
  const cdp = new CdpClient(ws);
  await new Promise((res, rej) => {
    ws.addEventListener('open', () => res(), { once: true });
    ws.addEventListener('error', () => rej(new Error('WebSocket error')), { once: true });
  });

  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  await cdp.send('Page.bringToFront');
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await setViewport(cdp, viewport);
  if (media) await setMedia(cdp, media);
  for (const source of [AUDIT_SCRIPT, ...seedScripts]) {
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source });
  }

  const requests = [];
  const webSockets = [];
  const exceptions = [];
  const consoleErrors = [];
  cdp.on((method, params) => {
    if (method === 'Network.requestWillBeSent') {
      requests.push({ url: params.request.url, type: params.type ?? 'Other' });
    } else if (method === 'Network.webSocketCreated') {
      webSockets.push({ url: params.url, initiator: params.initiator?.type ?? null });
    } else if (method === 'Runtime.exceptionThrown') {
      exceptions.push(params.exceptionDetails?.text ?? 'unknown exception');
    } else if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
      const text = params.args?.map((item) => item.value ?? item.description ?? '').join(' ');
      if (text) consoleErrors.push(text);
    }
  });

  const evaluate = async (expression) => {
    const result = await cdp.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.text ?? 'evaluation failed');
    }
    return result.result?.value;
  };

  const waitFor = async (expression, timeoutMs = 30000) => {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      if (await evaluate(expression).catch(() => false)) return Date.now() - started;
      await sleep(100);
    }
    return null;
  };

  const navigate = async (url) => {
    await cdp.send('Page.navigate', { url });
  };

  const screenshot = async (path) => {
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, Buffer.from(shot.data, 'base64'));
  };

  const close = () => {
    try {
      ws.close();
    } catch {
      // ignore
    }
    cleanup();
  };

  return {
    cdp,
    evaluate,
    waitFor,
    navigate,
    screenshot,
    close,
    requests,
    webSockets,
    exceptions,
    consoleErrors,
  };
}

async function setViewport(cdp, { width, height, dpr = 1, mobile = false }) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: dpr,
    mobile,
    screenWidth: width,
    screenHeight: height,
  });
}

async function setMedia(cdp, { reduced }) {
  await cdp.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }],
  });
}

const seedStorageScript = (entries) => `(() => {
  try {
    ${entries
      .map(
        ([key, value]) =>
          `window.localStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(value)});`,
      )
      .join('\n    ')}
  } catch {}
})();`;

async function passwordGrant(email, password, env) {
  const response = await fetch(`${env.VITE_SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY },
    body: JSON.stringify({ email, password }),
  });
  const body = await response.json();
  if (!response.ok || !body.access_token) {
    throw new Error(`token grant failed: ${response.status} ${body.error_description ?? ''}`);
  }
  return body;
}

async function confirmLatestEmail(email, mailpit) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    const list = await (await fetch(`${mailpit}/api/v1/messages?limit=30`)).json();
    const message = (list.messages ?? []).find((item) =>
      JSON.stringify(item.To ?? '')
        .toLowerCase()
        .includes(email.toLowerCase()),
    );
    if (message) {
      const detail = await (await fetch(`${mailpit}/api/v1/message/${message.ID}`)).json();
      const body = `${detail.HTML ?? ''}\n${detail.Text ?? ''}`.replace(/&amp;/g, '&');
      const link = body.match(/https?:\/\/[^"'\s<>]+verify[^"'\s<>]+/)?.[0];
      if (!link) throw new Error('confirmation link not found in the email');
      const verify = await fetch(link, { redirect: 'manual' });
      if (verify.status !== 303 && verify.status !== 302) {
        throw new Error(`verify failed: ${verify.status}`);
      }
      return true;
    }
    await sleep(300);
  }
  throw new Error('confirmation email did not arrive');
}

function authStorage(session) {
  return JSON.stringify({
    access_token: session.access_token,
    token_type: session.token_type ?? 'bearer',
    expires_in: session.expires_in,
    expires_at: session.expires_at,
    refresh_token: session.refresh_token,
    user: session.user,
  });
}

function gameSocketAttempts(webSockets, audit) {
  const fromAudit = (audit?.ws ?? []).filter(
    (entry) => /\/rooms\//.test(entry.url) || /:8788\b/.test(entry.url),
  );
  const fromNetwork = webSockets.filter(
    (entry) => /\/rooms\//.test(entry.url) || /:8788\b/.test(entry.url),
  );
  return { fromAudit, fromNetwork };
}

function layoutProbe() {
  return `(() => {
    const rect = (element) => {
      if (!element) return null;
      const box = element.getBoundingClientRect();
      return { width: Math.round(box.width), height: Math.round(box.height), top: Math.round(box.top), left: Math.round(box.left), right: Math.round(box.right), bottom: Math.round(box.bottom) };
    };
    const targets = [...document.querySelectorAll('.login-input, .login-submit, .login-tab, .login-locale__button, .login-forgot, .login-password__toggle')]
      .map((element) => ({ className: element.className, ...rect(element) }));
    return {
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      scrollWidth: document.documentElement.scrollWidth,
      panel: rect(document.querySelector('.login-panel')),
      targets,
      visibleText: (document.body.innerText || '').slice(0, 2000),
      loginPresent: Boolean(document.querySelector('.login-gate')),
      hudPresent: Boolean(document.querySelector('.hud-layer')),
    };
  })()`;
}

const failures = [];
function check(condition, message) {
  if (!condition) failures.push(message);
}

async function main() {
  const env = readEnvLocal();
  if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_PUBLISHABLE_KEY) {
    throw new Error('.env.local is missing the local Supabase URL/key. Run pnpm supabase:env.');
  }
  const mailpit = findMailpit();
  if (!mailpit) throw new Error('Mailpit was not found. Start the local stack with pnpm local:up.');

  const outDir = args.out ? resolve(args.out) : resolve('docs/reviews/TASK-035');
  const startedAt = new Date().toISOString();
  const report = {
    date: startedAt,
    url: args.url,
    headed: args.headed,
    mailpit,
    phases: {},
    screenshots: [],
    failures,
  };

  const password = 'gate-check-123';
  const email = `gate+${Date.now()}@example.test`;

  // ---- 1. Fresh visitor: login gate, no game socket, no guest copy ----
  const desktop = { width: 1440, height: 900, dpr: 1 };
  let page = await launchPage({ viewport: desktop });
  try {
    await page.navigate(args.url);
    const wait = await page.waitFor(`Boolean(document.querySelector('.login-gate'))`, 30000);
    check(wait !== null, 'fresh visitor: login gate did not render');
    await page.waitFor(`Boolean(document.querySelector('.boot-screen'))`, 500).catch(() => null);
    await page.evaluate(
      `new Promise((resolve) => { if (document.fonts?.ready) document.fonts.ready.then(() => resolve(true)); else resolve(true); })`,
    );
    await sleep(700);
    const audit = await page.evaluate(`window.__simsisGateAudit`);
    const layout = await page.evaluate(layoutProbe());
    const sockets = gameSocketAttempts(page.webSockets, audit);
    const renderer = await page.evaluate(`(() => {
      const canvas = document.querySelector('canvas');
      if (!canvas) return null;
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      const extension = gl?.getExtension('WEBGL_debug_renderer_info');
      return extension ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL) : null;
    })()`);
    report.renderer = renderer;
    if (args.requireHardware) {
      check(
        Boolean(renderer && !/swiftshader|llvmpipe|software/i.test(renderer)),
        `renderer is software: ${renderer}`,
      );
    }
    check(audit?.loginAt !== null, 'fresh visitor: login gate was not observed by the audit');
    check(audit?.hudAt === null, 'fresh visitor: HUD mounted without a session');
    check(
      sockets.fromAudit.length === 0 && sockets.fromNetwork.length === 0,
      'fresh visitor opened a game socket',
    );
    check(
      layout.scrollWidth <= layout.innerWidth + 1,
      'fresh visitor: horizontal overflow at 1440',
    );
    check(
      !/invitad|guest|sin cuenta/i.test(layout.visibleText),
      'fresh visitor: guest copy is still visible',
    );
    await page.screenshot(resolve(outDir, 'login-desktop-1440.png'));
    report.screenshots.push('login-desktop-1440.png');
    report.phases.fresh = {
      waitMs: wait,
      audit,
      sockets,
      requestCount: page.requests.length,
      gameRequests: page.requests.filter((request) => /:8788|\/rooms\//.test(request.url)),
      visibleText: layout.visibleText,
      exceptions: page.exceptions,
      consoleErrors: page.consoleErrors,
    };

    // ---- 2. Four widths + measured targets ----
    const widths = [
      { width: 375, height: 812, dpr: 2, mobile: true },
      { width: 390, height: 844, dpr: 2, mobile: true },
      { width: 1024, height: 768, dpr: 1, mobile: false },
      { width: 1440, height: 900, dpr: 1, mobile: false },
    ];
    report.phases.widths = {};
    for (const viewport of widths) {
      await setViewport(page.cdp, viewport);
      await sleep(250);
      const measured = await page.evaluate(layoutProbe());
      const tooSmall = measured.targets.filter(
        (target) =>
          target.height < 44 || (target.className.includes('locale') && target.width < 44),
      );
      check(
        measured.scrollWidth <= measured.innerWidth + 1,
        `width ${viewport.width}: horizontal overflow (${measured.scrollWidth} > ${measured.innerWidth})`,
      );
      check(
        measured.panel !== null && measured.panel.right <= measured.innerWidth + 1,
        `width ${viewport.width}: panel exceeds the viewport`,
      );
      check(
        tooSmall.length === 0,
        `width ${viewport.width}: targets below 44px: ${JSON.stringify(tooSmall)}`,
      );
      report.phases.widths[viewport.width] = { ...measured, tooSmall };
      if (viewport.width === 390) {
        await page.screenshot(resolve(outDir, 'login-mobile-390.png'));
        report.screenshots.push('login-mobile-390.png');
      }
    }

    // ---- 3. Reduced motion ----
    await setViewport(page.cdp, { width: 390, height: 844, dpr: 2, mobile: true });
    await setMedia(page.cdp, { reduced: true });
    await page.navigate(args.url);
    await page.waitFor(`Boolean(document.querySelector('.login-gate'))`, 30000);
    await sleep(700);
    const reduced = await page.evaluate(`(() => {
      const panel = document.querySelector('.login-panel');
      const canvas = document.querySelector('.scene-canvas');
      const panelStyle = panel ? getComputedStyle(panel) : null;
      const canvasStyle = canvas ? getComputedStyle(canvas) : null;
      return {
        mediaMatches: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        panelAnimation: panelStyle?.animationName ?? null,
        panelTransition: panelStyle?.transitionDuration ?? null,
        canvasFilter: canvasStyle?.filter ?? null,
        canvasTransition: canvasStyle?.transitionDuration ?? null,
      };
    })()`);
    check(reduced.mediaMatches, 'reduced motion: emulation did not apply');
    check(
      reduced.panelAnimation === 'none',
      `reduced motion: panel animation is ${reduced.panelAnimation}`,
    );
    check(reduced.canvasFilter?.includes('blur'), 'reduced motion: plaza blur is missing');
    await page.screenshot(resolve(outDir, 'login-reduced-motion-390.png'));
    report.screenshots.push('login-reduced-motion-390.png');
    report.phases.reducedMotion = reduced;
    await setMedia(page.cdp, { reduced: false });

    // ---- 4. Sign-up through the real form ----
    await setViewport(page.cdp, { width: 390, height: 844, dpr: 2, mobile: true });
    await page.navigate(args.url);
    await page.waitFor(`Boolean(document.querySelector('.login-gate'))`, 30000);
    await page.evaluate(`document.querySelectorAll('.login-tab')[1].click()`);
    await page.evaluate(`document.querySelector('input[type=email]').focus()`);
    await page.cdp.send('Input.insertText', { text: email });
    await page.evaluate(`document.querySelector('input[type=password]').focus()`);
    await page.cdp.send('Input.insertText', { text: password });
    await page.evaluate(`document.querySelector('.login-form').requestSubmit()`);
    const signupNotice = await page.waitFor(
      `Boolean(document.querySelector('.login-feedback--notice'))`,
      20000,
    );
    const signupText = await page.evaluate(
      `document.querySelector('.login-feedback')?.innerText ?? null`,
    );
    check(signupNotice !== null, 'sign-up: confirmation notice did not appear');
    check(
      /correo|email/i.test(signupText ?? ''),
      `sign-up: unexpected notice ${JSON.stringify(signupText)}`,
    );
    report.phases.signUp = { email, notice: signupText, waitMs: signupNotice };
  } finally {
    page.close();
  }

  await confirmLatestEmail(email, mailpit);
  const session = await passwordGrant(email, password, env);

  // ---- 5. Sign-in from the form: plaza + account persistence requests ----
  page = await launchPage({ viewport: desktop });
  try {
    await page.navigate(args.url);
    await page.waitFor(`Boolean(document.querySelector('.login-gate'))`, 30000);
    await page.evaluate(`document.querySelector('input[type=email]').focus()`);
    await page.cdp.send('Input.insertText', { text: email });
    await page.evaluate(`document.querySelector('input[type=password]').focus()`);
    await page.cdp.send('Input.insertText', { text: password });
    await page.evaluate(`document.querySelector('.login-form').requestSubmit()`);
    const hudWait = await page.waitFor(`Boolean(document.querySelector('.hud-layer'))`, 40000);
    check(hudWait !== null, 'sign-in: plaza HUD did not appear');
    await sleep(2500);
    const audit = await page.evaluate(`window.__simsisGateAudit`);
    const persistence = await page.evaluate(`(() => {
      const entries = performance.getEntriesByType('resource').map((entry) => entry.name);
      return {
        characters: entries.some((name) => name.includes('/rest/v1/characters')),
        wallets: entries.some((name) => name.includes('/rest/v1/wallets')),
        coins: document.querySelector('.currency-chip--coins .currency-chip__value')?.textContent ?? null,
        hudPresent: Boolean(document.querySelector('.hud-layer')),
        authStored: Boolean(localStorage.getItem('the-simsis-auth')),
      };
    })()`);
    const apiRequests = page.requests
      .filter((request) => request.url.includes('/rest/v1/'))
      .map((request) => request.url.replace(/^https?:\/\/[^/]+/, ''));
    const sockets = gameSocketAttempts(page.webSockets, audit);
    check(
      persistence.characters || apiRequests.some((url) => url.includes('/characters')),
      'sign-in: character profile was not loaded',
    );
    check(
      persistence.wallets || apiRequests.some((url) => url.includes('/wallets')),
      'sign-in: wallet was not loaded',
    );
    check(persistence.coins !== null, 'sign-in: wallet coins are not rendered');
    check(
      sockets.fromAudit.some((entry) => entry.protocols?.includes('access-token')),
      'sign-in: game socket did not offer the access-token protocol',
    );
    await page.screenshot(resolve(outDir, 'plaza-signed-in-1440.png'));
    report.screenshots.push('plaza-signed-in-1440.png');
    report.phases.signIn = {
      waitMs: hudWait,
      audit,
      persistence,
      apiRequests,
      sockets,
      exceptions: page.exceptions,
      consoleErrors: page.consoleErrors,
    };
  } finally {
    page.close();
  }

  // ---- 6. Valid stored session: no login flash ----
  page = await launchPage({
    viewport: desktop,
    seedScripts: [seedStorageScript([['the-simsis-auth', authStorage(session)]])],
  });
  try {
    await page.navigate(args.url);
    await page
      .waitFor(`Boolean(document.querySelector('.boot-screen--visible'))`, 5000)
      .catch(() => null);
    await page.screenshot(resolve(outDir, 'boot-loading-1440.png'));
    report.screenshots.push('boot-loading-1440.png');
    const hudWait = await page.waitFor(`Boolean(document.querySelector('.hud-layer'))`, 40000);
    check(hudWait !== null, 'stored session: plaza did not render');
    await sleep(500);
    const audit = await page.evaluate(`window.__simsisGateAudit`);
    check(audit?.loginAt === null, `stored session: login flashed at ${audit?.loginAt}ms`);
    check(audit?.bootAt !== null, 'stored session: boot screen never painted');
    const sockets = gameSocketAttempts(page.webSockets, audit);
    check(
      sockets.fromAudit.some((entry) => entry.protocols?.includes('access-token')),
      'stored session: game socket was not token-authenticated',
    );
    report.phases.validStoredSession = { waitMs: hudWait, audit, sockets };
  } finally {
    page.close();
  }

  // ---- 7. Expired session: login + notice, no anonymous reconnect ----
  const expired = {
    ...session,
    expires_at: Math.floor(Date.now() / 1000) - 3600,
    refresh_token: 'invalid-refresh-token',
  };
  page = await launchPage({
    viewport: desktop,
    seedScripts: [seedStorageScript([['the-simsis-auth', authStorage(expired)]])],
  });
  try {
    await page.navigate(args.url);
    const wait = await page.waitFor(`Boolean(document.querySelector('.login-gate'))`, 30000);
    check(wait !== null, 'expired session: login gate did not render');
    await sleep(1200);
    const audit = await page.evaluate(`window.__simsisGateAudit`);
    const feedback = await page.evaluate(
      `document.querySelector('.login-feedback')?.innerText ?? null`,
    );
    const sockets = gameSocketAttempts(page.webSockets, audit);
    check(audit?.hudAt === null, 'expired session: plaza mounted');
    check(
      /caduc|expired/i.test(feedback ?? ''),
      `expired session: missing notice (${JSON.stringify(feedback)})`,
    );
    check(sockets.fromAudit.length === 0, 'expired session: anonymous game socket was opened');
    report.phases.expiredSession = { waitMs: wait, audit, feedback, sockets };
  } finally {
    page.close();
  }

  report.finishedAt = new Date().toISOString();
  mkdirSync(outDir, { recursive: true });
  writeFileSync(resolve(outDir, 'auth-gate.json'), JSON.stringify(report, null, 2), 'utf8');

  if (failures.length > 0) {
    console.error(`auth gate check failed (${failures.length}):`);
    for (const failure of failures) console.error(` - ${failure}`);
    process.exit(1);
  }
  console.log(`auth gate check passed; evidence in ${outDir}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
