#!/usr/bin/env node
/**
 * Committed Chromium/CDP interaction check for TASK-009/TASK-011.
 *
 * It launches a headless Chromium, opens a desktop tab and a temporary observer
 * tab, then:
 * - clicks Wave in the desktop tab and asserts the observer's remote Wave mixer
 *   is running with effective weight > 0 within 250 ms while every NPC stays
 *   wave-free;
 * - submits chat from the desktop tab and asserts the observer's remote Talk
 *   overlay and bubble arrive within 250 ms;
 * - checks the local standing Wave → talk precedence;
 * - right clicks a bench (or holds a finger on it), checks the radial menu and its localized label;
 * - clicks Sit, then stands immediately and checks the server broadcast, the
 *   cleared badge, and the active `StandUp` clip;
 * - sits again, checks the active `SitDown` then `Sitting` clips, and asserts the
 *   source-clip-aligned settle windows, hold regions, per-frame step budget,
 *   total travel, and final seat-centre match;
 * - confirms the Wave button is disabled while seated and sends no emote;
 * - sends a chat message and checks the speech bubble;
 * - checks the second tab sees the first player's seated badge;
 * - stands the desktop player, asserts the exit windows and queued movement,
 *   and repeats the sit flow using touch on the mobile viewport.
 *
 * The active-clip checks use the dev-only `__simsisActionDebug`,
 * `__simsisWaveDebug`, `__simsisLocalPlayerDebug`, and keyed
 * `__simsisCharacterDebug` hooks, so the stack must run the Vite dev server.
 *
 * Usage:
 *   node scripts/browser-interaction-check.mjs \
 *     [--url http://localhost:5173/] \
 *     [--out docs/reviews/TASK-011] \
 *     [--chrome /path/to/chrome] [--sessions /private/session-directory]
 *
 * With account-only play, supply separate Supabase session JSON files named
 * observer.json, peer.json, desktop.json and mobile.json in that directory.
 *
 * Environment:
 *   CHROMIUM_BIN  Override the Chromium/Chrome binary path.
 *
 * The stack must be running (`podman compose up --build -d`). This is not part
 * of `pnpm check`; it is a local integration probe, not a performance test.
 */

import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const THREE = await import(
  new URL('../apps/web/node_modules/three/build/three.module.js', import.meta.url)
);

const args = {
  url: 'http://localhost:5173/',
  out: null,
  sessions: null,
  chrome: process.env.CHROMIUM_BIN ?? null,
};
for (let index = 2; index < process.argv.length; index += 1) {
  const value = process.argv[index];
  if (value === '--url') args.url = process.argv[++index];
  else if (value.startsWith('--url=')) args.url = value.slice('--url='.length);
  else if (value === '--out') args.out = process.argv[++index];
  else if (value.startsWith('--out=')) args.out = value.slice('--out='.length);
  else if (value === '--sessions') args.sessions = process.argv[++index];
  else if (value.startsWith('--sessions=')) args.sessions = value.slice('--sessions='.length);
  else if (value === '--chrome') args.chrome = process.argv[++index];
  else if (value.startsWith('--chrome=')) args.chrome = value.slice('--chrome='.length);
}

const STANDING_TALK_CLIPS = new Set(['Talking', 'TalkingGesture', 'TalkingNod']);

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

function benchScreenPoint(x, z, width, height, player) {
  const target = new THREE.Vector3(player.x * 0.32, 0.4, player.z * 0.32);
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

async function createPage(port, url, browser = null) {
  if (browser) {
    // Supabase's session storage is shared by tabs in the same profile.
    const { browserContextId } = await browser.send('Target.createBrowserContext', {
      disposeOnDetach: true,
    });
    const { targetId } = await browser.send('Target.createTarget', { url, browserContextId });
    return waitFor(
      async () => {
        const response = await fetch(`http://127.0.0.1:${port}/json/list`);
        return (await response.json()).find((entry) => entry.id === targetId);
      },
      10000,
      'the isolated page target',
    );
  }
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
  if (viewport.mobile) await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });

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

  if (args.sessions) {
    const origin = new URL(url).origin;
    if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname)) {
      throw new Error('--sessions requires a loopback URL');
    }
    const session = readFileSync(join(args.sessions, `${viewport.name}.json`), 'utf8');
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `if (location.origin === ${JSON.stringify(origin)}) {
        localStorage.setItem('the-simsis-auth', ${JSON.stringify(session)});
        // The help for the first visits is not part of what is checked here.
        localStorage.setItem('the-simsis-controls-hint', '3');
      }`,
    });
  }
  await cdp.send('Page.bringToFront');
  await cdp.send('Page.navigate', { url });
  try {
    await waitFor(
      () =>
        evaluate(
          cdp,
          `!!document.querySelector('.scene-canvas') && !!document.querySelector('#hud-chat-button')`,
        ),
      30000,
      `the ${viewport.name} app shell`,
    );
  } catch (error) {
    const status = await evaluate(
      cdp,
      `({
        visibility: document.visibilityState,
        canvas: !!document.querySelector('canvas'),
        loading: !!document.querySelector('.boot-screen--visible'),
        login: !!document.querySelector('.login-gate'),
      })`,
    );
    cdp.close();
    throw new Error(`${error.message}; ${JSON.stringify(status)}`, { cause: error });
  }
  if (args.sessions) {
    await waitFor(
      () => parseFrames(receivedFrames).some((message) => message.type === 'welcome'),
      15000,
      `the ${viewport.name} room welcome`,
    );
  }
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

async function tap(cdp, x, y) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

/** The scene acts on the right button, and on a finger that stays (TASK-087). */
async function rightClick(cdp, x, y) {
  const at = { x, y, button: 'right', clickCount: 1 };
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...at });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...at });
}

const LONG_PRESS_MS = 700;

async function longPress(cdp, x, y) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await new Promise((resolve) => setTimeout(resolve, LONG_PRESS_MS));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function doubleClick(cdp, x, y) {
  await click(cdp, x, y);
  await cdp.send('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x,
    y,
    button: 'left',
    clickCount: 2,
  });
  await cdp.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x,
    y,
    button: 'left',
    clickCount: 2,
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
      // After standing, the camera follows the player away from the original spawn position.
      const player = await evaluate(
        cdp,
        `(() => {
          const debug = window.__simsisLocalPlayerDebug;
          return debug && !debug.getClickTarget() ? debug.getPosition() : null;
        })()`,
      );
      if (!player) return null;
      for (const [id, x, z] of candidates) {
        const point = benchScreenPoint(x, z, viewport.width, viewport.height, player);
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
  const activate = page.viewport.mobile ? tap : click;
  const bench = await screenPointForVisibleBench(page.cdp, page.viewport);
  await (page.viewport.mobile ? longPress : rightClick)(page.cdp, bench.x, bench.y);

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
  await activate(page.cdp, menu.x, menu.y);
  const sitFrame = await waitFor(
    async () =>
      page.sentFrames
        .slice(sitFramesBefore)
        .find((payload) => payload.includes('"actionId":"sit"')) ?? null,
    45000,
    'the sit action frame',
  );
  if (!sitFrame.includes('"objectId":"bench-')) {
    throw new Error(`Unexpected sit frame: ${sitFrame}`);
  }

  await waitFor(
    async () => evaluate(page.cdp, `!!document.querySelector('.avatar-tag .action-indicator')`),
    15000,
    'the seated badge',
  );

  return { bench, menuLabel: menu.label, sitFrame };
}

/** The chat starts closed (TASK-106). */
async function openChat(page) {
  await evaluate(
    page.cdp,
    `void (document.querySelector('.chat-input') ||
      document.querySelector('#hud-chat-button')?.click())`,
  );
  await waitFor(
    () => evaluate(page.cdp, `!!document.querySelector('.chat-input')`),
    5000,
    'the open chat',
  );
  // The layer of the HUD lets the pointer through; the chat must not, or its messages cannot be
  // scrolled.
  const takesPointer = await evaluate(
    page.cdp,
    `(() => {
      const { x, y, width, height } = document.querySelector('.chat-log').getBoundingClientRect();
      return !!document.elementFromPoint(x + width / 2, y + height / 2)?.closest('.hud-chat');
    })()`,
  );
  if (!takesPointer) throw new Error('The open chat lets the pointer through to the world');
}

/** What the HUD may take of the screen with nothing going on (TASK-106). */
const HUD_AT_REST = [
  { width: 1440, height: 900, maxPercent: 4 },
  { width: 390, height: 844, maxPercent: 10 },
];

async function checkHudAtRest(page) {
  const { width, height, dpr, mobile } = page.viewport;
  for (const { maxPercent, ...size } of HUD_AT_REST) {
    await page.cdp.send('Emulation.setDeviceMetricsOverride', {
      ...size,
      deviceScaleFactor: dpr,
      mobile,
    });
    await sleep(500);
    const rest = await evaluate(
      page.cdp,
      `(() => {
        const parts = ['.hud-money', '.hud-menu-button', '.needs-rings, .needs-rings--none',
          '#hud-chat-button', '.emote-button'].map((part) => document.querySelector(part));
        const area = (element) => {
          const box = element?.getBoundingClientRect();
          return box ? box.width * box.height : 0;
        };
        const isOfPart = (element) => parts.some((part) => part?.contains(element));
        const extra = [...document.querySelectorAll('.hud-layer button, .hud-card, .home-status__pill')]
          .filter((element) => area(element) > 0 && !isOfPart(element))
          .map((element) => element.className);
        const taken = parts.reduce((sum, part) => sum + area(part), 0);
        return { extra, percent: (100 * taken) / (innerWidth * innerHeight) };
      })()`,
    );
    const name = `${size.width}x${size.height}`;
    console.log(`HUD at rest ${name}: ${rest.percent.toFixed(2)} % (limit ${maxPercent} %)`);
    if (rest.extra.length > 0) {
      throw new Error(`The HUD at rest at ${name} also shows: ${rest.extra.join(', ')}`);
    }
    if (rest.percent === 0 || rest.percent >= maxPercent) {
      throw new Error(`The HUD at rest takes ${rest.percent.toFixed(2)} % at ${name}`);
    }
  }
  await page.cdp.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: dpr,
    mobile,
  });
  await sleep(500);
}

async function submitChat(page, message) {
  await openChat(page);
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
}

async function sendChat(page, message) {
  await submitChat(page, message);
  return waitFor(
    async () =>
      evaluate(page.cdp, `document.querySelector('.speech-bubble__content')?.textContent ?? null`),
    5000,
    'the speech bubble',
  );
}

/**
 * AC-01/AC-04/AC-06: the observer tab must render the author's remote Wave and
 * Talk with a live mixer action within 250 ms, while every NPC stays wave-free.
 */
async function checkRemoteWaveAndTalk(author, observer) {
  const authorWelcome = parseFrames(author.receivedFrames).find(
    (message) => message.type === 'welcome',
  );
  if (!authorWelcome?.selfId) throw new Error('The author never received a welcome');
  const observerWelcome = parseFrames(observer.receivedFrames).find(
    (message) => message.type === 'welcome',
  );
  if (args.sessions && authorWelcome.selfId === observerWelcome?.selfId) {
    throw new Error('The peer and observer joined with the same player identity');
  }
  const remoteKey = `remote:${authorWelcome.selfId}`;

  await waitForRemoteDebug(
    observer,
    (remote) => remote.lod === 'full' && remote.waveReady,
    20000,
    'the remote full LOD and Wave clip',
    remoteKey,
  );
  await waitFor(
    async () => {
      const sample = await readLocalSample(author);
      return sample?.transition === null && sample?.clickTarget === null ? sample : null;
    },
    15000,
    'the author to be stationary',
  );
  const beforeWave = await readCharacterDebug(observer);
  assertNpcsNeverWave(beforeWave, 'before the wave');

  // Warm the remote Wave action once. The first mixer bind can cost a long
  // headless SwiftShader frame; the measured attempt must be a warm local path.
  // The author's Wave control is disabled until its room is online. A remote
  // avatar can briefly remount and clear its Wave action ref, so retry while
  // the warm-up trigger expires without starting.
  let warmRevision = 0;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await waitForRemoteDebug(
      observer,
      (remote) => remote.waveReady,
      10000,
      'the remote Wave clip',
      remoteKey,
    );
    await sleep(300);
    await waitFor(
      async () =>
        evaluate(
          author.cdp,
          `(() => {
            const el = document.querySelector('.emote-button');
            return !!el && el.getAttribute('aria-disabled') !== 'true';
          })()`,
        ),
      15000,
      'the author Wave button to be enabled',
    );
    await evaluate(author.cdp, `document.querySelector('.emote-button')?.click()`);
    const warm = await waitForRemoteDebug(
      observer,
      (remote) => remote.waveRunning || remote.waveRevision > warmRevision,
      5000,
      'the warm-up wave',
      remoteKey,
    ).catch(() => null);
    if (warm?.remote.waveRunning) {
      warmRevision = warm.remote.waveRevision;
      break;
    }
    if (warm) warmRevision = warm.remote.waveRevision;
    await waitFor(
      async () =>
        evaluate(
          author.cdp,
          `(() => {
            const el = document.querySelector('.emote-button');
            return !!el && el.getAttribute('aria-disabled') !== 'true';
          })()`,
        ),
      8000,
      'the author Wave cooldown',
    );
  }
  // Let the first played frames bind the mixer, then wait out the author's 2 s
  // emote cooldown.
  await sleep(300);

  let wave = null;
  let waveLatencyMs = 0;
  for (let attempt = 0; attempt < 3 && !wave; attempt += 1) {
    if (attempt > 0) {
      await waitFor(
        async () =>
          evaluate(
            author.cdp,
            `(() => {
              const el = document.querySelector('.emote-button');
              return !!el && el.getAttribute('aria-disabled') !== 'true';
            })()`,
          ),
        10000,
        'the author Wave cooldown',
      );
      await sleep(600);
    }
    const sentBefore = author.sentFrames.filter((frame) => frame.includes('"type":"emote"')).length;
    const startedAt = Date.now();
    await evaluate(author.cdp, `document.querySelector('.emote-button')?.click()`);
    const sent = await waitFor(
      async () =>
        author.sentFrames.filter((frame) => frame.includes('"type":"emote"')).length > sentBefore,
      2500,
      'the emitted Wave frame',
    ).catch(() => false);
    if (!sent) continue;
    try {
      wave = await waitForRemoteDebug(
        observer,
        (remote) =>
          remote.waveRunning && remote.waveWeight > 0 && remote.waveRevision > warmRevision,
        2500,
        'the remote Wave action',
        remoteKey,
      );
      waveLatencyMs = Date.now() - startedAt;
    } catch {
      const latest = remoteSnapshot(await readCharacterDebug(observer), remoteKey);
      if (latest) warmRevision = Math.max(warmRevision, latest.waveRevision);
    }
  }
  if (!wave) throw new Error('The remote Wave never accepted a measured trigger');
  if (waveLatencyMs > 250) {
    throw new Error(`Remote Wave started after ${waveLatencyMs} ms (budget 250 ms)`);
  }
  if (!(wave.remote.waveRevision > 0)) {
    throw new Error('Remote Wave started without a consumed store revision');
  }
  assertNpcsNeverWave(wave.list, 'during the wave');
  if (args.out) {
    const shot = await observer.cdp.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(args.out, 'two-tab-remote-wave.png'), Buffer.from(shot.data, 'base64'));
  }
  console.log(
    `remote wave OK; latency=${waveLatencyMs} ms; storeAge=${wave.remote.waveStartAgeMs} ms; weight=${wave.remote.waveWeight.toFixed(3)}; revision=${wave.remote.waveRevision}`,
  );

  await waitFor(
    async () => {
      const list = await readCharacterDebug(observer);
      const remote = remoteSnapshot(list, remoteKey);
      return remote && !remote.waveRunning ? remote : null;
    },
    30000,
    'the remote Wave to finish',
  );
  assertNpcsNeverWave(await readCharacterDebug(observer), 'after the wave');

  // Warm the remote Talking action once as well; the first overlay bind can
  // also cost a long headless frame.
  await submitChat(author, `calentar ${Date.now()}`);
  const warmTalk = await waitForRemoteDebug(
    observer,
    (remote) => remote.state === 'talking' && remote.actionRunning,
    5000,
    'the warm-up Talk action',
    remoteKey,
  );
  const warmTalkRevision = warmTalk.remote.actionRevision;
  await sleep(900);

  const talkText = `hola remoto ${Date.now()}`;
  const talkStartedAt = Date.now();
  await submitChat(author, talkText);
  const talk = await waitForRemoteDebug(
    observer,
    (remote) =>
      remote.state === 'talking' &&
      remote.actionRevision > warmTalkRevision &&
      remote.actionRunning &&
      remote.actionWeight > 0,
    5000,
    'the remote Talk action',
    remoteKey,
  );
  const talkLatencyMs = Date.now() - talkStartedAt;
  if (talkLatencyMs > 250) {
    throw new Error(`Remote Talk started after ${talkLatencyMs} ms (budget 250 ms)`);
  }
  if (!STANDING_TALK_CLIPS.has(talk.remote.clip)) {
    throw new Error(`Unexpected remote Talk clip: ${talk.remote.clip}`);
  }
  const bubble = await waitFor(
    async () => {
      const texts = await evaluate(
        observer.cdp,
        `[...document.querySelectorAll('.speech-bubble__content')].map((el) => el.textContent ?? '')`,
      );
      return Array.isArray(texts) ? (texts.find((text) => text.includes(talkText)) ?? null) : null;
    },
    5000,
    'the remote chat bubble',
  );
  console.log(
    `remote talk OK; latency=${talkLatencyMs} ms; clip=${talk.remote.clip}; weight=${talk.remote.actionWeight.toFixed(3)}; bubble=${bubble}`,
  );
  if (args.out) {
    const shot = await observer.cdp.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(args.out, 'two-tab-remote-talk.png'), Buffer.from(shot.data, 'base64'));
  }
  return { waveLatencyMs, talkLatencyMs };
}

async function readActionState(page) {
  return evaluate(
    page.cdp,
    `window.__simsisActionDebug ? window.__simsisActionDebug.getState() : null`,
  );
}

async function readCharacterDebug(page) {
  return evaluate(
    page.cdp,
    `window.__simsisCharacterDebug ? window.__simsisCharacterDebug.list() : null`,
  );
}

function parseFrames(frames) {
  return frames.flatMap((frame) => {
    try {
      return [JSON.parse(frame)];
    } catch {
      return [];
    }
  });
}

function remoteSnapshot(list, key) {
  if (key) return list?.find((entry) => entry.key === key) ?? null;
  return list?.find((entry) => entry.key.startsWith('remote:')) ?? null;
}

/**
 * Polls the keyed DEV registry at 25 ms until the specified remote snapshot
 * meets `predicate`. A stale player left by an earlier probe may also be in the
 * room, so the author id is always passed explicitly.
 */
async function waitForRemoteDebug(page, predicate, timeoutMs, label, key) {
  const started = Date.now();
  let last = null;
  while (Date.now() - started < timeoutMs) {
    const list = await readCharacterDebug(page);
    last = remoteSnapshot(list, key);
    if (last && predicate(last)) return { remote: last, list };
    await sleep(25);
  }
  throw new Error(`Timed out waiting for ${label}; last remote=${JSON.stringify(last)}`);
}

function assertNpcsNeverWave(list, phase) {
  for (const npc of list?.filter((entry) => entry.key.startsWith('npc:')) ?? []) {
    if (npc.waveRunning || npc.waveWeight > 0) {
      throw new Error(`NPC ${npc.key} waved ${phase}: ${JSON.stringify(npc)}`);
    }
  }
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
      const character = window.__simsisCharacterDebug?.get('local') ?? null;
      return {
        position: local?.getPosition() ?? null,
        rotation: local?.getRotation() ?? null,
        transition: local?.getTransition() ?? null,
        completedStand: local?.getCompletedStand() ?? null,
        visualOffsetY: local?.getVisualOffsetY() ?? null,
        seated: local?.isSeated() ?? null,
        clickTarget: local?.getClickTarget() ?? null,
        running: local?.isRunning() ?? null,
        action: action?.getState() ?? null,
        character,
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
    10000,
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

  // Chromium writes a 100 MB+ profile per run; the tmpfs filled up when these
  // accumulated, so the directory is removed on every exit path.
  const profile = mkdtempSync(join(tmpdir(), 'simsis-browser-check-'));
  process.on('exit', () => {
    try {
      rmSync(profile, { recursive: true, force: true });
    } catch {
      // best effort
    }
  });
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
  let browser = null;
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

    if (args.sessions) {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`);
      const { webSocketDebuggerUrl } = await response.json();
      browser = new Cdp(webSocketDebuggerUrl);
      await browser.open();
    }

    // AC-01/AC-04/AC-06: run the remote check first with a small, active
    // observer and a tiny author tab. SwiftShader render cost scales with
    // pixels, so this keeps the observation loop fast enough for the 250 ms
    // budget while the main desktop flow runs later at its normal viewport.
    const observerTarget = await createPage(port, 'about:blank', browser);
    const observer = await connectPage(
      observerTarget,
      { name: 'observer', width: 480, height: 320, dpr: 0.75, mobile: false },
      args.url,
    );
    pages.push(observer);

    const peerTarget = await createPage(port, 'about:blank', browser);
    const peer = await connectPage(
      peerTarget,
      { name: 'peer', width: 640, height: 400, dpr: 1, mobile: false },
      args.url,
    );
    pages.push(peer);

    await observer.cdp.send('Page.bringToFront');
    await waitForDebugHooks(observer);
    await waitFor(
      async () =>
        evaluate(
          observer.cdp,
          `!!window.__simsisBodyMetrics && Object.keys(window.__simsisBodyMetrics).length >= 2`,
        ),
      20000,
      'both character body measurements',
    );
    console.log(
      'body metrics',
      JSON.stringify(
        await evaluate(
          observer.cdp,
          `(() => {
            const metrics = window.__simsisBodyMetrics ?? {};
            const out = {};
            for (const [key, value] of Object.entries(metrics)) {
              out[key] = {
                height: Number(value.height.toFixed(4)),
                halfWidth: Number(value.halfWidth.toFixed(4)),
                halfDepth: Number(value.halfDepth.toFixed(4)),
                front: Number(value.front.toFixed(4)),
                back: Number(value.back.toFixed(4)),
                keyBones: value.bones
                  .filter((bone) => /(Foot|Toe_End|Leg$|Shoulder|Clavicle|Spine2|Hips)$/.test(bone.name))
                  .map((bone) => ({
                    name: bone.name.replace('mixamorig', ''),
                    x: Number(bone.x.toFixed(3)),
                    y: Number(bone.y.toFixed(3)),
                    z: Number(bone.z.toFixed(3)),
                  })),
              };
            }
            return out;
          })()`,
        ),
      ),
    );
    await checkRemoteWaveAndTalk(peer, observer);

    // Main desktop flow in a fresh, larger tab. The remote-check tabs stay
    // open until this tab is ready so closing them cannot terminate the last
    // page in headless Chromium.
    const desktopTarget = await createPage(port, 'about:blank', browser);
    const desktop = await connectPage(
      desktopTarget,
      { name: 'desktop', width: 960, height: 600, dpr: 1, mobile: false },
      args.url,
    );
    pages.push(desktop);
    await desktop.cdp.send('Page.bringToFront');
    await waitForDebugHooks(desktop);
    await waitFor(
      async () =>
        evaluate(
          desktop.cdp,
          `!!window.__simsisBodyMetrics && Object.keys(window.__simsisBodyMetrics).length >= 2`,
        ),
      20000,
      'both character body measurements',
    );
    console.log(
      'body metrics',
      JSON.stringify(await evaluate(desktop.cdp, `window.__simsisBodyMetrics`)),
    );
    await fetch(`http://127.0.0.1:${port}/json/close/${peerTarget.id}`).catch(() => {});
    peer.closed = true;
    await fetch(`http://127.0.0.1:${port}/json/close/${observerTarget.id}`).catch(() => {});
    observer.closed = true;

    // Wait for the fresh desktop tab's Wave clip and room session before the
    // local precedence flow; the tab has just mounted and the scene compiles.
    await waitFor(
      async () =>
        evaluate(desktop.cdp, `window.__simsisCharacterDebug?.get('local')?.waveReady === true`),
      20000,
      'the local Wave clip',
    );
    await waitFor(
      async () =>
        evaluate(
          desktop.cdp,
          `(() => {
            const el = document.querySelector('.emote-button');
            return !!el && el.getAttribute('aria-disabled') !== 'true';
          })()`,
        ),
      20000,
      'the desktop Wave button',
    );
    await sleep(1000);
    await checkHudAtRest(desktop);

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
    if (!STANDING_TALK_CLIPS.has(standingTalk.clip)) {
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

    let sitStartPosition = null;
    let sitEndPosition = null;
    let midSitCaptured = false;
    let lastSitProgress = 0;
    let previousSitPosition = null;
    let settleTravel = 0;
    let approachChecked = false;
    const sitSamples = await sampleUntil(
      desktop,
      (sample) => sample?.action?.state === 'sitting',
      60000,
      'the source-aligned sit transition',
      async (sample) => {
        const transition = sample.action?.transition;
        if (!transition) return;
        sitStartPosition ??= transition.startPosition;
        sitEndPosition ??= transition.endPosition;

        // AC-07: the clip starts only with the follower stopped and within
        // 0.05 of the approach it is about to leave.
        if (!approachChecked) {
          approachChecked = true;
          if (sample.clickTarget !== null) {
            throw new Error('SitDown started while a click target was still installed');
          }
          const approachError = distance(sample.position, transition.startPosition);
          if (approachError > 0.05) {
            throw new Error(`SitDown started ${approachError.toFixed(3)} from the contact`);
          }
          const seatContactDistance = distance(sample.position, transition.endPosition);
          if (seatContactDistance > 0.4) {
            throw new Error(
              `SitDown started ${seatContactDistance.toFixed(3)} from the seat (budget 0.4)`,
            );
          }
        }

        if (transition.progress < lastSitProgress - 0.01) {
          throw new Error('Sit transition progress went backwards');
        }
        lastSitProgress = transition.progress;

        // AC-08/AC-09: hold before the source settle window, settle only inside
        // it, and hold the seat afterwards.
        const sourceTime = sample.character?.transition?.sourceTimeSeconds ?? null;
        if (sourceTime !== null && sample.position) {
          if (sourceTime <= 1.79) {
            if (distance(sample.position, transition.startPosition) > 0.05) {
              throw new Error(
                `SitDown slid before the settle window at source ${sourceTime.toFixed(3)}`,
              );
            }
            if (Math.abs(sample.visualOffsetY ?? 0) > 1e-6) {
              throw new Error(
                `SitDown vertical offset was non-zero before source 1.8: ${sample.visualOffsetY}`,
              );
            }
          } else if (sourceTime >= 2.89) {
            if (distance(sample.position, transition.endPosition) > 0.05) {
              throw new Error(
                `SitDown did not reach the seat after the settle window at source ${sourceTime.toFixed(3)}`,
              );
            }
          }
        }

        if (sample.position && previousSitPosition) {
          settleTravel += distance(sample.position, previousSitPosition);
        }
        previousSitPosition = sample.position;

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
    if (!sitStartPosition || !sitEndPosition)
      throw new Error('The sit transition had no start/end');
    const sitFrameBudget = Math.max(
      0,
      ...sitSamples.map((sample) => sample.character?.maxTransitionStep ?? 0),
    );
    if (sitFrameBudget > 0.17 + 1e-6) {
      throw new Error(`Sit per-frame step ${sitFrameBudget.toFixed(4)} exceeded the 0.17 budget`);
    }
    if (settleTravel > 0.35 + 0.005) {
      throw new Error(`Sit total settle travel ${settleTravel.toFixed(3)} exceeded 0.35`);
    }
    const finalSit = sitSamples.at(-1);
    if (!finalSit?.position || distance(finalSit.position, sitEndPosition) > 0.05) {
      throw new Error(
        `Final sit position ${JSON.stringify(finalSit?.position)} does not match seat ${JSON.stringify(sitEndPosition)}`,
      );
    }
    console.log(
      `source-aligned sit OK; maxStep=${sitMaxStep.toFixed(3)}; frameBudget=${sitFrameBudget.toFixed(4)}; travel=${settleTravel.toFixed(3)}; seat=${JSON.stringify(sitEndPosition)}`,
    );

    const sittingState = await waitForActionState(desktop, 'sitting', 10000, 'the Sitting state');
    if (sittingState.clip !== 'Sitting') {
      throw new Error(`Unexpected seated clip: ${sittingState.clip}`);
    }
    console.log(`seated clip: ${sittingState.clip}`);
    await waitFor(
      async () => evaluate(desktop.cdp, `!!window.__simsisSeatedMetrics`),
      10000,
      'the seated leg measurement',
    );
    console.log(
      'seated metrics',
      JSON.stringify(await evaluate(desktop.cdp, `window.__simsisSeatedMetrics`)),
    );
    // Let the Sitting crossfade settle for the screenshot.
    await sleep(2000);
    const desktopSeatedShot = await desktop.cdp.send('Page.captureScreenshot', { format: 'png' });
    if (args.out) {
      writeFileSync(
        join(args.out, 'seated-desktop.png'),
        Buffer.from(desktopSeatedShot.data, 'base64'),
      );
    }
    const seatedVisualOffset = (await readLocalSample(desktop)).visualOffsetY ?? 0;
    if (!(seatedVisualOffset < 0)) {
      throw new Error(`Expected a negative seated visual offset, got ${seatedVisualOffset}`);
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
    const mobileTarget = await createPage(port, 'about:blank', browser);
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
    const previousStandCount = (await readLocalSample(desktop))?.completedStand?.count ?? 0;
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
    let previousStandPosition = null;
    let standTravel = 0;
    const standSamples = await sampleUntil(
      desktop,
      (sample) => sample?.action?.state === 'none' && sample?.transition === null,
      60000,
      'the source-aligned stand transition',
      async (sample) => {
        const transition = sample.action?.transition;
        if (!transition) return;
        standStartPosition ??= transition.startPosition;
        standEndPosition ??= transition.endPosition;

        if (sample.position && previousStandPosition) {
          standTravel += distance(sample.position, previousStandPosition);
        }
        previousStandPosition = sample.position;

        // AC-12/AC-11: XZ holds through source 1.2 s, then settles only in
        // 1.2–2.4 s; the seated offset lifts only in 0.8–1.9 s.
        const sourceTime = sample.character?.transition?.sourceTimeSeconds ?? null;
        if (sourceTime !== null && sample.position) {
          if (sourceTime <= 1.19) {
            if (distance(sample.position, transition.startPosition) > 0.05) {
              throw new Error(
                `StandUp slid before the settle window at source ${sourceTime.toFixed(3)}`,
              );
            }
          } else if (sourceTime >= 2.39) {
            if (distance(sample.position, transition.endPosition) > 0.05) {
              throw new Error(
                `StandUp did not reach the approach after the settle window at source ${sourceTime.toFixed(3)}`,
              );
            }
          }
          if (sourceTime < 0.79) {
            if (Math.abs((sample.visualOffsetY ?? 0) - seatedVisualOffset) > 0.03) {
              throw new Error(
                `StandUp lifted the seated offset too early at source ${sourceTime.toFixed(3)}`,
              );
            }
          } else if (sourceTime > 1.91) {
            if (Math.abs(sample.visualOffsetY ?? 0) > 0.03) {
              throw new Error(
                `StandUp kept a vertical offset after source 1.9: ${sample.visualOffsetY}`,
              );
            }
          }
        }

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
    const standFrameBudget = Math.max(
      0,
      ...standSamples.map((sample) => sample.character?.maxTransitionStep ?? 0),
    );
    if (standFrameBudget > 0.17 + 1e-6) {
      throw new Error(
        `Stand per-frame step ${standFrameBudget.toFixed(4)} exceeded the 0.17 budget`,
      );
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
    // The queued walk can start before CDP polls the first standing sample.
    const completedStand = standSamples.at(-1)?.completedStand;
    if (completedStand?.count !== previousStandCount + 1) {
      throw new Error('The local stand transition did not report a new completion');
    }
    const standEndpointError = distance(completedStand.position, standEndPosition);
    if (standEndpointError > 0.05) {
      throw new Error(
        `Final stand position ${JSON.stringify(completedStand.position)} does not match approach ${JSON.stringify(standEndPosition)}`,
      );
    }
    if (standTravel > 0.35 + 0.005) {
      throw new Error(`Stand total settle travel ${standTravel.toFixed(3)} exceeded 0.35`);
    }
    console.log(
      `source-aligned stand OK; maxStep=${standMaxStep.toFixed(3)}; frameBudget=${standFrameBudget.toFixed(4)}; travel=${standTravel.toFixed(3)}; endpointError=${standEndpointError.toFixed(3)}; clip=${finalStandClip.clip}`,
    );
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
    // The queued single click resumes Walk, never Run, until a new input.
    const queuedWalk = await readLocalSample(desktop);
    if (queuedWalk?.running === true) {
      throw new Error('A queued single click started a run after stand-up');
    }
    await waitFor(
      async () => evaluate(desktop.cdp, `!document.querySelector('.avatar-tag .action-indicator')`),
      5000,
      'the desktop seated badge to clear',
    );
    console.log('desktop stand frame OK; post-stand walking OK');

    // AC-13: a double-click after the transition starts Run. The queued walk
    // may still be in progress at headless frame rates; a new double-click
    // replaces its target and proves the Run path.
    await doubleClick(desktop.cdp, desktop.viewport.width * 0.72, desktop.viewport.height * 0.7);
    const running = await waitFor(
      async () => {
        const sample = await readLocalSample(desktop);
        return sample?.running === true ? sample : null;
      },
      10000,
      'the double-click run target',
    );
    console.log(`post-stand run OK; running=${running.running}`);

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

    // A walking remote cannot enter the seated player's leg area. The desktop
    // steps away, then walks at the seated mobile's forward leg circle; the
    // client prediction must stop outside it.
    await desktop.cdp.send('Page.bringToFront');
    await evaluate(desktop.cdp, `window.__simsisLocalPlayerDebug?.setClickTarget(2.5, 5.0)`);
    await waitFor(
      async () => {
        const sample = await readLocalSample(desktop);
        return sample?.clickTarget === null ? sample : null;
      },
      20000,
      'the desktop to step away from the bench',
    );
    await evaluate(desktop.cdp, `window.__simsisLocalPlayerDebug?.setClickTarget(0.6, 7.14)`);
    let minLegDistance = Infinity;
    for (let index = 0; index < 70; index += 1) {
      const sample = await readLocalSample(desktop);
      if (sample?.position) {
        minLegDistance = Math.min(
          minLegDistance,
          Math.hypot(sample.position.x - 0.6, sample.position.z - 7.14),
        );
      }
      await sleep(80);
    }
    if (minLegDistance < 0.18 - 0.06) {
      throw new Error(
        `Walking player entered the seated leg area: min distance ${minLegDistance.toFixed(3)}`,
      );
    }
    console.log(`seated leg blocking OK; minLegDistance=${minLegDistance.toFixed(3)}`);

    const errors = [...desktop.errors, ...mobile.errors, ...peer.errors, ...observer.errors];
    if (errors.length > 0) {
      throw new Error(`Browser console errors:\n${errors.join('\n')}`);
    }
    console.log('Browser interaction check passed.');
  } finally {
    for (const page of pages) page.cdp.close();
    browser?.close();
    chrome.kill('SIGKILL');
  }
}

main().catch((error) => {
  console.error(
    `Browser interaction check failed: ${error instanceof Error ? error.message : error}`,
  );
  process.exitCode = 1;
});
