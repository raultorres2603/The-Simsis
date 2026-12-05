#!/usr/bin/env node
/**
 * Container-network smoke test. Runs inside the Compose network after the web,
 * API, and game-server health checks pass. Uses only Node 24 built-ins.
 */

const WEB_URL = process.env.SMOKE_WEB_URL ?? 'http://web:5173/';
const API_HEALTH_URL = process.env.SMOKE_API_HEALTH_URL ?? 'http://api:8787/health';
const GAME_HEALTH_URL = process.env.SMOKE_GAME_HEALTH_URL ?? 'http://game-server:8788/health';
const ROOM_URL = process.env.SMOKE_ROOM_URL ?? 'ws://game-server:8788/rooms/plaza:001';
const ATTEMPTS = Number(process.env.SMOKE_ATTEMPTS ?? 30);
const RETRY_DELAY_MS = 1000;
const REQUEST_TIMEOUT_MS = 5000;
const WELCOME_TIMEOUT_MS = 10000;
const CLOSE_TIMEOUT_MS = 500;
const EXIT_FLUSH_MS = 250;

const JOIN_MESSAGE = {
  type: 'join',
  protocolVersion: 1,
  name: 'ContainerSmoke',
  appearance: {
    skinTone: 2,
    hairStyle: 1,
    hairColor: 1,
    topColor: 1,
    bottomColor: 0,
    shoeColor: 0,
  },
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function describeError(error) {
  return error instanceof Error ? error.message : String(error);
}

async function withRetries(label, task) {
  let lastError;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    try {
      return await task();
    } catch (error) {
      lastError = error;
      if (attempt < ATTEMPTS) await sleep(RETRY_DELAY_MS);
    }
  }
  throw new Error(`${label} failed after ${ATTEMPTS} attempts: ${describeError(lastError)}`);
}

async function fetchAppRoot() {
  return withRetries('web root', async () => {
    const response = await fetch(WEB_URL, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    if (!response.ok) throw new Error(`${WEB_URL} returned HTTP ${response.status}`);
    const body = await response.text();
    if (!body.includes('id="root"')) {
      throw new Error(`${WEB_URL} did not return the application root element`);
    }
    return body;
  });
}

async function fetchHealth(label, url, expectedService) {
  return withRetries(label, async () => {
    const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}`);
    const payload = await response.json();
    if (payload?.ok !== true || payload?.service !== expectedService) {
      throw new Error(`${url} returned an unexpected health payload`);
    }
    return payload;
  });
}

function closeSocket(socket) {
  return new Promise((resolve) => {
    if (socket.readyState === WebSocket.CLOSED) {
      resolve();
      return;
    }

    const timer = setTimeout(resolve, CLOSE_TIMEOUT_MS);
    socket.addEventListener(
      'close',
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );

    try {
      socket.close(1000, 'Smoke test complete');
    } catch {
      clearTimeout(timer);
      resolve();
    }
  });
}

function joinRoom() {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(ROOM_URL);
    let settled = false;

    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      void closeSocket(socket).then(() => {
        if (error) reject(error);
        else resolve(value);
      });
    };

    const timeout = setTimeout(() => {
      finish(new Error(`Timed out waiting for "welcome" from ${ROOM_URL}`));
    }, WELCOME_TIMEOUT_MS);

    socket.addEventListener('open', () => {
      socket.send(JSON.stringify(JOIN_MESSAGE));
    });

    socket.addEventListener('message', (event) => {
      let message;
      try {
        message = JSON.parse(typeof event.data === 'string' ? event.data : '');
      } catch {
        finish(new Error('The room sent a non-JSON message'));
        return;
      }

      if (message?.type === 'error') {
        finish(new Error(`The room rejected join with error "${message.code}"`));
        return;
      }

      if (message?.type !== 'welcome') return;

      if (typeof message.selfId !== 'string' || message.selfId.length === 0) {
        finish(new Error('The welcome message has no selfId'));
        return;
      }
      if (message.roomId !== 'plaza:001') {
        finish(new Error(`The welcome message has roomId "${message.roomId}"`));
        return;
      }
      if (
        !Array.isArray(message.players) ||
        !message.players.some((player) => player?.id === message.selfId)
      ) {
        finish(new Error('The welcome message does not contain the joined player'));
        return;
      }

      finish(null, message);
    });

    socket.addEventListener('error', () => {
      finish(new Error(`WebSocket error while connecting to ${ROOM_URL}`));
    });

    socket.addEventListener('close', () => {
      if (!settled) finish(new Error('The room closed the WebSocket before welcome'));
    });
  });
}

async function main() {
  console.log(`Checking web root: ${WEB_URL}`);
  await fetchAppRoot();

  console.log(`Checking API health: ${API_HEALTH_URL}`);
  await fetchHealth('API health', API_HEALTH_URL, 'the-simsis-api');

  console.log(`Checking game-server health: ${GAME_HEALTH_URL}`);
  await fetchHealth('game-server health', GAME_HEALTH_URL, 'the-simsis-game-server');

  console.log(`Joining room: ${ROOM_URL}`);
  const welcome = await joinRoom();
  console.log(`Received welcome for room ${welcome.roomId} as ${welcome.selfId}`);

  console.log('Container smoke passed.');
}

function scheduleExit(code) {
  // The smoke container must terminate deterministically even if a WebSocket
  // or an HTTP keep-alive handle is still open. Leave a short flush window for
  // stdout, then exit with an explicit status.
  setTimeout(() => process.exit(code), EXIT_FLUSH_MS);
}

main().then(
  () => {
    process.exitCode = 0;
    scheduleExit(0);
  },
  (error) => {
    console.error(`Container smoke failed: ${describeError(error)}`);
    process.exitCode = 1;
    scheduleExit(1);
  },
);
