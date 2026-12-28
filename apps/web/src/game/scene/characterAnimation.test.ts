import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  WAVE_FRESH_MS,
  IDLE_WAVE_ARBITRATION,
  advanceWavePlayback,
  arbitrateWave,
  clearPreparedCharacterClipCache,
  findRoleClip,
  getPreparedCharacterClips,
  isOneShotActionClip,
  prepareCharacterClip,
  prepareCharacterClips,
  type WaveArbitrationState,
  usedPart,
} from './characterAnimation';

function quaternionTrack(name: string, keys = 2): THREE.QuaternionKeyframeTrack {
  const times = Array.from({ length: keys }, (_, index) => index);
  const values = Array.from({ length: keys }, () => [0, 0, 0, 1]).flat();
  return new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, times, values);
}

function clip(name: string, tracks: THREE.KeyframeTrack[], duration = 1): THREE.AnimationClip {
  return new THREE.AnimationClip(name, duration, tracks);
}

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

describe('hips that sway', () => {
  const bones = new Set(['mixamorigHips']);
  const source = clip('Walk', [
    quaternionTrack('mixamorigHips'),
    new THREE.VectorKeyframeTrack('mixamorigHips.position', [0, 1], [0, 0, 0, 0.02, -0.1, 0]),
  ]);

  it('turns the shares of the file into the place of the hips of this body', () => {
    const rest = new THREE.Vector3(1, 90, 2);
    const prepared = prepareCharacterClip(source, 'Walk', bones, rest);
    const track = prepared?.tracks.find(({ name }) => name === 'mixamorigHips.position');
    [1, 90, 2, 1 + 1.8, 81, 2].forEach((value, i) =>
      expect(track?.values[i]).toBeCloseTo(value, 4),
    );
  });
});

describe('character clip set', () => {
  const bones = new Set(['mixamorigHips']);
  const idle = clip('Idle', [quaternionTrack('mixamorigHips')]);
  const walk = clip('Walk', [quaternionTrack('mixamorigHips')]);
  const run = clip('Run', [quaternionTrack('mixamorigHips')]);

  it('throws when the separate idle source has no usable Idle clip', () => {
    expect(() => prepareCharacterClips({ idle: [walk], locomotion: [walk, run] }, bones)).toThrow(
      /Idle/,
    );
  });

  it('leaves out the walking clips that are missing or have no usable tracks', () => {
    const broken = clip('Run', [quaternionTrack('elsewhere')]);
    const prepared = prepareCharacterClips({ idle: [idle], locomotion: [walk, broken] }, bones);
    expect(prepared.Idle.name).toBe('Idle');
    expect([...prepared.locomotion.keys()]).toEqual(['Walk']);
    expect(prepareCharacterClips({ idle: [idle] }, bones).locomotion.size).toBe(0);
  });

  it('caches prepared clips by preset key', () => {
    clearPreparedCharacterClipCache();
    const sources = { idle: [idle], locomotion: [walk, run] };
    const first = getPreparedCharacterClips('remy', sources, bones);
    expect(getPreparedCharacterClips('remy', sources, bones)).toBe(first);
    expect(first.locomotion.get('Run')?.name).toBe('Run');
    clearPreparedCharacterClipCache();
  });

  it('finds a Wave clip from a sole mixamo.com clip', () => {
    const mixamo = clip('mixamo.com', [quaternionTrack('mixamorigHips')]);
    expect(findRoleClip([mixamo], 'Wave')).toBe(mixamo);
  });

  it('takes only the upper body of the clips that stand like a fighter', () => {
    const source = clip('IdleArmsFolded', [
      quaternionTrack('mixamorigHips'),
      quaternionTrack('mixamorigLeftFoot'),
      quaternionTrack('mixamorigLeftArm'),
    ]);
    const names = (used: THREE.AnimationClip) => used.tracks.map((track) => track.name);
    expect(names(usedPart(source, 'IdleArmsFolded'))).toEqual(['mixamorigLeftArm.quaternion']);
    expect(names(usedPart(source, 'IdleShift'))).toHaveLength(3);
  });
});

describe('action overlay mapping', () => {
  it('marks the transition and wave clips as one-shot', () => {
    expect(isOneShotActionClip('Wave')).toBe(true);
    expect(isOneShotActionClip('SitDown')).toBe(true);
    expect(isOneShotActionClip('StandUp')).toBe(true);
    expect(isOneShotActionClip('Sitting')).toBe(false);
    expect(isOneShotActionClip('Talking')).toBe(false);
    expect(isOneShotActionClip('SittingTalking')).toBe(false);
    expect(isOneShotActionClip('Idle')).toBe(false);
  });

  it('prepares every action role from a synthetic mixamo clip', () => {
    const bones = new Set(['mixamorigHips']);
    for (const role of ['SitDown', 'Sitting', 'StandUp', 'Talking', 'SittingTalking'] as const) {
      const source = clip('mixamo.com', [quaternionTrack('mixamorigHips')]);
      const prepared = prepareCharacterClip(source, role, bones);
      expect(prepared?.name).toBe(role);
      expect(prepared?.tracks).toHaveLength(1);
    }
  });
});

describe('wave trigger arbitration', () => {
  const conditions = {
    now: 10_000,
    overlayActive: false,
    actionReady: true,
    activeLod: true,
    moving: false,
  };

  function evaluate(
    state: WaveArbitrationState,
    revision: number | null,
    overrides: Partial<typeof conditions> = {},
    receivedAt = 9_900,
  ) {
    return arbitrateWave(state, {
      ...conditions,
      ...overrides,
      incoming: revision === null ? null : { revision, receivedAt },
    });
  }

  it('starts revision 1 present on the first mount when fresh', () => {
    const result = evaluate(IDLE_WAVE_ARBITRATION, 1);
    expect(result.start).toBe(true);
    expect(result.state.lastRevision).toBe(1);
    expect(result.state.pendingRevision).toBe(0);
  });

  it('consumes a stale revision on mount without replaying', () => {
    const result = evaluate(IDLE_WAVE_ARBITRATION, 1, {}, 10_000 - WAVE_FRESH_MS - 1);
    expect(result.start).toBe(false);
    expect(result.state.lastRevision).toBe(1);

    // A later mount/LOD return never replays the consumed revision.
    const remount = evaluate(IDLE_WAVE_ARBITRATION, 1, {}, 9_000);
    expect(remount.start).toBe(false);
    expect(remount.state.lastRevision).toBe(1);
  });

  it('keeps a fresh blocked revision pending and starts on release', () => {
    const blocked = evaluate(IDLE_WAVE_ARBITRATION, 1, { overlayActive: true });
    expect(blocked.start).toBe(false);
    expect(blocked.state.pendingRevision).toBe(1);
    expect(blocked.state.lastRevision).toBe(0);

    const released = arbitrateWave(blocked.state, {
      ...conditions,
      now: 10_200,
      incoming: null,
    });
    expect(released.start).toBe(true);
    expect(released.state.lastRevision).toBe(1);
  });

  it('expires a blocked revision after the freshness window', () => {
    const blocked = evaluate(IDLE_WAVE_ARBITRATION, 1, { overlayActive: true }, 9_900);
    expect(blocked.state.pendingRevision).toBe(1);

    const expired = arbitrateWave(blocked.state, {
      ...conditions,
      now: 9_900 + WAVE_FRESH_MS + 1,
      incoming: null,
    });
    expect(expired.start).toBe(false);
    expect(expired.state.lastRevision).toBe(1);
    expect(expired.state.pendingRevision).toBe(0);

    const later = arbitrateWave(expired.state, {
      ...conditions,
      now: 20_000,
      incoming: null,
    });
    expect(later.start).toBe(false);
  });

  it('keeps a pending Wave while LOD is low or the clip is missing, then starts', () => {
    const lowLod = evaluate(IDLE_WAVE_ARBITRATION, 1, { activeLod: false });
    expect(lowLod.start).toBe(false);
    expect(lowLod.state.pendingRevision).toBe(1);

    const clipMissing = arbitrateWave(lowLod.state, {
      ...conditions,
      now: 10_100,
      actionReady: false,
      incoming: null,
    });
    expect(clipMissing.start).toBe(false);
    expect(clipMissing.state.pendingRevision).toBe(1);

    const ready = arbitrateWave(clipMissing.state, {
      ...conditions,
      now: 10_200,
      incoming: null,
    });
    expect(ready.start).toBe(true);
  });

  it('drops a Wave received while moving instead of deferring it', () => {
    const result = evaluate(IDLE_WAVE_ARBITRATION, 1, { moving: true });
    expect(result.start).toBe(false);
    expect(result.state.lastRevision).toBe(1);
    expect(result.state.pendingRevision).toBe(0);
  });

  it('replaces an older pending Wave with a newer revision', () => {
    const first = evaluate(IDLE_WAVE_ARBITRATION, 1, { overlayActive: true }, 9_900);
    expect(first.state.pendingRevision).toBe(1);

    const second = evaluate(first.state, 2, { overlayActive: true }, 9_950);
    expect(second.state.pendingRevision).toBe(2);
    expect(second.state.lastRevision).toBe(0);

    const released = arbitrateWave(second.state, {
      ...conditions,
      now: 10_100,
      incoming: null,
    });
    expect(released.start).toBe(true);
    expect(released.state.lastRevision).toBe(2);
  });

  it('ignores an older revision after a newer one was consumed', () => {
    const consumed = evaluate(IDLE_WAVE_ARBITRATION, 2);
    expect(consumed.start).toBe(true);

    const stale = evaluate(consumed.state, 1);
    expect(stale.start).toBe(false);
    expect(stale.state.lastRevision).toBe(2);
  });
});

describe('wave playback state', () => {
  it('returns the same state when inactive', () => {
    const state = { active: false, elapsed: 0 } as const;
    expect(advanceWavePlayback(state, false, 0.016, 4.73)).toBe(state);
  });

  it('cancels on movement', () => {
    const state = { active: true, elapsed: 1.0 };
    const result = advanceWavePlayback(state, true, 0.016, 4.73);
    expect(result).toEqual({ active: false, elapsed: 0 });
  });

  it('advances elapsed time while stationary', () => {
    const state = { active: true, elapsed: 1.0 };
    const result = advanceWavePlayback(state, false, 0.04, 4.73);
    expect(result.active).toBe(true);
    expect(result.elapsed).toBeCloseTo(1.04, 6);
  });

  it('finishes when elapsed reaches duration', () => {
    const state = { active: true, elapsed: 4.7 };
    const result = advanceWavePlayback(state, false, 0.1, 4.73);
    expect(result).toEqual({ active: false, elapsed: 0 });
  });

  it('clamps delta to [0, 0.05]', () => {
    const state = { active: true, elapsed: 0 };
    // Negative delta
    expect(advanceWavePlayback(state, false, -1, 4.73).elapsed).toBe(0);
    // Large delta (tab-stall catch-up)
    const clamped = advanceWavePlayback(state, false, 1.0, 4.73);
    expect(clamped.elapsed).toBeCloseTo(0.05, 6);
  });

  it('treats non-finite and non-positive durations as finished', () => {
    const state = { active: true, elapsed: 1.0 };
    expect(advanceWavePlayback(state, false, 0.016, NaN)).toEqual({ active: false, elapsed: 0 });
    expect(advanceWavePlayback(state, false, 0.016, 0)).toEqual({ active: false, elapsed: 0 });
    expect(advanceWavePlayback(state, false, 0.016, -1)).toEqual({ active: false, elapsed: 0 });
  });
});
