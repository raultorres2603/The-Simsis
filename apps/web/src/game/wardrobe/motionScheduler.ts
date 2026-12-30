import * as THREE from 'three';
import { clothDebug } from '../cloth/clothDebug';
import { takeSheetMs } from '../cloth/sheetClock';
import type { GraphicsSetting } from '../settings/GraphicsConfig';
import { effectiveMotionBudget, type MotionBudget } from './wardrobeQuality';

/**
 * TASK-059 secondary-motion budget.
 *
 * Every character with springs or cloth registers here. Once per rendered
 * frame (per camera, so the creator preview canvas has its own budget) the
 * scheduler ranks the registered characters: the local player first, then
 * the nearest visible ones within the tier's simulation distance, up to the
 * tier's character cap after adaptive quality. Characters outside the budget
 * hold their rest pose (springs) or leave their clothes on the bones (cloth) and cost a
 * few matrix reads per frame.
 */

export interface MotionClientStats {
  springJoints: number;
  clothParticles: number;
  springSteps: number;
  clothSteps: number;
}

export interface MotionClient {
  readonly id: number;
  readonly object: THREE.Object3D;
  readonly local: boolean;
  readonly stats: MotionClientStats;
  /** True when this character may simulate this frame. */
  allowed: boolean;
  /** True when its clothes may move as cloth this frame (TASK-096). */
  clothAllowed: boolean;
}

const RADIUS = 1.2;
/** Milliseconds a frame may spend on all the cloth. */
const CLOTH_BUDGET_MS = 1;
/** Share of the budget one more character must fit in, so that it does not come and go. */
const CLOTH_ROOM = 0.9;
/** Weight of a frame in the mean cost, and the frames between two changes of the cap. */
const CLOTH_MEAN = 0.1;
const CLOTH_PATIENCE = 30;
/** A garment that has just been put on settles in one frame, which says nothing of the next ones. */
const CLOTH_PEAK_MS = 3;
const tmpPosition = new THREE.Vector3();
const tmpSphere = new THREE.Sphere();
const tmpMatrix = new THREE.Matrix4();
const tmpCamera = new THREE.Vector3();

interface Ranked {
  client: MotionClient;
  distance: number;
}

function byDistance(a: Ranked, b: Ranked): number {
  return a.distance - b.distance || a.client.id - b.client.id;
}

class MotionScheduler {
  readonly clients = new Set<MotionClient>();
  private stamp = Number.NaN;
  private readonly frustum = new THREE.Frustum();
  budget: MotionBudget = effectiveMotionBudget('medium', 0);
  private budgetKey = 'medium|0';
  /** Reused ranking entries (no per-frame allocation). */
  private readonly pool: Ranked[] = [];
  private readonly ranked: Ranked[] = [];
  simulated = 0;
  /** Characters whose clothes move as cloth in this frame. */
  clothCharacters = 0;
  /** What the clothes of a frame take, as a mean of the last ones, and what the sheets do. */
  clothMs = 0;
  sheetMs = 0;
  private spentMs = 0;
  /** Fewer characters than the preset while the cloth is over its budget. */
  private clothCap = Infinity;
  private sinceChange = 0;
  /** What the first character left out would add, as a share of what the others cost: others have simpler cloth. */
  private nextShare = 1;

  /** Adds what the cloth of one character took in this frame. */
  spendCloth(ms: number): void {
    this.spentMs += ms;
  }

  /**
   * The nearest characters with clothes that hang loose, as many as the preset and the time let.
   * The far ones are the first to go, and they come back one by one. The own character always keeps
   * its cloth, and curtains and carried clothes leave less time for the others.
   */
  private allowCloth(): void {
    this.clothMs += (Math.min(this.spentMs, CLOTH_PEAK_MS) - this.clothMs) * CLOTH_MEAN;
    this.spentMs = 0;
    this.sheetMs += (Math.min(takeSheetMs(), CLOTH_PEAK_MS) - this.sheetMs) * CLOTH_MEAN;
    this.sinceChange += 1;
    const preset = this.budget.maxClothCharacters;
    if (this.sinceChange > CLOTH_PATIENCE) {
      const left = Math.max(0, CLOTH_BUDGET_MS - this.sheetMs);
      const each = this.clothMs / Math.max(1, this.clothCharacters);
      const isOver = this.clothMs > left && this.clothCharacters > 1;
      const hasRoom =
        this.clothCap < preset && this.clothMs * (1 + this.nextShare) < left * CLOTH_ROOM;
      if (isOver || hasRoom) {
        this.clothCap = isOver ? Math.max(1, Math.floor(left / each)) : this.clothCap + 1;
        this.sinceChange = 0;
      }
    }
    const cap = clothDebug.isUnlimited ? Infinity : Math.min(preset, this.clothCap);
    let particles = 0;
    this.clothCharacters = 0;
    for (const { client } of this.ranked) {
      const { clothParticles } = client.stats;
      if (clothParticles === 0) continue;
      if (this.clothCharacters >= cap) {
        this.nextShare = particles > 0 ? clothParticles / particles : 1;
        return;
      }
      client.clothAllowed = true;
      this.clothCharacters += 1;
      particles += clothParticles;
    }
  }

  /** Ranks the clients once per frame; later calls in the same frame are free. */
  refresh(
    camera: THREE.Camera,
    stamp: number,
    setting: GraphicsSetting,
    adaptiveLevel: number,
  ): void {
    if (stamp === this.stamp) return;
    this.stamp = stamp;
    const key = `${setting}|${adaptiveLevel}`;
    if (key !== this.budgetKey) {
      this.budgetKey = key;
      this.budget = effectiveMotionBudget(setting, adaptiveLevel);
    }
    camera.updateMatrixWorld();
    tmpMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(tmpMatrix);
    const cameraPosition = tmpCamera.setFromMatrixPosition(camera.matrixWorld);
    const ranked = this.ranked;
    ranked.length = 0;
    for (const client of this.clients) {
      client.allowed = false;
      client.clothAllowed = false;
      if (!isShown(client.object)) continue;
      client.object.getWorldPosition(tmpPosition);
      tmpPosition.y += 0.9;
      const distance = tmpPosition.distanceTo(cameraPosition);
      if (!client.local && distance > this.budget.simulationDistance) continue;
      tmpSphere.set(tmpPosition, RADIUS);
      if (!client.local && !this.frustum.intersectsSphere(tmpSphere)) continue;
      const entry = this.pool[ranked.length] ?? { client, distance: 0 };
      this.pool[ranked.length] = entry;
      entry.client = client;
      entry.distance = client.local ? -1 : distance;
      ranked.push(entry);
    }
    ranked.sort(byDistance);
    const cap = this.budget.maxSimulatedCharacters;
    this.simulated = Math.min(cap, ranked.length);
    for (let i = 0; i < this.simulated; i += 1) ranked[i]!.client.allowed = true;
    this.allowCloth();
  }
}

/** Visible all the way up the tree (LOD or warm-compile hiding stops the simulation). */
function isShown(object: THREE.Object3D): boolean {
  let node: THREE.Object3D | null = object;
  while (node) {
    if (!node.visible) return false;
    node = node.parent;
  }
  return true;
}

const schedulers = new WeakMap<THREE.Camera, MotionScheduler>();
const allSchedulers = new Set<MotionScheduler>();
let nextId = 1;

export function motionSchedulerFor(camera: THREE.Camera): MotionScheduler {
  let scheduler = schedulers.get(camera);
  if (!scheduler) {
    scheduler = new MotionScheduler();
    schedulers.set(camera, scheduler);
    allSchedulers.add(scheduler);
  }
  return scheduler;
}

export function registerMotionClient(
  scheduler: MotionScheduler,
  object: THREE.Object3D,
  local: boolean,
): { client: MotionClient; unregister: () => void } {
  const client: MotionClient = {
    id: nextId++,
    object,
    local,
    allowed: false,
    clothAllowed: false,
    stats: { springJoints: 0, clothParticles: 0, springSteps: 0, clothSteps: 0 },
  };
  scheduler.clients.add(client);
  allSchedulers.add(scheduler);
  return {
    client,
    unregister: () => {
      scheduler.clients.delete(client);
      if (scheduler.clients.size === 0) allSchedulers.delete(scheduler);
    },
  };
}

export interface SecondaryMotionStats {
  registered: number;
  simulated: number;
  maxSimulatedCharacters: number;
  simulationDistance: number;
  springHz: number;
  clothCharacters: number;
  /** Milliseconds of CPU all the cloth takes in a frame. */
  clothMs: number;
  springJoints: number;
  clothParticles: number;
  springSteps: number;
  clothSteps: number;
}

function secondaryMotionStats(): SecondaryMotionStats {
  const stats: SecondaryMotionStats = {
    registered: 0,
    simulated: 0,
    maxSimulatedCharacters: 0,
    simulationDistance: 0,
    springHz: 0,
    clothCharacters: 0,
    clothMs: 0,
    springJoints: 0,
    clothParticles: 0,
    springSteps: 0,
    clothSteps: 0,
  };
  for (const scheduler of allSchedulers) {
    if (scheduler.clients.size === 0) continue;
    stats.registered += scheduler.clients.size;
    stats.simulated += scheduler.simulated;
    stats.maxSimulatedCharacters = Math.max(
      stats.maxSimulatedCharacters,
      scheduler.budget.maxSimulatedCharacters,
    );
    stats.simulationDistance = Math.max(
      stats.simulationDistance,
      scheduler.budget.simulationDistance,
    );
    stats.springHz = Math.max(stats.springHz, scheduler.budget.springHz);
    stats.clothCharacters += scheduler.clothCharacters;
    stats.clothMs += scheduler.clothMs + scheduler.sheetMs;
    for (const client of scheduler.clients) {
      stats.springJoints += client.stats.springJoints;
      stats.clothParticles += client.stats.clothParticles;
      stats.springSteps += client.stats.springSteps;
      stats.clothSteps += client.stats.clothSteps;
    }
  }
  return stats;
}

if (import.meta.env.DEV && typeof window !== 'undefined') {
  (
    window as unknown as { __simsisSecondaryMotion?: { stats: () => SecondaryMotionStats } }
  ).__simsisSecondaryMotion = { stats: secondaryMotionStats };
}

export type { MotionScheduler };
