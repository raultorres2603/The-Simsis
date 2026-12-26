#!/usr/bin/env node
/**
 * Container-network smoke test. Runs inside the Compose network after the web,
 * API, and game-server health checks pass. Uses only Node 24 built-ins.
 */

import { PROTOCOL_VERSION } from '../packages/game-types/src/index.ts';

const WEB_URL = process.env.SMOKE_WEB_URL ?? 'http://web:5173/';
const API_HEALTH_URL = process.env.SMOKE_API_HEALTH_URL ?? 'http://api:8787/health';
const GAME_HEALTH_URL = process.env.SMOKE_GAME_HEALTH_URL ?? 'http://game-server:8788/health';
// Inside the network of the containers there is no TLS.
// nosemgrep: javascript.lang.security.detect-insecure-websocket.detect-insecure-websocket
const ROOM_URL = process.env.SMOKE_ROOM_URL ?? 'ws://game-server:8788/rooms/plaza:001';
const ATTEMPTS = Number(process.env.SMOKE_ATTEMPTS ?? 30);
const RETRY_DELAY_MS = 1000;
const REQUEST_TIMEOUT_MS = 5000;
const WELCOME_TIMEOUT_MS = 10000;
const CLOSE_TIMEOUT_MS = 500;
const EXIT_FLUSH_MS = 250;

const JOIN_MESSAGE = {
  type: 'join',
  protocolVersion: PROTOCOL_VERSION,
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

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function assertNear(actual, expected, tolerance, label) {
  if (!actual || distance(actual, expected) > tolerance) {
    throw new Error(
      `${label}: expected (${expected.x}, ${expected.z}) within ${tolerance}, got ${JSON.stringify(actual)}`,
    );
  }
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

  console.log('Probing sit broadcast, seat occupancy, stand, and seated collision...');
  await probeActions();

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
          protocolVersion: PROTOCOL_VERSION,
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

function expectNoMessage(socket, predicate, windowMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.removeEventListener('message', handler);
      resolve();
    }, windowMs);

    function handler(event) {
      let message;
      try {
        message = JSON.parse(typeof event.data === 'string' ? event.data : '');
      } catch {
        return;
      }
      if (!predicate(message)) return;
      clearTimeout(timer);
      socket.removeEventListener('message', handler);
      reject(new Error(`Unexpected message ${message.type}`));
    }

    socket.addEventListener('message', handler);
  });
}

async function walkTo(sender, observer, playerId, target, steps = 5) {
  let position = null;
  for (let step = 0; step < steps; step += 1) {
    const moved = waitForMessage(
      observer,
      (message) => message.type === 'player-moved' && message.playerId === playerId,
      5000,
    );
    sender.send(
      JSON.stringify({
        type: 'move',
        position: target,
        rotation: 0,
        moving: true,
      }),
    );
    const message = await moved;
    position = message.position;
    await sleep(180);
  }
  return position;
}

async function probeActions() {
  const benchSeat0 = { x: 0.6, z: 7.7 };
  const benchApproach0 = { x: 0.6, z: 6.9 };
  // Where the room puts a player who stands up (`getSeatExit` in game-config).
  const benchExit0 = { x: 0.6, z: 7.16 };
  const benchApproach1 = { x: 0.2, z: 6.9 };

  const { socket: socketA, welcome: welcomeA } = await joinRoomRaw('ActionA');
  const { socket: socketB, welcome: welcomeB } = await joinRoomRaw('ActionB');

  try {
    await walkTo(socketA, socketB, welcomeA.selfId, benchApproach0);
    await walkTo(socketB, socketA, welcomeB.selfId, benchApproach1);
    const startB = await walkTo(socketB, socketA, welcomeB.selfId, benchApproach1, 2);
    if (startB && Math.hypot(startB.x - benchApproach1.x, startB.z - benchApproach1.z) > 0.25) {
      throw new Error('SmokeB did not reach the bench approach');
    }
    console.log('  movement to bench OK');

    const sitForB = waitForMessage(
      socketB,
      (message) => message.type === 'player-action' && message.actionId === 'sit',
    );
    const sitForA = waitForMessage(
      socketA,
      (message) => message.type === 'player-action' && message.actionId === 'sit',
    );
    socketA.send(
      JSON.stringify({
        type: 'action',
        actionId: 'sit',
        objectId: 'bench-0',
        seatIndex: 0,
      }),
    );

    for (const message of await Promise.all([sitForB, sitForA])) {
      if (message.playerId !== welcomeA.selfId) {
        throw new Error(`Sit playerId mismatch: ${message.playerId}`);
      }
      if (message.objectId !== 'bench-0' || message.seatIndex !== 0) {
        throw new Error(`Sit seat mismatch: ${message.objectId}/${message.seatIndex}`);
      }
      if (!Number.isFinite(message.at) || message.at <= 0) {
        throw new Error(`Sit at is invalid: ${message.at}`);
      }
    }
    console.log('  sit broadcast OK');

    // N1 regression: a stand immediately after the accepted sit must bypass
    // the sit throttle, release the seat, and allow movement again.
    const immediateStandForA = waitForMessage(
      socketA,
      (message) =>
        message.type === 'player-action' &&
        message.actionId === 'stand' &&
        message.playerId === welcomeA.selfId,
    );
    const immediateStandForB = waitForMessage(
      socketB,
      (message) =>
        message.type === 'player-action' &&
        message.actionId === 'stand' &&
        message.playerId === welcomeA.selfId,
    );
    socketA.send(JSON.stringify({ type: 'action', actionId: 'stand' }));
    await Promise.all([immediateStandForA, immediateStandForB]);
    console.log('  immediate stand after sit OK');

    // Accepted release already moved the authoritative state to the seat exit,
    // before the client plays its visual exit. A late joiner must see it.
    const lateStand = await joinRoomRaw('SmokeLateStand');
    const lateStandPlayer = lateStand.welcome.players.find(
      (player) => player.id === welcomeA.selfId,
    );
    assertNear(lateStandPlayer?.position, benchExit0, 0.15, 'late-join position after stand');
    void closeSocket(lateStand.socket);
    console.log('  late-join exit state after stand OK');

    await sleep(150);
    const postStandMoveForB = waitForMessage(
      socketB,
      (message) => message.type === 'player-moved' && message.playerId === welcomeA.selfId,
    );
    socketA.send(
      JSON.stringify({
        type: 'move',
        position: { x: 0.5, z: 6.5 },
        rotation: 0,
        moving: true,
      }),
    );
    await postStandMoveForB;
    console.log('  post-stand move OK');

    // Re-seat A for the occupancy and collision probes below. The sit interval
    // starts from the accepted stand, so wait beyond 500 ms.
    await sleep(550);
    const reseatForA = waitForMessage(
      socketA,
      (message) =>
        message.type === 'player-action' &&
        message.actionId === 'sit' &&
        message.playerId === welcomeA.selfId,
    );
    const reseatForB = waitForMessage(
      socketB,
      (message) =>
        message.type === 'player-action' &&
        message.actionId === 'sit' &&
        message.playerId === welcomeA.selfId,
    );
    socketA.send(
      JSON.stringify({
        type: 'action',
        actionId: 'sit',
        objectId: 'bench-0',
        seatIndex: 0,
      }),
    );
    await Promise.all([reseatForA, reseatForB]);
    console.log('  re-sit after stand OK');

    // Accepted seat entry already owns the seat-centre position; a late joiner
    // must see it and the seated player must be movement-locked.
    const lateSeat = await joinRoomRaw('SmokeLateSeat');
    const lateSeatPlayer = lateSeat.welcome.players.find((player) => player.id === welcomeA.selfId);
    assertNear(lateSeatPlayer?.position, benchSeat0, 0.1, 'late-join seat centre after sit');
    void closeSocket(lateSeat.socket);
    console.log('  late-join seat-centre state OK');

    const seatedMoveBlocked = expectNoMessage(
      socketB,
      (message) => message.type === 'player-moved' && message.playerId === welcomeA.selfId,
      500,
    );
    socketA.send(
      JSON.stringify({
        type: 'move',
        position: { x: benchSeat0.x, z: benchSeat0.z - 0.7 },
        rotation: 0,
        moving: true,
      }),
    );
    await seatedMoveBlocked;
    console.log('  seated movement lock OK');

    const occupiedError = waitForMessage(
      socketB,
      (message) => message.type === 'error' && message.code === 'seat-occupied',
    );
    socketB.send(
      JSON.stringify({
        type: 'action',
        actionId: 'sit',
        objectId: 'bench-0',
        seatIndex: 0,
      }),
    );
    await occupiedError;
    console.log('  seat-occupied rejection OK');

    await sleep(200);
    const blocked = expectNoMessage(
      socketA,
      (message) => message.type === 'player-moved' && message.playerId === welcomeB.selfId,
      500,
    );
    // Aim just past the bench collider edge but inside the seated player's
    // separation circle, so object collision cannot mask the dynamic check.
    socketB.send(
      JSON.stringify({
        type: 'move',
        position: { x: benchSeat0.x, z: 7.08 },
        rotation: 0,
        moving: true,
      }),
    );
    await blocked;
    console.log('  seated-player collision rejection OK');

    const legBlocked = expectNoMessage(
      socketA,
      (message) => message.type === 'player-moved' && message.playerId === welcomeB.selfId,
      500,
    );
    // The seated player's legs extend forward from the seat; a step into the
    // forward leg circle must be rejected even though it is outside the bench
    // tabletop box.
    socketB.send(
      JSON.stringify({
        type: 'move',
        position: { x: benchSeat0.x, z: benchSeat0.z - 0.56 },
        rotation: 0,
        moving: true,
      }),
    );
    await legBlocked;
    console.log('  seated leg-area blocking OK');

    await sleep(550);
    const secondSeatForA = waitForMessage(
      socketA,
      (message) =>
        message.type === 'player-action' &&
        message.actionId === 'sit' &&
        message.playerId === welcomeB.selfId,
    );
    const secondSeatForB = waitForMessage(
      socketB,
      (message) =>
        message.type === 'player-action' &&
        message.actionId === 'sit' &&
        message.playerId === welcomeB.selfId,
    );
    socketB.send(
      JSON.stringify({
        type: 'action',
        actionId: 'sit',
        objectId: 'bench-0',
        seatIndex: 1,
      }),
    );
    for (const message of await Promise.all([secondSeatForA, secondSeatForB])) {
      if (message.objectId !== 'bench-0' || message.seatIndex !== 1) {
        throw new Error(`Second seat mismatch: ${message.objectId}/${message.seatIndex}`);
      }
    }
    console.log('  two-seat occupancy OK');

    const standForA = waitForMessage(
      socketA,
      (message) =>
        message.type === 'player-action' &&
        message.actionId === 'stand' &&
        message.playerId === welcomeA.selfId,
    );
    socketA.send(JSON.stringify({ type: 'action', actionId: 'stand' }));
    await standForA;
    console.log('  stand broadcast OK');

    await sleep(550);
    const standForB = waitForMessage(
      socketB,
      (message) =>
        message.type === 'player-action' &&
        message.actionId === 'stand' &&
        message.playerId === welcomeB.selfId,
    );
    socketB.send(JSON.stringify({ type: 'action', actionId: 'stand' }));
    await standForB;
    console.log('  second stand OK');

    // A sits again so disconnecting while seated can be observed.
    await sleep(550);
    const reSitForA = waitForMessage(
      socketA,
      (message) =>
        message.type === 'player-action' &&
        message.actionId === 'sit' &&
        message.playerId === welcomeA.selfId,
    );
    socketA.send(
      JSON.stringify({
        type: 'action',
        actionId: 'sit',
        objectId: 'bench-0',
        seatIndex: 0,
      }),
    );
    await reSitForA;

    const leftForB = waitForMessage(
      socketB,
      (message) => message.type === 'player-left' && message.playerId === welcomeA.selfId,
    );
    await closeSocket(socketA);
    await leftForB;

    await sleep(550);
    const freedSeatForB = waitForMessage(
      socketB,
      (message) =>
        message.type === 'player-action' &&
        message.actionId === 'sit' &&
        message.playerId === welcomeB.selfId,
    );
    socketB.send(
      JSON.stringify({
        type: 'action',
        actionId: 'sit',
        objectId: 'bench-0',
        seatIndex: 0,
      }),
    );
    const freedSeat = await freedSeatForB;
    if (freedSeat.objectId !== 'bench-0' || freedSeat.seatIndex !== 0) {
      throw new Error(`Freed seat mismatch: ${freedSeat.objectId}/${freedSeat.seatIndex}`);
    }
    console.log('  disconnect frees the seat OK');

    await sleep(550);
    const talkForB = waitForMessage(
      socketB,
      (message) =>
        message.type === 'player-action' &&
        message.actionId === 'talk' &&
        message.playerId === welcomeB.selfId,
    );
    socketB.send(JSON.stringify({ type: 'action', actionId: 'talk' }));
    await talkForB;

    // `stand` is exempt from the interval, but every other action id must
    // still be rate-limited while the accepted talk is inside its 250 ms slot.
    for (const actionId of ['talk', 'wave', 'cheer', 'clap']) {
      const rateLimitForB = waitForMessage(
        socketB,
        (message) => message.type === 'error' && message.code === 'action-rate-limited',
      );
      socketB.send(JSON.stringify({ type: 'action', actionId }));
      await rateLimitForB;
    }
    console.log('  action rate limit OK (talk, wave, cheer, clap)');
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
