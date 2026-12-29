import assert from 'node:assert/strict';
import test from 'node:test';
import { decidedStatus } from './smoke.mjs';

/** Answers in order; the last one repeats. */
function server(...answers) {
  let asked = 0;
  return {
    ask: async () => answers[Math.min(asked++, answers.length - 1)],
    asked: () => asked,
  };
}
const noWait = async () => {};

test('asks again while the network of Cloudflare is not ready', async () => {
  const { ask, asked } = server(522, 500, 403);
  assert.equal(await decidedStatus(ask, noWait), 403);
  assert.equal(asked(), 3);
});

test('a server that lets somebody in is not asked again', async () => {
  const { ask, asked } = server(101, 403);
  assert.equal(await decidedStatus(ask, noWait), 101);
  assert.equal(asked(), 1);
});

test('gives up when the error stays', async () => {
  assert.equal(await decidedStatus(server(500).ask, noWait), 500);
});
