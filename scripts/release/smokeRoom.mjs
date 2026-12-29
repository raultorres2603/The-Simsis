import http from 'node:http';
import https from 'node:https';
import { PROTOCOL_VERSION } from '../../packages/game-types/src/index.ts';

/** A park nobody is sent to, so the test players are never seen. */
const SMOKE_ROOM = 'park:999';
const MESSAGE_TIMEOUT_MS = 10_000;
/** The server limits how fast a player walks and how often a player speaks. */
const STEP_MS = 200;
const STEPS = 5;
const CHAT_COOLDOWN_MS = 1_000;

const APPEARANCE = {
  skinTone: 1,
  hairStyle: 1,
  hairColor: 1,
  topColor: 1,
  bottomColor: 1,
  shoeColor: 1,
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Status of the answer to an upgrade that must be refused. `fetch` cannot ask for one. */
export function upgradeStatus(gameServerUrl, headers) {
  const url = new URL(`/rooms/${SMOKE_ROOM}`, gameServerUrl.replace(/^ws/, 'http'));
  const client = url.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const request = client.request(url, {
      timeout: MESSAGE_TIMEOUT_MS,
      headers: {
        connection: 'Upgrade',
        upgrade: 'websocket',
        'sec-websocket-version': '13',
        'sec-websocket-key': Buffer.from('the-simsis-smoke').toString('base64'),
        ...headers,
      },
    });
    const finish = (response, socket) => {
      socket?.destroy();
      response.resume();
      resolve(response.statusCode);
    };
    request.on('response', finish);
    request.on('upgrade', finish);
    request.on('timeout', () => request.destroy(new Error('The upgrade got no answer')));
    request.on('error', reject);
    request.end();
  });
}

/** A player with an account, and every message the server sent to it. */
export async function joinRoom({ gameServerUrl, origin, accessToken, name }) {
  // Node accepts headers here; a browser sends its own origin.
  const socket = new WebSocket(`${gameServerUrl}/rooms/${SMOKE_ROOM}`, {
    protocols: ['access-token', accessToken],
    headers: { origin },
  });
  const messages = [];
  const waiting = new Set();
  let closed = false;
  const check = () => waiting.forEach((look) => look());
  socket.addEventListener('message', ({ data }) => {
    messages.push(JSON.parse(data));
    check();
  });
  for (const event of ['close', 'error']) {
    socket.addEventListener(event, () => {
      closed = true;
      check();
    });
  }

  const waitFor = (what, matches) =>
    new Promise((resolve, reject) => {
      const stop = () => {
        clearTimeout(timer);
        waiting.delete(look);
      };
      const fail = (reason) => {
        stop();
        reject(new Error(`${name} did not receive ${what}: ${reason}`));
      };
      const look = () => {
        const found = messages.find(matches);
        if (found) {
          stop();
          resolve(found);
        } else if (closed) fail('the connection closed');
      };
      const timer = setTimeout(() => fail('timeout'), MESSAGE_TIMEOUT_MS);
      waiting.add(look);
      look();
    });

  const send = (message) => socket.send(JSON.stringify(message));
  socket.addEventListener('open', () =>
    send({ type: 'join', protocolVersion: PROTOCOL_VERSION, name, appearance: APPEARANCE }),
  );
  const welcome = await waitFor('welcome', ({ type }) => type === 'welcome');
  return { id: welcome.selfId, welcome, send, waitFor, close: () => socket.close(1000) };
}

/** One player walks and the other one sees it move. */
export async function checkMovement(walker, observer) {
  const start = walker.welcome.players.find(({ id }) => id === walker.id).position;
  const target = { x: start.x + 1, z: start.z + 1 };
  for (let step = 0; step < STEPS; step += 1) {
    walker.send({ type: 'move', position: target, rotation: 0, moving: true });
    await sleep(STEP_MS);
  }
  await observer.waitFor('the movement', ({ type, playerId, position }) => {
    const isWalker = type === 'player-moved' && playerId === walker.id;
    return isWalker && Math.hypot(position.x - start.x, position.z - start.z) > 0.1;
  });
}

export async function checkChat(players) {
  for (const speaker of players) {
    const text = `smoke ${speaker.id.slice(0, 8)}`;
    speaker.send({ type: 'chat', text });
    const isText = ({ type, message }) => type === 'chat' && message.text === text;
    await Promise.all(players.map((player) => player.waitFor('the chat', isText)));
    await sleep(CHAT_COOLDOWN_MS);
  }
}
