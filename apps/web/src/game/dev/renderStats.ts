/**
 * Development-only renderer and texture inventory.
 *
 * The snapshot answers "what is the browser actually holding" without adding
 * production instrumentation: draw calls and triangles come from the renderer
 * that `FpsCounter` already accumulates for the whole frame, geometry and
 * texture counts come from `gl.info.memory`, and the texture inventory is a
 * scene-graph enumeration performed on demand (never per frame).
 *
 * Estimated texture bytes are an RGBA8-equivalent calculation including the
 * 4/3 mip overhead. They are an authored estimate, not a driver-specific VRAM
 * measurement, and must be reported that way.
 */

import * as THREE from 'three';
import type { TrafficTransformSnapshot } from '../scene/trafficGeometry';

export interface TextureDimensionSummary {
  readonly width: number;
  readonly height: number;
  readonly count: number;
}

export interface TextureInventory {
  readonly uniqueTextures: number;
  readonly dimensions: readonly TextureDimensionSummary[];
  readonly estimatedBytes: number;
  readonly estimatedMiB: number;
}

const BYTES_PER_PIXEL = 4;
const MIP_OVERHEAD = 4 / 3;
const MIB = 1024 * 1024;

interface SizedImage {
  readonly width?: number;
  readonly height?: number;
}

function textureDimensions(texture: THREE.Texture): { width: number; height: number } {
  const image = texture.image as SizedImage | null | undefined;
  const width = typeof image?.width === 'number' && image.width > 0 ? image.width : 1;
  const height = typeof image?.height === 'number' && image.height > 0 ? image.height : 1;
  return { width, height };
}

/**
 * RGBA8-equivalent bytes for one texture: base level plus mip chain, and six
 * faces for a cube map. Compressed or float formats are estimated with the
 * same RGBA8 basis so the budget is comparable across assets.
 */
export function estimateTextureBytes(texture: THREE.Texture): number {
  const { width, height } = textureDimensions(texture);
  const faces = (texture as THREE.CubeTexture).isCubeTexture ? 6 : 1;
  const mipFactor = texture.generateMipmaps ? MIP_OVERHEAD : 1;
  return Math.ceil(width * height * BYTES_PER_PIXEL * faces * mipFactor);
}

/** Adds every texture-valued material property to `into`. */
export function collectMaterialTextures(material: THREE.Material, into: Set<THREE.Texture>): void {
  const entries = Object.values(material as unknown as Record<string, unknown>);
  for (const value of entries) {
    if (value instanceof THREE.Texture) {
      into.add(value);
    }
  }
}

/**
 * Walks a scene graph and returns the unique material textures it references.
 * `extras` covers scene-level textures such as the environment map or
 * background that no material owns.
 */
export function collectSceneTextures(
  root: THREE.Object3D,
  extras: readonly (THREE.Texture | null)[] = [],
): Set<THREE.Texture> {
  const textures = new Set<THREE.Texture>();
  root.traverse((object) => {
    const candidate = object as THREE.Object3D & {
      material?: THREE.Material | THREE.Material[];
    };
    if (!candidate.material) return;
    const materials = Array.isArray(candidate.material) ? candidate.material : [candidate.material];
    for (const material of materials) {
      collectMaterialTextures(material, textures);
    }
  });
  for (const extra of extras) {
    if (extra) textures.add(extra);
  }
  return textures;
}

/** De-duplicated dimension histogram plus the RGBA8-equivalent total. */
export function summarizeTextureInventory(textures: Iterable<THREE.Texture>): TextureInventory {
  const unique = new Map<string, THREE.Texture>();
  for (const texture of textures) {
    if (!unique.has(texture.uuid)) {
      unique.set(texture.uuid, texture);
    }
  }

  const histogram = new Map<string, { width: number; height: number; count: number }>();
  let estimatedBytes = 0;
  for (const texture of unique.values()) {
    const { width, height } = textureDimensions(texture);
    const key = `${width}x${height}`;
    const entry = histogram.get(key);
    if (entry) {
      entry.count += 1;
    } else {
      histogram.set(key, { width, height, count: 1 });
    }
    estimatedBytes += estimateTextureBytes(texture);
  }

  const dimensions = [...histogram.values()].sort(
    (a, b) => b.width * b.height - a.width * a.height || b.width - a.width,
  );

  return {
    uniqueTextures: unique.size,
    dimensions,
    estimatedBytes,
    estimatedMiB: estimatedBytes / MIB,
  };
}

export interface RendererSnapshotInput {
  readonly gl: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly renderer: string | null;
  readonly tier: string;
  readonly selectedResolutions: Readonly<Record<string, string>>;
  readonly traffic: readonly TrafficTransformSnapshot[];
  /** `full-scene` for the plaza, `probe-decode-all` for the asset probe. */
  readonly scope: 'full-scene' | 'probe-decode-all';
  readonly extraTextures?: readonly (THREE.Texture | null)[];
  readonly timestamp?: number;
}

export interface VisualFidelitySnapshot {
  readonly timestamp: number;
  readonly scope: 'full-scene' | 'probe-decode-all';
  readonly tier: string;
  readonly selectedResolutions: Readonly<Record<string, string>>;
  readonly renderer: string | null;
  readonly calls: number;
  readonly triangles: number;
  readonly geometries: number;
  readonly textures: number;
  readonly uniqueTextureDimensions: readonly TextureDimensionSummary[];
  readonly estimatedTextureBytes: number;
  readonly estimatedTextureMiB: number;
  readonly traffic: readonly TrafficTransformSnapshot[];
}

/**
 * Assembles the development snapshot. Draw calls and triangles are only exact
 * while `FpsCounter` owns `gl.info.autoReset`; the caller mounts it for
 * `?debugFps=1`, which is exactly when this contract is exposed.
 */
export function captureVisualFidelitySnapshot(
  input: RendererSnapshotInput,
): VisualFidelitySnapshot {
  const textures = collectSceneTextures(input.scene, [
    input.scene.environment,
    input.scene.background instanceof THREE.Texture ? input.scene.background : null,
    ...(input.extraTextures ?? []),
  ]);
  const inventory = summarizeTextureInventory(textures);

  return {
    timestamp: input.timestamp ?? Date.now(),
    scope: input.scope,
    tier: input.tier,
    selectedResolutions: input.selectedResolutions,
    renderer: input.renderer,
    calls: input.gl.info.render.calls,
    triangles: input.gl.info.render.triangles,
    geometries: input.gl.info.memory.geometries,
    textures: input.gl.info.memory.textures,
    uniqueTextureDimensions: inventory.dimensions,
    estimatedTextureBytes: inventory.estimatedBytes,
    estimatedTextureMiB: Number(inventory.estimatedMiB.toFixed(2)),
    traffic: input.traffic,
  };
}

/** Human-readable MiB used by the development overlay and probe. */
export function formatMiB(bytes: number): string {
  return `${(bytes / MIB).toFixed(2)} MiB`;
}

export interface GeometryBreakdownEntry {
  /** Path of named ancestors, trimmed to `depth` levels below the scene. */
  source: string;
  meshes: number;
  /** Draw submissions for the main pass (one per visible mesh or batch). */
  draws: number;
  /** Triangles for one main-pass draw of every visible mesh, instances included. */
  triangles: number;
  castShadow: number;
}

function meshTriangles(mesh: THREE.Mesh): number {
  const geometry = mesh.geometry;
  const index = geometry.index;
  const position = geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
  const vertices = index ? index.count : (position?.count ?? 0);
  const drawCount = Number.isFinite(geometry.drawRange.count)
    ? Math.min(geometry.drawRange.count, vertices)
    : vertices;
  const instances = (mesh as THREE.InstancedMesh).isInstancedMesh
    ? (mesh as THREE.InstancedMesh).count
    : 1;
  return Math.floor(drawCount / 3) * instances;
}

/**
 * Development-only static inventory (TASK-049): visible mesh triangles grouped
 * by the first `depth` named ancestors, or by geometry type and material name
 * when `depth` is 0. It ignores frustum culling and counts a
 * single main pass, so shadow and normal passes are excluded; it answers
 * "which scene part owns the geometry", not "what did the GPU draw".
 */
export function summarizeSceneGeometry(scene: THREE.Object3D, depth = 2): GeometryBreakdownEntry[] {
  const bySource = new Map<string, GeometryBreakdownEntry>();
  const visit = (object: THREE.Object3D, path: string[]): void => {
    if (!object.visible) return;
    const named = object.name ? [...path, object.name] : path;
    const mesh = object as THREE.Mesh;
    if (mesh.isMesh) {
      const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      const kind = `${mesh.geometry.type}:${material?.name || material?.type || '?'}`;
      const source =
        depth === 0
          ? kind
          : depth < 0
            ? `${named.slice(0, -depth).join('/') || '(unnamed)'} ${kind}`
            : named.slice(0, depth).join('/') || '(unnamed)';
      const entry = bySource.get(source) ?? {
        source,
        meshes: 0,
        draws: 0,
        triangles: 0,
        castShadow: 0,
      };
      const triangles = meshTriangles(mesh);
      entry.meshes += 1;
      entry.draws += Array.isArray(mesh.material) ? mesh.material.length : 1;
      entry.triangles += triangles;
      if (mesh.castShadow) entry.castShadow += triangles;
      bySource.set(source, entry);
    }
    for (const child of object.children) visit(child, named);
  };
  visit(scene, []);
  return [...bySource.values()].sort((a, b) => b.triangles - a.triangles);
}
