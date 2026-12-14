import * as THREE from 'three';
import type { DetailLevel, MaterialQuality } from '../settings/GraphicsConfig';
import { disposeSlots } from '../scene/mall/geometryKit';
import {
  MODEL_SLOTS,
  ModelBuilder,
  displaceY,
  hasFineDetail,
  resmooth,
  v3,
  type ModelSlot,
} from './accessoryGeometry';
import { getGrainNormal, getWeaveNormal } from './surfaceMaps';

/**
 * Procedural, tier-aware models for worn accessories (TASK-041).
 *
 * Each model is real construction, not a box: handles, straps, buckles, zips, flaps,
 * stitching, panels, eyelets, hinges. Geometry is merged per material slot (at most
 * seven draw calls per item) and cached per detail level; materials are cached per
 * surface quality. Nothing here is disposed per character.
 */

export type AccessoryModelId =
  'gym-sack' | 'crossbody' | 'leather-satchel' | 'sport-cap' | 'felt-hat' | 'round-specs';

/** Pure description of a model: which one, and its colours. Lives in the catalog data. */
export interface AccessoryModelSpec {
  readonly id: AccessoryModelId;
  /** Main body colour (frame colour for glasses). */
  readonly primary: string;
  /** Panels, flaps, soles, secondary leather. */
  readonly secondary: string;
  /** Straps, bands, binding (lens tint for glasses). */
  readonly trim: string;
}

type SurfaceKind = 'leather' | 'fabric' | 'felt' | 'plastic';

const SURFACE: Record<AccessoryModelId, SurfaceKind> = {
  'gym-sack': 'fabric',
  crossbody: 'leather',
  'leather-satchel': 'leather',
  'sport-cap': 'fabric',
  'felt-hat': 'felt',
  'round-specs': 'plastic',
};

// ---------------------------------------------------------------------------
// Body frame. Measured on the shipped Mixamo characters in rest pose (T-pose), in body
// metres relative to the upper-spine bone (back items) or the head bone (head items).
// ---------------------------------------------------------------------------

type Table = readonly (readonly [number, number])[];

function lookup(table: Table, y: number): number {
  if (y <= table[0]![0]) return table[0]![1];
  for (let index = 1; index < table.length; index += 1) {
    const [y1, v1] = table[index]!;
    if (y <= y1) {
      const [y0, v0] = table[index - 1]!;
      return v0 + ((y - y0) / (y1 - y0)) * (v1 - v0);
    }
  }
  return table[table.length - 1]![1];
}

const TORSO_HALF_WIDTH: Table = [
  [-0.4, 0.188],
  [-0.25, 0.172],
  [-0.1, 0.157],
  [0, 0.165],
  [0.1, 0.17],
  [0.17, 0.12],
];
const TORSO_FRONT: Table = [
  [-0.4, 0.185],
  [-0.3, 0.172],
  [-0.2, 0.163],
  [-0.1, 0.156],
  [0, 0.143],
  [0.08, 0.126],
  [0.12, 0.105],
  [0.17, 0.07],
];
const TORSO_BACK: Table = [
  [-0.4, -0.096],
  [-0.2, -0.093],
  [-0.1, -0.102],
  [0, -0.106],
  [0.08, -0.104],
  [0.12, -0.097],
  [0.17, -0.075],
];

/** The torso back surface at height `y`. */
const backZ = (y: number) => lookup(TORSO_BACK, y);

/**
 * A point on (or `margin` off) the torso surface at lateral offset `x` and height `y`;
 * `face` is +1 for the chest side and -1 for the back side.
 */
function torsoPoint(x: number, y: number, face: 1 | -1, margin: number): THREE.Vector3 {
  const front = lookup(TORSO_FRONT, y);
  const back = lookup(TORSO_BACK, y);
  const centre = (front + back) / 2;
  const half = (front - back) / 2;
  const ratio = Math.max(-0.97, Math.min(0.97, x / lookup(TORSO_HALF_WIDTH, y)));
  return v3(x, y, centre + face * (half * Math.sqrt(1 - ratio * ratio) + margin));
}

/** Direction a strap face points: away from the torso centre line. */
function torsoNormal(point: THREE.Vector3): THREE.Vector3 {
  const front = lookup(TORSO_FRONT, point.y);
  const back = lookup(TORSO_BACK, point.y);
  const centre = (front + back) / 2;
  return v3(
    point.x / 0.17 ** 2,
    (point.y + 0.05) / 0.35 ** 2,
    (point.z - centre) / ((front - back) / 2) ** 2,
  ).normalize();
}

/** Where a shoulder strap rises over the shoulder crest (x is the lateral offset of the side). */
const SHOULDER_Y = 0.172;

/** The strap path over one shoulder, from the back of the torso round to the armpit and back. */
function shoulderLoop(side: number, margin: number): THREE.Vector3[] {
  return [
    torsoPoint(side * 0.105, 0.08, -1, margin),
    torsoPoint(side * 0.111, 0.15, -1, margin),
    v3(side * 0.114, SHOULDER_Y, -0.01),
    torsoPoint(side * 0.108, 0.15, 1, margin),
    torsoPoint(side * 0.1, 0.05, 1, margin),
    torsoPoint(side * 0.106, -0.06, 1, margin),
    torsoPoint(side * 0.15, -0.12, 1, margin),
    v3(side * (lookup(TORSO_HALF_WIDTH, -0.15) + margin), -0.15, 0.01),
    torsoPoint(side * 0.15, -0.17, -1, margin),
  ];
}

// ---------------------------------------------------------------------------
// Models
// ---------------------------------------------------------------------------

/** A flat rectangle bent onto an elliptical sack surface, welded and re-smoothed. */
function bendOntoSack(
  geometry: THREE.BufferGeometry,
  surface: (x: number, y: number) => number,
  offsetY: number,
  sign: 1 | -1,
): THREE.BufferGeometry {
  const position = geometry.getAttribute('position');
  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index);
    const y = position.getY(index);
    const z = position.getZ(index);
    position.setZ(index, z + sign * surface(x, y + offsetY));
  }
  position.needsUpdate = true;
  return resmooth(geometry);
}

function buildGymSack(b: ModelBuilder): void {
  const lift = -0.06;
  const flatten = 0.36;
  const profile = [
    [0.0, -0.17],
    [0.045, -0.168],
    [0.095, -0.155],
    [0.128, -0.12],
    [0.137, -0.06],
    [0.13, 0.0],
    [0.115, 0.05],
    [0.085, 0.085],
    [0.062, 0.105],
  ];
  const lathe = (points: number[][], grow: number) =>
    new THREE.LatheGeometry(
      points.map(([r, y]) => new THREE.Vector2(r! + (r! > 0 ? grow : 0), y!)),
      b.sides + 8,
    );
  const sackSeg = (y: number) => {
    // Radius of the sack at world height y, interpolated from the profile.
    const local = y - lift;
    for (let index = 1; index < profile.length; index += 1) {
      const [r1, y1] = profile[index]!;
      const [r0, y0] = profile[index - 1]!;
      if (local <= y1!) return r0! + ((local - y0!) / (y1! - y0!)) * (r1! - r0!);
    }
    return profile[profile.length - 1]![0]!;
  };
  const surfaceDepth = (x: number, y: number) => {
    const radius = sackSeg(y);
    const ratio = Math.min(0.99, Math.abs(x) / Math.max(radius, 0.001));
    return radius * flatten * Math.sqrt(1 - ratio * ratio);
  };
  const zc = backZ(lift) - 0.137 * flatten - 0.003;

  // Rounded sack body, a reinforced base, and the gathered neck.
  const body = lathe(profile, 0);
  body.scale(1, 1, flatten);
  b.add('primary', body, { y: lift, z: zc });
  const base = lathe(profile.slice(0, 4).concat([[0.1385, -0.1]]), 0.0022);
  base.scale(1, 1, flatten * 1.01);
  b.add('secondary', base, { y: lift, z: zc });
  const collar = new THREE.CylinderGeometry(0.068, 0.07, 0.04, b.sides + 8, 1, true);
  collar.scale(1, 1, 0.6);
  b.add('secondary', collar, { y: lift + 0.087, z: zc });
  for (const side of [-1, 1]) {
    b.ring('metal', 0.0085, 0.0024, { x: side * 0.0715, y: lift + 0.088, z: zc, ry: Math.PI / 2 });
  }

  // Front zip pocket, bent to hug the sack.
  const pocket = bendOntoSack(
    new THREE.BoxGeometry(0.17, 0.115, 0.012, 10 + b.rank * 4, 8 + b.rank * 2, 1),
    (x, y) => surfaceDepth(x, y) + 0.0045,
    -0.115 - 0,
    -1,
  );
  b.add('secondary', pocket, { y: -0.115, z: zc });
  const pocketPath = (y: number, inset: number) => {
    const points: THREE.Vector3[] = [];
    for (let step = 0; step <= 8; step += 1) {
      const x = -0.085 + inset + ((0.17 - inset * 2) * step) / 8;
      points.push(v3(x, y, zc - surfaceDepth(x, y) - 0.0122));
    }
    return points;
  };
  b.tube('metal', pocketPath(-0.06, 0.004), 0.0023);
  const pull = pocketPath(-0.071, 0.02)[6]!;
  b.box('dark', 0.007, 0.022, 0.005, { x: pull.x, y: pull.y, z: pull.z }, 0.002);
  const edge = (x: number, from: number, to: number) => {
    const points: THREE.Vector3[] = [];
    for (let step = 0; step <= 6; step += 1) {
      const y = from + ((to - from) * step) / 6;
      points.push(v3(x, y, zc - surfaceDepth(x, y) - 0.0122));
    }
    return points;
  };
  b.stitchPath(pocketPath(-0.067, 0.008), 12);
  b.stitchPath(pocketPath(-0.164, 0.008), 12);
  b.stitchPath(edge(-0.077, -0.067, -0.164), 7);
  b.stitchPath(edge(0.077, -0.067, -0.164), 7);

  // Drawcord straps over both shoulders, knotted at the bottom corners.
  for (const side of [-1, 1]) {
    const knot = v3(side * 0.118, -0.2, zc + 0.02);
    b.sphere('trim', 0.0115, { x: knot.x, y: knot.y, z: knot.z });
    const path = [
      knot,
      v3(side * 0.138, -0.12, zc + 0.014),
      v3(side * 0.134, -0.04, zc + 0.016),
      v3(side * 0.076, lift + 0.09, zc + 0.012),
      v3(side * 0.098, 0.08, backZ(0.08) - 0.006),
      ...shoulderLoop(side, 0.008),
      v3(side * 0.13, -0.19, backZ(-0.19) - 0.012),
      knot.clone().add(v3(side * -0.004, 0.004, 0.004)),
    ];
    b.tube('trim', path, 0.0068);
    // Cord stop on the chest.
    const stop = torsoPoint(side * 0.1, 0.0, 1, 0.012);
    b.cylinder(
      'dark',
      0.0085,
      0.0085,
      0.02,
      { x: stop.x, y: stop.y, z: stop.z, rx: Math.PI / 4 },
      10,
    );
  }
}

function buildSatchel(b: ModelBuilder): void {
  const yc = -0.17;
  const z = backZ(yc) - 0.05 - 0.004;
  const faceZ = z - 0.05;
  b.box('primary', 0.3, 0.22, 0.1, { y: yc, z }, 0.028);
  b.box('secondary', 0.304, 0.034, 0.104, { y: -0.267, z }, 0.016);

  // Flap with rounded lower corners.
  const flap = new THREE.Shape();
  const w = 0.152;
  const h = 0.14;
  const r = 0.05;
  flap.moveTo(-w, 0);
  flap.lineTo(w, 0);
  flap.lineTo(w, -h + r);
  flap.quadraticCurveTo(w, -h, w - r, -h);
  flap.lineTo(-w + r, -h);
  flap.quadraticCurveTo(-w, -h, -w, -h + r);
  flap.closePath();
  b.add(
    'secondary',
    new THREE.ExtrudeGeometry(flap, {
      depth: 0.012,
      bevelEnabled: false,
      curveSegments: 6 + b.rank * 3,
    }),
    {
      y: -0.056,
      z: faceZ - 0.012,
    },
  );
  // Raised edge binding at the flap's top.
  b.box('trim', 0.31, 0.01, 0.014, { y: -0.058, z: faceZ - 0.005 }, 0.004);

  // Buckle straps with hardware.
  for (const side of [-1, 1]) {
    b.box('trim', 0.034, 0.15, 0.008, { x: side * 0.07, y: -0.135, z: faceZ - 0.0225 }, 0.003);
    const buckleY = -0.165;
    const bz = faceZ - 0.029;
    b.box('metal', 0.044, 0.0035, 0.004, { x: side * 0.07, y: buckleY + 0.013, z: bz });
    b.box('metal', 0.044, 0.0035, 0.004, { x: side * 0.07, y: buckleY - 0.013, z: bz });
    b.box('metal', 0.0035, 0.029, 0.004, { x: side * 0.07 - 0.0205, y: buckleY, z: bz });
    b.box('metal', 0.0035, 0.029, 0.004, { x: side * 0.07 + 0.0205, y: buckleY, z: bz });
    b.box('metal', 0.003, 0.026, 0.004, { x: side * 0.07, y: buckleY, z: bz - 0.002 });
    b.sphere('metal', 0.0052, { x: side * 0.07, y: -0.075, z: faceZ - 0.0275 });
    for (const dx of [-0.0135, 0.0135]) {
      b.stitch(
        v3(side * 0.07 + dx, -0.062, faceZ - 0.0268),
        v3(side * 0.07 + dx, -0.15, faceZ - 0.0268),
        9,
      );
    }
  }
  const fz = faceZ - 0.0125;
  b.stitch(v3(-0.14, -0.065, fz), v3(0.14, -0.065, fz), 22);
  b.stitch(v3(-0.14, -0.065, fz), v3(-0.14, -0.175, fz), 9);
  b.stitch(v3(0.14, -0.065, fz), v3(0.14, -0.175, fz), 9);
  b.stitch(v3(-0.14, -0.185, fz), v3(0.14, -0.185, fz), 22);

  // Top carry handle.
  b.add('trim', new THREE.TorusGeometry(0.055, 0.0065, 6 + b.rank * 2, 10 + b.rank * 6, Math.PI), {
    y: -0.058,
    z,
  });
  for (const side of [-1, 1]) {
    b.cylinder('metal', 0.0085, 0.0085, 0.012, { x: side * 0.055, y: -0.06, z }, 10);
  }

  // Flat leather shoulder straps.
  for (const side of [-1, 1]) {
    const path = [
      v3(side * 0.095, -0.062, backZ(-0.062) - 0.003),
      torsoPoint(side * 0.1, 0.0, -1, 0.006),
      ...shoulderLoop(side, 0.006),
      v3(side * 0.115, -0.268, backZ(-0.268) - 0.003),
    ];
    b.ribbon('trim', path, 0.032, 0.009, torsoNormal);
    const slider = torsoPoint(side * 0.102, 0.0, 1, 0.012);
    b.box('metal', 0.04, 0.006, 0.006, { x: slider.x, y: slider.y, z: slider.z, rz: 0.1 });
    b.box('metal', 0.04, 0.006, 0.006, {
      x: slider.x,
      y: slider.y + 0.014,
      z: slider.z - 0.002,
      rz: 0.1,
    });
  }
}

function buildCrossbody(b: ModelBuilder): void {
  // The pouch hangs on the right hip, its flap facing outward (+X).
  const cx = lookup(TORSO_HALF_WIDTH, -0.4) + 0.035 + 0.003;
  const cy = -0.4;
  b.box('primary', 0.07, 0.16, 0.21, { x: cx, y: cy }, 0.018);
  b.box('secondary', 0.012, 0.1, 0.216, { x: cx + 0.039, y: cy + 0.03 }, 0.005);
  b.box('secondary', 0.012, 0.034, 0.216, { x: cx + 0.034, y: cy + 0.083 }, 0.004);
  // Front slip pocket and snap.
  b.box('primary', 0.012, 0.06, 0.15, { x: cx + 0.039, y: cy - 0.052 }, 0.006);
  b.add('metal', new THREE.SphereGeometry(0.0085, 12, 8), { x: cx + 0.047, y: cy - 0.005 });
  b.ring('metal', 0.0085, 0.0022, { x: cx + 0.0455, y: cy - 0.005, ry: Math.PI / 2 });
  // Stitching along the flap and pocket (in the x = const plane).
  if (hasFineDetail(b.level)) {
    const x = cx + 0.0455;
    const lines: [number, number, number, number, number][] = [
      [cy + 0.075, -0.09, cy + 0.075, 0.09, 14],
      [cy + 0.075, -0.09, cy - 0.016, -0.09, 8],
      [cy + 0.075, 0.09, cy - 0.016, 0.09, 8],
      [cy - 0.016, -0.09, cy - 0.016, 0.09, 14],
      [cy - 0.04, -0.062, cy - 0.04, 0.062, 10],
    ];
    for (const [y0, z0, y1, z1, count] of lines) b.stitch(v3(x, y0, z0), v3(x, y1, z1), count);
  }
  // D rings and strap tabs.
  for (const side of [-1, 1]) {
    b.ring('metal', 0.0125, 0.003, {
      x: cx + 0.004,
      y: cy + 0.098,
      z: side * 0.1,
      ry: Math.PI / 2,
    });
    b.box('trim', 0.012, 0.03, 0.026, { x: cx, y: cy + 0.082, z: side * 0.1 }, 0.003);
  }
  // One strap: from the rear ring, over the opposite shoulder, down the chest to the front ring.
  const m = 0.006;
  const path = [
    v3(cx - 0.012, cy + 0.108, -0.1),
    torsoPoint(0.186, -0.28, -1, m),
    torsoPoint(0.12, -0.17, -1, m),
    torsoPoint(0.04, -0.07, -1, m),
    torsoPoint(-0.04, 0.03, -1, m),
    torsoPoint(-0.09, 0.12, -1, m),
    v3(-0.114, SHOULDER_Y, -0.01),
    torsoPoint(-0.09, 0.12, 1, m),
    torsoPoint(-0.04, 0.03, 1, m),
    torsoPoint(0.04, -0.07, 1, m),
    torsoPoint(0.12, -0.17, 1, m),
    torsoPoint(0.186, -0.28, 1, m),
    v3(cx - 0.012, cy + 0.108, 0.1),
  ];
  b.ribbon('trim', path, 0.03, 0.008, torsoNormal);
  // Strap adjuster on the back run.
  const slide = torsoPoint(-0.03, 0.02, -1, 0.011);
  b.box('metal', 0.034, 0.008, 0.007, { x: slide.x, y: slide.y, z: slide.z, rz: -0.85 });
}

/** The head ellipsoid the hats wrap (rest pose, relative to the head bone). */
const HEAD = { baseY: 0.088, rx: 0.13, rz: 0.124, centreZ: 0.0 } as const;

function buildSportCap(b: ModelBuilder): void {
  const seg = 12 + b.rank * 6;
  const ry = 0.118;
  const centre = v3(0, HEAD.baseY, HEAD.centreZ);
  const dome = new THREE.SphereGeometry(
    1,
    seg,
    Math.max(6, seg / 2),
    0,
    Math.PI * 2,
    0,
    Math.PI / 2,
  );
  dome.scale(HEAD.rx, ry, HEAD.rz);
  b.add('primary', dome, { x: centre.x, y: centre.y, z: centre.z });
  // Sweatband ring along the lower edge.
  const band = new THREE.TorusGeometry(HEAD.rx, 0.0042, 6, seg * 2);
  band.rotateX(Math.PI / 2);
  band.scale(1, 1, HEAD.rz / HEAD.rx);
  b.add('dark', band, { y: centre.y, z: centre.z });

  // Six panel seams radiating from the button.
  if (b.rank >= 1) {
    for (let panel = 0; panel < 6; panel += 1) {
      const phi = (panel / 6) * Math.PI * 2 + Math.PI / 6;
      const points: THREE.Vector3[] = [];
      for (let step = 0; step <= 6; step += 1) {
        const theta = (step / 6) * (Math.PI / 2) * 0.985;
        points.push(
          v3(
            centre.x + HEAD.rx * 1.004 * Math.sin(theta) * Math.sin(phi),
            centre.y + ry * 1.004 * Math.cos(theta),
            centre.z + HEAD.rz * 1.004 * Math.sin(theta) * Math.cos(phi),
          ),
        );
      }
      b.tube('stitch', points, 0.0017);
    }
  }
  b.sphere('secondary', 0.0105, { y: centre.y + ry, z: centre.z }, [1, 0.7, 1]);

  // Curved visor.
  const visor = new THREE.Shape();
  visor.absellipse(0, -0.07, 0.108, 0.135, Math.PI, Math.PI * 2, false, 0);
  visor.lineTo(-0.108, -0.07);
  const brim = new THREE.ExtrudeGeometry(visor, {
    depth: 0.005,
    bevelEnabled: false,
    curveSegments: 8 + b.rank * 6,
  });
  brim.rotateX(-Math.PI / 2);
  const droop = (x: number, z: number) => 1.3 * Math.max(0, z - 0.06) ** 2 + 0.12 * x * x;
  displaceY(brim, (x, y, z) => y - droop(x, z));
  b.add('secondary', resmooth(brim), { y: centre.y - 0.004 });
  if (hasFineDetail(b.level)) {
    // Visor stitching rows following the curved edge.
    for (const inset of [0.009, 0.017]) {
      const points: THREE.Vector3[] = [];
      for (let step = 0; step <= 12; step += 1) {
        const angle = Math.PI + (step / 12) * Math.PI;
        const x = Math.cos(angle) * (0.108 - inset);
        const z = 0.07 - Math.sin(angle) * (0.135 - inset);
        points.push(v3(x, centre.y - 0.004 + 0.0052 - droop(x, z), z));
      }
      b.stitchPath(points, 26);
    }
    // Side eyelets.
    for (const side of [-1, 1]) {
      for (const dz of [0.02, 0.055]) {
        const y = centre.y + 0.06;
        const x =
          HEAD.rx * Math.sqrt(1 - ((y - centre.y) / ry) ** 2) * Math.sqrt(1 - (dz / HEAD.rz) ** 2);
        b.cylinder('metal', 0.0036, 0.0036, 0.004, { x: side * x, y, z: dz, rz: Math.PI / 2 }, 10);
      }
    }
  }
  // Adjustable back strap with buckle.
  const backY = 0.03;
  const backRadius = HEAD.rz * Math.sqrt(1 - (backY / ry) ** 2);
  b.box('trim', 0.07, 0.016, 0.005, { y: centre.y + backY, z: -backRadius - 0.001 }, 0.002);
  b.box('metal', 0.022, 0.018, 0.005, { x: 0.02, y: centre.y + backY, z: -backRadius - 0.004 });
  // Plain stitched badge on the front panel (no real marks), following the dome.
  const badgeY = 0.05;
  const badgeZ = HEAD.rz * Math.sqrt(1 - (badgeY / ry) ** 2);
  b.box(
    'secondary',
    0.04,
    0.026,
    0.004,
    {
      y: centre.y + badgeY,
      z: badgeZ + 0.001,
      rx: -Math.atan(badgeY / ry ** 2 / (badgeZ / HEAD.rz ** 2)),
    },
    0.004,
  );
}

function buildFeltHat(b: ModelBuilder): void {
  const seg = 20 + b.rank * 8;
  const baseY = HEAD.baseY + 0.012;
  const r = 0.124;
  // Crown: tapered, pinched at the front and creased down the middle.
  const crownProfile = [
    [r, 0.0],
    [r + 0.002, 0.03],
    [r - 0.004, 0.075],
    [r - 0.014, 0.115],
    [r - 0.03, 0.14],
    [r - 0.06, 0.153],
    [r - 0.09, 0.158],
    [0.0, 0.158],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const crown = new THREE.LatheGeometry(crownProfile, seg);
  crown.scale(1, 1, 0.95);
  displaceY(crown, (x, y, z) => {
    const topWeight = Math.max(0, (y - 0.1) / 0.058);
    const crease = Math.exp(-((x / 0.04) ** 2)) * 0.034 * topWeight;
    const pinch = Math.max(0, z) * 0.1 * topWeight;
    return y - crease - pinch * 0.3;
  });
  b.add('primary', resmooth(crown), { y: baseY });

  // Snap brim: down at the front, flicked up at the back.
  const brimProfile = [
    [r - 0.006, 0.002],
    [r + 0.02, 0.0],
    [r + 0.045, 0.002],
    [r + 0.058, 0.009],
    [r + 0.062, 0.014],
    [r + 0.062, 0.008],
    [r + 0.048, -0.004],
    [r + 0.02, -0.006],
    [r - 0.006, -0.004],
    [r - 0.006, 0.002],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const brim = new THREE.LatheGeometry(brimProfile, seg * 2);
  brim.scale(1, 1, 0.97);
  displaceY(brim, (_x, y, z) => y + (z > 0 ? -0.9 * z * z : 0.55 * z * z));
  b.add('primary', resmooth(brim), { y: baseY });

  // Hat band with a small bow knot at the side.
  const hatBand = new THREE.CylinderGeometry(r + 0.0015, r + 0.0035, 0.03, seg * 2, 1, true);
  hatBand.scale(1, 1, 0.95);
  b.add('trim', hatBand, { y: baseY + 0.02 });
  const bandEdge = new THREE.CylinderGeometry(r + 0.0025, r + 0.0025, 0.004, seg * 2, 1, true);
  bandEdge.scale(1, 1, 0.95);
  b.add('trim', bandEdge, { y: baseY + 0.0365 });
  b.box('trim', 0.014, 0.03, 0.02, { x: r + 0.0055, y: baseY + 0.02, z: -0.005 }, 0.004);
  b.box(
    'trim',
    0.008,
    0.046,
    0.012,
    { x: r + 0.0045, y: baseY, z: 0.012, rz: 0.1, rx: 0.2 },
    0.003,
  );
  b.box(
    'trim',
    0.008,
    0.042,
    0.012,
    { x: r + 0.0045, y: baseY, z: -0.02, rz: -0.1, rx: -0.25 },
    0.003,
  );
  // Small metal pin.
  if (hasFineDetail(b.level)) {
    b.cylinder(
      'metal',
      0.0045,
      0.0045,
      0.006,
      { x: -(r + 0.0045), y: baseY + 0.02, z: 0.01, rz: Math.PI / 2 },
      10,
    );
  }
}

function buildRoundSpecs(b: ModelBuilder): void {
  const y = 0.082;
  const zFront = 0.114;
  const templeX = 0.118;
  for (const side of [-1, 1]) {
    const x = side * 0.036;
    b.ring('primary', 0.0285, 0.003, { x, y, z: zFront });
    b.add('lens', new THREE.CircleGeometry(0.0282, 24 + b.rank * 8), { x, y, z: zFront - 0.0004 });
    // Endpiece, hinge and temple.
    b.box(
      'metal',
      0.0055,
      0.007,
      0.007,
      { x: side * 0.0655, y: y + 0.004, z: zFront - 0.0035 },
      0.001,
    );
    b.tube(
      'primary',
      [
        v3(side * 0.0665, y + 0.004, zFront - 0.003),
        v3(side * 0.1, y + 0.004, 0.085),
        v3(side * templeX, y + 0.002, 0.03),
        v3(side * templeX, y, -0.02),
        v3(side * (templeX - 0.003), y - 0.012, -0.05),
        v3(side * (templeX - 0.008), y - 0.03, -0.065),
      ],
      0.0021,
    );
    // Nose pad.
    b.box(
      'dark',
      0.004,
      0.012,
      0.005,
      { x: side * 0.0115, y: y - 0.01, z: zFront - 0.008, rz: side * 0.35 },
      0.001,
    );
  }
  // Keyhole bridge.
  b.tube(
    'primary',
    [
      v3(-0.0085, y + 0.013, zFront + 0.001),
      v3(0, y + 0.0195, zFront + 0.0035),
      v3(0.0085, y + 0.013, zFront + 0.001),
    ],
    0.0023,
  );
}

const BUILDERS: Record<AccessoryModelId, (builder: ModelBuilder) => void> = {
  'gym-sack': buildGymSack,
  crossbody: buildCrossbody,
  'leather-satchel': buildSatchel,
  'sport-cap': buildSportCap,
  'felt-hat': buildFeltHat,
  'round-specs': buildRoundSpecs,
};

// ---------------------------------------------------------------------------
// Caches
// ---------------------------------------------------------------------------

export type ModelGeometries = Partial<Record<ModelSlot, THREE.BufferGeometry>>;

const geometryCache = new Map<string, ModelGeometries>();

/** Merged geometry per material slot for a model at a detail level (cached, shared). */
export function getAccessoryModelGeometry(
  id: AccessoryModelId,
  detail: DetailLevel,
): ModelGeometries {
  const key = `${id}:${detail}`;
  let cached = geometryCache.get(key);
  if (!cached) {
    const builder = new ModelBuilder(detail);
    BUILDERS[id](builder);
    cached = builder.build();
    geometryCache.set(key, cached);
  }
  return cached;
}

/** Triangle count of a model at a detail level (tests and budgets). */
export function accessoryModelTriangles(id: AccessoryModelId, detail: DetailLevel): number {
  let total = 0;
  for (const geometry of Object.values(getAccessoryModelGeometry(id, detail))) {
    if (!geometry) continue;
    total += (geometry.index ? geometry.index.count : geometry.getAttribute('position').count) / 3;
  }
  return total;
}

const textureCache = new Map<string, THREE.Texture>();

/** A per-use clone of a shared normal map so the repeat can differ per surface kind. */
function surfaceNormal(kind: SurfaceKind): THREE.Texture | null {
  if (kind === 'plastic') return null;
  const cached = textureCache.get(kind);
  if (cached) return cached;
  const source = kind === 'leather' ? getGrainNormal() : getWeaveNormal();
  const texture = source.clone();
  texture.needsUpdate = true;
  textureCache.set(kind, texture);
  return texture;
}

const materialCache = new Map<string, Record<ModelSlot, THREE.Material>>();

function lighten(color: string, amount: number): THREE.Color {
  return new THREE.Color(color).lerp(new THREE.Color('#ffffff'), amount);
}

/** One material per slot for a model, at a surface quality (cached, shared). */
export function getAccessoryMaterials(
  spec: AccessoryModelSpec,
  quality: MaterialQuality,
): Record<ModelSlot, THREE.Material> {
  const key = `${spec.id}:${spec.primary}:${spec.secondary}:${spec.trim}:${quality}`;
  const cached = materialCache.get(key);
  if (cached) return cached;

  const kind = SURFACE[spec.id];
  const normal = quality === 'basic' ? null : surfaceNormal(kind);
  const physical = quality === 'physical';
  const roughness =
    kind === 'leather' ? 0.52 : kind === 'felt' ? 0.96 : kind === 'fabric' ? 0.88 : 0.32;

  const surface = (color: string): THREE.MeshStandardMaterial => {
    const params = {
      color,
      roughness,
      metalness: 0,
      side: THREE.DoubleSide,
    };
    let material: THREE.MeshStandardMaterial;
    if (physical) {
      const phys = new THREE.MeshPhysicalMaterial(params);
      if (kind === 'leather') {
        phys.clearcoat = 0.22;
        phys.clearcoatRoughness = 0.45;
      } else if (kind === 'fabric' || kind === 'felt') {
        phys.sheen = kind === 'felt' ? 0.25 : 0.4;
        phys.sheenRoughness = 0.55;
        phys.sheenColor = lighten(color, 0.3);
      } else {
        phys.clearcoat = 0.6;
        phys.clearcoatRoughness = 0.12;
      }
      material = phys;
    } else {
      material = new THREE.MeshStandardMaterial(params);
    }
    if (normal) {
      material.normalMap = normal;
      const strength = kind === 'leather' ? 0.45 : 0.4;
      material.normalScale.set(strength, strength);
    }
    return material;
  };

  const metal = new THREE.MeshStandardMaterial({
    color: kind === 'plastic' ? '#c9a45c' : '#b9b4a6',
    metalness: quality === 'basic' ? 0.5 : 0.95,
    roughness: 0.3,
  });
  const lens = new THREE.MeshPhysicalMaterial({
    color: spec.trim,
    transparent: true,
    opacity: 0.32,
    roughness: 0.04,
    metalness: 0.05,
    depthWrite: false,
    side: THREE.DoubleSide,
    ...(physical ? { clearcoat: 1, clearcoatRoughness: 0.02 } : {}),
  });
  const materials: Record<ModelSlot, THREE.Material> = {
    primary: surface(spec.primary),
    secondary: surface(spec.secondary),
    trim: surface(spec.trim),
    metal,
    stitch: new THREE.MeshStandardMaterial({
      color: lighten(spec.primary, 0.7),
      roughness: 0.92,
      metalness: 0,
    }),
    dark: new THREE.MeshStandardMaterial({ color: '#1c1b1a', roughness: 0.7, metalness: 0 }),
    lens,
  };
  materialCache.set(key, materials);
  return materials;
}

/**
 * New meshes for one worn accessory. Geometry and materials are shared; each call returns
 * fresh `Mesh` objects (one per material slot) that the caller adds and later removes.
 */
export function instantiateAccessoryModel(
  spec: AccessoryModelSpec,
  detail: DetailLevel,
  quality: MaterialQuality,
  castShadow: boolean,
): THREE.Mesh[] {
  const geometries = getAccessoryModelGeometry(spec.id, detail);
  const materials = getAccessoryMaterials(spec, quality);
  const meshes: THREE.Mesh[] = [];
  for (const slot of MODEL_SLOTS) {
    const geometry = geometries[slot];
    if (!geometry) continue;
    const mesh = new THREE.Mesh(geometry, materials[slot]);
    mesh.name = `${spec.id}:${slot}`;
    mesh.castShadow = castShadow && slot !== 'lens';
    mesh.receiveShadow = false;
    if (slot === 'lens') mesh.renderOrder = 2;
    meshes.push(mesh);
  }
  return meshes;
}

/** Drops every cached geometry and material (tests and hot reload). */
export function disposeAccessoryModelCaches(): void {
  for (const geometries of geometryCache.values()) disposeSlots(geometries);
  geometryCache.clear();
  for (const materials of materialCache.values()) {
    for (const material of Object.values(materials)) material.dispose();
  }
  materialCache.clear();
}
