import { PLAYER_SPEED } from '@the-simsis/game-config';
import * as THREE from 'three';
import type { CharacterActionTransition } from '../transitions';

/**
 * Roles shipped by the character and animation sources. Idle/Walk/Run are
 * locomotion; Wave is the emote overlay; SitDown/Sitting/StandUp form the sit
 * state machine; Talking and SittingTalking are timed chat overlays.
 */
export type CharacterClipRole =
  | 'Idle'
  | 'Walk'
  | 'Run'
  | 'Wave'
  | 'SitDown'
  | 'Sitting'
  | 'StandUp'
  | 'Talking'
  | 'SittingTalking';

/** A low-frequency action event consumed by the character overlay. */
export type CharacterActionKind = 'sit' | 'stand' | 'talk' | 'sitting';

export interface CharacterActionTrigger {
  readonly kind: CharacterActionKind;
  readonly revision: number;
  /** Positional transition for sit/stand; omitted for talk/resume states. */
  readonly transition?: CharacterActionTransition;
}

/** Shared flag that suppresses locomotion transitions while an overlay runs. */
export interface ActionOverlayPlayback {
  active: boolean;
}

export const RUN_ANIMATION_SPEED = 4.2;
export const RUN_HOLD_SECONDS = 0.25;
export const CHARACTER_CROSSFADE_SECONDS = 0.2;

export interface CharacterMotionSample {
  moving: boolean;
  speed?: number;
}

export interface CharacterClipDecision {
  readonly clip: CharacterClipRole;
  readonly runHold: number;
}

export interface CharacterAnimationSources {
  readonly idle: readonly THREE.AnimationClip[];
  readonly walk?: readonly THREE.AnimationClip[];
  readonly run?: readonly THREE.AnimationClip[];
  readonly wave?: readonly THREE.AnimationClip[];
}

export interface PreparedCharacterClips {
  readonly Idle: THREE.AnimationClip;
  readonly Walk?: THREE.AnimationClip;
  readonly Run?: THREE.AnimationClip;
  readonly Wave?: THREE.AnimationClip;
}

const IDLE_DECISION: CharacterClipDecision = { clip: 'Idle', runHold: 0 };
const HELPER_ROTATION_SUFFIX = '_$AssimpFbx$_Rotation';

/**
 * Chooses the requested clip from the existing motion state. Speed defaults to
 * the current player speed when a caller only sets `moving`. Run requires the
 * threshold to be sustained for the hold window; dropping below it restarts the
 * hold so alternating speeds cannot accumulate the timer.
 */
export function selectCharacterClip(
  motion: CharacterMotionSample,
  previous: CharacterClipDecision,
  delta: number,
): CharacterClipDecision {
  if (!motion.moving) {
    return IDLE_DECISION;
  }

  const speed = motion.speed ?? PLAYER_SPEED;
  if (speed < RUN_ANIMATION_SPEED) {
    return { clip: 'Walk', runHold: 0 };
  }

  const runHold = previous.runHold + Math.max(0, delta);
  return {
    clip: runHold >= RUN_HOLD_SECONDS ? 'Run' : 'Walk',
    runHold,
  };
}

/** Degrades Run → Walk → Idle when a source clip is unavailable. */
export function resolveAvailableClip(
  requested: CharacterClipRole,
  available: ReadonlySet<CharacterClipRole>,
): CharacterClipRole {
  if (available.has(requested)) {
    return requested;
  }
  if (requested === 'Run') {
    return available.has('Walk') ? 'Walk' : 'Idle';
  }
  return 'Idle';
}

/**
 * Finds the clip for a manifest role. A sole `mixamo.com` clip is accepted so a
 * missed one-off rename cannot break playback; otherwise the role name is
 * matched case-insensitively.
 */
export function findRoleClip(
  clips: readonly THREE.AnimationClip[],
  role: CharacterClipRole,
): THREE.AnimationClip | undefined {
  const normalizedRole = role.toLowerCase();
  const exact = clips.find((clip) => clip.name.toLowerCase() === normalizedRole);
  if (exact) return exact;

  const includes = clips.find((clip) => clip.name.toLowerCase().includes(normalizedRole));
  if (includes) return includes;

  const mixamoClips = clips.filter((clip) => clip.name.toLowerCase() === 'mixamo.com');
  return mixamoClips.length === 1 ? mixamoClips[0] : undefined;
}

/**
 * Builds a rotation-only clip for one character skeleton.
 *
 * Every position and scale track is dropped so root motion cannot move the
 * avatar. Rotation targets resolve by exact name first; an assimp helper target
 * such as `Spine1_$AssimpFbx$_Rotation` falls back to the base bone. Unresolved
 * targets are ignored and duplicates keep the exact target, which makes the
 * result deterministic regardless of the source track order.
 */
export function prepareCharacterClip(
  source: THREE.AnimationClip,
  role: CharacterClipRole,
  boneNames: ReadonlySet<string>,
): THREE.AnimationClip | null {
  const chosen = new Map<string, { track: THREE.KeyframeTrack; priority: number }>();

  for (const track of source.tracks) {
    if (!track.name.endsWith('.quaternion')) continue;

    const separator = track.name.lastIndexOf('.');
    if (separator <= 0) continue;

    const sourceTarget = track.name.slice(0, separator);
    let target = sourceTarget;
    let priority = 0;

    if (!boneNames.has(sourceTarget)) {
      if (!sourceTarget.endsWith(HELPER_ROTATION_SUFFIX)) continue;
      target = sourceTarget.slice(0, -HELPER_ROTATION_SUFFIX.length);
      if (!boneNames.has(target)) continue;
      priority = 1;
    }

    const existing = chosen.get(target);
    if (existing && existing.priority <= priority) continue;

    const clone = track.clone();
    clone.name = `${target}.quaternion`;
    chosen.set(target, { track: clone, priority });
  }

  if (chosen.size === 0) {
    return null;
  }

  return new THREE.AnimationClip(
    role,
    source.duration,
    [...chosen.values()].map((entry) => entry.track),
  );
}

export function collectCharacterBoneNames(root: THREE.Object3D): Set<string> {
  const names = new Set<string>();
  root.traverse((object) => {
    if (object.name) names.add(object.name);
  });
  return names;
}

/**
 * Builds the Idle/Walk/Run set once from the separate idle and gait sources.
 * The character GLB is never used for playback: its embedded clip is a seated
 * pose. An idle source without a usable clip throws so the asset boundary can
 * render the procedural fallback instead of a static T-pose; gait clips without
 * usable tracks simply degrade.
 */
export function prepareCharacterClips(
  sources: CharacterAnimationSources,
  boneNames: ReadonlySet<string>,
): PreparedCharacterClips {
  const idleSource = findRoleClip(sources.idle, 'Idle');
  if (!idleSource) {
    throw new Error('Idle asset has no usable Idle clip');
  }

  const idle = prepareCharacterClip(idleSource, 'Idle', boneNames);
  if (!idle) {
    throw new Error('Idle clip has no usable bone rotations');
  }

  const walkSource = sources.walk ? findRoleClip(sources.walk, 'Walk') : undefined;
  const runSource = sources.run ? findRoleClip(sources.run, 'Run') : undefined;
  const waveSource = sources.wave ? findRoleClip(sources.wave, 'Wave') : undefined;
  const walk = walkSource ? prepareCharacterClip(walkSource, 'Walk', boneNames) : null;
  const run = runSource ? prepareCharacterClip(runSource, 'Run', boneNames) : null;
  const wave = waveSource ? prepareCharacterClip(waveSource, 'Wave', boneNames) : null;

  return {
    Idle: idle,
    ...(walk ? { Walk: walk } : {}),
    ...(run ? { Run: run } : {}),
    ...(wave ? { Wave: wave } : {}),
  };
}

export function availableCharacterClips(clips: PreparedCharacterClips): Set<CharacterClipRole> {
  const available = new Set<CharacterClipRole>(['Idle']);
  if (clips.Walk) available.add('Walk');
  if (clips.Run) available.add('Run');
  return available;
}

/** True for clips that end the overlay rather than loop until cancelled. */
export function isOneShotActionClip(role: CharacterClipRole): boolean {
  return role === 'SitDown' || role === 'StandUp' || role === 'Wave';
}

const preparedClipCache = new Map<string, PreparedCharacterClips>();

/** Reuses the prepared clips for a fixed preset path across remounts. */
export function getPreparedCharacterClips(
  cacheKey: string,
  sources: CharacterAnimationSources,
  boneNames: ReadonlySet<string>,
): PreparedCharacterClips {
  const cached = preparedClipCache.get(cacheKey);
  if (cached) return cached;

  const prepared = prepareCharacterClips(sources, boneNames);
  preparedClipCache.set(cacheKey, prepared);
  return prepared;
}

export function clearPreparedCharacterClipCache(): void {
  preparedClipCache.clear();
}

export interface WaveRevisionDecision {
  readonly lastRevision: number;
  /** False when the wave is stale or an action overlay owns the body. */
  readonly start: boolean;
}

/**
 * Accept or drop a Wave revision. A new revision is always consumed so it
 * cannot replay later, but it only starts when the sit/stand/talk overlay is
 * idle. This prevents a full-body Wave from blending with Sitting.
 */
export function decideWaveRevision(
  currentRevision: number,
  incomingRevision: number,
  overlayActive: boolean,
): WaveRevisionDecision {
  if (incomingRevision <= currentRevision) {
    return { lastRevision: currentRevision, start: false };
  }
  return { lastRevision: incomingRevision, start: !overlayActive };
}

export interface WavePlaybackState {
  readonly active: boolean;
  readonly elapsed: number;
}

/**
 * Advances one-shot Wave playback by a clamped delta. Cancels on movement,
 * clamps frame delta to [0, 0.05], treats non-finite/non-positive durations
 * as finished, and becomes inactive when elapsed >= duration.
 */
export function advanceWavePlayback(
  state: WavePlaybackState,
  moving: boolean,
  delta: number,
  duration: number,
): WavePlaybackState {
  if (!state.active) return state;
  if (moving) return { active: false, elapsed: 0 };
  if (!Number.isFinite(duration) || duration <= 0) return { active: false, elapsed: 0 };

  const clampedDelta = Math.max(0, Math.min(delta, 0.05));
  const nextElapsed = state.elapsed + clampedDelta;

  if (nextElapsed >= duration) return { active: false, elapsed: 0 };
  return { active: true, elapsed: nextElapsed };
}
