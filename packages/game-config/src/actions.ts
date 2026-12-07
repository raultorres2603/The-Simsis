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

export interface ActionAnimation {
  /** Loop played while the action is active. */
  readonly idle?: ActionClipRole;
  /** One-shot enter and exit transitions. */
  readonly transition?: {
    readonly in: ActionClipRole;
    readonly out: ActionClipRole;
  };
}

export interface ActionDefinition {
  readonly id: ActionId;
  /** i18n key used for the menu tooltip and accessible name. */
  readonly label: MessageKey;
  readonly icon: ActionIcon;
  readonly animation: ActionAnimation;
  /** Seconds; undefined means the action lasts until cancelled. */
  readonly duration?: number;
  /** True when the action is designed to combine with a seated pose. */
  readonly upperBodyOnly?: boolean;
  readonly networked: boolean;
}

/**
 * The action catalog. Objects advertise a subset of these ids; the shared
 * schema validates every id before the room accepts it. Cheer and clap are
 * reserved for future gestures and carry no animation yet.
 */
export const ACTIONS: Record<ActionId, ActionDefinition> = {
  sit: {
    id: 'sit',
    label: 'actions.sit',
    icon: 'Armchair',
    animation: {
      idle: 'Sitting',
      transition: { in: 'SitDown', out: 'StandUp' },
    },
    duration: undefined,
    upperBodyOnly: false,
    networked: true,
  },
  stand: {
    id: 'stand',
    label: 'actions.stand',
    icon: 'Footprints',
    animation: {
      transition: { in: 'StandUp', out: 'StandUp' },
    },
    duration: undefined,
    upperBodyOnly: false,
    networked: true,
  },
  talk: {
    id: 'talk',
    label: 'actions.talk',
    icon: 'MessageCircle',
    animation: {
      idle: 'Talking',
    },
    duration: 3,
    upperBodyOnly: true,
    networked: true,
  },
  wave: {
    id: 'wave',
    label: 'actions.wave',
    icon: 'Hand',
    animation: {
      idle: 'Wave',
    },
    duration: 2,
    upperBodyOnly: true,
    networked: true,
  },
  cheer: {
    id: 'cheer',
    label: 'actions.cheer',
    icon: 'PartyPopper',
    animation: {},
    networked: true,
  },
  clap: {
    id: 'clap',
    label: 'actions.clap',
    icon: 'Hands',
    animation: {},
    networked: true,
  },
};

/** Clip played while a seated player talks. */
export const SEATED_TALK_CLIP: ActionClipRole = 'SittingTalking';

/** Clip played while a standing player talks. */
export const STANDING_TALK_CLIP: ActionClipRole = 'Talking';

/**
 * Every action-only clip the runtime can load, derived from the catalog and the
 * seated-talk extension. Keeping this list tied to the definitions prevents the
 * loader from drifting away from the action metadata.
 */
export const ACTION_CLIP_ROLES: readonly ActionClipRole[] = [
  ACTIONS.sit.animation.transition?.in,
  ACTIONS.sit.animation.idle,
  ACTIONS.stand.animation.transition?.in,
  ACTIONS.talk.animation.idle,
  SEATED_TALK_CLIP,
].filter((role): role is ActionClipRole => role !== undefined);

/** Seconds a chat-triggered talk overlay lasts, from the action definition. */
export const TALK_ACTION_SECONDS = ACTIONS.talk.duration ?? 3;

/**
 * Visible sit-down duration. The source Hip translation reaches the seated
 * height at ~2.9 s; the rest of the 4.43 s clip is settle. The positional
 * transition ends here so the character never slides after the seated pose.
 */
export const SIT_DOWN_TRANSITION_SECONDS = 2.9;

/**
 * Visible stand-up duration. The source Hip translation reaches standing
 * height at ~2.4 s; the rest of the 4.83 s clip is idle tail.
 */
export const STAND_UP_TRANSITION_SECONDS = 2.4;
