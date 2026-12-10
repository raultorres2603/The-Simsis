import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  captureVisualFidelitySnapshot,
  collectSceneTextures,
  estimateTextureBytes,
  summarizeTextureInventory,
} from './renderStats';
import { sampleTrafficSnapshot } from '../scene/trafficGeometry';
import {
  COMPOSITE_INSTANCE_COLOR_BYTES,
  GLB_TEXTURE_BUDGET_BYTES,
  INSTANCE_MATRIX_BYTES,
  LOW_TEXTURE_BASELINE_BYTES,
  RESOURCE_BUDGET,
  TEXTURE_STEADY_BOUND_BYTES,
} from '../scene/glbModels';
import {
  GROUND_INSTANCE_MATRIX_BYTES,
  GROUND_TEXTURE_BOUND_BYTES,
  TASK_021_TEXTURE_BASELINE_BYTES,
  TASK_021_TEXTURE_HEADROOM_BYTES,
  TASK_021_TEXTURE_STEADY_BOUND_BYTES,
} from '../scene/groundModules';

function dataTexture(width: number, height: number, generateMipmaps = true): THREE.DataTexture {
  const texture = new THREE.DataTexture(new Uint8Array(4), width, height);
  texture.generateMipmaps = generateMipmaps;
  texture.needsUpdate = true;
  return texture;
}

function fakeRenderer(): THREE.WebGLRenderer {
  return {
    info: {
      render: { calls: 123, triangles: 4_567 },
      memory: { geometries: 8, textures: 9 },
    },
  } as unknown as THREE.WebGLRenderer;
}

describe('render statistics', () => {
  it('estimates RGBA8 bytes with 4/3 mip overhead', () => {
    expect(estimateTextureBytes(dataTexture(1024, 1024))).toBe(5_592_406);
    expect(estimateTextureBytes(dataTexture(512, 512))).toBe(1_398_102);
    expect(estimateTextureBytes(dataTexture(512, 512, false))).toBe(1_048_576);
  });

  it('reproduces the TASK-017 §4.9 payload arithmetic', () => {
    const fiveTwelve = estimateTextureBytes(dataTexture(512, 512));
    const tenTwentyFour = estimateTextureBytes(dataTexture(1024, 1024));
    const set512 = fiveTwelve * 3;
    const set1024 = tenTwentyFour + fiveTwelve * 2;
    expect(set512).toBe(4_194_306);
    expect(set1024).toBe(8_388_610);

    const low = 7 * set512 + fiveTwelve;
    const mediumPlus = 2 * set1024 + 5 * set512 + fiveTwelve;
    expect(low).toBe(30_758_244);
    expect(mediumPlus).toBe(39_146_852);
    expect(32 * 1024 * 1024).toBe(33_554_432);
    expect(40 * 1024 * 1024).toBe(41_943_040);
    expect(76 * 1024 * 1024).toBe(79_691_776);
    expect(low).toBeLessThanOrEqual(32 * 1024 * 1024);
    expect(mediumPlus).toBeLessThanOrEqual(40 * 1024 * 1024);
    expect(2 * mediumPlus).toBeLessThanOrEqual(76 * 1024 * 1024);
  });

  it('reproduces the TASK-024 three-512-texture and matrix budgets', () => {
    expect(GLB_TEXTURE_BUDGET_BYTES).toBe(4_194_306);
    expect(GLB_TEXTURE_BUDGET_BYTES).toBe(3 * Math.ceil(512 * 512 * 4 * (4 / 3)));
    expect(TEXTURE_STEADY_BOUND_BYTES).toBe(183_151_318);
    expect(TEXTURE_STEADY_BOUND_BYTES).toBe(178_957_012 + GLB_TEXTURE_BUDGET_BYTES);
    expect(TEXTURE_STEADY_BOUND_BYTES).toBeLessThan(196_782_804);
    expect(LOW_TEXTURE_BASELINE_BYTES).toBe(144_354_004);
    expect(INSTANCE_MATRIX_BYTES).toBe(111_104);
    expect(COMPOSITE_INSTANCE_COLOR_BYTES).toBe(20_160);
    expect(RESOURCE_BUDGET).toEqual({
      sourceGeometries: 28,
      nonDepthMaterialVariants: 25,
      uniqueTextures: 6,
      instanceMatrixBytes: 111_104,
    });
  });

  it('reproduces the TASK-021 section 15.4 texture and matrix budgets', () => {
    // The approved amendment supersedes the pre-TASK-021 planning bound with
    // the enforced 195,734,228 B steady ceiling and leaves 13,981,012 B of
    // headroom above the measured post-TASK-023/024 baseline.
    expect(TASK_021_TEXTURE_STEADY_BOUND_BYTES).toBe(195_734_228);
    expect(TASK_021_TEXTURE_BASELINE_BYTES).toBe(181_753_216);
    expect(TASK_021_TEXTURE_HEADROOM_BYTES).toBe(13_981_012);
    // Both module models share the same two validated 512² images.
    expect(GROUND_TEXTURE_BOUND_BYTES).toBe(2 * 1_398_102);
    expect(GROUND_TEXTURE_BOUND_BYTES).toBeLessThanOrEqual(TASK_021_TEXTURE_HEADROOM_BYTES);
    expect(GROUND_INSTANCE_MATRIX_BYTES).toBe(10_112);
    expect(LOW_TEXTURE_BASELINE_BYTES).toBe(144_354_004);
  });

  it('counts six faces for cube textures', () => {
    const cube = new THREE.CubeTexture();
    cube.generateMipmaps = true;
    // A CubeTexture without image data falls back to 1x1 per face.
    expect(estimateTextureBytes(cube)).toBe(Math.ceil(1 * 1 * 4 * 6 * (4 / 3)));
    expect(estimateTextureBytes(cube)).toBe(32);
  });

  it('de-duplicates shared textures and groups dimensions', () => {
    const shared = dataTexture(512, 512);
    const other = dataTexture(1024, 1024);
    const inventory = summarizeTextureInventory([shared, other, shared]);

    expect(inventory.uniqueTextures).toBe(2);
    expect(inventory.dimensions).toEqual([
      { width: 1024, height: 1024, count: 1 },
      { width: 512, height: 512, count: 1 },
    ]);
    expect(inventory.estimatedBytes).toBe(5_592_406 + 1_398_102);
    expect(inventory.estimatedMiB).toBeCloseTo(inventory.estimatedBytes / (1024 * 1024), 10);
  });

  it('finds textures referenced by nested materials and scene extras', () => {
    const map = dataTexture(256, 256, false);
    const normalMap = dataTexture(128, 128, false);
    const environment = dataTexture(64, 64, false);
    const material = new THREE.MeshStandardMaterial({ map, normalMap, roughness: 0.5 });
    const child = new THREE.Mesh(new THREE.BoxGeometry(), material);
    const untouched = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    const scene = new THREE.Scene();
    scene.add(child, untouched);
    const group = new THREE.Group();
    group.add(child.clone());
    scene.add(group);

    const textures = collectSceneTextures(scene, [environment]);
    expect(textures.size).toBe(3);
    expect(textures.has(map)).toBe(true);
    expect(textures.has(normalMap)).toBe(true);
    expect(textures.has(environment)).toBe(true);
  });

  it('assembles the development snapshot from renderer info and the scene', () => {
    const map = dataTexture(512, 512, false);
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map })));

    const snapshot = captureVisualFidelitySnapshot({
      gl: fakeRenderer(),
      scene,
      renderer: 'ANGLE (Test Renderer)',
      tier: 'high',
      selectedResolutions: { grass: '512' },
      traffic: sampleTrafficSnapshot(1),
      scope: 'full-scene',
      timestamp: 1_700_000_000_000,
    });

    expect(snapshot.timestamp).toBe(1_700_000_000_000);
    expect(snapshot.scope).toBe('full-scene');
    expect(snapshot.tier).toBe('high');
    expect(snapshot.selectedResolutions).toEqual({ grass: '512' });
    expect(snapshot.renderer).toBe('ANGLE (Test Renderer)');
    expect(snapshot.calls).toBe(123);
    expect(snapshot.triangles).toBe(4_567);
    expect(snapshot.geometries).toBe(8);
    expect(snapshot.textures).toBe(9);
    expect(snapshot.uniqueTextureDimensions).toEqual([{ width: 512, height: 512, count: 1 }]);
    expect(snapshot.estimatedTextureBytes).toBe(1_048_576);
    expect(snapshot.estimatedTextureMiB).toBe(1);
    expect(snapshot.traffic).toHaveLength(4);
  });
});
