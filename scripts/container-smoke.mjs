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

  console.log('Probing emote broadcast, rate limit, unjoined, and invalid emote...');
  await probeEmotes();

  console.log('Container smoke passed.');
}

/**
 * Opens a WebSocket and joins the room, returning the socket and welcome.
 * The socket stays open for further message exchange.
 */
function joinRoomRaw(name) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(ROOM_URL);
    let settled = false;

    const cleanup = () => {
      clearTimeout(timeout);
      socket.removeEventListener('open', onOpen);
      socket.removeEventListener('message', onMessage);
      socket.removeEventListener('error', onError);
    };

    const settle = (error, value) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (error) {
        void closeSocket(socket);
        reject(error);
      } else {
        resolve(value);
      }
    };

    const timeout = setTimeout(() => {
      settle(new Error(`Timed out waiting for welcome for ${name}`));
    }, WELCOME_TIMEOUT_MS);

    function onOpen() {
      socket.send(
        JSON.stringify({
          type: 'join',
          protocolVersion: 1,
          name,
          appearance: {
            skinTone: 2,
            hairStyle: 1,
            hairColor: 1,
            topColor: 1,
            bottomColor: 0,
            shoeColor: 0,
          },
        }),
      );
    }

    function onMessage(event) {
      let message;
      try {
        message = JSON.parse(typeof event.data === 'string' ? event.data : '');
      } catch {
        return;
      }
      if (message?.type === 'error') {
        settle(new Error(`Room error for ${name}: ${message.code}`));
        return;
      }
      if (message?.type !== 'welcome') return;
      settle(null, { socket, welcome: message });
    }

    function onError() {
      settle(new Error(`WebSocket error for ${name}`));
    }

    socket.addEventListener('open', onOpen);
    socket.addEventListener('message', onMessage);
    socket.addEventListener('error', onError);
  });
}

function waitForMessage(socket, predicate, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.removeEventListener('message', handler);
      reject(new Error('Timed out waiting for message'));
    }, timeoutMs);

    function handler(event) {
      let message;
      try {
        message = JSON.parse(typeof event.data === 'string' ? event.data : '');
      } catch {
        return;
      }
      if (predicate(message)) {
        clearTimeout(timer);
        socket.removeEventListener('message', handler);
        resolve(message);
      }
    }

    socket.addEventListener('message', handler);
  });
}

async function probeEmotes() {
  // Join two clients
  const { socket: socketA, welcome: welcomeA } = await joinRoomRaw('SmokeA');
  const { socket: socketB } = await joinRoomRaw('SmokeB');

  try {
    // Test 1: A sends emote, both A and B receive player-emote
    const bPromise = waitForMessage(socketB, (m) => m.type === 'player-emote');
    socketA.send(JSON.stringify({ type: 'emote', emote: 'wave' }));
    const bEmote = await bPromise;
    if (bEmote.playerId !== welcomeA.selfId) {
      throw new Error(
        `Emote playerId mismatch: expected ${welcomeA.selfId}, got ${bEmote.playerId}`,
      );
    }
    if (bEmote.emote !== 'wave') {
      throw new Error(`Emote kind mismatch: expected wave, got ${bEmote.emote}`);
    }
    if (!Number.isFinite(bEmote.at) || bEmote.at <= 0) {
      throw new Error(`Emote at is not a positive number: ${bEmote.at}`);
    }
    console.log('  broadcast OK');

    // Test 2: A's immediate second emote is rate-limited
    const rateLimitPromise = waitForMessage(
      socketA,
      (m) => m.type === 'error' && m.code === 'emote-rate-limited',
    );
    socketA.send(JSON.stringify({ type: 'emote', emote: 'wave' }));
    const rateLimitError = await rateLimitPromise;
    if (rateLimitError.code !== 'emote-rate-limited') {
      throw new Error(`Expected emote-rate-limited, got ${rateLimitError.code}`);
    }
    console.log('  rate limit OK');

    // Test 3: Unjoined socket cannot send emote
    const unjoinedSocket = new WebSocket(ROOM_URL);
    await new Promise((resolve) =>
      unjoinedSocket.addEventListener('open', resolve, { once: true }),
    );
    const unjoinedErrorPromise = waitForMessage(unjoinedSocket, (m) => m.type === 'error');
    unjoinedSocket.send(JSON.stringify({ type: 'emote', emote: 'wave' }));
    const unjoinedError = await unjoinedErrorPromise;
    if (unjoinedError.code !== 'join-required') {
      throw new Error(`Expected join-required, got ${unjoinedError.code}`);
    }
    void closeSocket(unjoinedSocket);
    console.log('  unjoined rejection OK');

    // Test 4: Invalid emote kind
    const invalidPromise = waitForMessage(
      socketA,
      (m) => m.type === 'error' && m.code === 'invalid-message',
      6000,
    );
    // Wait for cooldown to pass first
    await sleep(2100);
    socketA.send(JSON.stringify({ type: 'emote', emote: 'dance' }));
    const invalidError = await invalidPromise;
    if (invalidError.code !== 'invalid-message') {
      throw new Error(`Expected invalid-message, got ${invalidError.code}`);
    }
    console.log('  invalid emote rejection OK');

    // Test 5: Late join — welcome has no emote history
    const { socket: socketC, welcome: welcomeC } = await joinRoomRaw('SmokeC');
    if (welcomeC.players.some((p) => p.emote)) {
      throw new Error('Late joiner welcome should not contain emote data');
    }
    void closeSocket(socketC);
    console.log('  late join OK');
  } finally {
    await closeSocket(socketA);
    await closeSocket(socketB);
  }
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
