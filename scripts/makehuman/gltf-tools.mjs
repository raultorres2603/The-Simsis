// What the MakeHuman packers share: glTF reading and writing with meshopt, and the CLI's own helpers.
import { createRequire } from 'node:module';
import { existsSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
// gltf-transform's CLI already depends on these; the repository does not add them itself.
const cli = createRequire(
  realpathSync(join(root, 'node_modules/@gltf-transform/cli/package.json')),
);
// The ES build, so it shares one `@gltf-transform/core` with the import above.
export const load = async (name) => {
  const path = cli.resolve(name);
  const esm = path.replace(/\.cjs$/, '.js');
  return import(existsSync(esm) ? esm : path);
};
export const { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } = await load('meshoptimizer');
export const sharp = (await load('sharp')).default;
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);

export const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
