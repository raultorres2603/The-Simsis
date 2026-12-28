#!/usr/bin/env node
// TASK-089: packs the retargeted motions into the files the game ships.
//
//   node scripts/motion/pack-locomotion.mjs --rig RIG_JSON          skeleton for retarget.py
//   node scripts/motion/pack-locomotion.mjs CLIPS_JSON [--out dir]  the GLBs and the table
//
// The GLB holds the poses. `locomotionClips.json` holds what the controller needs to choose and time
// them: length, distance, heading, which foot is down and where the feet are, frame by frame.
import { readFileSync } from 'node:fs';
import { stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { io } from '../makehuman/gltf-tools.mjs';
import { PREFIX } from '../makehuman/rig.mjs';
import { writeClips } from './clip-files.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2);
const option = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : null);
/** The woman's body: her skeleton is the canonical one and hips-relative values fit both. */
const BODY = join(root, 'apps/web/public/assets/makehuman/bodies/female.glb');
const TABLE = join(root, 'apps/web/src/game/scene/motion/locomotionClips.json');
const UNITS_PER_METRE = 100;

async function writeRig(path) {
  const document = await io.read(BODY);
  const bones = [];
  const visit = (node, parent) => {
    const name = node.getName().replace(PREFIX, '');
    if (node.getName().startsWith(PREFIX))
      bones.push({
        name,
        parent,
        t: node.getTranslation().map((value) => value / UNITS_PER_METRE),
        r: node.getRotation(),
      });
    for (const child of node.listChildren()) visit(child, parent === undefined ? null : name);
  };
  for (const node of document.getRoot().listScenes()[0].listChildren())
    if (!node.getMesh()) visit(node);
  for (const bone of bones)
    if (!bones.some((other) => other.name === bone.parent)) bone.parent = null;
  await writeFile(path, JSON.stringify({ bones }));
}

/** Joint tracks and the table entry of one retargeted clip. */
function prepare({ fps }, clip) {
  // A loop gets its first pose again at the end, so that it can be played round.
  const rows = clip.loop ? [...clip.hips.keys(), 0] : [...clip.hips.keys()];
  const times = rows.map((_, i) => i / fps);
  const pick = (table) => rows.flatMap((i) => table[i]);
  const closed = (values) => {
    const last = values.slice(-4);
    const before = values.slice(-8, -4);
    const flip = last.reduce((sum, value, k) => sum + value * before[k], 0) < 0;
    return flip ? [...values.slice(0, -4), ...last.map((value) => -value)] : values;
  };
  const bones = Object.fromEntries(
    Object.entries(clip.bones).map(([name, table]) => [
      name,
      { times, values: closed(pick(table)) },
    ]),
  );
  const flags = (side) => clip.down[side].join('');
  return {
    file: { name: clip.name, bones, hips: { times, values: pick(clip.hips) } },
    entry: {
      loop: clip.loop,
      frames: clip.frames,
      distance: Math.round(clip.distance * 1e4) / 1e4,
      ...(clip.loop ? {} : { travel: clip.travel, heading: clip.heading }),
      down: [flags(0), flags(1)],
      feet: clip.feet.map((row) => row.map((value) => Math.round(value * 1e3) / 1e3)),
    },
  };
}

if (option('--rig')) {
  await writeRig(option('--rig'));
} else {
  const source = JSON.parse(readFileSync(argv[0], 'utf8'));
  const outDir = option('--out') ?? join(root, 'apps/web/public/assets/models/animations');
  const files = Object.groupBy(source.clips, (clip) => clip.file);
  for (const [name, clips] of Object.entries(files)) {
    const prepared = clips.map((clip) => prepare(source, clip));
    const path = join(outDir, `${name}.glb`);
    await writeClips(
      path,
      prepared.map((clip) => clip.file),
    );
    console.log(name, prepared.length, 'clips,', (await stat(path)).size, 'bytes');
    if (name !== 'locomotion') continue;
    const table = {
      fps: source.fps,
      clips: Object.fromEntries(prepared.map((clip) => [clip.file.name, clip.entry])),
    };
    await writeFile(TABLE, `${JSON.stringify(table)}\n`);
  }
}
