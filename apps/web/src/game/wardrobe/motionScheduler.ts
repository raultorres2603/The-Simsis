import * as THREE from 'three';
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
 * hold their rest pose (springs) or the kinematic shape (cloth) and cost a
 * few matrix reads per frame.
 */

export interface MotionClientStats {
  springJoints: number;
  clothParticles: number;
  /** Largest skirt lap-drape amount (0 standing, 1 seated). */
  clothDrape: number;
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
}

const RADIUS = 1.2;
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
    stats: { springJoints: 0, clothParticles: 0, clothDrape: 0, springSteps: 0, clothSteps: 0 },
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
  verletCloth: boolean;
  springJoints: number;
  clothParticles: number;
  /** Largest skirt lap-drape amount (0 standing, 1 seated). */
  clothDrape: number;
  springSteps: number;
  clothSteps: number;
}

export function secondaryMotionStats(): SecondaryMotionStats {
  const stats: SecondaryMotionStats = {
    registered: 0,
    simulated: 0,
    maxSimulatedCharacters: 0,
    simulationDistance: 0,
    springHz: 0,
    verletCloth: false,
    springJoints: 0,
    clothParticles: 0,
    clothDrape: 0,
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
    stats.verletCloth ||= scheduler.budget.verletCloth;
    for (const client of scheduler.clients) {
      stats.springJoints += client.stats.springJoints;
      stats.clothParticles += client.stats.clothParticles;
      stats.clothDrape = Math.max(stats.clothDrape, client.stats.clothDrape);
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
