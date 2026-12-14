import {
  MALL_FLOOR_BOUNDS,
  MALL_GATE,
  MALL_PAVILION,
  MALL_UNIT_CENTERS,
  type WorldDefinition,
} from '@the-simsis/game-config';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { DetailLevel } from '../../settings/GraphicsConfig';
import {
  PartBuilder,
  disposeSlots,
  seededRandom,
  type MallSlot,
  type SlotGeometries,
} from './geometryKit';
import type { MallMaterials } from './mallMaterials';

const { minX, maxX, minZ, maxZ } = MALL_FLOOR_BOUNDS;
const WIDTH = maxX - minX;
const DEPTH = maxZ - minZ;
const CENTER_Z = (minZ + maxZ) / 2;
const WALL_HEIGHT = 4.5;
const CAFE_FLOOR = MALL_PAVILION;

/**
 * Floor slab with openings. Holes follow the atrium void and, on the first floor, the
 * escalator well, so the first floor really is a floor above the ground floor.
 */
function useFloorGeometry(world: WorldDefinition, floor: 0 | 1): THREE.ShapeGeometry {
  const geometry = useMemo(() => {
    const shape = new THREE.Shape();
    // Shape y maps to world -z after the -90 degree turn below.
    shape.moveTo(minX, -minZ);
    shape.lineTo(maxX, -minZ);
    shape.lineTo(maxX, -maxZ);
    shape.lineTo(minX, -maxZ);
    shape.closePath();
    for (const item of world.fixtures) {
      const opening = item.kind === 'atriumVoid' || (floor === 1 && item.kind === 'escalator');
      if (!opening) continue;
      const hole = new THREE.Path();
      const x0 = item.position.x - item.halfX;
      const x1 = item.position.x + item.halfX;
      const z0 = item.position.z - item.halfZ;
      const z1 = item.position.z + item.halfZ;
      hole.moveTo(x0, -z0);
      hole.lineTo(x0, -z1);
      hole.lineTo(x1, -z1);
      hole.lineTo(x1, -z0);
      hole.closePath();
      shape.holes.push(hole);
    }
    const created = new THREE.ShapeGeometry(shape);
    created.rotateX(-Math.PI / 2);
    return created;
  }, [world, floor]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return geometry;
}

/**
 * The street entrance of the ground floor: two heavy dark steel piers, a deep beam carrying the
 * sign, glass panels either side of a wide central opening and a warm light line.
 */
function addGateArch(builder: PartBuilder): void {
  const half = MALL_GATE.halfWidth;
  const z = maxZ + 0.35;
  const beamY = 4.2;
  for (const side of [-1, 1]) {
    builder.box('dark', 1.1, 4.7, 0.9, { x: side * (half + 0.55), y: 2.35, z });
    builder.box('metal', 0.12, 4.7, 0.96, { x: side * (half + 1.12), y: 2.35, z });
  }
  builder.box('dark', half * 2 + 2.4, 1.2, 0.9, { y: beamY, z });
  builder.box('metal', half * 2 + 2.6, 0.1, 1.0, { y: beamY + 0.65, z });
  builder.box('light', half * 2, 0.05, 0.05, { y: beamY - 0.66, z: z - 0.42 });
  // Glass doors: fixed panels either side of the open centre, steel mullions and a transom.
  const open = 2.2;
  for (const side of [-1, 1]) {
    const from = open / 2;
    const to = half;
    const mid = (side * (from + to)) / 2;
    builder.box('glass', to - from, 3.4, 0.03, { x: mid, y: 1.9, z: z - 0.3 });
    builder.box('metal', to - from, 0.08, 0.08, { x: mid, y: 3.65, z: z - 0.3 });
    builder.box('metal', to - from, 0.08, 0.08, { x: mid, y: 0.2, z: z - 0.3 });
    const panes = Math.max(2, Math.round((to - from) / 1.4));
    for (let index = 0; index <= panes; index += 1) {
      builder.box('metal', 0.06, 3.5, 0.08, {
        x: side * (from + ((to - from) * index) / panes),
        y: 1.9,
        z: z - 0.3,
      });
    }
  }
}

function buildArchitecture(
  detail: DetailLevel,
  floor: 0 | 1,
  world: WorldDefinition,
): SlotGeometries {
  const builder = new PartBuilder(detail);
  const random = seededRandom(97);

  // North and west walls with skirting and a cornice. The south and east edges stay low so
  // the isometric camera can see in.
  builder.box('plaster', WIDTH + 0.8, WALL_HEIGHT, 0.4, { y: WALL_HEIGHT / 2, z: minZ - 0.2 });
  builder.box('plaster', 0.4, WALL_HEIGHT, DEPTH, {
    x: minX - 0.2,
    y: WALL_HEIGHT / 2,
    z: CENTER_Z,
  });
  builder.box('metal', WIDTH, 0.12, 0.05, { y: 0.06, z: minZ + 0.025 });
  builder.box('metal', 0.05, 0.12, DEPTH, { x: minX + 0.025, y: 0.06, z: CENTER_Z });
  builder.box('stone', WIDTH + 0.9, 0.12, 0.5, { y: WALL_HEIGHT - 0.06, z: minZ - 0.1 });
  builder.box('stone', 0.5, 0.12, DEPTH + 0.5, {
    x: minX - 0.1,
    y: WALL_HEIGHT - 0.06,
    z: CENTER_Z - 0.25,
  });

  // Glass parapet on the south and east edges, with posts, a brass top rail and a skirting.
  const rail = 1.1;
  const edges: [number, number, number, number][] = [
    [0, maxZ + 0.1, WIDTH, 0],
    [maxX + 0.1, CENTER_Z, DEPTH, Math.PI / 2],
  ];
  for (const [x, z, length, turn] of edges) {
    const gap = world.id === 'mall' && turn === 0 ? MALL_GATE.halfWidth * 2 : 0; // the street gate
    const spans: [number, number][] =
      gap > 0
        ? [
            [-length / 2, -gap / 2],
            [gap / 2, length / 2],
          ]
        : [[-length / 2, length / 2]];
    for (const [from, to] of spans) {
      const span = to - from;
      const mid = (from + to) / 2;
      const px = turn === 0 ? x + mid : x;
      const pz = turn === 0 ? z : z + mid;
      builder.box('glass', span, rail - 0.12, 0.02, {
        x: px,
        y: 0.12 + (rail - 0.12) / 2,
        z: pz,
        ry: turn,
      });
      builder.box('metal', span, 0.12, 0.08, { x: px, y: 0.06, z: pz, ry: turn });
      builder.cylinder(
        'brass',
        0.022,
        0.022,
        span,
        { x: px, y: rail, z: pz, ry: turn, rz: Math.PI / 2 },
        12,
      );
      const posts = Math.max(1, Math.round(span / 2));
      for (let index = 0; index <= posts; index += 1) {
        const offset = from + (span * index) / posts;
        builder.box('metal', 0.06, rail, 0.06, {
          x: turn === 0 ? x + offset : x,
          y: rail / 2,
          z: turn === 0 ? z : z + offset,
        });
      }
    }
  }

  // Slab edge: a travertine fascia under the open south and east sides, like a real mezzanine.
  builder.box('taupe', WIDTH + 0.2, 0.5, 0.34, { y: -0.25, z: maxZ + 0.03 });
  builder.box('taupe', 0.34, 0.5, DEPTH, { x: maxX + 0.03, y: -0.25, z: CENTER_Z });

  // Floor inlay: a darker band framing the hall, a ring round the atrium and brass hairlines.
  const band = (cx: number, cz: number, halfX: number, halfZ: number, width: number) => {
    builder.floorPlane('taupe', halfX * 2 + width, width, { x: cx, y: 0.006, z: cz - halfZ });
    builder.floorPlane('taupe', halfX * 2 + width, width, { x: cx, y: 0.006, z: cz + halfZ });
    builder.floorPlane('taupe', width, halfZ * 2 - width, { x: cx - halfX, y: 0.006, z: cz });
    builder.floorPlane('taupe', width, halfZ * 2 - width, { x: cx + halfX, y: 0.006, z: cz });
    if (detail === 'low') return;
    const line = (w: number, d: number, x: number, z: number) =>
      builder.floorPlane('brass', w, d, { x, y: 0.008, z });
    const o = width / 2 + 0.12;
    line(halfX * 2 + width + 0.4, 0.04, cx, cz - halfZ - o);
    line(halfX * 2 + width + 0.4, 0.04, cx, cz + halfZ + o);
    line(0.04, halfZ * 2 + width + 0.4, cx - halfX - o, cz);
    line(0.04, halfZ * 2 + width + 0.4, cx + halfX + o, cz);
  };
  band(0, CENTER_Z, WIDTH / 2 - 2.4, DEPTH / 2 - 2.4, 0.55);
  for (const item of world.fixtures) {
    const ringed =
      item.kind === 'atriumVoid' || (item.kind === 'gardenBed' && item.id.includes('atrium'));
    if (ringed) band(item.position.x, item.position.z, item.halfX + 2.1, item.halfZ + 2.1, 0.4);
  }

  if (floor === 0) {
    // Restroom doors on the north wall by the escalator.
    for (const x of [33.4, 35.0]) {
      builder.box('taupe', 1.1, 2.4, 0.05, { x, y: 1.2, z: minZ + 0.03 });
      builder.box('dark', 0.9, 2.2, 0.08, { x, y: 1.1, z: minZ + 0.05 });
      builder.box('brass', 0.04, 0.3, 0.04, { x: x + 0.32, y: 1.05, z: minZ + 0.1 });
    }
    // Storefront detail: warm light strip under each header, door jambs and brass thresholds.
    for (const cx of MALL_UNIT_CENTERS) {
      builder.box('light', 8.8, 0.05, 0.06, { x: cx, y: 3.02, z: -12.2 });
      builder.box('brass', 6.4, 0.02, 0.12, { x: cx, y: 0.012, z: -12.0 });
      for (const side of [-1, 1]) {
        builder.box('dark', 0.14, 3.1, 0.16, { x: cx + side * 3.3, y: 1.55, z: -12.1 });
      }
      builder.box('dark', 6.74, 0.1, 0.16, { x: cx, y: 3.1, z: -12.1 });
    }
    // Pilasters on the party walls, a header over each shop entrance and glass vitrines at
    // the sides, so each shop reads as its own storefront.
    for (const wallX of [-25, -15, -5, 5, 15, 25]) {
      builder.box('stone', 0.5, WALL_HEIGHT, 0.34, { x: wallX, y: WALL_HEIGHT / 2, z: -12.08 });
      // Wall sconce: a dark bracket and a warm lit tube on the face of each pilaster.
      builder.box('dark', 0.16, 0.7, 0.06, { x: wallX, y: 2.45, z: -11.88 });
      builder.box('light', 0.08, 0.55, 0.04, { x: wallX, y: 2.45, z: -11.84 });
    }
    for (const cx of MALL_UNIT_CENTERS) {
      builder.box('dark', 9.4, 1.4, 0.3, { x: cx, y: 3.8, z: -12.15 });
      builder.box('brass', 9.4, 0.05, 0.34, { x: cx, y: 3.1, z: -12.15 });
      if (detail === 'low') continue;
      for (const side of [-1, 1]) {
        const x = cx + side * 4.1;
        builder.box('glass', 1.5, 2.8, 0.02, { x, y: 1.6, z: -12.05 });
        builder.box('metal', 1.56, 0.06, 0.06, { x, y: 0.2, z: -12.05 });
        builder.box('metal', 1.56, 0.06, 0.06, { x, y: 3.0, z: -12.05 });
        builder.box('metal', 0.05, 2.8, 0.06, { x: x - 0.75, y: 1.6, z: -12.05 });
        builder.box('metal', 0.05, 2.8, 0.06, { x: x + 0.75, y: 1.6, z: -12.05 });
      }
    }
    addGateArch(builder);
  }
  // Back bar of the cafe: shelves with cups, jars and bottles on the back wall behind the
  // counter, facing the guests.
  for (const cafe of world.cafes) {
    const bar = cafe.counter.x;
    const wallZ = MALL_PAVILION.minZ + 0.35;
    for (const y of [1.3, 1.85, 2.4]) {
      builder.box('woodDark', 3.6, 0.04, 0.3, { x: bar + 0.2, y, z: wallZ }, 0.01);
      const items = detail === 'low' ? 5 : 11;
      for (let index = 0; index < items; index += 1) {
        const x = bar + 0.2 - 1.6 + (index * 3.2) / Math.max(1, items - 1);
        const tall = 0.1 + random() * 0.14;
        const slot: MallSlot = index % 3 === 0 ? 'glass' : index % 3 === 1 ? 'ceramic' : 'cloth3';
        builder.cylinder(slot, 0.035, 0.04, tall, { x, y: y + 0.02 + tall / 2, z: wallZ }, 10);
      }
    }
  }
  return builder.build();
}

/** Floors, walls, parapets, storefronts and the cafe back bar. */
export function MallShell({
  world,
  floor,
  materials,
  detail,
}: {
  world: WorldDefinition;
  floor: 0 | 1;
  materials: MallMaterials;
  detail: DetailLevel;
}) {
  const floorGeometry = useFloorGeometry(world, floor);
  const architecture = useMemo(
    () => buildArchitecture(detail, floor, world),
    [detail, floor, world],
  );
  useEffect(() => () => disposeSlots(architecture), [architecture]);

  return (
    <>
      <mesh geometry={floorGeometry} material={materials.tileFloor} receiveShadow />
      {world.cafes.map((cafe) => (
        <mesh
          key={cafe.id}
          position={[
            (CAFE_FLOOR.minX + CAFE_FLOOR.maxX) / 2,
            0.008,
            (CAFE_FLOOR.minZ + CAFE_FLOOR.maxZ) / 2,
          ]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={materials.plankFloor}
          receiveShadow
        >
          <planeGeometry
            args={[CAFE_FLOOR.maxX - CAFE_FLOOR.minX, CAFE_FLOOR.maxZ - CAFE_FLOOR.minZ]}
          />
        </mesh>
      ))}
      {floor === 0
        ? MALL_UNIT_CENTERS.map((cx) => (
            <mesh
              key={cx}
              position={[cx, 0.008, -16]}
              rotation={[-Math.PI / 2, 0, 0]}
              material={materials.plankFloor}
              receiveShadow
            >
              <planeGeometry args={[9.7, 8]} />
            </mesh>
          ))
        : null}
      {(Object.keys(architecture) as MallSlot[]).map((slot) => (
        <mesh
          key={slot}
          geometry={architecture[slot]}
          material={materials.slots[slot]}
          castShadow={slot !== 'glass'}
          receiveShadow={slot !== 'glass'}
        />
      ))}
    </>
  );
}
