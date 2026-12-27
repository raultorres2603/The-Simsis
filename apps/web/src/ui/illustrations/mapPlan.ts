import {
  HOME_BOUNDS,
  HOUSE_BOUNDS,
  HOUSE_DOOR_X,
  MALL_UNIT_BACK_Z,
  MALL_UNIT_CENTERS,
  MALL_UNIT_FRONT_Z,
  STREET_BOUNDS,
  STREET_BUILDING_WIDTH,
  STREET_BUILDING_X,
  STARTER_HOME,
  STREET_ROAD,
  TERRACE,
  cellsToWorld,
  homePlan,
  rectanglesOf,
  roomUse,
  type GridRect,
  type HomeDesign,
  type MessageKey,
  type WorldDefinition,
} from '@the-simsis/game-config';
import type { Vec2 } from '@the-simsis/game-types';

/** Size of the plan drawing; the same viewBox the plaza illustration uses. */
export const PLAN_VIEW = { width: 460, height: 320, padding: 14 } as const;

export type PlanZoneKind =
  | 'shop'
  | 'windows'
  | 'cafe'
  | 'garden'
  | 'lounge'
  | 'escalator'
  | 'atrium'
  | 'exit'
  | 'building'
  | 'road'
  | 'room'
  | 'terrace'
  | 'wall';

export interface PlanRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface PlanZone {
  readonly id: string;
  readonly kind: PlanZoneKind;
  /** Null for what has no name of its own. */
  readonly labelKey: MessageKey | null;
  readonly rect: PlanRect;
}

export interface PlanMarker {
  readonly x: number;
  readonly y: number;
  /** True when the position lies outside the drawn bounds and was pulled to the edge. */
  readonly clamped: boolean;
}

interface WorldRect {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

/** Uniform scale and offset that fit the world bounds inside the drawing. */
function planTransform(bounds: WorldRect) {
  const width = bounds.maxX - bounds.minX;
  const depth = bounds.maxZ - bounds.minZ;
  const scale = Math.min(
    (PLAN_VIEW.width - PLAN_VIEW.padding * 2) / width,
    (PLAN_VIEW.height - PLAN_VIEW.padding * 2) / depth,
  );
  const offsetX = (PLAN_VIEW.width - width * scale) / 2;
  const offsetY = (PLAN_VIEW.height - depth * scale) / 2;
  return {
    scale,
    offsetX,
    offsetY,
    x: (worldX: number) => offsetX + (worldX - bounds.minX) * scale,
    y: (worldZ: number) => offsetY + (worldZ - bounds.minZ) * scale,
  };
}

/** Where a world position lands on the plan. Positions outside the map are clamped to it. */
export function projectToPlan(bounds: WorldRect, position: Vec2): PlanMarker {
  const transform = planTransform(bounds);
  const x = Math.min(bounds.maxX, Math.max(bounds.minX, position.x));
  const z = Math.min(bounds.maxZ, Math.max(bounds.minZ, position.z));
  return {
    x: transform.x(x),
    y: transform.y(z),
    clamped: x !== position.x || z !== position.z,
  };
}

const CAFE_ZONE = { minX: -36, maxX: -25, minZ: -20, maxZ: -3 } as const;

export interface WorldPlanData {
  readonly bounds: WorldRect;
  readonly zones: readonly PlanZone[];
}

/** `[id, kind, label, minX, maxX, minZ, maxZ]` in world units. */
type ZoneRow = readonly [string, PlanZoneKind, MessageKey | null, number, number, number, number];

function planOf(bounds: WorldRect, rows: readonly ZoneRow[]): WorldPlanData {
  const transform = planTransform(bounds);
  return {
    bounds,
    zones: rows.map(([id, kind, labelKey, minX, maxX, minZ, maxZ]) => ({
      id,
      kind,
      labelKey,
      rect: {
        x: transform.x(minX),
        y: transform.y(minZ),
        width: (maxX - minX) * transform.scale,
        height: (maxZ - minZ) * transform.scale,
      },
    })),
  };
}

/** The buildings stand behind the walkable edge, so the plan goes further north than the world. */
function buildStreetPlan(world: WorldDefinition): WorldPlanData {
  const { minX, maxX, minZ } = STREET_BOUNDS;
  const north = minZ - 6;
  const half = STREET_BUILDING_WIDTH / 2;
  return planOf({ ...STREET_BOUNDS, minZ: north - 2 }, [
    ...STREET_BUILDING_X.map((x, slot): ZoneRow => [
      `building-${slot}`,
      'building',
      'map.zone.building',
      x - half,
      x + half,
      north,
      minZ,
    ]),
    ['road', 'road', 'map.zone.road', minX, maxX, STREET_ROAD.minZ, STREET_ROAD.maxZ],
    ['plaza-gate', 'exit', 'map.zone.plaza', -2, 2, minZ - 2, minZ],
    ...world.fixtures
      .filter((item) => item.kind === 'gardenBed')
      .map((item): ZoneRow => [
        item.id,
        'garden',
        'map.zone.garden',
        item.position.x - item.halfX,
        item.position.x + item.halfX,
        item.position.z - item.halfZ,
        item.position.z + item.halfZ,
      ]),
  ]);
}

/** The terrace, the rooms and the walls of this home, each room named after its furniture (TASK-077). */
function buildHousePlan({ items, structure }: HomeDesign): WorldPlanData {
  const { minX: facade, maxX, minZ } = HOUSE_BOUNDS;
  const terrace = cellsToWorld(TERRACE);
  const { rooms, roomOf, walls } = homePlan(structure);
  const rects = rectanglesOf(String.fromCharCode(...roomOf));
  const size = ({ minX, maxX: right, minZ: top, maxZ }: GridRect) => (right - minX) * (maxZ - top);
  const rows = rooms.flatMap((room) => {
    const own = rects.filter((rect) => rect.code === String.fromCharCode(room.index));
    const largest = Math.max(...own.map(size));
    const named = own.findIndex((rect) => size(rect) === largest);
    return own.map((rect, index): ZoneRow => {
      const metres = cellsToWorld(rect);
      return [
        `room-${room.index}-${index}`,
        'room',
        index === named ? (`editor.room.${roomUse(room, items)}` as const) : null,
        metres.minX,
        metres.maxX,
        metres.minZ,
        metres.maxZ,
      ];
    });
  });
  // The names go over every rectangle and wall.
  rows.sort((a, b) => Number(a[2] !== null) - Number(b[2] !== null));
  // Room for the title above the flat.
  return planOf({ ...HOME_BOUNDS, minZ: minZ - 0.8 }, [
    ['terrace', 'terrace', 'map.zone.terrace', terrace.minX, facade, terrace.minZ, terrace.maxZ],
    ...rows,
    ...walls.map((wall): ZoneRow => [
      wall.label!,
      'wall',
      null,
      wall.minX,
      wall.maxX,
      wall.minZ,
      wall.maxZ,
    ]),
    ['door', 'exit', 'map.zone.street', HOUSE_DOOR_X - 1, maxX, minZ, minZ + 0.8],
  ]);
}

/** The plan of any map but the plaza, which has its own drawing. */
export function buildWorldPlan(
  world: WorldDefinition,
  home: HomeDesign = STARTER_HOME,
): WorldPlanData {
  if (world.id === 'street') return buildStreetPlan(world);
  if (world.id === 'house') return buildHousePlan(home);
  return buildMallPlan(world);
}

/** Zones of a mall floor, read from the same catalog that builds the scene and the colliders. */
function buildMallPlan(world: WorldDefinition): WorldPlanData {
  const bounds = world.geometry.bounds;
  const transform = planTransform(bounds);
  const rectOf = (minX: number, maxX: number, minZ: number, maxZ: number): PlanRect => ({
    x: transform.x(minX),
    y: transform.y(minZ),
    width: (maxX - minX) * transform.scale,
    height: (maxZ - minZ) * transform.scale,
  });
  const zones: PlanZone[] = [];

  if (world.shops.length > 0) {
    for (const cx of MALL_UNIT_CENTERS) {
      zones.push({
        id: `shop-${cx}`,
        kind: 'shop',
        labelKey: 'map.zone.shops',
        rect: rectOf(cx - 4.85, cx + 4.85, MALL_UNIT_BACK_Z, MALL_UNIT_FRONT_Z),
      });
    }
  }
  if (world.cafes.length > 0) {
    zones.push({
      id: 'cafe',
      kind: 'cafe',
      labelKey: 'map.zone.cafe',
      rect: rectOf(CAFE_ZONE.minX, CAFE_ZONE.maxX, CAFE_ZONE.minZ, CAFE_ZONE.maxZ),
    });
  }
  for (const item of world.fixtures) {
    const rect = rectOf(
      item.position.x - item.halfX,
      item.position.x + item.halfX,
      item.position.z - item.halfZ,
      item.position.z + item.halfZ,
    );
    if (item.kind === 'gardenBed') {
      zones.push({ id: item.id, kind: 'garden', labelKey: 'map.zone.garden', rect });
    } else if (item.kind === 'atriumVoid') {
      zones.push({ id: item.id, kind: 'atrium', labelKey: 'map.zone.atriumVoid', rect });
    } else if (item.kind === 'escalator') {
      zones.push({ id: item.id, kind: 'escalator', labelKey: 'map.zone.escalator', rect });
    } else if (item.kind === 'rug') {
      zones.push({ id: item.id, kind: 'lounge', labelKey: 'map.zone.lounge', rect });
    } else if (item.kind === 'showroom') {
      zones.push({ id: item.id, kind: 'lounge', labelKey: 'map.zone.showroom', rect });
    } else if (item.kind === 'displayUnit' && world.shops.length === 0) {
      zones.push({ id: item.id, kind: 'windows', labelKey: 'map.zone.windows', rect });
    }
  }
  for (const portal of world.portals) {
    if (portal.target.map !== 'plaza') continue;
    zones.push({
      id: portal.id,
      kind: 'exit',
      labelKey: 'map.zone.exit',
      rect: rectOf(
        portal.position.x - 2,
        portal.position.x + 2,
        portal.position.z - 1.2,
        portal.position.z + 1.2,
      ),
    });
  }
  return { bounds, zones };
}
