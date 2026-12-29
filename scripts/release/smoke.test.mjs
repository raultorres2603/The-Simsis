import assert from 'node:assert/strict';
import test from 'node:test';
import { assertStatus, eventually } from './smoke.mjs';

/** A server that answers in order, the last answer for ever, and a clock that only waiting moves. */
function rehearse(...answers) {
  let time = 0;
  let asked = 0;
  const clock = { now: () => time, wait: async (ms) => void (time += ms) };
  const ask = async () => assertStatus(answers[Math.min(asked++, answers.length - 1)], 403);
  return { result: () => eventually(ask, clock), asked: () => asked, seconds: () => time / 1000 };
}

test('asks again while the network of Cloudflare is not ready', async () => {
  const server = rehearse(522, 500, 403);
  await server.result();
  assert.equal(server.asked(), 3);
});

test('a server that lets somebody in is not asked again', async () => {
  for (const status of [101, 200, 401]) {
    const server = rehearse(status, 403);
    await assert.rejects(server.result(), new RegExp(`the answer is ${status}`));
    assert.equal(server.asked(), 1);
  }
});

test('gives up after a minute when the error stays', async () => {
  const server = rehearse(500);
  await assert.rejects(server.result(), /the answer is 500/);
  assert.equal(server.seconds(), 60);
});
