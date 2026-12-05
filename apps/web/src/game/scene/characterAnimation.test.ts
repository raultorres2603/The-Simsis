import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  RUN_ANIMATION_SPEED,
  RUN_HOLD_SECONDS,
  availableCharacterClips,
  clearPreparedCharacterClipCache,
  findRoleClip,
  getPreparedCharacterClips,
  prepareCharacterClip,
  prepareCharacterClips,
  resolveAvailableClip,
  selectCharacterClip,
  type CharacterClipDecision,
} from './characterAnimation';

const IDLE: CharacterClipDecision = { clip: 'Idle', runHold: 0 };

function quaternionTrack(name: string, keys = 2): THREE.QuaternionKeyframeTrack {
  const times = Array.from({ length: keys }, (_, index) => index);
  const values = Array.from({ length: keys }, () => [0, 0, 0, 1]).flat();
  return new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, times, values);
}

function clip(name: string, tracks: THREE.KeyframeTrack[], duration = 1): THREE.AnimationClip {
  return new THREE.AnimationClip(name, duration, tracks);
}

describe('character animation state machine', () => {
  it('stays idle while standing still', () => {
    expect(selectCharacterClip({ moving: false }, { clip: 'Run', runHold: 0.2 }, 0.5)).toEqual(
      IDLE,
    );
  });

  it('walks at the current player speed', () => {
    expect(selectCharacterClip({ moving: true, speed: 3.4 }, IDLE, 0.5).clip).toBe('Walk');
  });

  it('requires the run threshold and the full hold before running', () => {
    const first = selectCharacterClip({ moving: true, speed: RUN_ANIMATION_SPEED }, IDLE, 0.1);
    expect(first.clip).toBe('Walk');
    expect(first.runHold).toBeCloseTo(0.1, 6);

    const second = selectCharacterClip(
      { moving: true, speed: RUN_ANIMATION_SPEED },
      first,
      RUN_HOLD_SECONDS - 0.1,
    );
    expect(second.clip).toBe('Run');
    expect(second.runHold).toBeCloseTo(RUN_HOLD_SECONDS, 6);
  });

  it('resets the hold when speed drops below the run threshold', () => {
    const held = selectCharacterClip({ moving: true, speed: 5 }, IDLE, 0.2);
    const slowed = selectCharacterClip({ moving: true, speed: 3.4 }, held, 0.1);
    expect(slowed).toEqual({ clip: 'Walk', runHold: 0 });
  });

  it('defaults an omitted speed to the normal player speed', () => {
    expect(selectCharacterClip({ moving: true }, IDLE, 0.5).clip).toBe('Walk');
  });

  it('degrades Run → Walk → Idle when clips are unavailable', () => {
    expect(resolveAvailableClip('Run', new Set(['Idle', 'Walk', 'Run']))).toBe('Run');
    expect(resolveAvailableClip('Run', new Set(['Idle', 'Walk']))).toBe('Walk');
    expect(resolveAvailableClip('Run', new Set(['Idle']))).toBe('Idle');
    expect(resolveAvailableClip('Walk', new Set(['Idle']))).toBe('Idle');
    expect(resolveAvailableClip('Idle', new Set(['Idle']))).toBe('Idle');
  });
});

describe('rotation-only clip preparation', () => {
  const bones = new Set(['mixamorigHips', 'mixamorigSpine1', 'mixamorigLeftArm']);

  it('keeps only quaternion tracks and renames the clip role', () => {
    const source = clip('mixamo.com', [
      new THREE.VectorKeyframeTrack('mixamorigHips.position', [0], [0, 0, 0]),
      new THREE.VectorKeyframeTrack('mixamorigHips.scale', [0], [1, 1, 1]),
      quaternionTrack('mixamorigHips'),
      quaternionTrack('mixamorigLeftArm'),
    ]);

    const prepared = prepareCharacterClip(source, 'Walk', bones);
    expect(prepared).not.toBeNull();
    expect(prepared?.name).toBe('Walk');
    expect(prepared?.tracks.map((track) => track.name).sort()).toEqual([
      'mixamorigHips.quaternion',
      'mixamorigLeftArm.quaternion',
    ]);
  });

  it('remaps an assimp helper rotation to the base bone', () => {
    const source = clip('mixamo.com', [quaternionTrack('mixamorigSpine1_$AssimpFbx$_Rotation')]);

    const prepared = prepareCharacterClip(source, 'Run', bones);
    expect(prepared?.tracks.map((track) => track.name)).toEqual(['mixamorigSpine1.quaternion']);
  });

  it('drops unresolved targets instead of throwing', () => {
    const source = clip('mixamo.com', [
      quaternionTrack('missingBone'),
      quaternionTrack('mixamorigHips'),
    ]);

    const prepared = prepareCharacterClip(source, 'Idle', bones);
    expect(prepared?.tracks.map((track) => track.name)).toEqual(['mixamorigHips.quaternion']);
    expect(
      prepareCharacterClip(clip('mixamo.com', [quaternionTrack('missingBone')]), 'Idle', bones),
    ).toBeNull();
  });

  it('keeps the exact target when a helper remap collides with it', () => {
    const exact = quaternionTrack('mixamorigLeftArm', 2);
    const remapped = quaternionTrack('mixamorigLeftArm_$AssimpFbx$_Rotation', 3);
    const source = clip('mixamo.com', [remapped, exact]);

    const prepared = prepareCharacterClip(source, 'Walk', bones);
    const tracks = prepared?.tracks ?? [];
    expect(tracks).toHaveLength(1);
    expect(tracks[0]?.name).toBe('mixamorigLeftArm.quaternion');
    expect(tracks[0]?.times).toHaveLength(2);
  });

  it('normalizes a sole mixamo.com clip to the requested role', () => {
    const mixamo = clip('mixamo.com', [quaternionTrack('mixamorigHips')]);
    expect(findRoleClip([mixamo], 'Idle')).toBe(mixamo);

    const ambiguous = clip('mixamo.com', [], 1);
    expect(findRoleClip([mixamo, ambiguous], 'Idle')).toBeUndefined();
    expect(findRoleClip([clip('Human Armature|Walk', [])], 'Walk')?.name).toContain('Walk');
  });
});

describe('character clip set', () => {
  const bones = new Set(['mixamorigHips']);
  const idle = clip('Idle', [quaternionTrack('mixamorigHips')]);
  const walk = clip('Walk', [quaternionTrack('mixamorigHips')]);
  const run = clip('Run', [quaternionTrack('mixamorigHips')]);

  it('throws when the separate idle source has no usable Idle clip', () => {
    expect(() => prepareCharacterClips({ idle: [walk], walk: [walk], run: [run] }, bones)).toThrow(
      /Idle/,
    );
  });

  it('degrades a missing gait source to Idle', () => {
    clearPreparedCharacterClipCache();
    const prepared = prepareCharacterClips({ idle: [idle] }, bones);
    expect(prepared.Idle.name).toBe('Idle');
    expect(prepared.Walk).toBeUndefined();
    expect(prepared.Run).toBeUndefined();
    expect(availableCharacterClips(prepared)).toEqual(new Set(['Idle']));
    expect(resolveAvailableClip('Run', availableCharacterClips(prepared))).toBe('Idle');
  });

  it('caches prepared clips by preset key', () => {
    clearPreparedCharacterClipCache();
    const sources = { idle: [idle], walk: [walk], run: [run] };
    const first = getPreparedCharacterClips('remy', sources, bones);
    const second = getPreparedCharacterClips('remy', sources, bones);
    expect(second).toBe(first);
    expect(first.Walk?.name).toBe('Walk');
    expect(first.Run?.name).toBe('Run');
    clearPreparedCharacterClipCache();
  });
});
