#!/usr/bin/env node
/**
 * Committed Chromium/CDP interaction check for TASK-009.
 *
 * It launches a headless Chromium, opens a desktop tab and a mobile tab, then:
 * - starts a Wave, sends chat, and checks the talk overlay stops the Wave;
 * - clicks a bench, checks the radial menu and its localized label;
 * - clicks Sit, then stands immediately and checks the server broadcast, the
 *   cleared badge, and the active `StandUp` clip (the sit throttle must not
 *   apply to `stand`);
 * - sits again, checks the active `SitDown` then `Sitting` clips, and samples
 *   the local position to assert a smooth eased approach → seat path with no
 *   jump and a final seat-centre match;
 * - confirms the Wave button is disabled while seated and sends no emote;
 * - sends a chat message and checks the speech bubble;
 * - checks the second tab sees the first player's seated badge;
 * - stands the desktop player, samples the seat → approach path, asserts the
 *   click target is not applied until the transition completes, and repeats the
 *   sit flow on the mobile viewport;
 * - captures mid-transition and seated screenshots when --out is passed and
 *   reports console errors.
 *
 * The active-clip checks use the dev-only `__simsisActionDebug` and
 * `__simsisWaveDebug` hooks that CharacterModel registers for the local
 * character, so the stack must run the Vite dev server.
 *
 * Usage:
 *   node scripts/browser-interaction-check.mjs \
 *     [--url http://localhost:5173/] \
 *     [--out docs/reviews/TASK-009] \
 *     [--chrome /path/to/chrome]
 *
 * Environment:
 *   CHROMIUM_BIN  Override the Chromium/Chrome binary path.
 *
 * The stack must be running (`podman compose up --build -d`). This is not part
 * of `pnpm check`; it is a local integration probe, not a performance test.
 */

import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const THREE = await import(
  new URL('../apps/web/node_modules/three/build/three.module.js', import.meta.url)
);

const args = {
  url: 'http://localhost:5173/',
  out: null,
  chrome: process.env.CHROMIUM_BIN ?? null,
};
for (let index = 2; index < process.argv.length; index += 1) {
  const value = process.argv[index];
  if (value === '--url') args.url = process.argv[++index];
  else if (value.startsWith('--url=')) args.url = value.slice('--url='.length);
  else if (value === '--out') args.out = process.argv[++index];
  else if (value.startsWith('--out=')) args.out = value.slice('--out='.length);
  else if (value === '--chrome') args.chrome = process.argv[++index];
  else if (value.startsWith('--chrome=')) args.chrome = value.slice('--chrome='.length);
}

const sleep = (ms) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms));

function which(name) {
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
  for (const name of ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable']) {
    const found = which(name);
    if (found) return found;
  }
  const home = homedir();
  if (home) {
    const base = resolve(home, '.cache', 'ms-playwright');
    if (existsSync(base)) {
      for (const entry of readdirSync(base)) {
        if (!entry.startsWith('chromium')) continue;
        for (const relative of [
          ['chrome-linux64', 'chrome'],
          ['chrome-linux', 'chrome'],
          ['chrome-headless-shell-linux', 'chrome-headless-shell'],
        ]) {
          const candidate = resolve(base, entry, ...relative);
          if (existsSync(candidate)) return candidate;
        }
      }
    }
  }
  return null;
}

class Cdp {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.nextId = 1;
    this.pending = new Map();
    this.events = new Map();
    this.ws.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (message.id) {
        const pending = this.pending.get(message.id);
        if (!pending) return;
        this.pending.delete(message.id);
        if (message.error) pending.reject(new Error(message.error.message));
        else pending.resolve(message.result);
        return;
      }
      for (const listener of this.events.get(message.method) ?? []) listener(message.params);
    });
  }

  async open() {
    if (this.ws.readyState === WebSocket.OPEN) return;
    await new Promise((resolvePromise, reject) => {
      this.ws.addEventListener('open', resolvePromise, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolvePromise, reject) => {
      this.pending.set(id, { resolve: resolvePromise, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  on(method, listener) {
    const list = this.events.get(method) ?? [];
    list.push(listener);
    this.events.set(method, list);
  }

  close() {
    this.ws.close();
  }
}

function benchScreenPoint(x, z, width, height) {
  const target = new THREE.Vector3(0.8 * 0.32, 0.4, 5.4 * 0.32);
  const position = target.clone().add(new THREE.Vector3(23, 27, 23));
  const camera = new THREE.OrthographicCamera(
    -width / 2,
    width / 2,
    height / 2,
    -height / 2,
    0.1,
    200,
  );
  camera.position.copy(position);
  camera.zoom = width < 720 ? Math.min(width / 20, height / 24) : Math.min(width / 33, height / 25);
  camera.lookAt(target);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  const projected = new THREE.Vector3(x, 0, z).project(camera);
  return {
    x: (projected.x * 0.5 + 0.5) * width,
    y: (-projected.y * 0.5 + 0.5) * height,
  };
}

async function waitFor(check, timeoutMs, label) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const value = await check();
    if (value) return value;
    await sleep(100);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function createPage(port, url) {
  const response = await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(url)}`, {
    method: 'PUT',
  });
  if (!response.ok) throw new Error(`Could not create a CDP page: HTTP ${response.status}`);
  return response.json();
}

async function connectPage(page, viewport, url) {
  const cdp = new Cdp(page.webSocketDebuggerUrl);
  await cdp.open();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  await cdp.send('Log.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: viewport.width,
    height: viewport.height,
    deviceScaleFactor: viewport.dpr,
    mobile: viewport.mobile,
  });

  const errors = [];
  const sentFrames = [];
  const receivedFrames = [];
  cdp.on('Runtime.exceptionThrown', (params) => {
    errors.push(`exception: ${params.exceptionDetails?.text ?? 'unknown'}`);
  });
  cdp.on('Log.entryAdded', (params) => {
    if (params.entry?.level === 'error') errors.push(`console: ${params.entry.text}`);
  });
  cdp.on('Network.webSocketFrameSent', (params) => {
    sentFrames.push(params.response.payloadData);
  });
  cdp.on('Network.webSocketFrameReceived', (params) => {
    receivedFrames.push(params.response.payloadData);
  });

  await cdp.send('Page.navigate', { url });
  await sleep(5000);
  await waitFor(
    () =>
      evaluate(
        cdp,
        `!!document.querySelector('.scene-canvas') && !!document.querySelector('.hud-chat')`,
      ),
    10000,
    'the app shell',
  );
  return { cdp, errors, sentFrames, receivedFrames, viewport };
}

async function evaluate(cdp, expression) {
  const result = await cdp.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  return result.result.value;
}

async function click(cdp, x, y) {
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

function screenPointForVisibleBench(cdp, viewport) {
  const candidates = [
    ['bench-0', 0.2, 7.7],
    ['bench-1', 7.6, 1.9],
    ['bench-2', -4.9, 6.5],
  ];
  return waitFor(
    async () => {
      for (const [id, x, z] of candidates) {
        const point = benchScreenPoint(x, z, viewport.width, viewport.height);
        const target = await evaluate(
          cdp,
          `(() => {
            const el = document.elementFromPoint(${point.x}, ${point.y});
            return el ? el.tagName : null;
          })()`,
        );
        if (target === 'CANVAS') return { id, ...point };
      }
      return null;
    },
    5000,
    'a clickable bench',
  );
}

async function openMenuAndSit(page, options = {}) {
  const bench = await screenPointForVisibleBench(page.cdp, page.viewport);
  await click(page.cdp, bench.x, bench.y);

  const menu = await waitFor(
    async () => {
      const value = await evaluate(
        page.cdp,
        `(() => {
          const menu = document.querySelector('.action-menu');
          const item = document.querySelector('.action-menu__item');
          if (!menu || !item) return null;
          const rect = item.getBoundingClientRect();
          return {
            label: item.getAttribute('aria-label'),
            x: rect.x + rect.width / 2,
            y: rect.y + rect.height / 2,
          };
        })()`,
      );
      return value;
    },
    5000,
    'the action menu',
  );

  if (!menu.label) {
    throw new Error('The action menu item has no accessible label');
  }

  const menuShot = await page.cdp.send('Page.captureScreenshot', { format: 'png' });
  if (args.out) {
    writeFileSync(
      join(args.out, `action-menu-${page.viewport.name}.png`),
      Buffer.from(menuShot.data, 'base64'),
    );
  }

  if (options.beforeSit) await options.beforeSit();

  const sitFramesBefore = page.sentFrames.length;
  await click(page.cdp, menu.x, menu.y);
  const sitFrame = await waitFor(
    async () =>
      page.sentFrames
        .slice(sitFramesBefore)
        .find((payload) => payload.includes('"actionId":"sit"')) ?? null,
    20000,
    'the sit action frame',
  );
  if (!sitFrame.includes('"objectId":"bench-')) {
    throw new Error(`Unexpected sit frame: ${sitFrame}`);
  }

  await waitFor(
    async () => evaluate(page.cdp, `!!document.querySelector('.avatar-tag .action-indicator')`),
    5000,
    'the seated badge',
  );

  return { bench, menuLabel: menu.label, sitFrame };
}

async function sendChat(page, message) {
  const submitted = await evaluate(
    page.cdp,
    `(() => {
      const input = document.querySelector('.chat-input');
      const form = document.querySelector('.chat-composer');
      if (!input || !form) return false;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, ${JSON.stringify(message)});
      input.dispatchEvent(new Event('input', { bubbles: true }));
      form.requestSubmit();
      return true;
    })()`,
  );
  if (!submitted) throw new Error('Chat composer was not available');
  return waitFor(
    async () =>
      evaluate(page.cdp, `document.querySelector('.speech-bubble__content')?.textContent ?? null`),
    5000,
    'the speech bubble',
  );
}

async function readActionState(page) {
  return evaluate(
    page.cdp,
    `window.__simsisActionDebug ? window.__simsisActionDebug.getState() : null`,
  );
}

async function waitForActionState(page, state, timeoutMs, label) {
  return waitFor(
    async () => {
      const value = await readActionState(page);
      return value && value.state === state ? value : null;
    },
    timeoutMs,
    label,
  );
}

async function waitForActionClip(page, clip, timeoutMs, label) {
  return waitFor(
    async () => {
      const value = await readActionState(page);
      return value && value.clip === clip ? value : null;
    },
    timeoutMs,
    label,
  );
}

async function waitForDebugHooks(page) {
  await waitFor(
    async () =>
      evaluate(
        page.cdp,
        `!!window.__simsisWaveDebug && !!window.__simsisActionDebug && !!window.__simsisLocalPlayerDebug`,
      ),
    20000,
    'the local character debug hooks',
  );
}

async function readLocalSample(page) {
  return evaluate(
    page.cdp,
    `(() => {
      const local = window.__simsisLocalPlayerDebug;
      const action = window.__simsisActionDebug;
      return {
        position: local?.getPosition() ?? null,
        rotation: local?.getRotation() ?? null,
        transition: local?.getTransition() ?? null,
        visualOffsetY: local?.getVisualOffsetY() ?? null,
        seated: local?.isSeated() ?? null,
        clickTarget: local?.getClickTarget() ?? null,
        action: action?.getState() ?? null,
      };
    })()`,
  );
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function distanceToSegment(point, start, end) {
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  const lengthSq = dx * dx + dz * dz;
  if (lengthSq < 1e-9) return distance(point, start);
  const projection = Math.min(
    1,
    Math.max(0, ((point.x - start.x) * dx + (point.z - start.z) * dz) / lengthSq),
  );
  return distance(point, {
    x: start.x + dx * projection,
    z: start.z + dz * projection,
  });
}

function maxStep(samples) {
  let max = 0;
  for (let index = 1; index < samples.length; index += 1) {
    const previous = samples[index - 1]?.position;
    const current = samples[index]?.position;
    if (!previous || !current) continue;
    max = Math.max(max, distance(previous, current));
  }
  return max;
}

async function sampleUntil(page, predicate, timeoutMs, label, onSample) {
  const samples = [];
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const sample = await readLocalSample(page);
    if (sample?.position) {
      samples.push(sample);
      await onSample?.(sample, samples);
    }
    if (predicate(sample)) return samples;
    await sleep(80);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function startWave(page) {
  const button = await evaluate(
    page.cdp,
    `(() => {
      const el = document.querySelector('.emote-button');
      if (!el) return null;
      return { disabled: el.getAttribute('aria-disabled') };
    })()`,
  );
  if (!button) throw new Error('The Wave button is missing');
  if (button.disabled === 'true') throw new Error('The Wave button is disabled while standing');
  await evaluate(page.cdp, `document.querySelector('.emote-button')?.click()`);
  await waitFor(
    async () => evaluate(page.cdp, `window.__simsisWaveDebug?.isActive() === true`),
    5000,
    'the Wave playback',
  );
}

async function standAtGround(page) {
  await click(page.cdp, page.viewport.width * 0.72, page.viewport.height * 0.7);
}

async function main() {
  if (args.out) {
    const { mkdirSync } = await import('node:fs');
    mkdirSync(args.out, { recursive: true });
  }
  const chromePath = findChromium();
  if (!chromePath) {
    throw new Error('No Chromium binary found. Set CHROMIUM_BIN or install Chromium.');
  }

  const profile = mkdtempSync(join(tmpdir(), 'task009-browser-'));
  const chrome = spawn(
    chromePath,
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      'about:blank',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );

  const pages = [];
  try {
    const portFile = join(profile, 'DevToolsActivePort');
    const port = await waitFor(
      async () => {
        if (!existsSync(portFile)) return null;
        const text = readFileSync(portFile, 'utf8').trim();
        return Number(text.split('\n')[0]) || null;
      },
      15000,
      'the Chrome DevTools port',
    );

    const desktopTarget = await waitFor(
      async () => {
        const response = await fetch(`http://127.0.0.1:${port}/json/list`);
        const list = await response.json();
        return list.find((entry) => entry.type === 'page') ?? null;
      },
      10000,
      'the desktop page target',
    );
    const desktop = await connectPage(
      desktopTarget,
      { name: 'desktop', width: 1280, height: 800, dpr: 1, mobile: false },
      args.url,
    );
    pages.push(desktop);
    await desktop.cdp.send('Page.bringToFront');

    await waitForDebugHooks(desktop);

    // N2: a standing Wave must stop as soon as the chat talk overlay starts.
    await startWave(desktop);
    console.log('standing wave active OK');
    const standingBubble = await sendChat(desktop, 'Hola desde la plaza');
    const standingTalk = await waitForActionState(
      desktop,
      'talking',
      10000,
      'the standing talk overlay',
    );
    const waveAfterTalk = await evaluate(
      desktop.cdp,
      `window.__simsisWaveDebug?.isActive() === true`,
    );
    if (waveAfterTalk) {
      throw new Error('The Wave kept playing after the talk overlay started');
    }
    if (standingTalk.clip !== 'Talking') {
      throw new Error(`Unexpected standing talk clip: ${standingTalk.clip}`);
    }
    console.log(`wave stopped by talk OK; clip=${standingTalk.clip}; bubble=${standingBubble}`);

    const desktopFlow = await openMenuAndSit(desktop);
    console.log(`desktop menu label: ${desktopFlow.menuLabel}`);
    console.log(`desktop sit frame: ${desktopFlow.sitFrame}`);

    // N1: stand immediately after the accepted sit. The stand broadcast proves
    // the server released the seat; a 500 ms throttle rejection would leave the
    // seat held for the two-tab check below.
    const sitObservedAt = Date.now();
    const standFramesBefore = desktop.receivedFrames.length;
    await standAtGround(desktop);
    const immediateStandDelayMs = Date.now() - sitObservedAt;
    if (immediateStandDelayMs >= 500) {
      throw new Error(
        `The immediate stand was sent ${immediateStandDelayMs} ms after the local seated badge; expected < 500 ms`,
      );
    }
    await waitFor(
      async () =>
        desktop.receivedFrames
          .slice(standFramesBefore)
          .find(
            (payload) =>
              payload.includes('"type":"player-action"') && payload.includes('"actionId":"stand"'),
          ) ?? null,
      10000,
      'the stand broadcast',
    );
    await waitFor(
      async () => {
        const sample = await readLocalSample(desktop);
        return sample?.transition === null && sample?.action?.state === 'none';
      },
      10000,
      'the sit-down cancellation',
    );
    await waitFor(
      async () => evaluate(desktop.cdp, `!document.querySelector('.avatar-tag .action-indicator')`),
      5000,
      'the seated badge to clear',
    );
    const standRateLimited = desktop.receivedFrames
      .slice(standFramesBefore)
      .find((payload) => payload.includes('"code":"action-rate-limited"'));
    if (standRateLimited) {
      throw new Error(`The immediate stand was rate limited: ${standRateLimited}`);
    }
    console.log(
      `immediate stand after sit OK (${immediateStandDelayMs} ms after the local badge); sit-down cancelled`,
    );

    // Re-seat for the visual/evidence flow. The accepted stand updated the
    // action timestamp, and the Wave button stays blocked for 5 s after a
    // stand. The overlay also has to reach `none`; a Wave revision arriving
    // while the stand overlay owns the body is intentionally consumed.
    await sleep(5000);
    await waitForActionState(desktop, 'none', 60000, 'the stand overlay to finish');
    const secondSit = await openMenuAndSit(desktop, {
      beforeSit: async () => {
        await startWave(desktop);
        const active = await evaluate(desktop.cdp, `window.__simsisWaveDebug?.isActive() === true`);
        if (!active) throw new Error('The Wave ended before the sit started');
        console.log('wave active before sit OK');
      },
    });
    console.log(`second sit frame: ${secondSit.sitFrame}`);
    const sitClip = await waitForActionClip(desktop, 'SitDown', 5000, 'the SitDown clip');
    console.log(`SitDown clip OK; state=${sitClip.state}`);
    const waveAfterSit = await evaluate(
      desktop.cdp,
      `window.__simsisWaveDebug?.isActive() === true`,
    );
    if (waveAfterSit) {
      throw new Error('The Wave kept playing after the sit overlay started');
    }
    console.log('wave stopped by sit OK');

    let sitEndPosition = null;
    let midSitCaptured = false;
    let lastSitProgress = 0;
    const sitSamples = await sampleUntil(
      desktop,
      (sample) => sample?.action?.state === 'sitting',
      60000,
      'the smooth sit transition',
      async (sample) => {
        const transition = sample.action?.transition;
        if (!transition) return;
        sitEndPosition ??= transition.endPosition;
        if (transition.progress < lastSitProgress - 0.01) {
          throw new Error('Sit transition progress went backwards');
        }
        lastSitProgress = transition.progress;
        if (!midSitCaptured && transition.progress >= 0.45 && transition.progress < 0.9) {
          midSitCaptured = true;
          const shot = await desktop.cdp.send('Page.captureScreenshot', { format: 'png' });
          if (args.out) {
            writeFileSync(
              join(args.out, 'sit-transition-desktop.png'),
              Buffer.from(shot.data, 'base64'),
            );
          }
        }
      },
    );
    const sitMaxStep = maxStep(sitSamples);
    if (sitMaxStep > 0.5) {
      throw new Error(`Sit transition jumped ${sitMaxStep.toFixed(3)} units in one sample`);
    }
    if (!sitEndPosition) throw new Error('The sit transition had no end position');
    const finalSit = sitSamples.at(-1);
    if (!finalSit?.position || distance(finalSit.position, sitEndPosition) > 0.05) {
      throw new Error(
        `Final sit position ${JSON.stringify(finalSit?.position)} does not match seat ${JSON.stringify(sitEndPosition)}`,
      );
    }
    console.log(
      `smooth sit OK; maxStep=${sitMaxStep.toFixed(3)}; seat=${JSON.stringify(sitEndPosition)}`,
    );

    const sittingState = await waitForActionState(desktop, 'sitting', 10000, 'the Sitting state');
    if (sittingState.clip !== 'Sitting') {
      throw new Error(`Unexpected seated clip: ${sittingState.clip}`);
    }
    console.log(`seated clip: ${sittingState.clip}`);
    // Let the Sitting crossfade settle for the screenshot.
    await sleep(2000);
    const desktopSeatedShot = await desktop.cdp.send('Page.captureScreenshot', { format: 'png' });
    if (args.out) {
      writeFileSync(
        join(args.out, 'seated-desktop.png'),
        Buffer.from(desktopSeatedShot.data, 'base64'),
      );
    }

    const waveBlocked = await evaluate(
      desktop.cdp,
      `(() => {
        const button = document.querySelector('.emote-button');
        if (!button) return null;
        return { disabled: button.getAttribute('aria-disabled') };
      })()`,
    );
    const beforeWaveFrames = desktop.sentFrames.length;
    await evaluate(desktop.cdp, `document.querySelector('.emote-button')?.click()`);
    await sleep(500);
    const afterWaveFrames = desktop.sentFrames.slice(beforeWaveFrames);
    const toast = await evaluate(
      desktop.cdp,
      `document.querySelector('.hud-toast')?.textContent ?? null`,
    );
    if (!waveBlocked || waveBlocked.disabled !== 'true') {
      throw new Error(`Wave button was not disabled while seated: ${JSON.stringify(waveBlocked)}`);
    }
    if (afterWaveFrames.some((payload) => payload.includes('"type":"emote"'))) {
      throw new Error('Wave button sent an emote while seated');
    }
    console.log(`seated wave disabled OK; toast=${toast}`);

    const bubbleText = await sendChat(desktop, 'Hola desde la plaza');
    console.log(`speech bubble: ${bubbleText}`);
    const bubbleShot = await desktop.cdp.send('Page.captureScreenshot', { format: 'png' });
    if (args.out) {
      writeFileSync(
        join(args.out, 'speech-bubble-desktop.png'),
        Buffer.from(bubbleShot.data, 'base64'),
      );
    }

    // Open the second tab only after the desktop flow. The new tab becomes
    // active and pauses the desktop rAF, so the desktop's sit/walk and chat are
    // finished first.
    const mobileTarget = await createPage(port, 'about:blank');
    const mobile = await connectPage(
      mobileTarget,
      { name: 'mobile', width: 390, height: 844, dpr: 2, mobile: true },
      args.url,
    );
    pages.push(mobile);
    await mobile.cdp.send('Page.bringToFront');

    const remoteBadge = await waitFor(
      async () =>
        evaluate(mobile.cdp, `document.querySelectorAll('.avatar-tag .action-indicator').length`),
      10000,
      'the remote seated badge in the second tab',
    );
    console.log(`two-tab remote seated badge count: ${remoteBadge}`);
    const mobileRemoteShot = await mobile.cdp.send('Page.captureScreenshot', { format: 'png' });
    if (args.out) {
      writeFileSync(
        join(args.out, 'two-tab-remote-seat.png'),
        Buffer.from(mobileRemoteShot.data, 'base64'),
      );
    }

    await desktop.cdp.send('Page.bringToFront');
    const finalStandFramesBefore = desktop.receivedFrames.length;
    await standAtGround(desktop);
    await waitFor(
      async () =>
        desktop.receivedFrames
          .slice(finalStandFramesBefore)
          .find(
            (payload) =>
              payload.includes('"type":"player-action"') && payload.includes('"actionId":"stand"'),
          ) ?? null,
      10000,
      'the second stand broadcast',
    );
    const finalStandClip = await waitForActionClip(
      desktop,
      'StandUp',
      15000,
      'the desktop StandUp clip',
    );

    let standStartPosition = null;
    let standEndPosition = null;
    let midStandCaptured = false;
    const standSamples = await sampleUntil(
      desktop,
      (sample) => sample?.action?.state === 'none' && sample?.transition === null,
      60000,
      'the smooth stand transition',
      async (sample) => {
        const transition = sample.action?.transition;
        if (!transition) return;
        standStartPosition ??= transition.startPosition;
        standEndPosition ??= transition.endPosition;
        if (!midStandCaptured && transition.progress >= 0.45 && transition.progress < 0.9) {
          midStandCaptured = true;
          const shot = await desktop.cdp.send('Page.captureScreenshot', { format: 'png' });
          if (args.out) {
            writeFileSync(
              join(args.out, 'stand-transition-desktop.png'),
              Buffer.from(shot.data, 'base64'),
            );
          }
        }
      },
    );
    const standMaxStep = maxStep(standSamples);
    if (standMaxStep > 0.5) {
      throw new Error(`Stand transition jumped ${standMaxStep.toFixed(3)} units in one sample`);
    }
    if (!standStartPosition || !standEndPosition) {
      throw new Error('The stand transition had no start/end position');
    }
    for (const sample of standSamples) {
      if (sample.action?.state !== 'standUp') continue;
      if (distanceToSegment(sample.position, standStartPosition, standEndPosition) > 0.15) {
        throw new Error(
          `Stand-up left the seat-to-approach line at ${JSON.stringify(sample.position)}`,
        );
      }
      if (sample.clickTarget !== null) {
        throw new Error('A click target was applied before stand-up completed');
      }
    }
    const finalStand = standSamples.at(-1);
    if (!finalStand?.position || distance(finalStand.position, standEndPosition) > 0.05) {
      throw new Error(
        `Final stand position ${JSON.stringify(finalStand?.position)} does not match approach ${JSON.stringify(standEndPosition)}`,
      );
    }
    console.log(`smooth stand OK; maxStep=${standMaxStep.toFixed(3)}; clip=${finalStandClip.clip}`);
    await waitFor(
      async () => {
        const sample = await readLocalSample(desktop);
        return sample?.position && distance(sample.position, standEndPosition) > 0.15
          ? sample
          : null;
      },
      20000,
      'the queued movement after stand-up',
    );
    await waitFor(
      async () => evaluate(desktop.cdp, `!document.querySelector('.avatar-tag .action-indicator')`),
      5000,
      'the desktop seated badge to clear',
    );
    console.log('desktop stand frame OK; post-stand walking OK');

    // The mobile tab is a second client; after the first player stands the
    // bench seat is free and the mobile flow can sit.
    await mobile.cdp.send('Page.bringToFront');
    await waitForDebugHooks(mobile);
    const mobileFlow = await openMenuAndSit(mobile);
    console.log(`mobile menu label: ${mobileFlow.menuLabel}`);
    console.log(`mobile sit frame: ${mobileFlow.sitFrame}`);
    let mobileSeatPosition = null;
    const mobileSamples = await sampleUntil(
      mobile,
      (sample) => sample?.action?.state === 'sitting',
      60000,
      'the mobile smooth sit transition',
      (sample) => {
        if (sample.action?.transition) {
          mobileSeatPosition ??= sample.action.transition.endPosition;
        }
      },
    );
    const mobileMaxStep = maxStep(mobileSamples);
    if (mobileMaxStep > 0.5) {
      throw new Error(`Mobile sit jumped ${mobileMaxStep.toFixed(3)} units in one sample`);
    }
    const finalMobile = mobileSamples.at(-1);
    if (
      !mobileSeatPosition ||
      !finalMobile?.position ||
      distance(finalMobile.position, mobileSeatPosition) > 0.05
    ) {
      throw new Error('Mobile final sit position does not match the seat');
    }
    const mobileSitting = await waitForActionState(
      mobile,
      'sitting',
      10000,
      'the mobile Sitting state',
    );
    if (mobileSitting.clip !== 'Sitting') {
      throw new Error(`Unexpected mobile seated clip: ${mobileSitting.clip}`);
    }
    console.log(`mobile seated clip: ${mobileSitting.clip}; maxStep=${mobileMaxStep.toFixed(3)}`);
    await sleep(2000);
    const mobileSeatedShot = await mobile.cdp.send('Page.captureScreenshot', { format: 'png' });
    if (args.out) {
      writeFileSync(
        join(args.out, 'seated-mobile.png'),
        Buffer.from(mobileSeatedShot.data, 'base64'),
      );
    }

    const errors = [...desktop.errors, ...mobile.errors];
    if (errors.length > 0) {
      throw new Error(`Browser console errors:\n${errors.join('\n')}`);
    }
    console.log('Browser interaction check passed.');
  } finally {
    for (const page of pages) page.cdp.close();
    chrome.kill('SIGKILL');
  }
}

main().catch((error) => {
  console.error(
    `Browser interaction check failed: ${error instanceof Error ? error.message : error}`,
  );
  process.exitCode = 1;
});
