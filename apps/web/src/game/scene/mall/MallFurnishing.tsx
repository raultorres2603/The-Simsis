import { useWorldStore } from '../../../state/useWorldStore';
import { bedsInUse } from '../bedding/bedsInUse';
import {
  SEATING_KINDS,
  type SeatingKind,
  type SeatingSpec,
  type WorldDefinition,
  type WorldFixture,
} from '@the-simsis/game-config';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { DetailLevel } from '../../settings/GraphicsConfig';
import { buildFixtureGeometry, localFixtureShape } from './fixtureGeometry';
import { buildSeatingGeometry } from './furnitureGeometry';
import {
  MALL_SLOTS,
  disposeSlots,
  hashString,
  type MallSlot,
  type SlotGeometries,
} from './geometryKit';
import type { MallMaterials } from './mallMaterials';
import { buildShopGeometry } from './shopGeometry';
import { createShopSurfaces } from './shopMaterials';
import { SHOP_PALETTES } from './shopPalette';

/** Slots that never cast a shadow: glass, glow, ground cover and tiny flowers. */
export const NO_SHADOW: ReadonlySet<MallSlot> = new Set([
  'glass',
  'water',
  'light',
  'rug',
  'lawn',
  'flowerA',
  'flowerB',
]);

/** Upholstery colours, picked per seat by id so a lounge mixes tones but never changes. */
const UPHOLSTERY = ['#6b7d8c', '#a2674a', '#7d8c6c', '#cbb99e', '#3f4b5c', '#8d5a62'] as const;

/** The colour of a piece of the mall, by its id. */
export const upholsteryOf = (id: string): (typeof UPHOLSTERY)[number] =>
  UPHOLSTERY[hashString(id) % UPHOLSTERY.length]!;

interface Props {
  materials: MallMaterials;
  detail: DetailLevel;
}

/** Builds the geometry again only when `a`, `b` or `c` change (kind or fixture, detail, direction). */
function useSlotGeometries(
  build: () => SlotGeometries,
  a: unknown,
  b: unknown,
  c?: unknown,
): SlotGeometries {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geometries = useMemo(() => build(), [a, b, c]);
  useEffect(() => () => disposeSlots(geometries), [geometries]);
  return geometries;
}

export function SlotMeshes({
  geometries,
  materials,
}: {
  geometries: SlotGeometries;
  materials: MallMaterials;
}) {
  return (
    <>
      {MALL_SLOTS.map((slot) => {
        const geometry = geometries[slot];
        if (!geometry) return null;
        return (
          <mesh
            key={slot}
            geometry={geometry}
            material={materials.slots[slot]}
            castShadow={!NO_SHADOW.has(slot)}
            receiveShadow={slot !== 'glass' && slot !== 'light' && slot !== 'water'}
          />
        );
      })}
    </>
  );
}

function SeatingKindInstances({
  kind,
  specs,
  materials,
  detail,
}: Props & { kind: SeatingKind; specs: readonly SeatingSpec[] }) {
  const geometries = useSlotGeometries(() => buildSeatingGeometry(kind, detail), kind, detail);
  const refs = useRef<Partial<Record<MallSlot, THREE.InstancedMesh | null>>>({});

  useLayoutEffect(() => {
    const matrix = new THREE.Matrix4();
    const rotation = new THREE.Quaternion();
    const scale = new THREE.Vector3(1, 1, 1);
    const colour = new THREE.Color();
    for (const slot of MALL_SLOTS) {
      const mesh = refs.current[slot];
      if (!mesh) continue;
      specs.forEach((spec, index) => {
        rotation.setFromAxisAngle(new THREE.Vector3(0, 1, 0), spec.rotation);
        matrix.compose(new THREE.Vector3(spec.position.x, 0, spec.position.z), rotation, scale);
        mesh.setMatrixAt(index, matrix);
        if (slot === 'fabric') {
          colour.set(upholsteryOf(spec.id));
          mesh.setColorAt(index, colour);
        }
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [specs, geometries]);

  return (
    <>
      {MALL_SLOTS.map((slot) => {
        const geometry = geometries[slot];
        if (!geometry) return null;
        return (
          <instancedMesh
            key={`${kind}-${slot}-${specs.length}`}
            ref={(mesh) => {
              refs.current[slot] = mesh;
            }}
            args={[geometry, materials.slots[slot], specs.length]}
            castShadow={!NO_SHADOW.has(slot)}
            receiveShadow
          />
        );
      })}
    </>
  );
}

/** Sofas, benches, armchairs and chairs: one instanced mesh per kind and material. */
export function SeatingInstances({ world, materials, detail }: Props & { world: WorldDefinition }) {
  // A bed with somebody in it is drawn apart (TASK-098).
  const inUse = useWorldStore((state) => bedsInUse(state.beds));
  return (
    <>
      {SEATING_KINDS.map((kind) => {
        const specs = world.seating.filter(
          (spec) => spec.kind === kind && !inUse.split(' ').includes(spec.id),
        );
        return specs.length > 0 ? (
          <SeatingKindInstances
            key={kind}
            kind={kind}
            specs={specs}
            materials={materials}
            detail={detail}
          />
        ) : null;
      })}
    </>
  );
}

function FixtureMesh({
  fixture,
  materials,
  detail,
  direction,
}: Props & { fixture: WorldFixture; direction: 'up' | 'down' }) {
  const geometries = useSlotGeometries(
    () => buildFixtureGeometry(localFixtureShape(fixture), detail, direction),
    fixture,
    detail,
    direction,
  );
  return (
    <group
      position={[fixture.position.x, 0, fixture.position.z]}
      rotation-y={fixture.rotation ?? 0}
    >
      <SlotMeshes geometries={geometries} materials={materials} />
    </group>
  );
}

/** Tables, planters, garden beds, the cafe bars, escalators, rugs and storefront windows. */
export function Fixtures({
  world,
  materials,
  detail,
  floor,
}: Props & { world: WorldDefinition; floor: 0 | 1 }) {
  return (
    <>
      {world.fixtures.map((fixture) => (
        <FixtureMesh
          key={fixture.id}
          fixture={fixture}
          materials={materials}
          detail={detail}
          direction={floor === 0 ? 'up' : 'down'}
        />
      ))}
    </>
  );
}

/**
 * The five ground-floor shops (TASK-069): each has its own floor plan, palette, floor treatment,
 * back wall, lighting and signature pieces.
 */
export function ShopFitouts({ world, materials, detail }: Props & { world: WorldDefinition }) {
  return (
    <>
      {world.shops.map((shop) => (
        <ShopFitout
          key={shop.id}
          id={shop.id}
          centerX={shop.counter.x}
          materials={materials}
          detail={detail}
        />
      ))}
    </>
  );
}

/** Floor overlay height: above the oak planks (8 mm) and the brass thresholds' footing. */
const SHOP_FLOOR_Y = 0.014;

function ShopFitout({
  id,
  centerX,
  materials,
  detail,
}: Props & { id: Parameters<typeof buildShopGeometry>[0]; centerX: number }) {
  const geometries = useSlotGeometries(() => buildShopGeometry(id, detail), id, detail);
  const surfaces = useMemo(() => createShopSurfaces(materials, SHOP_PALETTES[id]), [materials, id]);
  useEffect(() => () => surfaces.dispose(), [surfaces]);
  const shopMaterials = useMemo(
    () => ({ ...materials, slots: surfaces.slots }),
    [materials, surfaces],
  );
  return (
    <group position={[centerX, 0, 0]}>
      {surfaces.floor ? (
        <mesh
          position={[0, SHOP_FLOOR_Y, -16]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={surfaces.floor}
          receiveShadow
        >
          <planeGeometry args={[9.7, 8]} />
        </mesh>
      ) : null}
      <SlotMeshes geometries={geometries} materials={shopMaterials} />
    </group>
  );
}
