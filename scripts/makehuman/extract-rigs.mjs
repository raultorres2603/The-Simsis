#!/usr/bin/env node
// One-off (TASK-062): records the node hierarchy of the two original character GLBs, so the
// MakeHuman bodies can carry exactly the same bones and every existing clip keeps working.
//
//   node scripts/makehuman/extract-rigs.mjs <male source.glb> <female source.glb>
import { writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const here = dirname(fileURLToPath(import.meta.url));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const round = (values) => values.map((value) => Number(value.toFixed(7)));
const rigs = {};
for (const [index, sex] of ['male', 'female'].entries()) {
  const document = await io.read(process.argv[2 + index]);
  const skin = document.getRoot().listSkins()[0];
  const nodes = [];
  const visit = (node, parent) => {
    if (node.getMesh()) return;
    const id = nodes.length;
    nodes.push({
      name: node.getName(),
      parent,
      t: round(node.getTranslation()),
      r: round(node.getRotation()),
    });
    for (const child of node.listChildren()) visit(child, id);
  };
  for (const node of document.getRoot().listScenes()[0].listChildren()) visit(node, -1);
  rigs[sex] = { nodes, joints: skin.listJoints().map((joint) => joint.getName()) };
}
await writeFile(join(here, 'rigs.json'), `${JSON.stringify(rigs)}\n`);
