#!/usr/bin/env node
// TASK-089: turns the feet recorded by the character probe into numbers.
//
//   node scripts/gait-metrics.mjs <file.gait.json>...
//
// While a foot is on the floor, some point of it should stand still. Of all the ankles and toes that are
// down, the one that moves least tells how much the character slides.
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Metres above the lowest place of a joint at which the foot still counts as on the floor. */
const ON_FLOOR = 0.02;
const FEET = [
  ['LeftFoot', 'LeftToeBase'],
  ['RightFoot', 'RightToeBase'],
];
const JOINTS = ['Hips', 'Spine2', 'Head', 'LeftHand', 'RightHand', 'LeftForeArm', 'RightForeArm'];
const LEGS = ['LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot'];

const percentile = (values, share) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))] ?? 0;
};
const flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);

/** @param samples `{ t, root: [x, z], speed, bones: { name: [x, y, z] } }[]` */
export function gaitMetrics(samples) {
  const lowest = Object.fromEntries(
    FEET.flat().map((name) => [
      name,
      percentile(
        samples.map((s) => s.bones[name][1]),
        0.02,
      ),
    ]),
  );
  let [slid, travelled, stance] = [0, 0, 0];
  const slides = [];
  for (let i = 1; i < samples.length; i += 1) {
    const [before, now] = [samples[i - 1], samples[i]];
    travelled += Math.hypot(now.root[0] - before.root[0], now.root[1] - before.root[1]);
    const steps = FEET.flat()
      .filter((name) => now.bones[name][1] - lowest[name] < ON_FLOOR)
      .map((name) => flat(now.bones[name], before.bones[name]));
    if (steps.length === 0) continue;
    const step = Math.min(...steps);
    slid += step;
    stance += now.t - before.t;
    slides.push(step / (now.t - before.t));
  }
  const jolts = (names) => {
    const values = [];
    for (let i = 2; i < samples.length; i += 1) {
      const [a, b, c] = [samples[i - 2], samples[i - 1], samples[i]];
      const [first, second] = [b.t - a.t, c.t - b.t];
      for (const name of names) {
        const speed = (from, to, dt) =>
          [0, 1, 2].map((k) => {
            const root = k === 1 ? 0 : to.root[k / 2] - from.root[k / 2];
            return (to.bones[name][k] - from.bones[name][k] - root) / dt;
          });
        const [v0, v1] = [speed(a, b, first), speed(b, c, second)];
        values.push(Math.hypot(...v1.map((v, k) => v - v0[k])) / ((first + second) / 2));
      }
    }
    return values;
  };
  const body = jolts(JOINTS);
  const legs = jolts(LEGS);
  return {
    frames: samples.length,
    metres: travelled,
    slidePerMetre: travelled > 0.5 ? slid / travelled : null,
    slideSpeed: stance > 0 ? slid / stance : 0,
    slideSpeedP95: percentile(slides, 0.95),
    stanceShare: stance / (samples.at(-1).t - samples[0].t),
    lowestToe: Math.min(
      ...FEET.map(([, toe]) =>
        percentile(
          samples.map((s) => s.bones[toe][1]),
          0,
        ),
      ),
    ),
    bodyJoltP99: percentile(body, 0.99),
    bodyJoltMax: percentile(body, 1),
    legJoltP99: percentile(legs, 0.99),
    legJoltMax: percentile(legs, 1),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const rows = Object.fromEntries(
    process.argv.slice(2).map((file) => {
      const metrics = gaitMetrics(JSON.parse(readFileSync(file, 'utf8')));
      const rounded = Object.entries(metrics).map(([key, value]) => [
        key,
        typeof value === 'number' ? Math.round(value * 1000) / 1000 : value,
      ]);
      return [basename(file, '.gait.json'), Object.fromEntries(rounded)];
    }),
  );
  console.table(rows);
}
