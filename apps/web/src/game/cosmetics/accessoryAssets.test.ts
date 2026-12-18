import { existsSync, readFileSync } from 'node:fs';
import { EMPTY_EQUIPMENT, SHOP_ITEMS } from '@the-simsis/game-config';
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { captureOriginalMaterials } from '../scene/characterTint';
import { ALL_ASSET_ENTRIES } from '../loaders/assetManifest';
import { resetAccessoryMeshesForTests, registerAccessoryGeometry } from './accessoryMeshes';
import { applyCosmetics, captureAttachmentFrames } from './applyCosmetics';
import { accessoryMeshPaths, getProceduralVisual, wornMeshPaths } from './cosmeticVisuals';

const publicFile = (assetPath: string) => new URL(`../../../public${assetPath}`, import.meta.url);
const MAX_BYTES = 60 * 1024;
const MAX_TRIANGLES = 3000;
const TOTAL_PAYLOAD_CAP = 6 * 1024 * 1024;

function readGlbJson(file: URL) {
  const buffer = readFileSync(file);
  const jsonLength = new DataView(buffer.buffer, buffer.byteOffset).getUint32(12, true);
  return {
    bytes: buffer.length,
    json: JSON.parse(new TextDecoder().decode(buffer.subarray(20, 20 + jsonLength))) as {
      materials: unknown[];
      textures?: unknown[];
      images?: unknown[];
      extensionsUsed?: string[];
      accessors: { count: number }[];
      meshes: { primitives: { indices?: number; attributes: Record<string, number> }[] }[];
    },
  };
}

describe('slice 40E accessory GLBs', () => {
  const paths = accessoryMeshPaths();

  it('references four CC0 accessory meshes', () => {
    expect(paths).toEqual([
      '/assets/models/accessories/bucket-hat.glb',
      '/assets/models/accessories/knit-beanie.glb',
      '/assets/models/accessories/skate-backpack.glb',
      '/assets/models/accessories/sport-sunglasses.glb',
    ]);
  });

  it.each(paths)('%s exists and meets the spec 5.2 caps', (assetPath) => {
    const file = publicFile(assetPath);
    expect(existsSync(file)).toBe(true);
    const { bytes, json } = readGlbJson(file);
    expect(bytes).toBeLessThanOrEqual(MAX_BYTES);
    expect(json.materials).toHaveLength(1);
    expect(json.textures ?? []).toHaveLength(0);
    expect(json.images ?? []).toHaveLength(0);
    // Plain float32 meshes only: no Draco, Meshopt, quantization, or KTX2.
    expect(json.extensionsUsed ?? []).toEqual([]);
    const primitives = json.meshes.flatMap((mesh) => mesh.primitives);
    expect(primitives).toHaveLength(1);
    const primitive = primitives[0]!;
    const countOf = (accessor: number | undefined) => json.accessors[accessor ?? -1]?.count ?? 0;
    const triangles = countOf(primitive.indices ?? primitive.attributes.POSITION) / 3;
    expect(triangles).toBeLessThanOrEqual(MAX_TRIANGLES);
    expect(Object.keys(primitive.attributes)).toContain('COLOR_0');
  });

  it.each(paths)(
    '%s is registered in the asset manifest with agent-api provenance',
    (assetPath) => {
      const entry = ALL_ASSET_ENTRIES.find(
        (asset) => asset.kind === 'model' && asset.path === assetPath,
      );
      expect(entry).toBeDefined();
      expect(entry?.license).toBe('CC0 1.0');
      expect(entry?.intakeMethod).toBe('agent-api');
      expect(entry?.agentApi?.status).toBe('published');
      expect(entry?.agentApi?.licenseSlug).toBe('cc0-1.0');
      expect(entry?.agentApi?.derivative.path).toBe(assetPath);
      const sha = entry?.agentApi?.derivative.sha256;
      expect(sha).toMatch(/^[0-9a-f]{64}$/);
    },
  );

  it('keeps the whole new payload under the 6 MB spec cap', () => {
    const total = paths.reduce((sum, p) => sum + readFileSync(publicFile(p)).length, 0);
    expect(total).toBeLessThanOrEqual(TOTAL_PAYLOAD_CAP);
  });

  it('only item ids that exist in the shop catalog carry a mesh', () => {
    const withMesh = SHOP_ITEMS.filter((item) => {
      const visual = getProceduralVisual(item.id);
      return visual?.kind === 'accessory' && visual.mesh;
    }).map((item) => item.id);
    expect(withMesh.sort()).toEqual(
      [
        'face.olastreet.mirror-shades',
        'head.olastreet.bucket-hat',
        'head.stridelab.knit-beanie',
        'bag.olastreet.mini-backpack',
      ].sort(),
    );
  });
});

describe('accessory mesh attachment', () => {
  afterEach(() => resetAccessoryMeshesForTests());

  function character() {
    const root = new THREE.Group();
    const spine2 = new THREE.Bone();
    spine2.name = 'mixamorigSpine2';
    const head = new THREE.Bone();
    head.name = 'mixamorigHead';
    head.position.set(0, 1.4, 0);
    spine2.add(head);
    root.add(spine2);
    root.updateMatrixWorld(true);
    return root;
  }

  const base = (root: THREE.Object3D) => ({
    originals: captureOriginalMaterials(root),
    frames: captureAttachmentFrames(root),
    fitScale: 1,
    castShadow: false,
    appearance: { hairColor: 0 },
    materialQuality: 'basic' as const,
    detail: 'low' as const,
  });

  it('uses the procedural parts until the GLB geometry has loaded, then the mesh', () => {
    const equipment = { ...EMPTY_EQUIPMENT, bag: 'bag.olastreet.mini-backpack' };
    expect(wornMeshPaths(equipment)).toEqual(['/assets/models/accessories/skate-backpack.glb']);

    const root = character();
    const before = applyCosmetics(root, equipment, base(root));
    expect(before.attachedMeshes).toBe(2);
    before.restore();

    registerAccessoryGeometry(
      '/assets/models/accessories/skate-backpack.glb',
      new THREE.BoxGeometry(0.2, 0.2, 0.2),
    );
    const after = applyCosmetics(root, equipment, base(root));
    expect(after.attachedMeshes).toBe(1);
    after.restore();
  });

  it('asks for no accessory GLB for an item that is a fitted MakeHuman file', () => {
    const equipment = { ...EMPTY_EQUIPMENT, head: 'head.stridelab.knit-beanie' };
    expect(wornMeshPaths(equipment)).toEqual([]);

    const root = character();
    const fitted = applyCosmetics(root, equipment, { ...base(root), wardrobe: true });
    expect(fitted.attachedMeshes).toBe(0);
    fitted.restore();
  });
});
