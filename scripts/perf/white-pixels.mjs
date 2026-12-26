#!/usr/bin/env node
/**
 * Counts single very bright pixels on the characters of the plaza, and pixels of the canvas that let
 * the page behind it through (TASK-085). Needs the development server and no account: the neighbours
 * behind the login card are measured.
 *
 *   node scripts/perf/white-pixels.mjs --url http://127.0.0.1:5173/ [--tier high ...] [--dpr 1 ...]
 *     [--frames 8] [--wheel 8] [--query renderer=webgpu] [--out <dir>] [--try name=<js> ...]
 *
 * The scene is stopped, moved by half a second for each frame, and every frame is drawn as it is and
 * once more for each `--try`, whose code runs with `scene`, `gl` and `materials` (those of the
 * characters) and may return a function that undoes it. So variants are compared on the same frame.
 *
 * - `isolated`: pixels of a character, eyes left out, at least 60 of 255 brighter than the median of
 *   the character around them, with at most two neighbours like them. White shoes are not isolated.
 *   On the outline they must also be brighter than what is behind, or smoothed edges would count.
 *   Studs and drops of paint do count, so a correct picture has a few.
 * - `holes`: pixels that change when the page behind the canvas does. A correct picture has none.
 *
 * CHROMIUM_BIN and CHROME_FLAGS as in `scripts/benchmark-fps.mjs`.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const { values: args } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://127.0.0.1:5173/' },
    tier: { type: 'string', multiple: true, default: ['low', 'medium', 'high', 'ultra'] },
    dpr: { type: 'string', multiple: true, default: ['1', '1.5'] },
    frames: { type: 'string', default: '8' },
    wheel: { type: 'string', default: '8' },
    query: { type: 'string', default: '' },
    out: { type: 'string' },
    try: { type: 'string', multiple: true, default: [] },
  },
});
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** Runs in the page before the game: lets the script stop the frame loop, and sets the preset. */
function beforeLoad(tier) {
  const waiting = [];
  const request = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (callback) =>
    window.__stoppedAt ? waiting.push(callback) : request(callback);
  // The neighbours choose their pose by the clock on the wall.
  const now = Date.now.bind(Date);
  Date.now = () => window.__stoppedAt ?? now();
  const key = 'the-simsis-preferences';
  const saved = JSON.parse(localStorage.getItem(key) ?? '{"state":{}}');
  Object.assign(saved.state, { graphics: tier, adaptiveQuality: false });
  localStorage.setItem(key, JSON.stringify({ version: 1, ...saved }));
}

/** Runs in the page: without the login card the wheel reaches the canvas and nothing is blurred. */
function hideInterface() {
  const style = document.createElement('style');
  style.textContent = `body *:not(canvas) { visibility: hidden !important }
    * { filter: none !important; backdrop-filter: none !important }
    canvas { visibility: visible !important }`;
  document.head.append(style);
}

/** Runs in the page: `window.probe` stops, moves and draws the scene, and counts in pictures. */
async function installProbe() {
  const names = performance.getEntriesByType('resource').map((entry) => entry.name);
  const { _roots } = await import(names.find((name) => /react-three_fiber\.js/.test(name)));
  const [[canvas, root]] = [..._roots];
  const store = root.store;
  window.__stoppedAt = Date.now();

  const characterMeshes = () => {
    const meshes = [];
    store.getState().scene.traverse((body) => {
      if (body.isSkinnedMesh && body.name === 'Body')
        body.parent.traverse((object) => object.isMesh && meshes.push(object));
    });
    return meshes;
  };
  const materialsOf = (meshes) => [...new Set(meshes.flatMap((mesh) => mesh.material))];
  const draw = (seconds = 0) => {
    const state = store.getState();
    window.__stoppedAt += seconds * 1000;
    // WebGPURenderer draws its scene pass once for each turn of its own loop, which is stopped.
    state.gl._nodes?.nodeFrame.update();
    state.advance(state.clock.elapsedTime + seconds);
  };
  const without = (materials) => {
    const before = materials.map(({ colorWrite, depthWrite }) => ({ colorWrite, depthWrite }));
    for (const material of materials)
      Object.assign(material, { colorWrite: false, depthWrite: false });
    return () => materials.forEach((material, index) => Object.assign(material, before[index]));
  };
  let undo = null;
  const pixels = async (png) => {
    const bitmap = await createImageBitmap(
      await (await fetch(`data:image/png;base64,${png}`)).blob(),
    );
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
    context.drawImage(bitmap, 0, 0);
    return context.getImageData(0, 0, bitmap.width, bitmap.height);
  };
  const differs = (a, b, i, limit) =>
    [0, 1, 2].some((channel) => Math.abs(a[i * 4 + channel] - b[i * 4 + channel]) > limit);

  window.probe = {
    draw,
    page: (color) => (canvas.style.background = color),
    try: (code) => {
      const { scene, gl } = store.getState();
      const materials = materialsOf(characterMeshes());
      undo = new Function('scene', 'gl', 'materials', code)(scene, gl, materials) ?? null;
      draw();
    },
    hide: (what) => {
      const meshes = characterMeshes().filter((mesh) => what === 'all' || /^Eyes$/.test(mesh.name));
      undo = without(materialsOf(meshes));
      draw();
    },
    undo: () => {
      undo?.();
      undo = null;
      draw();
    },
    /** Which pixels belong to a character, without its eyes and what is next to them. */
    async mask(whole, empty, eyeless) {
      const [a, b, c] = await Promise.all([whole, empty, eyeless].map(pixels));
      const { width, height } = a;
      const mask = new Uint8Array(width * height);
      for (let i = 0; i < mask.length; i += 1) mask[i] = differs(a.data, b.data, i, 12) ? 1 : 0;
      for (let i = 0; i < mask.length; i += 1) {
        if (!differs(a.data, c.data, i, 4)) continue;
        for (const step of [0, 1, -1, width, -width]) mask[i + step] = 0;
      }
      this.current = mask;
      this.behind = b.data;
      return mask.reduce((sum, value) => sum + value, 0);
    },
    async holes(black, white) {
      const [a, b] = await Promise.all([black, white].map(pixels));
      let count = 0;
      for (let i = 0; i < a.width * a.height; i += 1) if (differs(a.data, b.data, i, 3)) count += 1;
      return count;
    },
    async isolated(png) {
      const { data, width, height } = await pixels(png);
      const mask = this.current;
      const lumaIn = (rgba, i) =>
        0.2126 * rgba[i * 4] + 0.7152 * rgba[i * 4 + 1] + 0.0722 * rgba[i * 4 + 2];
      const luma = (i) => lumaIn(data, i);
      const found = [];
      const sum = [0, 0, 0];
      for (let y = 2; y < height - 2; y += 1)
        for (let x = 2; x < width - 2; x += 1) {
          const i = y * width + x;
          if (!mask[i]) continue;
          for (let k = 0; k < 3; k += 1) sum[k] += data[i * 4 + k];
          const own = luma(i);
          const around = [];
          let alike = 0;
          let inside = true;
          for (let dy = -2; dy <= 2; dy += 1)
            for (let dx = -2; dx <= 2; dx += 1) {
              const j = i + dy * width + dx;
              if (j === i) continue;
              if (mask[j]) around.push(luma(j));
              if (Math.abs(dx) > 1 || Math.abs(dy) > 1) continue;
              if (!mask[j]) inside = false;
              if (Math.abs(luma(j) - own) < 30) alike += 1;
            }
          if (!inside && own < lumaIn(this.behind, i) + 15) continue;
          around.sort((p, q) => p - q);
          if (around.length > 5 && alike <= 2 && own - around[around.length >> 1] >= 60)
            found.push([x, y]);
        }
      return { count: found.length, sum, found };
    },
  };
}

async function openBrowser(dpr) {
  const profile = mkdtempSync(join(tmpdir(), 'simsis-white-'));
  const chrome = spawn(
    process.env.CHROMIUM_BIN ??
      join(homedir(), '.cache/ms-playwright/chromium-1255/chrome-linux64/chrome'),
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
      ...(process.env.CHROME_FLAGS?.split(' ') ?? []),
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );
  const stop = () => {
    chrome.kill('SIGKILL');
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  };
  process.once('exit', stop);
  const address = await new Promise((done, fail) => {
    let text = '';
    chrome.stderr.on('data', (chunk) => {
      text += chunk;
      const match = text.match(/DevTools listening on (ws:\S+)/);
      if (match) done(match[1]);
    });
    chrome.once('exit', () => fail(new Error(`Chromium stopped: ${text}`)));
  });
  const targets = await (await fetch(`http://${new URL(address).host}/json`)).json();
  const socket = new WebSocket(targets.find(({ type }) => type === 'page').webSocketDebuggerUrl);
  await new Promise((done) => socket.addEventListener('open', done, { once: true }));
  const pending = new Map();
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    pending.get(message.id)?.(message);
    pending.delete(message.id);
  });
  let id = 0;
  const send = async (method, params = {}) => {
    const reply = await new Promise((done) => {
      pending.set((id += 1), done);
      socket.send(JSON.stringify({ id, method, params }));
    });
    const error = reply.error ?? reply.result.exceptionDetails;
    if (error) throw new Error(`${method}: ${JSON.stringify(error)}`);
    return reply.result;
  };
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: dpr,
    mobile: false,
  });
  const call = async (expression) =>
    (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result
      .value;
  const picture = async () => (await send('Page.captureScreenshot', { format: 'png' })).data;
  return {
    send,
    call,
    picture,
    close: () => {
      process.removeListener('exit', stop);
      socket.close();
      stop();
    },
  };
}

async function openPlaza(tier, dpr) {
  const page = await openBrowser(dpr);
  await page.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(${beforeLoad})(${JSON.stringify(tier)})`,
  });
  const url = new URL(args.url);
  url.search = args.query;
  await page.send('Page.navigate', { url: url.href });
  await sleep(12_000);
  await page.call(`(${hideInterface})()`);
  for (let step = 0; step < Number(args.wheel); step += 1) {
    await page.send('Input.dispatchMouseEvent', {
      type: 'mouseWheel',
      x: 720,
      y: 450,
      deltaX: 0,
      deltaY: -100,
    });
    await sleep(120);
  }
  await sleep(2_000);
  await page.call(`(${installProbe})()`);
  return page;
}

const variants = [['as it is', ''], ...args.try.map((text) => text.split(/=(.*)/s).slice(0, 2))];

async function measureFrame({ call, picture }, name, totals) {
  const quoted = (png) => `'${png}'`;
  await call(`probe.draw(0.5)`);
  const whole = await picture();
  await call(`probe.hide('all')`);
  const empty = await picture();
  await call(`probe.undo(), probe.hide('eyes')`);
  const eyeless = await picture();
  await call(`probe.undo()`);
  const area = await call(`probe.mask(${[whole, empty, eyeless].map(quoted)})`);
  for (const [variant, code] of variants) {
    await call(`probe.try(${JSON.stringify(code)})`);
    const png = await picture();
    const { count, sum, found } = await call(`probe.isolated(${quoted(png)})`);
    await call(`probe.page('#000')`);
    const black = await picture();
    await call(`probe.page('#fff')`);
    const white = await picture();
    await call(`probe.page('')`);
    const holes = await call(`probe.holes(${quoted(black)}, ${quoted(white)})`);
    await call(`probe.undo()`);
    (totals[variant] ??= []).push({ area, isolated: count, holes, sum });
    if (!args.out) continue;
    const file = join(args.out, `${name}-${variant.replaceAll(/\W+/g, '-')}`);
    writeFileSync(`${file}.png`, Buffer.from(png, 'base64'));
    writeFileSync(`${file}.json`, JSON.stringify(found));
  }
}

if (args.out) mkdirSync(args.out, { recursive: true });
for (const tier of args.tier)
  for (const dpr of args.dpr) {
    const page = await openPlaza(tier, Number(dpr));
    const totals = {};
    for (let frame = 0; frame < Number(args.frames); frame += 1)
      await measureFrame(page, `${tier}-${dpr}-${frame}`, totals);
    page.close();
    for (const [variant, frames] of Object.entries(totals)) {
      const total = (read) => frames.reduce((sum, one) => sum + read(one), 0);
      const area = total((one) => one.area);
      const mean = [0, 1, 2].map((k) => total((one) => one.sum[k]) / area);
      console.log(
        JSON.stringify({
          tier,
          dpr: Number(dpr),
          variant,
          frames: frames.length,
          characterPixels: area,
          isolated: total((one) => one.isolated),
          holes: total((one) => one.holes),
          meanColor: mean.map((value) => Number(value.toFixed(2))),
        }),
      );
    }
  }
process.exit(0);
