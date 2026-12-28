import type { ResolvedActionAnchor, VariantClipRole } from '@the-simsis/game-config';
import type { ActionId } from '@the-simsis/game-types';
import * as THREE from 'three';
import type { CharacterActionTransition } from '../transitions';
import { LOCOMOTION_CLIPS, type LocomotionClip } from './motion/motionTable';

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
  | 'SittingTalking'
  | 'LieDown'
  | 'Sleeping'
  | 'WakeUp'
  | VariantClipRole;

/**
 * Sleep roles (TASK-055). The manifest ships licensed Mixamo clips for them; when a character has
 * no path for a role, the role is built from the model's own licensed Idle clip and the body is
 * laid down by the procedural lying transform in `proceduralPose.ts`. They are never mapped to
 * the Sitting clips.
 */
export const PROCEDURAL_SLEEP_ROLES = ['LieDown', 'Sleeping', 'WakeUp'] as const;

/** A low-frequency action event consumed by the character overlay. */
export type CharacterActionPhase = 'enter' | 'occupied' | 'exit' | 'overlay';

export interface CharacterActionTrigger {
  readonly actionId: ActionId;
  readonly phase: CharacterActionPhase;
  readonly revision: number;
  /** Client observation time, used for talk freshness on a delayed mount. */
  readonly receivedAt: number;
  /** Positional payload for an anchored enter/exit; omitted for overlays/resume. */
  readonly transition?: CharacterActionTransition;
  /** Occupied anchor for a resume without an enter transition. */
  readonly anchor?: ResolvedActionAnchor;
}

/** Shared flag that suppresses locomotion transitions while an overlay runs. */
export interface ActionOverlayPlayback {
  active: boolean;
  /** Name of the clip the overlay is playing, or null while none is. */
  clip: string | null;
}

/** Faster than this counts as running for whoever asks what a character is doing, in m/s. */
export const RUN_ANIMATION_SPEED = 4.2;
export const CHARACTER_CROSSFADE_SECONDS = 0.2;

export interface CharacterAnimationSources {
  readonly idle: readonly THREE.AnimationClip[];
  readonly locomotion?: readonly THREE.AnimationClip[];
}

export interface PreparedCharacterClips {
  readonly Idle: THREE.AnimationClip;
  /** What the gait controller plays (TASK-089). A clip that is missing here is not played. */
  readonly locomotion: ReadonlyMap<LocomotionClip, THREE.AnimationClip>;
}

const HELPER_ROTATION_SUFFIX = '_$AssimpFbx$_Rotation';

/**
 * Finds the clip for a manifest role. A sole `mixamo.com` clip is accepted so a
 * missed one-off rename cannot break playback; otherwise the role name is
 * matched case-insensitively.
 */
export function findRoleClip(
  clips: readonly THREE.AnimationClip[],
  role: CharacterClipRole | LocomotionClip,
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
 * The sway of the hips of one body. The files hold it as a share of the height of the hips around their
 * resting place, so that a clip fits both bodies (`scripts/motion/clip-files.mjs`).
 */
function hipsTrack(track: THREE.KeyframeTrack, rest: THREE.Vector3): THREE.KeyframeTrack {
  const values = Array.from(track.values, (value, i) => rest.getComponent(i % 3) + value * rest.y);
  return new THREE.VectorKeyframeTrack(track.name, Array.from(track.times), values);
}

/**
 * Builds a clip for one character skeleton.
 *
 * Position and scale tracks are dropped so root motion cannot move the
 * avatar; only the sway of the hips stays, when `hipsRest` is given. Rotation targets resolve by exact name first; an assimp helper target
 * such as `Spine1_$AssimpFbx$_Rotation` falls back to the base bone. Unresolved
 * targets are ignored and duplicates keep the exact target, which makes the
 * result deterministic regardless of the source track order.
 */
export function prepareCharacterClip(
  source: THREE.AnimationClip,
  role: CharacterClipRole | LocomotionClip,
  boneNames: ReadonlySet<string>,
  hipsRest?: THREE.Vector3,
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

  const hips = source.tracks.find((track) => /Hips\.position$/.test(track.name));
  const sway = hips && hipsRest ? [hipsTrack(hips, hipsRest)] : [];
  return new THREE.AnimationClip(role, source.duration, [
    ...[...chosen.values()].map((entry) => entry.track),
    ...sway,
  ]);
}

/**
 * The bone a track turns. Mixamo clips rotate the assimp helper node above a bone and Mesh2Motion
 * clips rotate the bone itself; both move the same joint, so playing both would turn it twice.
 */
const jointOfTrack = (name: string): string => name.replace(HELPER_ROTATION_SUFFIX, '');

/**
 * Clips of the Mesh2Motion library stand with one foot half a metre in front of the other, ready for
 * a fight. Their arms are good: these take only the upper body and stand like the idle clip.
 */
const UPPER_BODY_ONLY: ReadonlySet<CharacterClipRole> = new Set([
  'IdleArmsFolded',
  'IdleHandOnHip',
  'TalkingGesture',
  'WaveGreeting',
]);
const LOWER_BODY = /(Hips|UpLeg|Leg|Foot|ToeBase)\./;

/** The part of a variant clip that is used; `completeWithPose` fills in the rest. */
export function usedPart(clip: THREE.AnimationClip, role: CharacterClipRole): THREE.AnimationClip {
  if (!UPPER_BODY_ONLY.has(role)) return clip;
  const tracks = clip.tracks.filter((track) => !LOWER_BODY.test(track.name));
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

/**
 * Holds every bone the clip does not move (the fingers, in the compact variant clips) at its
 * first key in `pose`; otherwise a crossfade would leave those bones in the bind pose.
 */
export function completeWithPose(
  clip: THREE.AnimationClip,
  pose: THREE.AnimationClip,
): THREE.AnimationClip {
  const moved = new Set(clip.tracks.map((track) => jointOfTrack(track.name)));
  const held = pose.tracks
    .filter((track) => track.name.endsWith('.quaternion') && !moved.has(jointOfTrack(track.name)))
    .map((track) => {
      const first = Array.from(track.values.slice(0, 4));
      return new THREE.QuaternionKeyframeTrack(
        track.name,
        [0, clip.duration],
        [...first, ...first],
      );
    });
  return new THREE.AnimationClip(clip.name, clip.duration, [...clip.tracks, ...held]);
}

export function collectCharacterBoneNames(root: THREE.Object3D): Set<string> {
  const names = new Set<string>();
  root.traverse((object) => {
    if (object.name) names.add(object.name);
  });
  return names;
}

/**
 * Builds the standing and walking clips once from their separate sources. An idle source without a
 * usable clip throws so the asset boundary can render the procedural fallback instead of a static
 * T-pose; walking clips without usable tracks are left out.
 */
export function prepareCharacterClips(
  sources: CharacterAnimationSources,
  boneNames: ReadonlySet<string>,
  hipsRest?: THREE.Vector3,
): PreparedCharacterClips {
  const idleSource = findRoleClip(sources.idle, 'Idle');
  if (!idleSource) {
    throw new Error('Idle asset has no usable Idle clip');
  }

  const idle = prepareCharacterClip(idleSource, 'Idle', boneNames);
  if (!idle) {
    throw new Error('Idle clip has no usable bone rotations');
  }

  const locomotion = new Map<LocomotionClip, THREE.AnimationClip>();
  for (const name of LOCOMOTION_CLIPS) {
    const source = sources.locomotion?.find((clip) => clip.name === name);
    const clip = source && prepareCharacterClip(source, name, boneNames, hipsRest);
    if (clip) locomotion.set(name, completeWithPose(clip, idle));
  }
  return { Idle: idle, locomotion };
}

/** True for clips that end the overlay rather than loop until cancelled. */
export function isOneShotActionClip(role: CharacterClipRole): boolean {
  return (
    role === 'SitDown' ||
    role === 'StandUp' ||
    role === 'Wave' ||
    role === 'LieDown' ||
    role === 'WakeUp' ||
    role === 'IdleLook' ||
    role === 'IdleSigh' ||
    role === 'Acknowledge' ||
    role === 'WaveGreeting'
  );
}

const preparedClipCache = new Map<string, PreparedCharacterClips>();

/** Reuses the prepared clips for a fixed preset path across remounts. */
export function getPreparedCharacterClips(
  cacheKey: string,
  sources: CharacterAnimationSources,
  boneNames: ReadonlySet<string>,
  hipsRest?: THREE.Vector3,
): PreparedCharacterClips {
  const cached = preparedClipCache.get(cacheKey);
  if (cached) return cached;

  const prepared = prepareCharacterClips(sources, boneNames, hipsRest);
  preparedClipCache.set(cacheKey, prepared);
  return prepared;
}

export function clearPreparedCharacterClipCache(): void {
  preparedClipCache.clear();
}

/** How long a Wave stays eligible to start after the client observes it. */
export const WAVE_FRESH_MS = 500;

/**
 * Ref-resident Wave arbitration. `lastRevision` is the revision that has been
 * consumed (played, cancelled by movement, or expired). `pendingRevision` is a
 * fresh revision blocked by the action overlay, a missing clip, or inactive
 * LOD; it is re-evaluated every frame without a React render.
 */
export interface WaveArbitrationState {
  readonly lastRevision: number;
  readonly pendingRevision: number;
  readonly pendingReceivedAt: number;
}

export const IDLE_WAVE_ARBITRATION: WaveArbitrationState = {
  lastRevision: 0,
  pendingRevision: 0,
  pendingReceivedAt: 0,
};

export interface WaveArbitrationInput {
  readonly incoming: { readonly revision: number; readonly receivedAt: number } | null;
  /** Wall clock milliseconds, injected by the caller. */
  readonly now: number;
  readonly overlayActive: boolean;
  /** The Wave clip action exists and is ready to play. */
  readonly actionReady: boolean;
  /** Full LOD is rendering and the mixer is advancing. */
  readonly activeLod: boolean;
  readonly moving: boolean;
}

export interface WaveArbitrationResult {
  readonly state: WaveArbitrationState;
  readonly start: boolean;
}

/**
 * Pure Wave trigger arbitration.
 *
 * A newer revision is adopted as pending. It starts only when it is fresh and
 * nothing blocks it. While it is fresh but temporarily blocked it stays
 * pending, so releasing the overlay/clip/LOD within 500 ms can still play it.
 * Movement always drops it. A stale revision is consumed without playback and
 * cannot replay on a later mount or LOD return. A newer Wave replaces any older
 * pending Wave.
 */
export function arbitrateWave(
  state: WaveArbitrationState,
  input: WaveArbitrationInput,
): WaveArbitrationResult {
  const lastRevision = state.lastRevision;
  let { pendingRevision, pendingReceivedAt } = state;

  // Adopt a newer revision. Equal or older revisions are already handled.
  if (
    input.incoming &&
    input.incoming.revision > lastRevision &&
    input.incoming.revision > pendingRevision
  ) {
    pendingRevision = input.incoming.revision;
    pendingReceivedAt = input.incoming.receivedAt;
  }

  if (pendingRevision <= lastRevision || pendingRevision <= 0) {
    if (pendingRevision !== 0 && pendingRevision <= lastRevision) {
      return {
        state: { lastRevision, pendingRevision: 0, pendingReceivedAt: 0 },
        start: false,
      };
    }
    return { state: { lastRevision, pendingRevision, pendingReceivedAt }, start: false };
  }

  const age = input.now - pendingReceivedAt;
  const fresh =
    Number.isFinite(age) && age >= 0 && Number.isFinite(pendingReceivedAt) && age <= WAVE_FRESH_MS;

  // Movement cancels an in-flight Wave and drops a pending one outright.
  if (input.moving) {
    return {
      state: { lastRevision: pendingRevision, pendingRevision: 0, pendingReceivedAt: 0 },
      start: false,
    };
  }

  // Expired while blocked: consume without playing so remount/LOD cannot replay.
  if (!fresh) {
    return {
      state: { lastRevision: pendingRevision, pendingRevision: 0, pendingReceivedAt: 0 },
      start: false,
    };
  }

  if (!input.activeLod || !input.actionReady || input.overlayActive) {
    return { state: { lastRevision, pendingRevision, pendingReceivedAt }, start: false };
  }

  return {
    state: { lastRevision: pendingRevision, pendingRevision: 0, pendingReceivedAt: 0 },
    start: true,
  };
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
