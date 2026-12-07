import type { ActionId } from '@the-simsis/game-types';
import type { MessageKey } from './i18n';

export { ACTION_IDS, type ActionId } from '@the-simsis/game-types';

/**
 * Animation-only clip roles handled by the character overlay. They are a subset
 * of the web runtime's `CharacterClipRole`; keeping the union here lets the
 * shared action catalog stay free of React and Three.js.
 */
export type ActionClipRole =
  'Wave' | 'SitDown' | 'Sitting' | 'StandUp' | 'Talking' | 'SittingTalking';

export type ActionIcon =
  'Armchair' | 'MessageCircle' | 'Hand' | 'PartyPopper' | 'Hands' | 'Footprints';

/**
 * Source-clip timing for one enter or exit transition.
 *
 * The values are second offsets into the untouched source GLB. The runtime
 * scales them by `loadedClip.duration / sourceDurationSeconds` so the visible
 * motion follows the same clamped animation clock as the clip itself. Replacing
 * an asset requires re-measuring its Hip translation and updating this profile;
 * no motion code changes. See `docs/game/characters.md`.
 */
export interface ClipPhaseProfile {
  /** Measured full source clip duration in seconds. */
  readonly sourceDurationSeconds: number;
  /** Last source second that should be visible before the loop/completion. */
  readonly visibleEndSourceSeconds: number;
  /** Source window where horizontal XZ settling is allowed. */
  readonly settleWindowSourceSeconds: readonly [number, number];
  /** Source window where the visual Hip offset changes. */
  readonly verticalWindowSourceSeconds: readonly [number, number];
}

/** Enter/occupied/exit roles resolved through the shared action catalog. */
export interface AnchoredClipRoles {
  readonly enter: ActionClipRole;
  readonly occupied: ActionClipRole;
  readonly exit: ActionClipRole;
}

/**
 * An anchored object interaction: approach → enter clip → occupied loop → exit
 * clip. New furniture reuses this mode; nothing in the renderer or room reads a
 * furniture-specific id.
 */
export interface AnchoredActionExecution {
  readonly mode: 'anchored';
  /** Action id that leaves this anchor (for example `stand`). */
  readonly releaseActionId: ActionId;
  readonly occupancy: 'exclusive-seat';
  readonly movementLock: true;
  /**
   * Only a catalog-owned settle/recovery segment may bypass the normal walker
   * collision predicates. General walking never does.
   */
  readonly collisionExemption: 'scripted-anchor-segment';
  /** Maximum distance from seat or approach the server accepts. */
  readonly maxServerDistance: number;
  /** Minimum spacing between two accepted trigger actions, in milliseconds. */
  readonly rateLimitMs: number;
  /** How long the Wave control stays unavailable after this trigger, in milliseconds. */
  readonly waveGuardMs: number;
  readonly clips: AnchoredClipRoles;
  readonly enterPhase: ClipPhaseProfile;
  readonly exitPhase: ClipPhaseProfile;
}

/** Leaving the current anchor. `/ 0` rate limit means self-limiting and exempt. */
export interface ReleaseActionExecution {
  readonly mode: 'release';
  readonly rateLimitMs: number;
  readonly waveGuardMs: number;
}

/**
 * Cosmetic overlay that never changes occupancy: Wave, standing/seated talking.
 * `idleClip` is optional so reserved gestures with no animation (cheer, clap)
 * remain valid catalog entries without a second code path.
 */
export interface OverlayActionExecution {
  readonly mode: 'overlay';
  readonly idleClip?: ActionClipRole;
  readonly occupiedClip?: ActionClipRole;
  readonly durationSeconds?: number;
  readonly rateLimitMs: number;
  readonly waveGuardMs: number;
}

export type ActionExecution =
  AnchoredActionExecution | ReleaseActionExecution | OverlayActionExecution;

export interface ActionDefinition {
  readonly id: ActionId;
  /** i18n key used for the menu tooltip and accessible name. */
  readonly label: MessageKey;
  readonly icon: ActionIcon;
  /** True when the room broadcasts this action to every guest. */
  readonly networked: boolean;
  readonly execution: ActionExecution;
}

/**
 * Measured source timing for `sit-down.glb`: the main descent and forward
 * settle occur approximately 1.8–2.9 s of the 4.433333 s source clip.
 */
export const SIT_ENTER_PHASE: ClipPhaseProfile = {
  sourceDurationSeconds: 4.433333,
  visibleEndSourceSeconds: 2.9,
  settleWindowSourceSeconds: [1.8, 2.9],
  verticalWindowSourceSeconds: [1.8, 2.9],
};

/**
 * Measured source timing for `stand-up.glb`: the Hip rises mainly 0.8–1.9 s and
 * the forward source motion settles by 2.4 s of the 4.833333 s source clip.
 */
export const STAND_EXIT_PHASE: ClipPhaseProfile = {
  sourceDurationSeconds: 4.833333,
  visibleEndSourceSeconds: 2.4,
  settleWindowSourceSeconds: [1.2, 2.4],
  verticalWindowSourceSeconds: [0.8, 1.9],
};

/** Maximum XZ travel any current-catalog settle may use. */
export const MAX_SETTLE_DISTANCE = 0.35;

/**
 * The action catalog. Objects advertise a subset of these ids; the shared
 * schema validates every id before the room accepts it. Behaviour is data:
 * `anchored`, `release`, and `overlay` replace per-action branches in the
 * renderer and the room. Cheer and clap are reserved for future gestures and
 * carry no animation yet.
 */
export const ACTIONS: Record<ActionId, ActionDefinition> = {
  sit: {
    id: 'sit',
    label: 'actions.sit',
    icon: 'Armchair',
    networked: true,
    execution: {
      mode: 'anchored',
      releaseActionId: 'stand',
      occupancy: 'exclusive-seat',
      movementLock: true,
      collisionExemption: 'scripted-anchor-segment',
      maxServerDistance: 2.5,
      rateLimitMs: 500,
      waveGuardMs: 600,
      clips: { enter: 'SitDown', occupied: 'Sitting', exit: 'StandUp' },
      enterPhase: SIT_ENTER_PHASE,
      exitPhase: STAND_EXIT_PHASE,
    },
  },
  stand: {
    id: 'stand',
    label: 'actions.stand',
    icon: 'Footprints',
    networked: true,
    execution: { mode: 'release', rateLimitMs: 0, waveGuardMs: 5000 },
  },
  talk: {
    id: 'talk',
    label: 'actions.talk',
    icon: 'MessageCircle',
    networked: true,
    execution: {
      mode: 'overlay',
      idleClip: 'Talking',
      occupiedClip: 'SittingTalking',
      durationSeconds: 3,
      rateLimitMs: 250,
      waveGuardMs: 3100,
    },
  },
  wave: {
    id: 'wave',
    label: 'actions.wave',
    icon: 'Hand',
    networked: true,
    execution: {
      mode: 'overlay',
      idleClip: 'Wave',
      durationSeconds: 2,
      rateLimitMs: 250,
      waveGuardMs: 0,
    },
  },
  cheer: {
    id: 'cheer',
    label: 'actions.cheer',
    icon: 'PartyPopper',
    networked: true,
    execution: { mode: 'overlay', rateLimitMs: 250, waveGuardMs: 0 },
  },
  clap: {
    id: 'clap',
    label: 'actions.clap',
    icon: 'Hands',
    networked: true,
    execution: { mode: 'overlay', rateLimitMs: 250, waveGuardMs: 0 },
  },
};

/**
 * Every action-only clip the runtime can load, derived from the catalog. The
 * union includes Wave; the dedicated Wave overlay owns its own path, so the
 * generic action overlay skips roles without an `actionClips` entry.
 */
export const ACTION_CLIP_ROLES: readonly ActionClipRole[] = (() => {
  const roles: ActionClipRole[] = [];
  const add = (role: ActionClipRole | undefined): void => {
    if (role && !roles.includes(role)) roles.push(role);
  };
  for (const definition of Object.values(ACTIONS)) {
    const execution = definition.execution;
    if (execution.mode === 'anchored') {
      add(execution.clips.enter);
      add(execution.clips.occupied);
      add(execution.clips.exit);
    } else if (execution.mode === 'overlay') {
      add(execution.idleClip);
      add(execution.occupiedClip);
    }
  }
  return roles;
})();

/** True when the action reserves an exclusive anchor. */
export function isAnchoredAction(actionId: ActionId): boolean {
  return ACTIONS[actionId]?.execution.mode === 'anchored';
}

/** The anchored execution for an id, or null for every other mode. */
export function getAnchoredExecution(actionId: ActionId): AnchoredActionExecution | null {
  const execution = ACTIONS[actionId]?.execution;
  return execution?.mode === 'anchored' ? execution : null;
}

/** The release execution for an id, or null for every other mode. */
export function getReleaseExecution(actionId: ActionId): ReleaseActionExecution | null {
  const execution = ACTIONS[actionId]?.execution;
  return execution?.mode === 'release' ? execution : null;
}

/** The overlay execution for an id, or null for every other mode. */
export function getOverlayExecution(actionId: ActionId): OverlayActionExecution | null {
  const execution = ACTIONS[actionId]?.execution;
  return execution?.mode === 'overlay' ? execution : null;
}

/**
 * First anchored action in catalog order. Used only as a defensive fallback
 * when a seated resume arrives without an anchor; live flows always carry the
 * original anchored action id.
 */
export function defaultAnchoredActionId(): ActionId {
  const found = (Object.keys(ACTIONS) as ActionId[]).find((id) => isAnchoredAction(id));
  if (!found) throw new Error('Action catalog has no anchored action');
  return found;
}
