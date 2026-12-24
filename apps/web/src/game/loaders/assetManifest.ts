/**
 * Central inventory for every third-party asset shipped with the web app.
 *
 * Keep this file dependency-free apart from erased type imports:
 * `scripts/verify-assets.mjs` imports it with Node's TypeScript stripping to
 * validate file signatures and attribution.
 */

import type { VariantClipRole } from '@the-simsis/game-config';
import type { CharacterModel } from '@the-simsis/game-types';

export type AssetKind = 'model' | 'texture' | 'hdri';

export type TextureResolution = '512' | '1k' | '2k';

/** Canonical wrapping for a shared texture URL. */
export type TextureWrap = 'repeat' | 'clamp';

export type AssetProvider = 'ShareTextures' | 'Poly Haven' | 'ambientCG' | '3DAssets.dev';

export type AssetIntakeMethod =
  'manual-browser' | 'scripted-download' | 'repository-derived' | 'agent-api';

/** Sanitized received-source inventory for a manual-browser intake. */
export interface ReceivedAssetFile {
  readonly basename: string;
  readonly bytes: number;
  readonly sha256: string;
}

/** Declared fallback order, largest first. 2K ships only for the TASK-043 materials. */
export const TEXTURE_RESOLUTIONS: readonly TextureResolution[] = ['2k', '1k', '512'];

export interface AssetAttribution {
  readonly id: string;
  readonly kind: AssetKind;
  readonly title: string;
  readonly author: string;
  readonly sourceUrl: string;
  readonly originalSourceUrl?: string;
  readonly license: string;
  readonly licenseUrl: string;
  readonly modifications: string;
  /**
   * ISO date (YYYY-MM-DD) on which the source files were retrieved. Optional
   * for legacy entries and mandatory for the photographic texture entries.
   */
  readonly retrievedAt?: string;
  /** Exact HTTPS download URLs. Mandatory for the photographic textures. */
  readonly downloadUrls?: readonly string[];
  /** Original asset provider for photographic intake (TASK-017). */
  readonly provider?: AssetProvider;
  /** How the source bytes were obtained (TASK-017). */
  readonly intakeMethod?: AssetIntakeMethod;
  /** Sanitized manual-download note; mandatory for ShareTextures entries. */
  readonly downloaderNote?: string;
  /** Sanitized received basenames/bytes/SHA-256 for a manual intake. */
  readonly receivedFiles?: readonly ReceivedAssetFile[];
  /** Original ShareTextures asset page when this entry is a fallback. */
  readonly fallbackFrom?: string;
  /** Specific reason the fallback was selected. */
  readonly fallbackReason?: string;
  /** Exact nullable attribution text returned by the provider. */
  readonly attributionText?: string | null;
  /** TASK-019 structured provenance for the agent-api intake route. */
  readonly agentApi?: AgentApiProvenance;
}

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
  | 'Drink'
  | 'SittingDrink'
  | 'Eat'
  | 'SittingEat'
  | VariantClipRole;

export interface ModelAsset extends AssetAttribution {
  readonly kind: 'model';
  readonly path: string;
  readonly clips?: readonly string[];
  readonly requiredClips?: readonly string[];
  readonly clipRole?: CharacterClipRole;
}

export interface PBRTextureVariant {
  readonly albedo: string;
  readonly normal: string;
  readonly roughness: string;
}

export interface TextureAsset extends AssetAttribution {
  readonly kind: 'texture';
  readonly variants: Partial<Record<TextureResolution, PBRTextureVariant>>;
  readonly repeat: readonly [number, number];
  /** Canonical wrapping; every consumer must match it for the shared URLs. */
  readonly wrap: TextureWrap;
}

export interface HdriAsset extends AssetAttribution {
  readonly kind: 'hdri';
  readonly path: string;
}

/** 3DAssets.dev contributor object copied from the returned asset record. */
export interface AgentApiContributor {
  readonly username: string;
  readonly name: string;
  readonly url: string;
}

export interface AgentApiDerivative {
  readonly path: string;
  readonly bytes: number;
  readonly sha256: string;
}

export interface AgentApiBoundingBox {
  readonly min: readonly [number, number, number];
  readonly max: readonly [number, number, number];
}

/**
 * TASK-019 provenance for the approved `agent-api` intake route. Provider
 * URLs are inert attribution data; no loader ever receives them.
 */
export interface AgentApiProvenance {
  readonly provider: '3DAssets.dev';
  readonly intakeMethod: 'agent-api';
  readonly slug: string;
  readonly assetId: string;
  readonly sourceUrl: string;
  readonly downloadUrls: readonly [string];
  readonly status: 'published';
  readonly license: 'CC0 1.0';
  readonly licenseSlug: 'cc0-1.0';
  readonly licenseUrl: string;
  readonly attributionText: string | null;
  readonly contributor: AgentApiContributor;
  readonly aiGenerated: boolean;
  readonly aiModel?: string;
  readonly retrievedAt: string;
  readonly reviewedAt: string;
  readonly downloaderNote: string;
  readonly receivedFiles: readonly ReceivedAssetFile[];
  readonly derivative: AgentApiDerivative;
  readonly modifications: string;
  readonly extensionsUsed: readonly string[];
  readonly extensionsRequired: readonly string[];
  readonly triangles: number;
  readonly meshes: number;
  readonly materials: number;
  readonly textures: number;
  readonly animations: readonly string[];
  readonly boundingBox: AgentApiBoundingBox;
  readonly visualFitEvidence: string;
}

export type AssetEntry = ModelAsset | TextureAsset | HdriAsset;

const HUMANOID: ModelAsset = {
  id: 'quaternius-animated-human',
  kind: 'model',
  title: 'Animated Human',
  author: 'Quaternius',
  sourceUrl: 'https://poly.pizza/m/c3Ibh9I3udk',
  originalSourceUrl: 'https://quaternius.com',
  license: 'CC0 1.0',
  licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  modifications:
    'None by this project. The GLB is used as downloaded from Poly Pizza, which converted the original FBX to GLB.',
  path: '/assets/models/characters/humanoid.glb',
  clips: ['ArmatureAction.002', 'Death', 'Idle', 'Jump', 'Punch', 'Run', 'Walk', 'Working'],
  requiredClips: ['Idle', 'Walk'],
};

const MIXAMO_SOURCE = 'https://www.mixamo.com/';
const MIXAMO_LICENSE = 'Mixamo License';
const MIXAMO_LICENSE_URL = 'https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html';

// TASK-062. `remy` (man) and `kate` (woman) stay as the saved and wire ids of the two bodies.
const MAKEHUMAN_SOURCE =
  'https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html';

const REMY: ModelAsset = {
  id: 'makehuman-male',
  kind: 'model',
  title: 'MakeHuman man',
  author: 'MakeHuman team',
  sourceUrl: MAKEHUMAN_SOURCE,
  license: 'CC0 1.0',
  licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  modifications:
    'Built by scripts/makehuman from the MakeHuman base mesh and system assets (eyes, eyelashes, eyebrows and the default outfit): posed, skinned to the Remy bone hierarchy of the existing Mixamo clips, simplified and meshopt compressed. Underwear is painted into the skin textures, which load apart. Idle comes from remy-idle.glb. Root translation and scale are removed at runtime; only quaternion tracks play.',
  path: '/assets/makehuman/bodies/male.glb',
};

const KATE: ModelAsset = {
  id: 'makehuman-female',
  kind: 'model',
  title: 'MakeHuman woman',
  author: 'MakeHuman team',
  sourceUrl: MAKEHUMAN_SOURCE,
  license: 'CC0 1.0',
  licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  modifications:
    'Built by scripts/makehuman from the MakeHuman base mesh and system assets (eyes, eyelashes, eyebrows and the default outfit): posed, skinned to the Kate bone hierarchy of the existing Mixamo clips, simplified and meshopt compressed. Underwear is painted into the skin textures, which load apart. Idle comes from kate-idle.glb. Root translation and scale are removed at runtime; only quaternion tracks play.',
  path: '/assets/makehuman/bodies/female.glb',
};

const REMY_IDLE: ModelAsset = {
  id: 'mixamo-remy-idle',
  kind: 'model',
  title: 'Remy Idle',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the user-provided male-locomotion idle.fbx to glTF 2.0 with assimp, recompressed with glTF Transform without geometry or texture compression to preserve keyframes, and renamed Idle. Root translation and scale are removed at runtime; helper-node rotations are remapped to base bones.',
  path: '/assets/models/animations/remy-idle.glb',
  clips: ['Idle'],
  requiredClips: ['Idle'],
  clipRole: 'Idle',
};

const KATE_IDLE: ModelAsset = {
  id: 'mixamo-kate-idle',
  kind: 'model',
  title: 'Kate Idle',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the user-provided female-locomotion idle.fbx to glTF 2.0 with assimp, recompressed with glTF Transform without geometry or texture compression to preserve keyframes, and renamed Idle. Root translation and scale are removed at runtime; helper-node rotations are remapped to base bones.',
  path: '/assets/models/animations/kate-idle.glb',
  clips: ['Idle'],
  requiredClips: ['Idle'],
  clipRole: 'Idle',
};

const REMY_WALK: ModelAsset = {
  id: 'mixamo-remy-walk',
  kind: 'model',
  title: 'Remy Walk',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the user-provided male-locomotion walking.fbx to glTF 2.0 with assimp, recompressed with glTF Transform without geometry or texture compression to preserve keyframes, and renamed Walk. Root translation and scale are removed at runtime; helper-node rotations are remapped to base bones.',
  path: '/assets/models/animations/remy-walk.glb',
  clips: ['Walk'],
  requiredClips: ['Walk'],
  clipRole: 'Walk',
};

const REMY_RUN: ModelAsset = {
  id: 'mixamo-remy-run',
  kind: 'model',
  title: 'Remy Run',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the user-provided male-locomotion running.fbx to glTF 2.0 with assimp, recompressed with glTF Transform without geometry or texture compression to preserve keyframes, and renamed Run. Root translation and scale are removed at runtime; helper-node rotations are remapped to base bones.',
  path: '/assets/models/animations/remy-run.glb',
  clips: ['Run'],
  requiredClips: ['Run'],
  clipRole: 'Run',
};

const KATE_WALK: ModelAsset = {
  id: 'mixamo-kate-walk',
  kind: 'model',
  title: 'Kate Walk',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the user-provided female-locomotion walking.fbx to glTF 2.0 with assimp, recompressed with glTF Transform without geometry or texture compression to preserve keyframes, and renamed Walk. Root translation and scale are removed at runtime; helper-node rotations are remapped to base bones.',
  path: '/assets/models/animations/kate-walk.glb',
  clips: ['Walk'],
  requiredClips: ['Walk'],
  clipRole: 'Walk',
};

const KATE_RUN: ModelAsset = {
  id: 'mixamo-kate-run',
  kind: 'model',
  title: 'Kate Run',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the user-provided female-locomotion running.fbx to glTF 2.0 with assimp, recompressed with glTF Transform without geometry or texture compression to preserve keyframes, and renamed Run. Root translation and scale are removed at runtime; helper-node rotations are remapped to base bones.',
  path: '/assets/models/animations/kate-run.glb',
  clips: ['Run'],
  requiredClips: ['Run'],
  clipRole: 'Run',
};

const WAVE: ModelAsset = {
  id: 'mixamo-wave',
  kind: 'model',
  title: 'Wave',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the user-provided waving.fbx to glTF 2.0 with assimp, recompressed with glTF Transform without geometry or texture compression to preserve keyframes, and renamed Wave. Animation-only: no meshes, skins, textures, or cameras. Root translation and scale are removed at runtime; helper-node rotations are remapped to base bones. Shared by both Remy and Kate presets.',
  path: '/assets/models/animations/wave.glb',
  clips: ['Wave'],
  requiredClips: ['Wave'],
  clipRole: 'Wave',
};

const SIT_DOWN: ModelAsset = {
  id: 'mixamo-sit-down',
  kind: 'model',
  title: 'Sit Down',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the user-provided common-gestures sitting.fbx to glTF 2.0 with assimp, recompressed with glTF Transform without geometry or texture compression to preserve keyframes, and renamed SitDown. Animation-only: no meshes, skins, textures, or cameras. Root translation and scale are removed at runtime; helper-node rotations are remapped to base bones. Shared by both Remy and Kate presets.',
  path: '/assets/models/animations/sit-down.glb',
  clips: ['SitDown'],
  requiredClips: ['SitDown'],
  clipRole: 'SitDown',
};

const SITTING: ModelAsset = {
  id: 'mixamo-sitting',
  kind: 'model',
  title: 'Sitting',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the user-provided male-locomotion sitting idle.fbx to glTF 2.0 with assimp, recompressed with glTF Transform without geometry or texture compression to preserve keyframes, and renamed Sitting. Animation-only: no meshes, skins, textures, or cameras. Root translation and scale are removed at runtime; helper-node rotations are remapped to base bones. Shared by both Remy and Kate presets.',
  path: '/assets/models/animations/sitting.glb',
  clips: ['Sitting'],
  requiredClips: ['Sitting'],
  clipRole: 'Sitting',
};

const STAND_UP: ModelAsset = {
  id: 'mixamo-stand-up',
  kind: 'model',
  title: 'Stand Up',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the user-provided common-gestures stand up.fbx to glTF 2.0 with assimp, recompressed with glTF Transform without geometry or texture compression to preserve keyframes, and renamed StandUp. Animation-only: no meshes, skins, textures, or cameras. Root translation and scale are removed at runtime; helper-node rotations are remapped to base bones. Shared by both Remy and Kate presets.',
  path: '/assets/models/animations/stand-up.glb',
  clips: ['StandUp'],
  requiredClips: ['StandUp'],
  clipRole: 'StandUp',
};

const TALKING: ModelAsset = {
  id: 'mixamo-talking',
  kind: 'model',
  title: 'Talking',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the user-provided common-gestures talking-1.fbx to glTF 2.0 with assimp, recompressed with glTF Transform without geometry or texture compression to preserve keyframes, and renamed Talking. Animation-only: no meshes, skins, textures, or cameras. Root translation and scale are removed at runtime; helper-node rotations are remapped to base bones. Shared by both Remy and Kate presets.',
  path: '/assets/models/animations/talking.glb',
  clips: ['Talking'],
  requiredClips: ['Talking'],
  clipRole: 'Talking',
};

const SITTING_TALKING: ModelAsset = {
  id: 'mixamo-sitting-talking',
  kind: 'model',
  title: 'Sitting Talking',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the user-provided common-gestures sitting talking.fbx to glTF 2.0 with assimp, recompressed with glTF Transform without geometry or texture compression to preserve keyframes, and renamed SittingTalking. Animation-only: no meshes, skins, textures, or cameras. Root translation and scale are removed at runtime; helper-node rotations are remapped to base bones. Shared by both Remy and Kate presets.',
  path: '/assets/models/animations/sitting-talking.glb',
  clips: ['SittingTalking'],
  requiredClips: ['SittingTalking'],
  clipRole: 'SittingTalking',
};

const DRINK_CLIP: ModelAsset = {
  id: 'mixamo-drink',
  kind: 'model',
  title: 'Drinking',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the Mixamo Drinking clip (drinking.fbx). Downloaded from Mixamo as FBX Binary, Without Skin, 30 fps, and converted to animation-only glTF 2.0 by scripts/prepare-needs-clips.mjs (assimp, then glTF Transform without geometry, texture, or keyframe compression). Only rotation channels are kept; trimmed to the 1.6–6.1 s sip and mirrored left to right so the right hand, which holds the item, drinks. Renamed Drink. No meshes, skins, textures, or cameras. Root translation and scale are removed at runtime; helper-node rotations are remapped to base bones. Shared by both Remy and Kate presets (TASK-055).',
  path: '/assets/models/animations/drink.glb',
  clips: ['Drink'],
  requiredClips: ['Drink'],
  clipRole: 'Drink',
};

const SITTING_DRINK_CLIP: ModelAsset = {
  id: 'mixamo-sitting-drink',
  kind: 'model',
  title: 'Sitting Drinking',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the Mixamo Sitting Drinking clip (sitting drinking.fbx). Downloaded from Mixamo as FBX Binary, Without Skin, 30 fps, and converted to animation-only glTF 2.0 by scripts/prepare-needs-clips.mjs (assimp, then glTF Transform without geometry, texture, or keyframe compression). Only rotation channels are kept; trimmed to the seated 7.2–11.7 s sip. Renamed SittingDrink. No meshes, skins, textures, or cameras. Root translation and scale are removed at runtime; helper-node rotations are remapped to base bones. Shared by both Remy and Kate presets (TASK-055).',
  path: '/assets/models/animations/sitting-drink.glb',
  clips: ['SittingDrink'],
  requiredClips: ['SittingDrink'],
  clipRole: 'SittingDrink',
};

const EAT_CLIP: ModelAsset = {
  id: 'mesh2motion-eat',
  kind: 'model',
  title: 'Consume_Item',
  author: 'Mesh2Motion (Quaternius animation set)',
  sourceUrl: 'https://app.mesh2motion.org/',
  originalSourceUrl: 'https://github.com/Mesh2Motion/mesh2motion-app',
  license: 'CC0 1.0',
  licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  retrievedAt: '2026-12-16',
  modifications:
    'Exported from the Mesh2Motion library animation Consume_Item (4.1 s hand-to-mouth motion, not root motion) through the Use Your Rigged Model page, retargeted onto the Kate rig with its Assimp helper nodes folded into the bones, as GLB with Skeleton + Animations contents (no meshes). Converted by scripts/prepare-mesh2motion-clips.mjs: only rotation channels are kept (the hips translation is dropped), bone names restored to mixamorig:*, and each rotation re-expressed under the runtime helper nodes (H⁻¹ · q) so it follows the same skeleton convention as the Mixamo action clips. Renamed Eat and looped for the eat action. No meshes, skins, textures, or cameras. Shared by both Remy and Kate presets.',
  path: '/assets/models/animations/eat.glb',
  clips: ['Eat'],
  requiredClips: ['Eat'],
  clipRole: 'Eat',
};

/** Mesh2Motion variant clips (TASK-057), all converted from one export of the Kate rig. */
function mesh2MotionVariant(
  id: string,
  title: string,
  file: string,
  clip: CharacterClipRole,
  playback: string,
): ModelAsset {
  return {
    id,
    kind: 'model',
    title,
    author: 'Mesh2Motion (Quaternius animation set)',
    sourceUrl: 'https://app.mesh2motion.org/',
    originalSourceUrl: 'https://github.com/Mesh2Motion/mesh2motion-app',
    license: 'CC0 1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    retrievedAt: '2026-12-16',
    modifications: `Exported from the Mesh2Motion library animation ${title} through the Use Your Rigged Model page, retargeted onto the Kate rig with its Assimp helper nodes folded into the bones, as GLB with Skeleton + Animations contents (no meshes). Converted by scripts/prepare-mesh2motion-clips.mjs: only rotation channels are kept, bone names restored to mixamorig:*, each rotation re-expressed under the runtime helper nodes, and the clip renamed ${clip}. ${playback} Shared by both Remy and Kate presets.`,
    path: `/assets/models/animations/${file}`,
    clips: [clip],
    requiredClips: [clip],
    clipRole: clip,
  };
}

const LOOPED = 'Looped.';
const ONE_SHOT = 'Played once; the baked repeat of the first frame at the end is dropped.';

const IDLE_RELAXED_CLIP = mesh2MotionVariant(
  'mesh2motion-idle-relaxed',
  'Idle_Subtle',
  'idle-relaxed.glb',
  'IdleRelaxed',
  LOOPED,
);
const IDLE_ARMS_FOLDED_CLIP = mesh2MotionVariant(
  'mesh2motion-idle-arms-folded',
  'Idle_FoldArms',
  'idle-arms-folded.glb',
  'IdleArmsFolded',
  LOOPED,
);
const IDLE_HAND_ON_HIP_CLIP = mesh2MotionVariant(
  'mesh2motion-idle-hand-on-hip',
  'Idle_Listening',
  'idle-hand-on-hip.glb',
  'IdleHandOnHip',
  LOOPED,
);
const IDLE_SHAKE_CLIP = mesh2MotionVariant(
  'mesh2motion-idle-shake',
  'Idle_ShakeOff',
  'idle-shake.glb',
  'IdleShake',
  ONE_SHOT,
);
const TALKING_GESTURE_CLIP = mesh2MotionVariant(
  'mesh2motion-talking-gesture',
  'Idle_Talking',
  'talking-gesture.glb',
  'TalkingGesture',
  LOOPED,
);
const TALKING_NOD_CLIP = mesh2MotionVariant(
  'mesh2motion-talking-nod',
  'Head_Nod',
  'talking-nod.glb',
  'TalkingNod',
  LOOPED,
);
const WAVE_GREETING_CLIP = mesh2MotionVariant(
  'mesh2motion-wave-greeting',
  'Greeting',
  'wave-greeting.glb',
  'WaveGreeting',
  ONE_SHOT,
);
const SITTING_CHAT_CLIP = mesh2MotionVariant(
  'mesh2motion-sitting-chat',
  'Sitting_Talking',
  'sitting-chat.glb',
  'SittingChat',
  LOOPED,
);

const SLEEPING_CLIP: ModelAsset = {
  id: 'mixamo-sleeping',
  kind: 'model',
  title: 'Laying Sleeping',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the Mixamo Laying Sleeping clip (laying sleeping.fbx). Downloaded from Mixamo as FBX Binary, Without Skin, 30 fps, and converted to animation-only glTF 2.0 by scripts/prepare-needs-clips.mjs (assimp, then glTF Transform without geometry, texture, or keyframe compression). Only rotation channels are kept; no keyframe edits. Renamed Sleeping. No meshes, skins, textures, or cameras. Root translation and scale are removed at runtime; helper-node rotations are remapped to base bones. Shared by both Remy and Kate presets (TASK-055).',
  path: '/assets/models/animations/sleeping.glb',
  clips: ['Sleeping'],
  requiredClips: ['Sleeping'],
  clipRole: 'Sleeping',
};

const LIE_DOWN_CLIP: ModelAsset = {
  id: 'mixamo-lie-down',
  kind: 'model',
  title: 'Laying Down On An Exam Table/Bed',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the Mixamo Laying Down On An Exam Table/Bed clip (lying down.fbx). Downloaded from Mixamo as FBX Binary, Without Skin, 30 fps, and converted to animation-only glTF 2.0 by scripts/prepare-needs-clips.mjs (assimp, then glTF Transform without geometry, texture, or keyframe compression). Only rotation channels are kept; no keyframe edits. Renamed LieDown. No meshes, skins, textures, or cameras. Root translation and scale are removed at runtime; helper-node rotations are remapped to base bones. Shared by both Remy and Kate presets (TASK-055).',
  path: '/assets/models/animations/lie-down.glb',
  clips: ['LieDown'],
  requiredClips: ['LieDown'],
  clipRole: 'LieDown',
};

const WAKE_UP_CLIP: ModelAsset = {
  id: 'mixamo-wake-up',
  kind: 'model',
  title: 'Laying Down On An Exam Table/Bed (reversed)',
  author: 'Mixamo (Adobe)',
  sourceUrl: MIXAMO_SOURCE,
  license: MIXAMO_LICENSE,
  licenseUrl: MIXAMO_LICENSE_URL,
  modifications:
    'Converted from the Mixamo Laying Down On An Exam Table/Bed (reversed) clip (lying down.fbx). Downloaded from Mixamo as FBX Binary, Without Skin, 30 fps, and converted to animation-only glTF 2.0 by scripts/prepare-needs-clips.mjs (assimp, then glTF Transform without geometry, texture, or keyframe compression). Only rotation channels are kept; every channel is played backwards so the body sits up and slides off the bed. Renamed WakeUp. No meshes, skins, textures, or cameras. Root translation and scale are removed at runtime; helper-node rotations are remapped to base bones. Shared by both Remy and Kate presets (TASK-055).',
  path: '/assets/models/animations/wake-up.glb',
  clips: ['WakeUp'],
  requiredClips: ['WakeUp'],
  clipRole: 'WakeUp',
};

const BENCH: ModelAsset = {
  id: 'quaternius-bench',
  kind: 'model',
  title: 'Bench',
  author: 'Quaternius',
  sourceUrl: 'https://poly.pizza/m/jLxjFxFRpw',
  originalSourceUrl: 'https://quaternius.com',
  license: 'CC0 1.0',
  licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  modifications:
    'None by this project. The GLB is used as downloaded from Poly Pizza, which converted the original FBX to GLB.',
  path: '/assets/models/props/bench.glb',
};

const GRASS_2K: PBRTextureVariant = {
  albedo: '/assets/textures/grass/grass_ground_albedo_2048.webp',
  normal: '/assets/textures/grass/grass_ground_normal_1024.webp',
  roughness: '/assets/textures/grass/grass_ground_roughness_1024.webp',
};

const GRASS_1K: PBRTextureVariant = {
  albedo: '/assets/textures/grass/grass_ground_diff_1k.jpg',
  normal: '/assets/textures/grass/grass_ground_nor_gl_1k.jpg',
  roughness: '/assets/textures/grass/grass_ground_rough_1k.jpg',
};

const GRASS_512: PBRTextureVariant = {
  albedo: '/assets/textures/grass/grass_ground_albedo_512.webp',
  normal: '/assets/textures/grass/grass_ground_normal_512.webp',
  roughness: '/assets/textures/grass/grass_ground_roughness_512.webp',
};

const GRASS: TextureAsset = {
  id: 'polyhaven-grass-ground',
  kind: 'texture',
  title: 'Grass Ground',
  author: 'Charlotte Baglioni',
  sourceUrl: 'https://polyhaven.com/a/grass_ground',
  license: 'CC0 1.0',
  licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  modifications:
    'The 1K JPG variant is used as downloaded with no color or content edits. The 512 WebP variant was derived offline by Lanczos downsampling (albedo quality 88, normal quality 95, roughness quality 90, metadata stripped) for the Low tier. TASK-043 High/Ultra 2K variant: Lanczos resize of the 2K Poly Haven JPG maps to WebP (2048 albedo quality 85, 1024 OpenGL +Y normal quality 92, 1024 roughness quality 88, method 6) with no color or content edits.',
  retrievedAt: '2026-12-06',
  provider: 'Poly Haven',
  intakeMethod: 'scripted-download',
  downloadUrls: [
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/grass_ground/grass_ground_diff_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/grass_ground/grass_ground_nor_gl_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/grass_ground/grass_ground_rough_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/grass_ground/grass_ground_diff_2k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/grass_ground/grass_ground_nor_gl_2k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/grass_ground/grass_ground_rough_2k.jpg',
  ],
  variants: { '2k': GRASS_2K, '1k': GRASS_1K, '512': GRASS_512 },
  repeat: [32, 32],
  wrap: 'repeat',
};

const CC0_LICENSE = 'CC0 1.0';
const CC0_URL = 'https://creativecommons.org/publicdomain/zero/1.0/';

const ROAD: TextureAsset = {
  id: 'polyhaven-asphalt-floor',
  kind: 'texture',
  title: 'Asphalt Floor',
  author: 'eye-candy.xyz',
  sourceUrl: 'https://polyhaven.com/a/asphalt_floor',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Lanczos resize to WebP: 1024 albedo (quality 88), 512 OpenGL +Y normal (quality 95), 512 roughness (quality 90), method 6. No color grading, crop, or content edit; metadata stripped. Runtime tint #b9d2eb and normalScale 0.35 are material settings. TASK-043 High/Ultra 2K variant: Lanczos resize of the 2K Poly Haven JPG maps to WebP (2048 albedo quality 85, 1024 OpenGL +Y normal quality 92, 1024 roughness quality 88, method 6). Albedo is not color-graded.',
  retrievedAt: '2026-12-08',
  provider: 'Poly Haven',
  intakeMethod: 'scripted-download',
  downloadUrls: [
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_floor/asphalt_floor_diff_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_floor/asphalt_floor_nor_gl_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_floor/asphalt_floor_rough_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/asphalt_floor/asphalt_floor_diff_2k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/asphalt_floor/asphalt_floor_nor_gl_2k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/asphalt_floor/asphalt_floor_rough_2k.jpg',
  ],
  variants: {
    '2k': {
      albedo: '/assets/textures/road/asphalt_floor_albedo_2048.webp',
      normal: '/assets/textures/road/asphalt_floor_normal_1024.webp',
      roughness: '/assets/textures/road/asphalt_floor_roughness_1024.webp',
    },
    '1k': {
      albedo: '/assets/textures/road/asphalt_floor_albedo_1024.webp',
      normal: '/assets/textures/road/asphalt_floor_normal_512.webp',
      roughness: '/assets/textures/road/asphalt_floor_roughness_512.webp',
    },
    '512': {
      albedo: '/assets/textures/road/asphalt_floor_albedo_512.webp',
      normal: '/assets/textures/road/asphalt_floor_normal_512.webp',
      roughness: '/assets/textures/road/asphalt_floor_roughness_512.webp',
    },
  },
  repeat: [1, 1],
  wrap: 'repeat',
};

const PAVEMENT: TextureAsset = {
  id: 'polyhaven-pavement-01',
  kind: 'texture',
  title: 'Pavement 01',
  author: 'Rob Tuytel',
  sourceUrl: 'https://polyhaven.com/a/pavement_01',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Lanczos resize to WebP (1024 albedo, 512 OpenGL +Y normal, 512 roughness). Albedo normalized from the 5th-95th Rec.709 luma percentile to the 0.65-1.0 range with equal R/G/B; data maps stay linear; metadata stripped. Runtime tint #d8c5aa and normalScale 0.55 are material settings. TASK-043 High/Ultra 2K variant: Lanczos resize of the 2K Poly Haven JPG maps to WebP (2048 albedo quality 85, 1024 OpenGL +Y normal quality 92, 1024 roughness quality 88, method 6). Albedo uses the same 0.65-1.0 luma normalization as the 1K set.',
  retrievedAt: '2026-12-08',
  provider: 'Poly Haven',
  intakeMethod: 'scripted-download',
  downloadUrls: [
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/pavement_01/pavement_01_diff_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/pavement_01/pavement_01_nor_gl_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/pavement_01/pavement_01_rough_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/pavement_01/pavement_01_diff_2k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/pavement_01/pavement_01_nor_gl_2k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/pavement_01/pavement_01_rough_2k.jpg',
  ],
  variants: {
    '2k': {
      albedo: '/assets/textures/pavement/pavement_01_albedo_2048.webp',
      normal: '/assets/textures/pavement/pavement_01_normal_1024.webp',
      roughness: '/assets/textures/pavement/pavement_01_roughness_1024.webp',
    },
    '1k': {
      albedo: '/assets/textures/pavement/pavement_01_albedo_1024.webp',
      normal: '/assets/textures/pavement/pavement_01_normal_512.webp',
      roughness: '/assets/textures/pavement/pavement_01_roughness_512.webp',
    },
    '512': {
      albedo: '/assets/textures/pavement/pavement_01_albedo_512.webp',
      normal: '/assets/textures/pavement/pavement_01_normal_512.webp',
      roughness: '/assets/textures/pavement/pavement_01_roughness_512.webp',
    },
  },
  repeat: [1, 1],
  wrap: 'repeat',
};

const MALL_MARBLE: TextureAsset = {
  id: 'polyhaven-marble-01',
  kind: 'texture',
  title: 'Marble 01',
  author: 'Rob Tuytel',
  sourceUrl: 'https://polyhaven.com/a/marble_01',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Lanczos resize of the 2K Poly Haven JPG maps to WebP (albedo 2048/1024/512 quality 85, OpenGL +Y normal 1024/512 quality 92, roughness 1024/512 quality 88, method 6; the 1K and 512 tiers share the 512 data maps). Albedo keeps the photographed colour (no tone remap); data maps stay linear; metadata stripped. Mapped in metres on the TASK-044 shopping-center concourse floor (3 m per texture tile).',
  retrievedAt: '2026-12-14',
  provider: 'Poly Haven',
  intakeMethod: 'scripted-download',
  downloadUrls: [
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/marble_01/marble_01_diff_2k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/marble_01/marble_01_nor_gl_2k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/marble_01/marble_01_rough_2k.jpg',
  ],
  variants: {
    '2k': {
      albedo: '/assets/textures/mall/marble_01_albedo_2048.webp',
      normal: '/assets/textures/mall/marble_01_normal_1024.webp',
      roughness: '/assets/textures/mall/marble_01_roughness_1024.webp',
    },
    '1k': {
      albedo: '/assets/textures/mall/marble_01_albedo_1024.webp',
      normal: '/assets/textures/mall/marble_01_normal_512.webp',
      roughness: '/assets/textures/mall/marble_01_roughness_512.webp',
    },
    '512': {
      albedo: '/assets/textures/mall/marble_01_albedo_512.webp',
      normal: '/assets/textures/mall/marble_01_normal_512.webp',
      roughness: '/assets/textures/mall/marble_01_roughness_512.webp',
    },
  },
  repeat: [1, 1],
  wrap: 'repeat',
};

const MALL_OAK: TextureAsset = {
  id: 'polyhaven-oak-wood-planks',
  kind: 'texture',
  title: 'Oak Wood Planks',
  author: 'Dimitrios Savva',
  sourceUrl: 'https://polyhaven.com/a/oak_wood_planks',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Lanczos resize of the 2K Poly Haven JPG maps to WebP (albedo 2048/1024/512 quality 85, OpenGL +Y normal 1024/512 quality 92, roughness 1024/512 quality 88, method 6; the 1K and 512 tiers share the 512 data maps). Albedo keeps the photographed colour (no tone remap); data maps stay linear; metadata stripped. Mapped in metres on the TASK-044 shopping-center café and shop plank floors.',
  retrievedAt: '2026-12-14',
  provider: 'Poly Haven',
  intakeMethod: 'scripted-download',
  downloadUrls: [
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/oak_wood_planks/oak_wood_planks_diff_2k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/oak_wood_planks/oak_wood_planks_nor_gl_2k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/oak_wood_planks/oak_wood_planks_rough_2k.jpg',
  ],
  variants: {
    '2k': {
      albedo: '/assets/textures/mall/oak_wood_planks_albedo_2048.webp',
      normal: '/assets/textures/mall/oak_wood_planks_normal_1024.webp',
      roughness: '/assets/textures/mall/oak_wood_planks_roughness_1024.webp',
    },
    '1k': {
      albedo: '/assets/textures/mall/oak_wood_planks_albedo_1024.webp',
      normal: '/assets/textures/mall/oak_wood_planks_normal_512.webp',
      roughness: '/assets/textures/mall/oak_wood_planks_roughness_512.webp',
    },
    '512': {
      albedo: '/assets/textures/mall/oak_wood_planks_albedo_512.webp',
      normal: '/assets/textures/mall/oak_wood_planks_normal_512.webp',
      roughness: '/assets/textures/mall/oak_wood_planks_roughness_512.webp',
    },
  },
  repeat: [1, 1],
  wrap: 'repeat',
};

const FACADE: TextureAsset = {
  id: 'polyhaven-beige-wall-001',
  kind: 'texture',
  title: 'Beige Wall 001',
  author: 'Dimitrios Savva (photography) and Rico Cilliers (processing)',
  sourceUrl: 'https://polyhaven.com/a/beige_wall_001',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Lanczos resize to WebP (1024 albedo, 512 OpenGL +Y normal, 512 roughness). Albedo normalized from the 5th-95th Rec.709 luma percentile to the 0.78-1.0 range with equal R/G/B; data maps stay linear; metadata stripped. Each building keeps its runtime wall tint and normalScale 0.45. TASK-043 High/Ultra 2K variant: Lanczos resize of the 2K Poly Haven JPG maps to WebP (2048 albedo quality 85, 1024 OpenGL +Y normal quality 92, 1024 roughness quality 88, method 6). Albedo uses the same 0.78-1.0 luma normalization as the 1K set.',
  retrievedAt: '2026-12-08',
  provider: 'Poly Haven',
  intakeMethod: 'scripted-download',
  downloadUrls: [
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/beige_wall_001/beige_wall_001_diff_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/beige_wall_001/beige_wall_001_nor_gl_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/beige_wall_001/beige_wall_001_rough_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/beige_wall_001/beige_wall_001_diff_2k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/beige_wall_001/beige_wall_001_nor_gl_2k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/beige_wall_001/beige_wall_001_rough_2k.jpg',
  ],
  variants: {
    '2k': {
      albedo: '/assets/textures/facade/beige_wall_001_albedo_2048.webp',
      normal: '/assets/textures/facade/beige_wall_001_normal_1024.webp',
      roughness: '/assets/textures/facade/beige_wall_001_roughness_1024.webp',
    },
    '1k': {
      albedo: '/assets/textures/facade/beige_wall_001_albedo_1024.webp',
      normal: '/assets/textures/facade/beige_wall_001_normal_512.webp',
      roughness: '/assets/textures/facade/beige_wall_001_roughness_512.webp',
    },
    '512': {
      albedo: '/assets/textures/facade/beige_wall_001_albedo_512.webp',
      normal: '/assets/textures/facade/beige_wall_001_normal_512.webp',
      roughness: '/assets/textures/facade/beige_wall_001_roughness_512.webp',
    },
  },
  repeat: [2, 2],
  wrap: 'repeat',
};

const HOME_BRICK: TextureAsset = {
  id: 'polyhaven-red-brick',
  kind: 'texture',
  title: 'Red Brick',
  author: 'Rob Tuytel',
  sourceUrl: 'https://polyhaven.com/a/red_brick',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Lanczos resize of the 2K Poly Haven JPG maps to WebP (albedo 2048/1024/512 quality 85, OpenGL +Y normal 1024/512 quality 92, roughness 1024/512 quality 88, method 6; the 1K and 512 tiers share the 512 data maps). Albedo keeps the photographed colour (no tone remap); data maps stay linear; metadata stripped. Mapped in metres (1.4 m per tile) on the exposed brick walls and the vaulted ceilings of the TASK-077 home editor; the painted and grey bricks are recoloured in the browser.',
  retrievedAt: '2026-12-24',
  provider: 'Poly Haven',
  intakeMethod: 'scripted-download',
  downloadUrls: [
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/red_brick/red_brick_diff_2k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/red_brick/red_brick_nor_gl_2k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/red_brick/red_brick_rough_2k.jpg',
  ],
  variants: {
    '2k': {
      albedo: '/assets/textures/home/red_brick_albedo_2048.webp',
      normal: '/assets/textures/home/red_brick_normal_1024.webp',
      roughness: '/assets/textures/home/red_brick_roughness_1024.webp',
    },
    '1k': {
      albedo: '/assets/textures/home/red_brick_albedo_1024.webp',
      normal: '/assets/textures/home/red_brick_normal_512.webp',
      roughness: '/assets/textures/home/red_brick_roughness_512.webp',
    },
    '512': {
      albedo: '/assets/textures/home/red_brick_albedo_512.webp',
      normal: '/assets/textures/home/red_brick_normal_512.webp',
      roughness: '/assets/textures/home/red_brick_roughness_512.webp',
    },
  },
  repeat: [1, 1],
  wrap: 'repeat',
};

const HOME_WALNUT: TextureAsset = {
  id: 'polyhaven-wood-floor',
  kind: 'texture',
  title: 'Wood Floor',
  author: 'Dimitrios Savva',
  sourceUrl: 'https://polyhaven.com/a/wood_floor',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Lanczos resize of the 2K Poly Haven JPG maps to WebP (albedo 2048/1024/512 quality 85, OpenGL +Y normal 1024/512 quality 92, roughness 1024/512 quality 88, method 6; the 1K and 512 tiers share the 512 data maps). Albedo keeps the photographed colour (no tone remap); data maps stay linear; metadata stripped. Mapped in metres (1.7 m per tile) on the walnut floors, walls and beams of the TASK-077 home editor.',
  retrievedAt: '2026-12-24',
  provider: 'Poly Haven',
  intakeMethod: 'scripted-download',
  downloadUrls: [
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/wood_floor/wood_floor_diff_2k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/wood_floor/wood_floor_nor_gl_2k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/wood_floor/wood_floor_rough_2k.jpg',
  ],
  variants: {
    '2k': {
      albedo: '/assets/textures/home/wood_floor_albedo_2048.webp',
      normal: '/assets/textures/home/wood_floor_normal_1024.webp',
      roughness: '/assets/textures/home/wood_floor_roughness_1024.webp',
    },
    '1k': {
      albedo: '/assets/textures/home/wood_floor_albedo_1024.webp',
      normal: '/assets/textures/home/wood_floor_normal_512.webp',
      roughness: '/assets/textures/home/wood_floor_roughness_512.webp',
    },
    '512': {
      albedo: '/assets/textures/home/wood_floor_albedo_512.webp',
      normal: '/assets/textures/home/wood_floor_normal_512.webp',
      roughness: '/assets/textures/home/wood_floor_roughness_512.webp',
    },
  },
  repeat: [1, 1],
  wrap: 'repeat',
};

const HOME_HERRINGBONE: TextureAsset = {
  id: 'polyhaven-herringbone-parquet',
  kind: 'texture',
  title: 'Herringbone Parquet',
  author: 'Dimitrios Savva',
  sourceUrl: 'https://polyhaven.com/a/herringbone_parquet',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Lanczos resize of the 2K Poly Haven JPG maps to WebP (albedo 2048/1024/512 quality 85, OpenGL +Y normal 1024/512 quality 92, roughness 1024/512 quality 88, method 6; the 1K and 512 tiers share the 512 data maps). Albedo keeps the photographed colour (no tone remap); data maps stay linear; metadata stripped. Mapped in metres (3.4 m per tile) on the herringbone parquet of the TASK-077 home editor.',
  retrievedAt: '2026-12-24',
  provider: 'Poly Haven',
  intakeMethod: 'scripted-download',
  downloadUrls: [
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/herringbone_parquet/herringbone_parquet_diff_2k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/herringbone_parquet/herringbone_parquet_nor_gl_2k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/herringbone_parquet/herringbone_parquet_rough_2k.jpg',
  ],
  variants: {
    '2k': {
      albedo: '/assets/textures/home/herringbone_parquet_albedo_2048.webp',
      normal: '/assets/textures/home/herringbone_parquet_normal_1024.webp',
      roughness: '/assets/textures/home/herringbone_parquet_roughness_1024.webp',
    },
    '1k': {
      albedo: '/assets/textures/home/herringbone_parquet_albedo_1024.webp',
      normal: '/assets/textures/home/herringbone_parquet_normal_512.webp',
      roughness: '/assets/textures/home/herringbone_parquet_roughness_512.webp',
    },
    '512': {
      albedo: '/assets/textures/home/herringbone_parquet_albedo_512.webp',
      normal: '/assets/textures/home/herringbone_parquet_normal_512.webp',
      roughness: '/assets/textures/home/herringbone_parquet_roughness_512.webp',
    },
  },
  repeat: [1, 1],
  wrap: 'repeat',
};

const BUILDING_STUCCO: TextureAsset = {
  id: 'polyhaven-white-stucco-02',
  kind: 'texture',
  title: 'White Stucco 02',
  author: 'Dimitrios Savva',
  sourceUrl: 'https://polyhaven.com/a/white_stucco_02',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Lanczos resize to WebP (1024 albedo, 512 OpenGL +Y normal, 512 roughness; quality 88/95/90, method 6). Albedo converted to Rec.709 luma, mean-shifted to 0.86 and contrast-scaled 1.3 about the mean, written with equal R/G/B so each building keeps its runtime tint; data maps stay linear; metadata stripped. Mapped by world-space box projection (2.2 m per tile) with normalScale 0.7. TASK-043 High/Ultra 2K variant: Lanczos resize of the 2K Poly Haven JPG maps to WebP (2048 albedo quality 85, 1024 OpenGL +Y normal quality 92, 1024 roughness quality 88, method 6). Albedo uses the same 0.86 mean shift and 1.3 contrast as the 1K set; roughness is single-channel luma.',
  retrievedAt: '2026-12-13',
  provider: 'Poly Haven',
  intakeMethod: 'scripted-download',
  downloadUrls: [
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/white_stucco_02/white_stucco_02_diff_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/white_stucco_02/white_stucco_02_nor_gl_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/white_stucco_02/white_stucco_02_rough_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/white_stucco_02/white_stucco_02_diff_2k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/white_stucco_02/white_stucco_02_nor_gl_2k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/white_stucco_02/white_stucco_02_rough_2k.jpg',
  ],
  variants: {
    '2k': {
      albedo: '/assets/textures/building/stucco_albedo_2048.webp',
      normal: '/assets/textures/building/stucco_normal_1024.webp',
      roughness: '/assets/textures/building/stucco_roughness_1024.webp',
    },
    '1k': {
      albedo: '/assets/textures/building/stucco_albedo_1024.webp',
      normal: '/assets/textures/building/stucco_normal_512.webp',
      roughness: '/assets/textures/building/stucco_roughness_512.webp',
    },
    '512': {
      albedo: '/assets/textures/building/stucco_albedo_512.webp',
      normal: '/assets/textures/building/stucco_normal_512.webp',
      roughness: '/assets/textures/building/stucco_roughness_512.webp',
    },
  },
  repeat: [1, 1],
  wrap: 'repeat',
};

const BUILDING_RENDER: TextureAsset = {
  id: 'polyhaven-plastered-wall-02',
  kind: 'texture',
  title: 'Plastered Wall 02',
  author: 'Charlotte Baglioni',
  sourceUrl: 'https://polyhaven.com/a/plastered_wall_02',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Lanczos resize to WebP (1024 albedo, 512 OpenGL +Y normal, 512 roughness; quality 88/95/90, method 6). Albedo converted to Rec.709 luma and mean-shifted to 0.88 with equal R/G/B so each building keeps its runtime tint; roughness converted to single-channel luma; data maps stay linear; metadata stripped. Mapped by world-space box projection (2.2 m per tile) with normalScale 0.8.',
  retrievedAt: '2026-12-13',
  provider: 'Poly Haven',
  intakeMethod: 'scripted-download',
  downloadUrls: [
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/plastered_wall_02/plastered_wall_02_diff_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/plastered_wall_02/plastered_wall_02_nor_gl_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/plastered_wall_02/plastered_wall_02_rough_1k.jpg',
  ],
  variants: {
    '1k': {
      albedo: '/assets/textures/building/render_albedo_1024.webp',
      normal: '/assets/textures/building/render_normal_512.webp',
      roughness: '/assets/textures/building/render_roughness_512.webp',
    },
    '512': {
      albedo: '/assets/textures/building/render_albedo_512.webp',
      normal: '/assets/textures/building/render_normal_512.webp',
      roughness: '/assets/textures/building/render_roughness_512.webp',
    },
  },
  repeat: [1, 1],
  wrap: 'repeat',
};

const BARK: TextureAsset = {
  id: 'polyhaven-bark-brown-02',
  kind: 'texture',
  title: 'Bark Brown 02',
  author: 'Rob Tuytel',
  sourceUrl: 'https://polyhaven.com/a/bark_brown_02',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Lanczos resize to 512 WebP: albedo quality 88, OpenGL +Y normal quality 95, roughness quality 90. Albedo normalized from the 5th-95th Rec.709 luma percentile to the 0.45-0.85 range with equal R/G/B; metadata stripped. Runtime tint #a67c5b, normalScale 0.90, repeat [2,3]. TASK-043 High/Ultra 2K variant: Lanczos resize of the 2K Poly Haven JPG maps to WebP (2048 albedo quality 85, 1024 OpenGL +Y normal quality 92, 1024 roughness quality 88, method 6). Albedo uses the same 0.45-0.85 luma normalization as the 512 set.',
  retrievedAt: '2026-12-08',
  provider: 'Poly Haven',
  intakeMethod: 'scripted-download',
  downloadUrls: [
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/bark_brown_02/bark_brown_02_diff_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/bark_brown_02/bark_brown_02_nor_gl_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/bark_brown_02/bark_brown_02_rough_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/bark_brown_02/bark_brown_02_diff_2k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/bark_brown_02/bark_brown_02_nor_gl_2k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/bark_brown_02/bark_brown_02_rough_2k.jpg',
  ],
  variants: {
    '2k': {
      albedo: '/assets/textures/bark/bark_brown_02_albedo_2048.webp',
      normal: '/assets/textures/bark/bark_brown_02_normal_1024.webp',
      roughness: '/assets/textures/bark/bark_brown_02_roughness_1024.webp',
    },
    '512': {
      albedo: '/assets/textures/bark/bark_brown_02_albedo_512.webp',
      normal: '/assets/textures/bark/bark_brown_02_normal_512.webp',
      roughness: '/assets/textures/bark/bark_brown_02_roughness_512.webp',
    },
  },
  repeat: [2, 3],
  wrap: 'repeat',
};

const CAR_PAINT: TextureAsset = {
  id: 'polyhaven-blue-metal-plate',
  kind: 'texture',
  title: 'Blue Metal Plate',
  author: 'Rob Tuytel',
  sourceUrl: 'https://polyhaven.com/a/blue_metal_plate',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'All three maps cropped to (left=320, top=256, right=704, bottom=640) to exclude vertical panel seams, then resized to 512 WebP: albedo quality 88, OpenGL +Y normal quality 95, roughness quality 90. Albedo normalized to the 0.75-1.0 Rec.709 luma range with equal R/G/B; roughness remapped per channel to 0.24 + 0.16 x source; metadata stripped. Runtime clamped UVs, normalScale 0.18, metalness 0.45, and per-instance paint tints.',
  retrievedAt: '2026-12-08',
  provider: 'Poly Haven',
  intakeMethod: 'scripted-download',
  downloadUrls: [
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/blue_metal_plate/blue_metal_plate_diff_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/blue_metal_plate/blue_metal_plate_nor_gl_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/blue_metal_plate/blue_metal_plate_rough_1k.jpg',
  ],
  variants: {
    '512': {
      albedo: '/assets/textures/car/car_paint_albedo_512.webp',
      normal: '/assets/textures/car/car_paint_normal_512.webp',
      roughness: '/assets/textures/car/car_paint_roughness_512.webp',
    },
  },
  repeat: [1, 1],
  wrap: 'clamp',
};

const FOLIAGE: TextureAsset = {
  id: 'ambientcg-leaf-set-001',
  kind: 'texture',
  title: 'Leaf Set 001',
  author: 'ambientCG',
  sourceUrl: 'https://ambientcg.com/a/LeafSet001',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'The four named 1K JPG maps from the official ZIP were resized with Lanczos filtering to 512 WebP: albedo quality 88, OpenGL +Y normal quality 95, roughness quality 90. Albedo normalized from the opacity>128 Rec.709 luma 5th-95th percentile to the 0.55-1.0 range with equal R/G/B; source opacity became the WebP alpha channel; nearest opaque RGB dilated four pixels into transparent regions; metadata stripped. Runtime per-instance tint from the existing green/pink palettes and clamped UVs.',
  retrievedAt: '2026-12-08',
  provider: 'ambientCG',
  intakeMethod: 'scripted-download',
  downloadUrls: ['https://ambientcg.com/get?file=LeafSet001_1K-JPG.zip'],
  variants: {
    '512': {
      albedo: '/assets/textures/foliage/leaf_cluster_albedo_alpha_512.webp',
      normal: '/assets/textures/foliage/leaf_cluster_normal_512.webp',
      roughness: '/assets/textures/foliage/leaf_cluster_roughness_512.webp',
    },
  },
  repeat: [1, 1],
  wrap: 'clamp',
};

const MANUAL_DOWNLOADER_NOTE =
  'Manual interactive browser download from the asset page; no login, Patreon, API, or direct-link redistribution.';

const ROOF: TextureAsset = {
  id: 'sharetextures-roof-10',
  kind: 'texture',
  title: 'Roof 10',
  author: 'M.Tolga Arslan (processing), Ozgen Karagol Arslan (photography)',
  sourceUrl: 'https://www.sharetextures.com/textures/roof/roof-10',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Lanczos resize to WebP: 1024 and 512 albedo (quality 88), 512 OpenGL +Y normal (quality 95), 512 roughness (quality 90), method 6. Albedo converted to Rec.709 luma, normalized from the 5th-95th percentile to the 0.55-0.95 range with equal R/G/B. The received normal map uses the DirectX -Y convention (recorded), so its green channel was inverted once; data maps stay linear and metadata is stripped.',
  retrievedAt: '2026-12-08',
  provider: 'ShareTextures',
  intakeMethod: 'manual-browser',
  downloaderNote: MANUAL_DOWNLOADER_NOTE,
  receivedFiles: [
    {
      basename: 'roof_10-uNh-1K.zip',
      bytes: 14_606_846,
      sha256: '434ba2ac1030ffc549afedab05785274cbe1a864eb8a2f1dbc3812034d9e39a3',
    },
  ],
  variants: {
    '1k': {
      albedo: '/assets/textures/roof/clay_roof_albedo_1024.webp',
      normal: '/assets/textures/roof/clay_roof_normal_512.webp',
      roughness: '/assets/textures/roof/clay_roof_roughness_512.webp',
    },
    '512': {
      albedo: '/assets/textures/roof/clay_roof_albedo_512.webp',
      normal: '/assets/textures/roof/clay_roof_normal_512.webp',
      roughness: '/assets/textures/roof/clay_roof_roughness_512.webp',
    },
  },
  repeat: [2, 2],
  wrap: 'repeat',
};

const WOOD: TextureAsset = {
  id: 'sharetextures-anigre-1',
  kind: 'texture',
  title: 'Anigre 1',
  author: 'M.Tolga Arslan (processing), Ozgen Karagol Arslan (photography)',
  sourceUrl: 'https://www.sharetextures.com/textures/wood/anigre-1',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Lanczos resize to WebP: 1024 and 512 albedo (quality 88), 512 OpenGL +Y normal (quality 95), 512 roughness (quality 90), method 6. Albedo converted to Rec.709 luma, normalized from the 5th-95th percentile to the 0.45-0.90 range with equal R/G/B. The received normal map uses the DirectX -Y convention (recorded), so its green channel was inverted once; data maps stay linear and metadata is stripped.',
  retrievedAt: '2026-12-08',
  provider: 'ShareTextures',
  intakeMethod: 'manual-browser',
  downloaderNote: MANUAL_DOWNLOADER_NOTE,
  receivedFiles: [
    {
      basename: 'anigre_1-1K.zip',
      bytes: 11_119_823,
      sha256: 'ac6023fc6267ca15c24088d8e0f797752e47bfe51600164b8bced9c0f6638e85',
    },
  ],
  variants: {
    '1k': {
      albedo: '/assets/textures/wood/fine_wood_albedo_1024.webp',
      normal: '/assets/textures/wood/fine_wood_normal_512.webp',
      roughness: '/assets/textures/wood/fine_wood_roughness_512.webp',
    },
    '512': {
      albedo: '/assets/textures/wood/fine_wood_albedo_512.webp',
      normal: '/assets/textures/wood/fine_wood_normal_512.webp',
      roughness: '/assets/textures/wood/fine_wood_roughness_512.webp',
    },
  },
  repeat: [1, 1],
  wrap: 'repeat',
};

const MASONRY: TextureAsset = {
  id: 'sharetextures-plaster-51',
  kind: 'texture',
  title: 'Plaster 51',
  author: 'M.Tolga Arslan (processing)',
  sourceUrl: 'https://www.sharetextures.com/textures/plaster/plaster-51',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Lanczos resize to 512 WebP: albedo quality 88, OpenGL +Y normal quality 95, roughness quality 90, method 6. Albedo converted to Rec.709 luma, normalized from the 5th-95th percentile to the 0.65-1.0 range with equal R/G/B; the matte source albedo is flat, so its zero-width percentile interval maps to the range midpoint. The received normal map uses the DirectX -Y convention (recorded), so its green channel was inverted once; data maps stay linear and metadata is stripped.',
  retrievedAt: '2026-12-08',
  provider: 'ShareTextures',
  intakeMethod: 'manual-browser',
  downloaderNote: MANUAL_DOWNLOADER_NOTE,
  receivedFiles: [
    {
      basename: 'plaster_51-1K.zip',
      bytes: 5_226_044,
      sha256: 'a2092d0e9b95bb3b502804e8e27f5231da89f4a50e1fe72937e9f1b431cb49be',
    },
  ],
  variants: {
    '512': {
      albedo: '/assets/textures/masonry/mineral_plaster_albedo_512.webp',
      normal: '/assets/textures/masonry/mineral_plaster_normal_512.webp',
      roughness: '/assets/textures/masonry/mineral_plaster_roughness_512.webp',
    },
  },
  repeat: [2, 2],
  wrap: 'repeat',
};

const METAL: TextureAsset = {
  id: 'sharetextures-iron-1',
  kind: 'texture',
  title: 'Iron 1',
  author: 'M.Tolga Arslan (processing)',
  sourceUrl: 'https://www.sharetextures.com/textures/metal/iron-1',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Lanczos resize to 512 WebP: albedo quality 88, OpenGL +Y normal quality 95, roughness quality 90, method 6. Albedo converted to Rec.709 luma, normalized from the 5th-95th percentile to the 0.55-0.95 range with equal R/G/B. The received normal map uses the DirectX -Y convention (recorded), so its green channel was inverted once; data maps stay linear and metadata is stripped.',
  retrievedAt: '2026-12-08',
  provider: 'ShareTextures',
  intakeMethod: 'manual-browser',
  downloaderNote: MANUAL_DOWNLOADER_NOTE,
  receivedFiles: [
    {
      basename: 'iron_1-1K.zip',
      bytes: 8_626_846,
      sha256: 'fbbf77d44a388109ec56a59a282935b405fe12ed791ee9dd1d1f641e255a8925',
    },
  ],
  variants: {
    '512': {
      albedo: '/assets/textures/metal/brushed_metal_albedo_512.webp',
      normal: '/assets/textures/metal/brushed_metal_normal_512.webp',
      roughness: '/assets/textures/metal/brushed_metal_roughness_512.webp',
    },
  },
  repeat: [1, 1],
  wrap: 'repeat',
};

const FABRIC_COTTON_JERSEY: TextureAsset = {
  id: 'polyhaven-cotton-jersey',
  kind: 'texture',
  title: 'Cotton Jersey',
  author: 'colormass (photography), Rico Cilliers (processing)',
  sourceUrl: 'https://polyhaven.com/a/cotton_jersey',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'TASK-059 garment fabric: Lanczos resize to 512 WebP: albedo quality 86, OpenGL +Y normal quality 92, roughness quality 88, method 6. Albedo converted to Rec.709 luma and normalized from the 5th-95th percentile to the 0.62-1.0 range with equal R/G/B so the runtime tints it with the catalog colour; data maps stay linear; metadata stripped. Recipe: scripts/prepare-character-fabrics.py.',
  retrievedAt: '2026-12-17',
  provider: 'Poly Haven',
  intakeMethod: 'scripted-download',
  downloadUrls: [
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/cotton_jersey/cotton_jersey_diff_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/cotton_jersey/cotton_jersey_nor_gl_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/cotton_jersey/cotton_jersey_rough_1k.jpg',
  ],
  variants: {
    '512': {
      albedo: '/assets/textures/garment/cotton_jersey_albedo_512.webp',
      normal: '/assets/textures/garment/cotton_jersey_normal_512.webp',
      roughness: '/assets/textures/garment/cotton_jersey_roughness_512.webp',
    },
  },
  repeat: [1, 1],
  wrap: 'repeat',
};

const FABRIC_FLEECE: TextureAsset = {
  id: 'polyhaven-jogging-melange',
  kind: 'texture',
  title: 'Jogging Melange',
  author: 'colormass (photography), Rico Cilliers (processing)',
  sourceUrl: 'https://polyhaven.com/a/jogging_melange',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'TASK-059 garment fabric: Lanczos resize to 512 WebP: albedo quality 86, OpenGL +Y normal quality 92, roughness quality 88, method 6. Albedo converted to Rec.709 luma and normalized from the 5th-95th percentile to the 0.62-1.0 range with equal R/G/B so the runtime tints it with the catalog colour; data maps stay linear; metadata stripped. Recipe: scripts/prepare-character-fabrics.py.',
  retrievedAt: '2026-12-17',
  provider: 'Poly Haven',
  intakeMethod: 'scripted-download',
  downloadUrls: [
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/jogging_melange/jogging_melange_diff_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/jogging_melange/jogging_melange_nor_gl_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/jogging_melange/jogging_melange_rough_1k.jpg',
  ],
  variants: {
    '512': {
      albedo: '/assets/textures/garment/fleece_albedo_512.webp',
      normal: '/assets/textures/garment/fleece_normal_512.webp',
      roughness: '/assets/textures/garment/fleece_roughness_512.webp',
    },
  },
  repeat: [1, 1],
  wrap: 'repeat',
};

const FABRIC_WOOL_KNIT: TextureAsset = {
  id: 'polyhaven-wool-boucle',
  kind: 'texture',
  title: 'Wool Boucle',
  author: 'colormass (photography), Rico Cilliers (processing)',
  sourceUrl: 'https://polyhaven.com/a/wool_boucle',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'TASK-059 garment fabric: Lanczos resize to 512 WebP: albedo quality 86, OpenGL +Y normal quality 92, roughness quality 88, method 6. Albedo converted to Rec.709 luma and normalized from the 5th-95th percentile to the 0.62-1.0 range with equal R/G/B so the runtime tints it with the catalog colour; data maps stay linear; metadata stripped. Recipe: scripts/prepare-character-fabrics.py.',
  retrievedAt: '2026-12-17',
  provider: 'Poly Haven',
  intakeMethod: 'scripted-download',
  downloadUrls: [
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/wool_boucle/wool_boucle_diff_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/wool_boucle/wool_boucle_nor_gl_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/wool_boucle/wool_boucle_rough_1k.jpg',
  ],
  variants: {
    '512': {
      albedo: '/assets/textures/garment/wool_knit_albedo_512.webp',
      normal: '/assets/textures/garment/wool_knit_normal_512.webp',
      roughness: '/assets/textures/garment/wool_knit_roughness_512.webp',
    },
  },
  repeat: [1, 1],
  wrap: 'repeat',
};

const FABRIC_DENIM: TextureAsset = {
  id: 'polyhaven-denim-fabric-03',
  kind: 'texture',
  title: 'Denim Fabric 03',
  author: 'colormass (photography), Rico Cilliers (processing)',
  sourceUrl: 'https://polyhaven.com/a/denim_fabric_03',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'TASK-059 garment fabric: Lanczos resize to 512 WebP: albedo quality 86, OpenGL +Y normal quality 92, roughness quality 88, method 6. Albedo converted to Rec.709 luma and normalized from the 5th-95th percentile to the 0.62-1.0 range with equal R/G/B so the runtime tints it with the catalog colour; data maps stay linear; metadata stripped. Recipe: scripts/prepare-character-fabrics.py.',
  retrievedAt: '2026-12-17',
  provider: 'Poly Haven',
  intakeMethod: 'scripted-download',
  downloadUrls: [
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/denim_fabric_03/denim_fabric_03_diff_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/denim_fabric_03/denim_fabric_03_nor_gl_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/denim_fabric_03/denim_fabric_03_rough_1k.jpg',
  ],
  variants: {
    '512': {
      albedo: '/assets/textures/garment/denim_albedo_512.webp',
      normal: '/assets/textures/garment/denim_normal_512.webp',
      roughness: '/assets/textures/garment/denim_roughness_512.webp',
    },
  },
  repeat: [1, 1],
  wrap: 'repeat',
};

const FABRIC_WOOL_SUITING: TextureAsset = {
  id: 'polyhaven-poly-wool-herringbone',
  kind: 'texture',
  title: 'Poly Wool Herringbone',
  author: 'colormass (photography), Rico Cilliers (processing)',
  sourceUrl: 'https://polyhaven.com/a/poly_wool_herringbone',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'TASK-059 garment fabric: Lanczos resize to 512 WebP: albedo quality 86, OpenGL +Y normal quality 92, roughness quality 88, method 6. Albedo converted to Rec.709 luma and normalized from the 5th-95th percentile to the 0.62-1.0 range with equal R/G/B so the runtime tints it with the catalog colour; data maps stay linear; metadata stripped. Recipe: scripts/prepare-character-fabrics.py.',
  retrievedAt: '2026-12-17',
  provider: 'Poly Haven',
  intakeMethod: 'scripted-download',
  downloadUrls: [
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/poly_wool_herringbone/poly_wool_herringbone_diff_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/poly_wool_herringbone/poly_wool_herringbone_nor_gl_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/poly_wool_herringbone/poly_wool_herringbone_rough_1k.jpg',
  ],
  variants: {
    '512': {
      albedo: '/assets/textures/garment/wool_suiting_albedo_512.webp',
      normal: '/assets/textures/garment/wool_suiting_normal_512.webp',
      roughness: '/assets/textures/garment/wool_suiting_roughness_512.webp',
    },
  },
  repeat: [1, 1],
  wrap: 'repeat',
};

const FABRIC_LEATHER: TextureAsset = {
  id: 'polyhaven-brown-leather',
  kind: 'texture',
  title: 'Brown Leather',
  author: 'Rob Tuytel',
  sourceUrl: 'https://polyhaven.com/a/brown_leather',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'TASK-059 garment fabric: Lanczos resize to 512 WebP: albedo quality 86, OpenGL +Y normal quality 92, roughness quality 88, method 6. Albedo converted to Rec.709 luma and normalized from the 5th-95th percentile to the 0.62-1.0 range with equal R/G/B so the runtime tints it with the catalog colour; data maps stay linear; metadata stripped. Recipe: scripts/prepare-character-fabrics.py.',
  retrievedAt: '2026-12-17',
  provider: 'Poly Haven',
  intakeMethod: 'scripted-download',
  downloadUrls: [
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brown_leather/brown_leather_albedo_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brown_leather/brown_leather_nor_gl_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brown_leather/brown_leather_rough_1k.jpg',
  ],
  variants: {
    '512': {
      albedo: '/assets/textures/garment/leather_albedo_512.webp',
      normal: '/assets/textures/garment/leather_normal_512.webp',
      roughness: '/assets/textures/garment/leather_roughness_512.webp',
    },
  },
  repeat: [1, 1],
  wrap: 'repeat',
};

const FABRIC_SYNTHETIC: TextureAsset = {
  id: 'polyhaven-bi-stretch',
  kind: 'texture',
  title: 'Bi Stretch',
  author: 'colormass (photography), Rico Cilliers (processing)',
  sourceUrl: 'https://polyhaven.com/a/bi_stretch',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'TASK-059 garment fabric: Lanczos resize to 512 WebP: albedo quality 86, OpenGL +Y normal quality 92, roughness quality 88, method 6. Albedo converted to Rec.709 luma and normalized from the 5th-95th percentile to the 0.62-1.0 range with equal R/G/B so the runtime tints it with the catalog colour; data maps stay linear; metadata stripped. Recipe: scripts/prepare-character-fabrics.py.',
  retrievedAt: '2026-12-17',
  provider: 'Poly Haven',
  intakeMethod: 'scripted-download',
  downloadUrls: [
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/bi_stretch/bi_stretch_diff_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/bi_stretch/bi_stretch_nor_gl_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/bi_stretch/bi_stretch_rough_1k.jpg',
  ],
  variants: {
    '512': {
      albedo: '/assets/textures/garment/synthetic_albedo_512.webp',
      normal: '/assets/textures/garment/synthetic_normal_512.webp',
      roughness: '/assets/textures/garment/synthetic_roughness_512.webp',
    },
  },
  repeat: [1, 1],
  wrap: 'repeat',
};

const FABRIC: TextureAsset = {
  id: 'sharetextures-fabric-175',
  kind: 'texture',
  title: 'Fabric 175',
  author: 'M.Tolga Arslan (processing), Ozgen Karagol Arslan (photography)',
  sourceUrl: 'https://www.sharetextures.com/textures/fabric/fabric-175',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Lanczos resize to 512 WebP: albedo quality 88, OpenGL +Y normal quality 95, roughness quality 90, method 6. Albedo converted to Rec.709 luma, normalized from the 5th-95th percentile to the 0.60-1.0 range with equal R/G/B. The received normal map uses the DirectX -Y convention (recorded), so its green channel was inverted once; data maps stay linear and metadata is stripped.',
  retrievedAt: '2026-12-08',
  provider: 'ShareTextures',
  intakeMethod: 'manual-browser',
  downloaderNote: MANUAL_DOWNLOADER_NOTE,
  receivedFiles: [
    {
      basename: 'fabric_175-fdT-1K.zip',
      bytes: 9_000_072,
      sha256: '9f1f3993e3a65ba9efe2c82c7c117481b4948f2dc3a6c8199fe3dbfe495dcd6f',
    },
  ],
  variants: {
    '512': {
      albedo: '/assets/textures/fabric/linen_albedo_512.webp',
      normal: '/assets/textures/fabric/linen_normal_512.webp',
      roughness: '/assets/textures/fabric/linen_roughness_512.webp',
    },
  },
  repeat: [3, 3],
  wrap: 'repeat',
};

const SOIL: TextureAsset = {
  id: 'sharetextures-ground-18',
  kind: 'texture',
  title: 'Ground 18',
  author: 'M.Tolga Arslan (processing)',
  sourceUrl: 'https://www.sharetextures.com/textures/ground/ground-18',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Lanczos resize to 512 WebP: albedo quality 88, OpenGL +Y normal quality 95, roughness quality 90, method 6. Albedo converted to Rec.709 luma, normalized from the 5th-95th percentile to the 0.35-0.80 range with equal R/G/B. The received normal map uses the DirectX -Y convention (recorded), so its green channel was inverted once; data maps stay linear and metadata is stripped.',
  retrievedAt: '2026-12-08',
  provider: 'ShareTextures',
  intakeMethod: 'manual-browser',
  downloaderNote: MANUAL_DOWNLOADER_NOTE,
  receivedFiles: [
    {
      basename: 'ground_18-1K.zip',
      bytes: 16_906_610,
      sha256: '316c0d5a2723a4a499c66b8944eaf4eb5b324a91de9cffae4e8f41519d76bac5',
    },
  ],
  variants: {
    '512': {
      albedo: '/assets/textures/soil/brown_soil_albedo_512.webp',
      normal: '/assets/textures/soil/brown_soil_normal_512.webp',
      roughness: '/assets/textures/soil/brown_soil_roughness_512.webp',
    },
  },
  repeat: [2, 2],
  wrap: 'repeat',
};

const SAND: TextureAsset = {
  id: 'polyhaven-playground-sand',
  kind: 'texture',
  title: 'Playground Sand',
  author: 'eye-candy.xyz',
  sourceUrl: 'https://polyhaven.com/a/playground_sand',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Lanczos resize to 512 WebP: albedo quality 88, OpenGL +Y normal quality 95, roughness quality 90, method 6. Albedo converted to Rec.709 luma, normalized from the 5th-95th percentile to the 0.65-1.0 range with equal R/G/B; data maps stay linear and metadata is stripped.',
  retrievedAt: '2026-12-08',
  provider: 'Poly Haven',
  intakeMethod: 'scripted-download',
  downloaderNote:
    'Scripted download of the exact spec section 4.4 Poly Haven URLs; no ShareTextures, account, API, or third-party mirror.',
  receivedFiles: [
    {
      basename: 'playground_sand_diff_1k.jpg',
      bytes: 899_067,
      sha256: '088d1ec47d0caec5c66dc84354ab5ed7cc8ae65d864529d020591f9a62993e2f',
    },
    {
      basename: 'playground_sand_nor_gl_1k.jpg',
      bytes: 1_282_042,
      sha256: 'b652bc852532a4423a63e01f32f8961ecf9b99be54244a23f03e14c5202743bf',
    },
    {
      basename: 'playground_sand_rough_1k.jpg',
      bytes: 303_518,
      sha256: 'cf97c214e8b96129c50c13357b6c67a21b61286834f43456f96bade9e0e4b77e',
    },
  ],
  downloadUrls: [
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/playground_sand/playground_sand_diff_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/playground_sand/playground_sand_nor_gl_1k.jpg',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/playground_sand/playground_sand_rough_1k.jpg',
  ],
  variants: {
    '512': {
      albedo: '/assets/textures/sand/playground_sand_albedo_512.webp',
      normal: '/assets/textures/sand/playground_sand_normal_512.webp',
      roughness: '/assets/textures/sand/playground_sand_roughness_512.webp',
    },
  },
  repeat: [2, 2],
  wrap: 'repeat',
};

const GARDEN: TextureAsset = {
  id: 'ambientcg-leaf-surface-512',
  kind: 'texture',
  title: 'Leaf Surface 512',
  author: 'ambientCG',
  sourceUrl: 'https://ambientcg.com/a/LeafSet001',
  license: CC0_LICENSE,
  licenseUrl: CC0_URL,
  modifications:
    'Repository-derived from the shipped foliage albedo: every transparent and semitransparent pixel was filled with the nearest originally opaque RGB using an exact Euclidean distance transform, alpha was removed, and the existing normalized luma was preserved. Encoded as opaque RGB WebP quality 88 method 6 with metadata stripped. The normal and roughness URLs reuse the unchanged foliage maps and keep the same clamped [1,1] transform.',
  retrievedAt: '2026-12-08',
  provider: 'ambientCG',
  intakeMethod: 'repository-derived',
  downloaderNote:
    'Derived offline from the shipped Leaf Set 001 foliage derivative; no new download and no second source.',
  downloadUrls: ['https://ambientcg.com/get?file=LeafSet001_1K-JPG.zip'],
  variants: {
    '512': {
      albedo: '/assets/textures/garden/leaf_surface_albedo_512.webp',
      normal: '/assets/textures/foliage/leaf_cluster_normal_512.webp',
      roughness: '/assets/textures/foliage/leaf_cluster_roughness_512.webp',
    },
  },
  repeat: [1, 1],
  wrap: 'clamp',
};

const LATE_AFTERNOON_HDRI: HdriAsset = {
  id: 'polyhaven-kiara-7-late-afternoon',
  kind: 'hdri',
  title: 'Kiara 7 Late-Afternoon',
  author: 'Greg Zaal',
  sourceUrl: 'https://polyhaven.com/a/kiara_7_late-afternoon',
  license: 'CC0',
  licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  modifications: 'None. The 1K HDR variant is used as downloaded.',
  path: '/assets/hdri/kiara_7_late-afternoon_1k.hdr',
};

/** TASK-019 closed agent-api intake metadata. */
const TASK_019_DATE = '2026-12-09';
/** TASK-024 trunk-composite intake metadata. */
const TASK_024_DATE = '2026-12-10';
const AGENT_API_DOWNLOADER_NOTE =
  'Credential-free HTTPS download of the exact immutable 3DAssets.dev CDN URL by scripts/prepare-glb-foliage-props.mjs; one request per source, no redirects, external cache only.';
const AGENT_API_MODIFICATIONS =
  'None. The structurally validated source GLB is shipped byte-identical under a same-origin static path.';
const AGENT_API_CONTRIBUTOR = {
  username: '3dassets',
  name: '3D Assets',
  url: 'https://3dassets.dev/u/3dassets',
} as const;

interface AgentApiDefinition {
  readonly key: string;
  readonly taskId: 'TASK-019' | 'TASK-024';
  readonly reviewDate: string;
  readonly visualFitEvidenceBase: string;
  readonly title: string;
  readonly slug: string;
  readonly assetId: string;
  readonly pageUrl: string;
  readonly cdnUrl: string;
  readonly path: string;
  readonly aiModel: string;
  readonly bytes: number;
  readonly sha256: string;
  readonly triangles: number;
  readonly meshes: number;
  readonly materials: number;
  readonly textures: number;
  readonly animations: readonly string[];
  readonly extensionsUsed: readonly string[];
  readonly extensionsRequired: readonly string[];
  readonly boundingBox: AgentApiBoundingBox;
}

/**
 * Task-parameterized agent-api model factory. TASK-019 entries keep their
 * 2026-12-09 review date and TASK-019 visual-fit evidence; the TASK-024 trunk
 * models carry the TASK-024 date and evidence base.
 */
function createAgentApiModel(definition: AgentApiDefinition): ModelAsset {
  const received = {
    basename: 'model.glb',
    bytes: definition.bytes,
    sha256: definition.sha256,
  };
  return {
    id: `3dassets-${definition.key}`,
    kind: 'model',
    title: definition.title,
    author: AGENT_API_CONTRIBUTOR.name,
    sourceUrl: definition.pageUrl,
    license: 'CC0 1.0',
    licenseUrl: CC0_URL,
    modifications: AGENT_API_MODIFICATIONS,
    path: definition.path,
    retrievedAt: definition.reviewDate,
    provider: '3DAssets.dev',
    intakeMethod: 'agent-api',
    downloaderNote: AGENT_API_DOWNLOADER_NOTE,
    receivedFiles: [received],
    attributionText: null,
    agentApi: {
      provider: '3DAssets.dev',
      intakeMethod: 'agent-api',
      slug: definition.slug,
      assetId: definition.assetId,
      sourceUrl: definition.pageUrl,
      downloadUrls: [definition.cdnUrl],
      status: 'published',
      license: 'CC0 1.0',
      licenseSlug: 'cc0-1.0',
      licenseUrl: CC0_URL,
      attributionText: null,
      contributor: AGENT_API_CONTRIBUTOR,
      aiGenerated: true,
      aiModel: definition.aiModel,
      retrievedAt: definition.reviewDate,
      reviewedAt: definition.reviewDate,
      downloaderNote: AGENT_API_DOWNLOADER_NOTE,
      receivedFiles: [received],
      derivative: {
        path: definition.path,
        bytes: definition.bytes,
        sha256: definition.sha256,
      },
      modifications: AGENT_API_MODIFICATIONS,
      extensionsUsed: definition.extensionsUsed,
      extensionsRequired: definition.extensionsRequired,
      triangles: definition.triangles,
      meshes: definition.meshes,
      materials: definition.materials,
      textures: definition.textures,
      animations: definition.animations,
      boundingBox: definition.boundingBox,
      visualFitEvidence: `${definition.visualFitEvidenceBase}#${definition.key}`,
    },
  };
}

/** TASK-040 slice 40E accessory intake (converted, not byte-identical). */
const TASK_040_DATE = '2026-12-14';
const TASK_040_EVIDENCE = 'docs/reviews/TASK-040/40E.md';
const ACCESSORY_DOWNLOADER_NOTE =
  'Credential-free HTTPS download of the exact immutable 3DAssets.dev CDN URL, one request per source (curl, no redirects), into an external directory; scripts/prepare-accessory-glbs.mjs then verifies the pinned SHA-256 and converts it offline.';
const ACCESSORY_MODIFICATIONS =
  'Converted by scripts/prepare-accessory-glbs.mjs: node transforms baked into the vertices, KHR_mesh_quantization integers expanded to float32, all primitives merged into one primitive with one vertex-colour material (the source base colours become COLOR_0; the steel metalness of the sunglasses hinges is dropped). Geometry is otherwise unchanged (the fishing hat drops its loose "rubber" ring node that sticks out in front of the brim); no texture, animation, or compression.';

interface AccessoryDefinition {
  readonly key: string;
  readonly title: string;
  readonly slug: string;
  readonly assetId: string;
  readonly pageUrl: string;
  readonly cdnUrl: string;
  readonly aiModel: string;
  readonly path: string;
  readonly receivedBytes: number;
  readonly receivedSha256: string;
  readonly bytes: number;
  readonly sha256: string;
  readonly triangles: number;
  readonly boundingBox: AgentApiBoundingBox;
}

function createAccessoryModel(definition: AccessoryDefinition): ModelAsset {
  const received = {
    basename: 'model.glb',
    bytes: definition.receivedBytes,
    sha256: definition.receivedSha256,
  };
  return {
    id: `3dassets-${definition.key}`,
    kind: 'model',
    title: definition.title,
    author: AGENT_API_CONTRIBUTOR.name,
    sourceUrl: definition.pageUrl,
    license: 'CC0 1.0',
    licenseUrl: CC0_URL,
    modifications: ACCESSORY_MODIFICATIONS,
    path: definition.path,
    retrievedAt: TASK_040_DATE,
    provider: '3DAssets.dev',
    intakeMethod: 'agent-api',
    downloaderNote: ACCESSORY_DOWNLOADER_NOTE,
    receivedFiles: [received],
    attributionText: null,
    agentApi: {
      provider: '3DAssets.dev',
      intakeMethod: 'agent-api',
      slug: definition.slug,
      assetId: definition.assetId,
      sourceUrl: definition.pageUrl,
      downloadUrls: [definition.cdnUrl],
      status: 'published',
      license: 'CC0 1.0',
      licenseSlug: 'cc0-1.0',
      licenseUrl: CC0_URL,
      attributionText: null,
      contributor: AGENT_API_CONTRIBUTOR,
      aiGenerated: true,
      aiModel: definition.aiModel,
      retrievedAt: TASK_040_DATE,
      reviewedAt: TASK_040_DATE,
      downloaderNote: ACCESSORY_DOWNLOADER_NOTE,
      receivedFiles: [received],
      derivative: { path: definition.path, bytes: definition.bytes, sha256: definition.sha256 },
      modifications: ACCESSORY_MODIFICATIONS,
      extensionsUsed: [],
      extensionsRequired: [],
      triangles: definition.triangles,
      meshes: 1,
      materials: 1,
      textures: 0,
      animations: [],
      boundingBox: definition.boundingBox,
      visualFitEvidence: `${TASK_040_EVIDENCE}#${definition.key}`,
    },
  };
}

const KNIT_BEANIE = createAccessoryModel({
  key: 'knitBeanie',
  title: 'Ribbed Beanie (Snowboard Gear and Freestyle Riders)',
  slug: 'snowboard-gear-and-freestyle-riders-beanie-39bf44ab',
  assetId: '27164',
  pageUrl: 'https://3dassets.dev/assets/snowboard-gear-and-freestyle-riders-beanie-39bf44ab',
  cdnUrl: 'https://cdn.3dassets.dev/assets/27164/v1/model.glb',
  aiModel: 'Claude Fable 5.1',
  path: '/assets/models/accessories/knit-beanie.glb',
  receivedBytes: 23_232,
  receivedSha256: '36bf2785c0f793b2c54da0047db204da3aa8208fa3d68eda3ff090e6fc3a17fc',
  bytes: 49_436,
  sha256: 'c59b53b7966967e3340355c0a4771cfc94b3f65ae88dd7a3ddcc60454a135466',
  triangles: 448,
  boundingBox: { min: [-0.108, -0.000008, -0.108], max: [0.108, 0.192003, 0.108] },
});

const BUCKET_HAT = createAccessoryModel({
  key: 'bucketHat',
  title: 'Waxed Fishing Hat (Fishing Harbour and Boats)',
  slug: 'harbor-and-tackle-fishing-hat-05d4dad9',
  assetId: '19577',
  pageUrl: 'https://3dassets.dev/assets/harbor-and-tackle-fishing-hat-05d4dad9',
  cdnUrl: 'https://cdn.3dassets.dev/assets/19577/v1/model.glb',
  aiModel: 'Claude Fable 5.1',
  path: '/assets/models/accessories/bucket-hat.glb',
  receivedBytes: 23_748,
  receivedSha256: '76896529a924bd8ac432f9fbd1698f30bd4d79c7c4b293f84877f2c35776f435',
  bytes: 31_720,
  sha256: 'bd46ee565dac97093c4f9b3dc6f6422491139f207aab56b7e7d718ce0c6b3eda',
  triangles: 284,
  boundingBox: { min: [-0.3584, 0.024868, -0.319986], max: [0.3584, 0.289848, 0.319986] },
});

const SPORT_SUNGLASSES = createAccessoryModel({
  key: 'sportSunglasses',
  title: 'Sport Sunglasses (Beach Surf and Paddle Kit)',
  slug: 'beach-surf-and-paddle-kit-sport-sunglasses-b28a0db7',
  assetId: '39447',
  pageUrl: 'https://3dassets.dev/assets/beach-surf-and-paddle-kit-sport-sunglasses-b28a0db7',
  cdnUrl: 'https://cdn.3dassets.dev/assets/39447/v1/model.glb',
  aiModel: 'Claude Opus 5.5',
  path: '/assets/models/accessories/sport-sunglasses.glb',
  receivedBytes: 24_056,
  receivedSha256: 'b1ad95b5864a76d0895f64ab33dbfd0fb87c4e978f54e531cd1f58bbdec6164d',
  bytes: 39_372,
  sha256: 'd0b835da45afdcb7a01078c55e2710af64f445e851c7a360a09789e3d9bb53a0',
  triangles: 1_002,
  boundingBox: { min: [-0.074437, -0.000003, -0.162815], max: [0.075002, 0.053986, 0.003] },
});

const SKATE_BACKPACK = createAccessoryModel({
  key: 'skateBackpack',
  title: 'Skate Backpack (Skate Park and Street Sports)',
  slug: 'skate-park-and-street-sports-skate-backpack-81ef550e',
  assetId: '33538',
  pageUrl: 'https://3dassets.dev/assets/skate-park-and-street-sports-skate-backpack-81ef550e',
  cdnUrl: 'https://cdn.3dassets.dev/assets/33538/v1/model.glb',
  aiModel: 'Claude Opus 5',
  path: '/assets/models/accessories/skate-backpack.glb',
  receivedBytes: 9_620,
  receivedSha256: 'ca71a4472c91896a176c59d27ef754a120af0629fd467ff6cd008423fcbaea75',
  bytes: 15_288,
  sha256: '958a482578a837ab93acd7b7291d8551d3fc50a75f2eba02e54f0e79157f6485',
  triangles: 132,
  boundingBox: { min: [-0.154007, 0, -0.148927], max: [0.154007, 0.450388, 0.170003] },
});

const TASK_019_EVIDENCE = 'docs/reviews/TASK-019/source-selection.json';
const TASK_024_EVIDENCE = 'docs/reviews/TASK-024/source-selection.json';

const CHERRY_BLOSSOM = createAgentApiModel({
  key: 'cherryBlossom',
  taskId: 'TASK-019',
  reviewDate: TASK_019_DATE,
  visualFitEvidenceBase: TASK_019_EVIDENCE,
  title: 'Cherry Tree in Blossom (Japanese School and City Street)',
  slug: 'japanese-school-and-city-street-cherry-tree-blossom-618a9f6d',
  assetId: '30082',
  pageUrl:
    'https://3dassets.dev/assets/japanese-school-and-city-street-cherry-tree-blossom-618a9f6d',
  cdnUrl: 'https://cdn.3dassets.dev/assets/30082/v1/model.glb',
  path: '/assets/models/foliage/cherry-tree-blossom.glb',
  aiModel: 'Claude Fable 5.1',
  bytes: 152_156,
  sha256: '6849354119783e02cee85b585efe9fdf0ceca6c6791a502896f20f595de7aa0f',
  triangles: 2_294,
  meshes: 3,
  materials: 3,
  textures: 2,
  animations: [],
  extensionsUsed: ['EXT_texture_webp', 'KHR_mesh_quantization'],
  extensionsRequired: ['EXT_texture_webp', 'KHR_mesh_quantization'],
  boundingBox: {
    min: [-2.106354, 0, -1.952176],
    max: [1.984564, 4.560078, 2.136246],
  },
});

const OLIVE_TREE = createAgentApiModel({
  key: 'oliveTree',
  taskId: 'TASK-024',
  reviewDate: TASK_024_DATE,
  visualFitEvidenceBase: TASK_024_EVIDENCE,
  title: 'Olive Tree (Greek Island Village and Harbour)',
  slug: 'greek-island-village-and-harbour-olive-tree-b7baf3c7',
  assetId: '37095',
  pageUrl: 'https://3dassets.dev/assets/greek-island-village-and-harbour-olive-tree-b7baf3c7',
  cdnUrl: 'https://cdn.3dassets.dev/assets/37095/v1/model.glb',
  path: '/assets/models/foliage/olive-tree.glb',
  aiModel: 'Claude Opus 5',
  bytes: 166_084,
  sha256: '98e313be40c11e2b419845cd4a1ddd2b6708fae2ab8108c17a3b049d03111d76',
  triangles: 1_982,
  meshes: 3,
  materials: 3,
  textures: 2,
  animations: [],
  extensionsUsed: ['EXT_texture_webp', 'KHR_mesh_quantization'],
  extensionsRequired: ['EXT_texture_webp', 'KHR_mesh_quantization'],
  boundingBox: {
    min: [-1.756533, -0.000018, -1.897169],
    max: [1.697418, 3.60042, 1.988423],
  },
});

const FIG_TREE = createAgentApiModel({
  key: 'figTree',
  taskId: 'TASK-024',
  reviewDate: TASK_024_DATE,
  visualFitEvidenceBase: TASK_024_EVIDENCE,
  title: 'Fig Tree (Greek Island Village and Harbour)',
  slug: 'greek-island-village-and-harbour-fig-tree-15e48fe1',
  assetId: '37096',
  pageUrl: 'https://3dassets.dev/assets/greek-island-village-and-harbour-fig-tree-15e48fe1',
  cdnUrl: 'https://cdn.3dassets.dev/assets/37096/v1/model.glb',
  path: '/assets/models/foliage/fig-tree.glb',
  aiModel: 'Claude Opus 5',
  bytes: 79_580,
  sha256: '054c6922106287be47ee8ec653704c2895b6a81c4b5eff0d384c049e70fc575d',
  triangles: 1_264,
  meshes: 2,
  materials: 2,
  textures: 1,
  animations: [],
  extensionsUsed: ['EXT_texture_webp', 'KHR_mesh_quantization'],
  extensionsRequired: ['EXT_texture_webp', 'KHR_mesh_quantization'],
  boundingBox: {
    min: [-1.764336, 0, -1.727023],
    max: [1.266023, 2.903653, 1.603821],
  },
});

const SHRUB_CLUMP = createAgentApiModel({
  key: 'shrubClump',
  taskId: 'TASK-019',
  reviewDate: TASK_019_DATE,
  visualFitEvidenceBase: TASK_019_EVIDENCE,
  title: 'Shrub Clump (City Park and Playground)',
  slug: 'city-park-and-playground-shrub-clump-6f521139',
  assetId: '33685',
  pageUrl: 'https://3dassets.dev/assets/city-park-and-playground-shrub-clump-6f521139',
  cdnUrl: 'https://cdn.3dassets.dev/assets/33685/v1/model.glb',
  path: '/assets/models/foliage/shrub-clump.glb',
  aiModel: 'Claude Opus 5',
  bytes: 11_480,
  sha256: 'aa1eb6f4ff778e9efa3be775de45e7f34cda131aa602dc756d25cb62944df006',
  triangles: 202,
  meshes: 2,
  materials: 2,
  textures: 0,
  animations: [],
  extensionsUsed: ['KHR_mesh_quantization'],
  extensionsRequired: ['KHR_mesh_quantization'],
  boundingBox: {
    min: [-0.747052, 0.000005, -0.744901],
    max: [0.896, 0.972973, 0.586057],
  },
});

const PARK_SWING_SET = createAgentApiModel({
  key: 'parkSwingSet',
  taskId: 'TASK-019',
  reviewDate: TASK_019_DATE,
  visualFitEvidenceBase: TASK_019_EVIDENCE,
  title: 'Two Bay Swing Set (City Park and Playground)',
  slug: 'city-park-and-playground-swing-set-7056310c',
  assetId: '33652',
  pageUrl: 'https://3dassets.dev/assets/city-park-and-playground-swing-set-7056310c',
  cdnUrl: 'https://cdn.3dassets.dev/assets/33652/v1/model.glb',
  path: '/assets/models/props/park-swing-set.glb',
  aiModel: 'Claude Opus 5',
  bytes: 17_760,
  sha256: 'ec479d400a8c5f7387fc5766ede3a3093f839956ce9f1f7a67f25783d08fb230',
  triangles: 356,
  meshes: 6,
  materials: 4,
  textures: 0,
  animations: ['swing'],
  extensionsUsed: ['KHR_mesh_quantization'],
  extensionsRequired: ['KHR_mesh_quantization'],
  boundingBox: {
    min: [-1.88, 0.000059, -0.845158],
    max: [1.88, 2.474962, 0.845158],
  },
});

const PARK_SEESAW = createAgentApiModel({
  key: 'parkSeesaw',
  taskId: 'TASK-019',
  reviewDate: TASK_019_DATE,
  visualFitEvidenceBase: TASK_019_EVIDENCE,
  title: 'Two Seat Seesaw (City Park and Playground)',
  slug: 'city-park-and-playground-seesaw-4c3cc471',
  assetId: '33655',
  pageUrl: 'https://3dassets.dev/assets/city-park-and-playground-seesaw-4c3cc471',
  cdnUrl: 'https://cdn.3dassets.dev/assets/33655/v1/model.glb',
  path: '/assets/models/props/park-seesaw.glb',
  aiModel: 'Claude Opus 5',
  bytes: 17_184,
  sha256: '50fd11b3bbfc7d364a00175ce6ec286138357fd1b89fdf5d1b170baaa3e7bd62',
  triangles: 272,
  meshes: 6,
  materials: 4,
  textures: 0,
  animations: ['tilt'],
  extensionsUsed: ['KHR_mesh_quantization'],
  extensionsRequired: ['KHR_mesh_quantization'],
  boundingBox: {
    min: [-0.45, 0.000004, -1.6],
    max: [0.45, 0.944306, 1.6],
  },
});

const PARK_LAMP_POST = createAgentApiModel({
  key: 'parkLampPost',
  taskId: 'TASK-019',
  reviewDate: TASK_019_DATE,
  visualFitEvidenceBase: TASK_019_EVIDENCE,
  title: 'Park Lamp Post (City Park and Playground)',
  slug: 'city-park-and-playground-park-lamp-post-6771a338',
  assetId: '33677',
  pageUrl: 'https://3dassets.dev/assets/city-park-and-playground-park-lamp-post-6771a338',
  cdnUrl: 'https://cdn.3dassets.dev/assets/33677/v1/model.glb',
  path: '/assets/models/props/park-lamp-post.glb',
  aiModel: 'Claude Opus 5',
  bytes: 10_816,
  sha256: '7bf3904e5ce27e2c50a23fc310da197ed8cac994b9f8c6287ddef47eeb43e962',
  triangles: 188,
  meshes: 2,
  materials: 2,
  textures: 0,
  animations: [],
  extensionsUsed: ['KHR_mesh_quantization'],
  extensionsRequired: ['KHR_mesh_quantization'],
  boundingBox: {
    min: [-0.24, 0, -0.21999],
    max: [0.24, 4.97, 0.21999],
  },
});

const CIRCULAR_FLOWER_BED = createAgentApiModel({
  key: 'circularFlowerBed',
  taskId: 'TASK-019',
  reviewDate: TASK_019_DATE,
  visualFitEvidenceBase: TASK_019_EVIDENCE,
  title: 'Circular Flower Bed (City Park and Playground)',
  slug: 'city-park-and-playground-flower-bed-70ea69ff',
  assetId: '33682',
  pageUrl: 'https://3dassets.dev/assets/city-park-and-playground-flower-bed-70ea69ff',
  cdnUrl: 'https://cdn.3dassets.dev/assets/33682/v1/model.glb',
  path: '/assets/models/props/circular-flower-bed.glb',
  aiModel: 'Claude Opus 5',
  bytes: 42_060,
  sha256: '14992f02e4dbf72564be07a753bdbb87c6978232dc261df56c42d7efd9ba6304',
  triangles: 560,
  meshes: 6,
  materials: 6,
  textures: 1,
  animations: [],
  extensionsUsed: ['EXT_texture_webp', 'KHR_mesh_quantization'],
  extensionsRequired: ['EXT_texture_webp', 'KHR_mesh_quantization'],
  boundingBox: {
    min: [-1.5, -0.000069, -1.5],
    max: [1.5, 0.736035, 1.5],
  },
});

/** Flat, typed inventory used by loaders, tests, and the verification script. */
export const ASSET_ENTRIES = {
  humanoid: HUMANOID,
  remy: REMY,
  kate: KATE,
  remyIdle: REMY_IDLE,
  kateIdle: KATE_IDLE,
  remyWalk: REMY_WALK,
  remyRun: REMY_RUN,
  kateWalk: KATE_WALK,
  kateRun: KATE_RUN,
  wave: WAVE,
  sitDown: SIT_DOWN,
  sitting: SITTING,
  standUp: STAND_UP,
  talking: TALKING,
  sittingTalking: SITTING_TALKING,
  drinking: DRINK_CLIP,
  sittingDrink: SITTING_DRINK_CLIP,
  eating: EAT_CLIP,
  idleRelaxed: IDLE_RELAXED_CLIP,
  idleArmsFolded: IDLE_ARMS_FOLDED_CLIP,
  idleHandOnHip: IDLE_HAND_ON_HIP_CLIP,
  idleShake: IDLE_SHAKE_CLIP,
  talkingGesture: TALKING_GESTURE_CLIP,
  talkingNod: TALKING_NOD_CLIP,
  waveGreeting: WAVE_GREETING_CLIP,
  sittingChat: SITTING_CHAT_CLIP,
  sleeping: SLEEPING_CLIP,
  lieDown: LIE_DOWN_CLIP,
  wakeUp: WAKE_UP_CLIP,
  bench: BENCH,
  grass: GRASS,
  road: ROAD,
  pavement: PAVEMENT,
  facade: FACADE,
  mallMarble: MALL_MARBLE,
  mallOak: MALL_OAK,
  homeBrick: HOME_BRICK,
  homeWalnut: HOME_WALNUT,
  homeHerringbone: HOME_HERRINGBONE,
  buildingStucco: BUILDING_STUCCO,
  buildingRender: BUILDING_RENDER,
  bark: BARK,
  carPaint: CAR_PAINT,
  foliage: FOLIAGE,
  roof: ROOF,
  wood: WOOD,
  masonry: MASONRY,
  metal: METAL,
  fabric: FABRIC,
  fabricCottonJersey: FABRIC_COTTON_JERSEY,
  fabricFleece: FABRIC_FLEECE,
  fabricWoolKnit: FABRIC_WOOL_KNIT,
  fabricDenim: FABRIC_DENIM,
  fabricWoolSuiting: FABRIC_WOOL_SUITING,
  fabricLeather: FABRIC_LEATHER,
  fabricSynthetic: FABRIC_SYNTHETIC,
  soil: SOIL,
  sand: SAND,
  garden: GARDEN,
  cherryBlossom: CHERRY_BLOSSOM,
  oliveTree: OLIVE_TREE,
  figTree: FIG_TREE,
  shrubClump: SHRUB_CLUMP,
  parkSwingSet: PARK_SWING_SET,
  parkSeesaw: PARK_SEESAW,
  parkLampPost: PARK_LAMP_POST,
  circularFlowerBed: CIRCULAR_FLOWER_BED,
  environment: LATE_AFTERNOON_HDRI,
} as const;

/** Iterable form for verification and attribution checks. */
export const ALL_ASSET_ENTRIES: readonly AssetEntry[] = [
  HUMANOID,
  REMY,
  KATE,
  REMY_IDLE,
  KATE_IDLE,
  REMY_WALK,
  REMY_RUN,
  KATE_WALK,
  KATE_RUN,
  WAVE,
  SIT_DOWN,
  SITTING,
  STAND_UP,
  TALKING,
  SITTING_TALKING,
  DRINK_CLIP,
  SITTING_DRINK_CLIP,

  EAT_CLIP,
  IDLE_RELAXED_CLIP,
  IDLE_ARMS_FOLDED_CLIP,
  IDLE_HAND_ON_HIP_CLIP,
  IDLE_SHAKE_CLIP,
  TALKING_GESTURE_CLIP,
  TALKING_NOD_CLIP,
  WAVE_GREETING_CLIP,
  SITTING_CHAT_CLIP,
  SLEEPING_CLIP,
  LIE_DOWN_CLIP,
  WAKE_UP_CLIP,
  BENCH,
  GRASS,
  ROAD,
  PAVEMENT,
  FACADE,
  MALL_MARBLE,
  MALL_OAK,
  HOME_BRICK,
  HOME_WALNUT,
  HOME_HERRINGBONE,
  BUILDING_STUCCO,
  BUILDING_RENDER,
  BARK,
  CAR_PAINT,
  FOLIAGE,
  ROOF,
  WOOD,
  MASONRY,
  METAL,
  FABRIC,
  FABRIC_COTTON_JERSEY,
  FABRIC_FLEECE,
  FABRIC_WOOL_KNIT,
  FABRIC_DENIM,
  FABRIC_WOOL_SUITING,
  FABRIC_LEATHER,
  FABRIC_SYNTHETIC,
  SOIL,
  SAND,
  GARDEN,
  CHERRY_BLOSSOM,
  OLIVE_TREE,
  FIG_TREE,
  SHRUB_CLUMP,
  PARK_SWING_SET,
  PARK_SEESAW,
  PARK_LAMP_POST,
  CIRCULAR_FLOWER_BED,
  KNIT_BEANIE,
  BUCKET_HAT,
  SPORT_SUNGLASSES,
  SKATE_BACKPACK,
  LATE_AFTERNOON_HDRI,
];

/**
 * Spec-shaped manifest. Entries are richer than bare paths so licence data
 * travels with every asset and cannot drift away from its runtime URL.
 */
export const ASSET_MANIFEST = {
  characters: { base: HUMANOID, remy: REMY, kate: KATE },
  animations: {
    remyIdle: REMY_IDLE,
    kateIdle: KATE_IDLE,
    remyWalk: REMY_WALK,
    remyRun: REMY_RUN,
    kateWalk: KATE_WALK,
    kateRun: KATE_RUN,
    wave: WAVE,
    sitDown: SIT_DOWN,
    sitting: SITTING,
    standUp: STAND_UP,
    talking: TALKING,
    sittingTalking: SITTING_TALKING,
    drinking: DRINK_CLIP,
    sittingDrink: SITTING_DRINK_CLIP,
    eating: EAT_CLIP,
    sleeping: SLEEPING_CLIP,
    lieDown: LIE_DOWN_CLIP,
    wakeUp: WAKE_UP_CLIP,
  },
  props: { bench: BENCH },
  foliage: {
    cherryBlossom: CHERRY_BLOSSOM,
    oliveTree: OLIVE_TREE,
    figTree: FIG_TREE,
    shrubClump: SHRUB_CLUMP,
  },
  parkProps: {
    parkSwingSet: PARK_SWING_SET,
    parkSeesaw: PARK_SEESAW,
    parkLampPost: PARK_LAMP_POST,
    circularFlowerBed: CIRCULAR_FLOWER_BED,
  },
  accessories: {
    knitBeanie: KNIT_BEANIE,
    bucketHat: BUCKET_HAT,
    sportSunglasses: SPORT_SUNGLASSES,
    skateBackpack: SKATE_BACKPACK,
  },
  textures: {
    grass: GRASS,
    road: ROAD,
    pavement: PAVEMENT,
    facade: FACADE,
    mallMarble: MALL_MARBLE,
    mallOak: MALL_OAK,
    homeBrick: HOME_BRICK,
    homeWalnut: HOME_WALNUT,
    homeHerringbone: HOME_HERRINGBONE,
    buildingStucco: BUILDING_STUCCO,
    buildingRender: BUILDING_RENDER,
    bark: BARK,
    carPaint: CAR_PAINT,
    foliage: FOLIAGE,
    roof: ROOF,
    wood: WOOD,
    masonry: MASONRY,
    metal: METAL,
    fabric: FABRIC,
    fabricCottonJersey: FABRIC_COTTON_JERSEY,
    fabricFleece: FABRIC_FLEECE,
    fabricWoolKnit: FABRIC_WOOL_KNIT,
    fabricDenim: FABRIC_DENIM,
    fabricWoolSuiting: FABRIC_WOOL_SUITING,
    fabricLeather: FABRIC_LEATHER,
    fabricSynthetic: FABRIC_SYNTHETIC,
    soil: SOIL,
    sand: SAND,
    garden: GARDEN,
  },
  hdri: { '1k': LATE_AFTERNOON_HDRI },
} as const;

/** Convenience paths for components that only need a URL. */
export const ASSET_PATHS = {
  humanoid: HUMANOID.path,
  remy: REMY.path,
  kate: KATE.path,
  remyIdle: REMY_IDLE.path,
  kateIdle: KATE_IDLE.path,
  remyWalk: REMY_WALK.path,
  remyRun: REMY_RUN.path,
  kateWalk: KATE_WALK.path,
  kateRun: KATE_RUN.path,
  wave: WAVE.path,
  sitDown: SIT_DOWN.path,
  sitting: SITTING.path,
  standUp: STAND_UP.path,
  talking: TALKING.path,
  sittingTalking: SITTING_TALKING.path,
  drinking: DRINK_CLIP.path,
  sittingDrink: SITTING_DRINK_CLIP.path,
  eating: EAT_CLIP.path,
  sleeping: SLEEPING_CLIP.path,
  lieDown: LIE_DOWN_CLIP.path,
  wakeUp: WAKE_UP_CLIP.path,
  bench: BENCH.path,
  cherryBlossom: CHERRY_BLOSSOM.path,
  oliveTree: OLIVE_TREE.path,
  figTree: FIG_TREE.path,
  shrubClump: SHRUB_CLUMP.path,
  parkSwingSet: PARK_SWING_SET.path,
  parkSeesaw: PARK_SEESAW.path,
  parkLampPost: PARK_LAMP_POST.path,
  circularFlowerBed: CIRCULAR_FLOWER_BED.path,
  knitBeanie: KNIT_BEANIE.path,
  bucketHat: BUCKET_HAT.path,
  sportSunglasses: SPORT_SUNGLASSES.path,
  skateBackpack: SKATE_BACKPACK.path,
  grass: GRASS_1K,
  environment1k: LATE_AFTERNOON_HDRI.path,
} as const;

export interface CharacterModelAssets {
  readonly character: string;
  readonly idle: string;
  readonly walk: string;
  readonly run: string;
  readonly wave: string;
  /** Action-overlay clip paths keyed by catalog role; Wave stays a named field. */
  readonly actionClips: Partial<Record<CharacterClipRole, string>>;
  /** Clips only the animation variants use (TASK-057); a missing one falls back to the base. */
  readonly variantClips: Partial<Record<VariantClipRole, string>>;
}

const SHARED_VARIANT_CLIPS: Record<VariantClipRole, string> = {
  IdleRelaxed: IDLE_RELAXED_CLIP.path,
  IdleArmsFolded: IDLE_ARMS_FOLDED_CLIP.path,
  IdleHandOnHip: IDLE_HAND_ON_HIP_CLIP.path,
  IdleShake: IDLE_SHAKE_CLIP.path,
  TalkingGesture: TALKING_GESTURE_CLIP.path,
  TalkingNod: TALKING_NOD_CLIP.path,
  WaveGreeting: WAVE_GREETING_CLIP.path,
  SittingChat: SITTING_CHAT_CLIP.path,
};

const SHARED_ACTION_CLIPS: Partial<Record<CharacterClipRole, string>> = {
  SitDown: SIT_DOWN.path,
  Sitting: SITTING.path,
  StandUp: STAND_UP.path,
  Talking: TALKING.path,
  SittingTalking: SITTING_TALKING.path,
  // TASK-055 needs clips. Without one of these paths the overlay falls back to the procedural
  // sleep clips and the hand-to-mouth gesture.
  LieDown: LIE_DOWN_CLIP.path,
  Sleeping: SLEEPING_CLIP.path,
  WakeUp: WAKE_UP_CLIP.path,
  Drink: DRINK_CLIP.path,
  SittingDrink: SITTING_DRINK_CLIP.path,
  // Mesh2Motion (CC0); the source is recorded per asset, the runtime only sees the role.
  Eat: EAT_CLIP.path,
};

/**
 * Maps the closed appearance preset to its fixed ship paths. Runtime code
 * indexes this object; it never interpolates the user-supplied value into a URL.
 * The character GLB's embedded clip is a seated pose, so idle always comes from
 * the separate animation file. Both presets share the same wave.glb and the
 * generic action clip map, so a new catalog clip is registered in one place.
 */
export const CHARACTER_MODEL_ASSETS: Record<CharacterModel, CharacterModelAssets> = {
  remy: {
    character: REMY.path,
    idle: REMY_IDLE.path,
    walk: REMY_WALK.path,
    run: REMY_RUN.path,
    wave: WAVE.path,
    actionClips: SHARED_ACTION_CLIPS,
    variantClips: SHARED_VARIANT_CLIPS,
  },
  kate: {
    character: KATE.path,
    idle: KATE_IDLE.path,
    walk: KATE_WALK.path,
    run: KATE_RUN.path,
    wave: WAVE.path,
    actionClips: SHARED_ACTION_CLIPS,
    variantClips: SHARED_VARIANT_CLIPS,
  },
};

export function getTextureFilePaths(asset: TextureAsset): readonly string[] {
  const paths = new Set<string>();
  // Texture variants use numeric-looking keys ("512"), so Object.values would
  // sort them numerically. Iterate the declared fallback order instead.
  for (const resolution of TEXTURE_RESOLUTIONS) {
    const variant = asset.variants[resolution];
    if (!variant) continue;
    paths.add(variant.albedo);
    paths.add(variant.normal);
    paths.add(variant.roughness);
  }
  return [...paths];
}

export function getAssetFilePaths(entry: AssetEntry): readonly string[] {
  return entry.kind === 'texture' ? getTextureFilePaths(entry) : [entry.path];
}

export function getAllAssetPaths(): readonly string[] {
  return [...new Set(ALL_ASSET_ENTRIES.flatMap(getAssetFilePaths))];
}

/**
 * Picks the requested variant, then falls back to the largest available one.
 * A material without a 2K file (for example the ShareTextures-sourced
 * set) receives its largest shipped set and a resolved resolution label.
 */
export function selectTextureVariant(
  asset: TextureAsset,
  preferred: TextureResolution,
): { resolution: TextureResolution; variant: PBRTextureVariant } {
  const exact = asset.variants[preferred];
  if (exact) {
    return { resolution: preferred, variant: exact };
  }

  const resolutions = TEXTURE_RESOLUTIONS;
  for (const resolution of resolutions) {
    const variant = asset.variants[resolution];
    if (variant) {
      return { resolution, variant };
    }
  }

  throw new Error(`Texture asset "${asset.id}" has no resolution variants`);
}

/**
 * Maps the tier texture multiplier to a committed variant: at most 0.5 selects
 * the 512 set (Low), at least 2 selects the 2K set (High, Ultra) and anything
 * between selects the 1K set (Medium). A material with no 2K file falls back to
 * its largest shipped variant through `selectTextureVariant`.
 */
export function resolutionForTextureScale(textureScale: number): TextureResolution {
  if (textureScale <= 0.5) return '512';
  return textureScale >= 2 ? '2k' : '1k';
}
