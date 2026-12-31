import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { decodeClothFile, type ClothFile } from '../cloth/clothFile';
import { analyzeBodyRig } from '../wardrobe/bodyRig';
import { decodeVertexBits } from './bodyCoverage';
import {
  bodyModelPath,
  clothPath,
  getWornAsset,
  texturePath,
  wornModelPath,
  type BodySex,
} from './wornCatalog';
import { bakeWornGeometry, registerResource, type WornGeometry } from './wornLoader';
import { readShape } from './wornShape';

/** The shipped bodies, garments and cloth files, for the tests. */

export const publicFile = (path: string) => new URL(`../../../public${path}`, import.meta.url);

async function parse(path: string): Promise<GLTF> {
  const bytes = readFileSync(publicFile(path));
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const buffer = new Uint8Array(bytes).buffer;
  return loader.parseAsync(buffer, '');
}

export async function loadBody(sex: BodySex) {
  const { scene } = await parse(bodyModelPath(sex));
  scene.updateMatrixWorld(true);
  return { scene, rig: analyzeBodyRig(scene)! };
}

export async function loadWorn(id: string, sex: BodySex): Promise<WornGeometry> {
  const { scene } = await parse(wornModelPath(id, sex));
  let mesh: THREE.Mesh | undefined;
  scene.traverse((object) => {
    if (object instanceof THREE.Mesh) mesh ??= object;
  });
  const worn = {
    geometry: bakeWornGeometry(mesh!),
    hidden: decodeVertexBits(scene.userData.hidden),
    shape: readShape(scene.userData),
  };
  registerResource(wornModelPath(id, sex), worn);
  const asset = getWornAsset(id)!;
  if (asset.texture.map) registerResource(texturePath(id), new THREE.Texture());
  if (asset.texture.normal) registerResource(texturePath(`${id}.normal`), new THREE.Texture());
  return worn;
}

/** The cloth of a garment that `loadWorn` has registered. */
export function loadCloth(id: string, sex: BodySex): ClothFile {
  const path = clothPath(id, sex)!;
  const file = decodeClothFile(new Uint8Array(readFileSync(publicFile(path))).buffer);
  registerResource(path, file);
  return file;
}
