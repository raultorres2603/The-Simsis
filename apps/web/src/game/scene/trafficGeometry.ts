/**
 * Pure motion helpers for the four decorative traffic cars.
 *
 * The plaza has no drivable vehicles: `DistantScene` animates four decorative
 * cars on fixed outer-road lanes from the shared render clock. This module
 * holds the lane definitions, the legacy motion formula, the tiered procedural
 * hatchback geometry, and the six material batch definitions so the production
 * renderer, the development probe, and the unit tests cannot drift apart.
 *
 * Geometry is built once per tier and shared by all four instances. All parts
 * are merged per material with `BufferGeometryUtils.mergeGeometries`; source
 * primitives are disposed right after merging.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GraphicsSetting } from '../settings/GraphicsConfig';

export type TrafficAxis = 'x' | 'z';

export interface TrafficCarDefinition {
  readonly id: string;
  readonly lane: number;
  readonly color: string;
  readonly axis: TrafficAxis;
  readonly direction: 1 | -1;
  readonly speed: number;
  readonly offset: number;
}

/** Legacy path constants: cars travel from -37 to +37 world units. */
export const TRAFFIC_PATH_LENGTH = 74;
export const TRAFFIC_PATH_HALF = 37;

/**
 * The original four lane/axis/direction/speed/offset definitions from
 * `DistantScene` prior to TASK-016. Values must not change: these define the
 * decorative traffic read and the screenshot alignment contract.
 */
export const TRAFFIC_DEFINITIONS: readonly TrafficCarDefinition[] = [
  {
    id: 'blue',
    lane: 17.6,
    color: '#5e8fb7',
    axis: 'x',
    direction: 1,
    speed: 3.6,
    offset: 14,
  },
  {
    id: 'coral',
    lane: 20.8,
    color: '#c96f5b',
    axis: 'x',
    direction: -1,
    speed: 2.9,
    offset: 42,
  },
  {
    id: 'gold',
    lane: 17.6,
    color: '#d6b45e',
    axis: 'z',
    direction: 1,
    speed: 3.2,
    offset: 30,
  },
  {
    id: 'sage',
    lane: 20.8,
    color: '#7a9e7e',
    axis: 'z',
    direction: -1,
    speed: 3.4,
    offset: 5,
  },
];

export interface TrafficTransform {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotationY: number;
}

/** Legacy progress on the loop: `((elapsed * speed + offset) % 74) - 37`. */
export function trafficProgress(definition: TrafficCarDefinition, elapsedSeconds: number): number {
  return (
    ((elapsedSeconds * definition.speed + definition.offset) % TRAFFIC_PATH_LENGTH) -
    TRAFFIC_PATH_HALF
  );
}

/**
 * Samples the transform the original `Car` component wrote every frame.
 * Axis X drives along +X at `lane` on Z; axis Z drives along +Z at `lane` on X.
 */
export function sampleTrafficTransform(
  definition: TrafficCarDefinition,
  elapsedSeconds: number,
): TrafficTransform {
  const progress = trafficProgress(definition, elapsedSeconds);
  if (definition.axis === 'x') {
    return {
      x: progress * definition.direction,
      y: 0,
      z: definition.lane,
      rotationY: definition.direction > 0 ? 0 : Math.PI,
    };
  }
  return {
    x: definition.lane,
    y: 0,
    z: progress * definition.direction,
    rotationY: definition.direction > 0 ? -Math.PI / 2 : Math.PI / 2,
  };
}

export interface TrafficTransformSnapshot extends TrafficTransform {
  readonly id: string;
  readonly color: string;
}

/** Snapshot used by the development traffic-alignment contract. */
export function sampleTrafficSnapshot(elapsedSeconds: number): TrafficTransformSnapshot[] {
  return TRAFFIC_DEFINITIONS.map((definition) => ({
    id: definition.id,
    color: definition.color,
    ...sampleTrafficTransform(definition, elapsedSeconds),
  }));
}

// ---------------------------------------------------------------------------
// Procedural hatchback geometry (fixed construction recipe from the spec)
// ---------------------------------------------------------------------------

/**
 * Closed side profile of the shaped lower body in X/Y order: rear bumper,
 * floor, front bumper, hood, cowl, rear deck. Y is up; the car faces local +X.
 */
const BODY_PROFILE: readonly (readonly [number, number])[] = [
  [-1.2, 0.28],
  [1.2, 0.28],
  [1.2, 0.43],
  [1.1, 0.54],
  [0.55, 0.64],
  [-0.48, 0.68],
  [-1.02, 0.6],
  [-1.2, 0.46],
];

/** Closed cabin trapezoid: painted roof and A/B/C pillars. */
const CABIN_PROFILE: readonly (readonly [number, number])[] = [
  [-0.72, 0.64],
  [0.68, 0.64],
  [0.34, 1.08],
  [-0.34, 1.14],
];

/** Tolerances in world units from the approved recipe. */
const BODY_WIDTH = 1.08;
const BODY_BEVEL = 0.045;
const CABIN_WIDTH = 0.88;
const CABIN_BEVEL = 0.02;
const GLASS_Z = 0.39;
const SIDE_GLASS_Z = 0.446;

const WHEEL_X = 0.76;
const WHEEL_Y = 0.28;
const WHEEL_Z = 0.56;
const TIRE_RADIUS = 0.245;
const TIRE_WIDTH = 0.18;
const RIM_RADIUS = 0.135;
const RIM_WIDTH = 0.19;

/** Side-pane quads in X/Y at Z = +/-0.446 (front pane, rear pane). */
const SIDE_GLASS_PANES: readonly (readonly (readonly [number, number])[])[] = [
  [
    [0.04, 0.72],
    [0.57, 0.72],
    [0.33, 1.02],
    [0.04, 1.075],
  ],
  [
    [-0.61, 0.72],
    [-0.04, 0.72],
    [-0.04, 1.085],
    [-0.36, 1.06],
  ],
];

export const TRAFFIC_TRIANGLE_CAPS: Record<GraphicsSetting, number> = {
  low: 1000,
  medium: 1600,
  high: 2200,
  ultra: 2200,
};

const WHEEL_SEGMENTS: Record<GraphicsSetting, number> = {
  low: 12,
  medium: 16,
  high: 20,
  ultra: 20,
};

const BODY_BEVEL_SEGMENTS: Record<GraphicsSetting, number> = {
  low: 1,
  medium: 2,
  high: 2,
  ultra: 2,
};

/** Palette for the six instanced material batches. */
export const TRAFFIC_BATCH_KEYS = [
  'paint',
  'glazing',
  'dark',
  'chrome',
  'headlights',
  'taillights',
] as const;

export type TrafficBatchKey = (typeof TRAFFIC_BATCH_KEYS)[number];

export interface TrafficGeometrySet {
  readonly paint: THREE.BufferGeometry;
  readonly glazing: THREE.BufferGeometry;
  readonly dark: THREE.BufferGeometry;
  readonly chrome: THREE.BufferGeometry;
  readonly headlights: THREE.BufferGeometry;
  readonly taillights: THREE.BufferGeometry;
  /** Triangles per complete car for each batch (instances share geometry). */
  readonly triangles: Readonly<Record<TrafficBatchKey, number>>;
  readonly totalTriangles: number;
  dispose(): void;
}

function extrudeProfile(
  profile: readonly (readonly [number, number])[],
  totalWidth: number,
  bevel: number,
  bevelSegments: number,
): THREE.BufferGeometry {
  const shape = new THREE.Shape(profile.map(([x, y]) => new THREE.Vector2(x, y)));
  // ExtrudeGeometry adds one bevel ring of `bevelThickness` at each end, so the
  // profile depth must be reduced to keep the authored total width.
  const depth = totalWidth - bevel * 2;
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    // Negative offset insets the bevel start so the authored profile remains
    // the outer silhouette (ExtrudeGeometry otherwise expands past it).
    bevelOffset: -bevel,
    bevelSegments,
    curveSegments: 1,
    steps: 1,
  });
  geometry.translate(0, 0, bevel - totalWidth / 2);
  return geometry;
}

function box(
  width: number,
  height: number,
  depth: number,
  x: number,
  y: number,
  z: number,
): THREE.BufferGeometry {
  const geometry = new THREE.BoxGeometry(width, height, depth);
  geometry.translate(x, y, z);
  return geometry;
}

function cylinderAlongZ(
  radius: number,
  width: number,
  segments: number,
  x: number,
  y: number,
  z: number,
): THREE.BufferGeometry {
  const geometry = new THREE.CylinderGeometry(radius, radius, width, segments, 1, false);
  geometry.rotateX(Math.PI / 2);
  geometry.translate(x, y, z);
  return geometry;
}

/** One flat quad pane from four ordered corners. */
function quadPane(corners: readonly (readonly [number, number, number])[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      corners.flatMap((corner) => [...corner]),
      3,
    ),
  );
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.computeVertexNormals();
  return geometry;
}

function windshield(xLower: number, yLower: number, xUpper: number, yUpper: number) {
  return quadPane([
    [xLower, yLower, -GLASS_Z],
    [xLower, yLower, GLASS_Z],
    [xUpper, yUpper, GLASS_Z],
    [xUpper, yUpper, -GLASS_Z],
  ]);
}

function sidePane(pane: readonly (readonly [number, number])[], z: number) {
  return quadPane(pane.map(([x, y]) => [x, y, z] as const));
}

/**
 * Box-projected UVs in the geometry's local frame. The car paint set uses
 * clamped wrapping, so every UV is normalized into [0.02, 0.98].
 */
function applyBoxUVs(geometry: THREE.BufferGeometry): void {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox;
  if (!bounds || !position) return;
  const size = new THREE.Vector3();
  bounds.getSize(size);
  const safe = (value: number) => (value > 1e-6 ? value : 1);

  const uv = new Float32Array(position.count * 2);
  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index);
    const y = position.getY(index);
    const z = position.getZ(index);
    const nx = Math.abs(normal ? normal.getX(index) : 0);
    const ny = Math.abs(normal ? normal.getY(index) : 0);
    const nz = Math.abs(normal ? normal.getZ(index) : 1);
    let u: number;
    let v: number;
    if (ny >= nx && ny >= nz) {
      u = (x - bounds.min.x) / safe(size.x);
      v = (z - bounds.min.z) / safe(size.z);
    } else if (nx >= nz) {
      u = (z - bounds.min.z) / safe(size.z);
      v = (y - bounds.min.y) / safe(size.y);
    } else {
      u = (x - bounds.min.x) / safe(size.x);
      v = (y - bounds.min.y) / safe(size.y);
    }
    uv[index * 2] = 0.02 + Math.min(1, Math.max(0, u)) * 0.96;
    uv[index * 2 + 1] = 0.02 + Math.min(1, Math.max(0, v)) * 0.96;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

function mergeBatch(parts: readonly THREE.BufferGeometry[], label: string): THREE.BufferGeometry {
  // mergeGeometries requires a consistent attribute schema; every primitive is
  // normalized to non-indexed position/normal/uv before merging.
  const normalized = parts.map((part) => (part.index ? part.toNonIndexed() : part));
  for (const part of normalized) {
    part.deleteAttribute('color');
  }
  const merged = mergeGeometries(normalized, false);
  // Dispose the sources (including derived non-indexed copies) after merging.
  for (const part of normalized) part.dispose();
  if (!merged) {
    throw new Error(`traffic geometry: failed to merge the ${label} batch`);
  }
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function triangleCount(geometry: THREE.BufferGeometry): number {
  const position = geometry.getAttribute('position');
  return position ? Math.floor(position.count / 3) : 0;
}

/** Builds the six merged, tier-specific geometry batches for one car. */
export function createTrafficGeometry(tier: GraphicsSetting): TrafficGeometrySet {
  const wheelSegments = WHEEL_SEGMENTS[tier];
  const bevelSegments = BODY_BEVEL_SEGMENTS[tier];
  const withSpokes = tier !== 'low';

  const paintParts: THREE.BufferGeometry[] = [
    extrudeProfile(BODY_PROFILE, BODY_WIDTH, BODY_BEVEL, bevelSegments),
    extrudeProfile(CABIN_PROFILE, CABIN_WIDTH, CABIN_BEVEL, 1),
    // Front and rear bumpers, body-coloured.
    box(0.1, 0.12, 1.02, 1.17, 0.29, 0),
    box(0.1, 0.12, 1.02, -1.17, 0.29, 0),
    // Door mirrors on both sides.
    box(0.16, 0.08, 0.1, 0.42, 0.84, WHEEL_Z),
    box(0.16, 0.08, 0.1, 0.42, 0.84, -WHEEL_Z),
  ];

  const glazingParts: THREE.BufferGeometry[] = [
    windshield(0.616, 0.73, 0.416, 1.0),
    windshield(-0.676, 0.73, -0.416, 1.02),
    ...SIDE_GLASS_PANES.flatMap((pane) => [
      sidePane(pane, SIDE_GLASS_Z),
      sidePane(pane, -SIDE_GLASS_Z),
    ]),
  ];

  const darkParts: THREE.BufferGeometry[] = [
    // Four tires.
    cylinderAlongZ(TIRE_RADIUS, TIRE_WIDTH, wheelSegments, WHEEL_X, WHEEL_Y, WHEEL_Z),
    cylinderAlongZ(TIRE_RADIUS, TIRE_WIDTH, wheelSegments, WHEEL_X, WHEEL_Y, -WHEEL_Z),
    cylinderAlongZ(TIRE_RADIUS, TIRE_WIDTH, wheelSegments, -WHEEL_X, WHEEL_Y, WHEEL_Z),
    cylinderAlongZ(TIRE_RADIUS, TIRE_WIDTH, wheelSegments, -WHEEL_X, WHEEL_Y, -WHEEL_Z),
    // Grille and three slats.
    box(0.03, 0.12, 0.44, 1.215, 0.39, 0),
    box(0.035, 0.018, 0.4, 1.215, 0.35, 0),
    box(0.035, 0.018, 0.4, 1.215, 0.39, 0),
    box(0.035, 0.018, 0.4, 1.215, 0.43, 0),
    // Side skirts.
    box(1.65, 0.08, 0.05, 0, 0.27, WHEEL_Z),
    box(1.65, 0.08, 0.05, 0, 0.27, -WHEEL_Z),
  ];

  const chromeParts: THREE.BufferGeometry[] = [];
  const wheelPositions: readonly (readonly [number, number, number])[] = [
    [WHEEL_X, WHEEL_Y, WHEEL_Z],
    [WHEEL_X, WHEEL_Y, -WHEEL_Z],
    [-WHEEL_X, WHEEL_Y, WHEEL_Z],
    [-WHEEL_X, WHEEL_Y, -WHEEL_Z],
  ];
  for (const [x, y, z] of wheelPositions) {
    const side = Math.sign(z);
    chromeParts.push(cylinderAlongZ(RIM_RADIUS, RIM_WIDTH, 12, x, y, z));
    if (!withSpokes) continue;
    for (let spoke = 0; spoke < 5; spoke += 1) {
      const angle = (spoke / 5) * Math.PI * 2;
      const geometry = new THREE.BoxGeometry(0.035, 0.11, 0.022);
      geometry.translate(0, 0.062, 0);
      geometry.rotateZ(angle);
      geometry.translate(x, y, z + side * (RIM_WIDTH / 2 - 0.011));
      chromeParts.push(geometry);
    }
  }

  const headlightParts = [
    box(0.035, 0.12, 0.2, 1.205, 0.48, 0.34),
    box(0.035, 0.12, 0.2, 1.205, 0.48, -0.34),
  ];
  const taillightParts = [
    box(0.035, 0.12, 0.2, -1.205, 0.49, 0.34),
    box(0.035, 0.12, 0.2, -1.205, 0.49, -0.34),
  ];

  const paint = mergeBatch(paintParts, 'paint');
  applyBoxUVs(paint);

  const set = {
    paint,
    glazing: mergeBatch(glazingParts, 'glazing'),
    dark: mergeBatch(darkParts, 'dark trim'),
    chrome: mergeBatch(chromeParts, 'chrome'),
    headlights: mergeBatch(headlightParts, 'headlights'),
    taillights: mergeBatch(taillightParts, 'taillights'),
  };

  const triangles = {
    paint: triangleCount(set.paint),
    glazing: triangleCount(set.glazing),
    dark: triangleCount(set.dark),
    chrome: triangleCount(set.chrome),
    headlights: triangleCount(set.headlights),
    taillights: triangleCount(set.taillights),
  } satisfies Record<TrafficBatchKey, number>;

  const totalTriangles = Object.values(triangles).reduce((total, count) => total + count, 0);
  const cap = TRAFFIC_TRIANGLE_CAPS[tier];
  if (totalTriangles > cap) {
    for (const geometry of Object.values(set)) geometry.dispose();
    throw new Error(
      `traffic geometry: ${totalTriangles} triangles exceeds the ${tier} cap of ${cap}`,
    );
  }

  return {
    ...set,
    triangles,
    totalTriangles,
    dispose() {
      for (const geometry of Object.values(set)) {
        geometry.dispose();
      }
    },
  };
}

export interface TrafficMaterials {
  readonly glazing: THREE.MeshStandardMaterial;
  readonly dark: THREE.MeshStandardMaterial;
  readonly chrome: THREE.MeshStandardMaterial;
  readonly headlights: THREE.MeshStandardMaterial;
  readonly taillights: THREE.MeshStandardMaterial;
  /** Flat paint used while the photographic paint set is loading/failing. */
  readonly fallbackPaint: THREE.MeshStandardMaterial;
  dispose(): void;
}

/**
 * Material definitions for the five non-paint batches plus the flat paint
 * fallback. The photographic paint material is owned by the React layer so it
 * can suspend inside a local asset boundary.
 */
export function createTrafficMaterials(): TrafficMaterials {
  const glazing = new THREE.MeshStandardMaterial({
    color: '#668596',
    roughness: 0.18,
    metalness: 0.2,
    transparent: false,
    side: THREE.DoubleSide,
  });
  const dark = new THREE.MeshStandardMaterial({
    color: '#2f3338',
    roughness: 0.8,
    metalness: 0.15,
  });
  const chrome = new THREE.MeshStandardMaterial({
    color: '#b6b9bc',
    roughness: 0.35,
    metalness: 0.7,
    envMapIntensity: 0.6,
  });
  const headlights = new THREE.MeshStandardMaterial({
    color: '#ffe2a1',
    emissive: '#ffc76a',
    emissiveIntensity: 0.8,
    roughness: 0.25,
    metalness: 0.1,
  });
  const taillights = new THREE.MeshStandardMaterial({
    color: '#b84f45',
    emissive: '#7d1f18',
    emissiveIntensity: 0.5,
    roughness: 0.3,
    metalness: 0.1,
  });
  const fallbackPaint = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.42,
    metalness: 0.45,
    envMapIntensity: 0.5,
  });

  return {
    glazing,
    dark,
    chrome,
    headlights,
    taillights,
    fallbackPaint,
    dispose() {
      glazing.dispose();
      dark.dispose();
      chrome.dispose();
      headlights.dispose();
      taillights.dispose();
      fallbackPaint.dispose();
    },
  };
}

/** Batches that cast car shadows; small trim and lights only receive. */
export const TRAFFIC_SHADOW_CASTERS: Readonly<Record<TrafficBatchKey, boolean>> = {
  paint: true,
  glazing: false,
  dark: false,
  chrome: false,
  headlights: false,
  taillights: false,
};
