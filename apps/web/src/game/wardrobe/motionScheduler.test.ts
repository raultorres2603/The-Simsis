import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { spendOnSheets } from '../cloth/sheetClock';
import type { GraphicsSetting } from '../settings/GraphicsConfig';
import { motionSchedulerFor, registerMotionClient } from './motionScheduler';
import { getWardrobeQuality } from './wardrobeQuality';

/** A row of characters in a dress before the camera, the own one the last and farthest. */
function crowd(count: number, setting: GraphicsSetting) {
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  const scheduler = motionSchedulerFor(camera);
  const clients = Array.from({ length: count }, (_, i) => {
    const object = new THREE.Object3D();
    object.position.set(0, -0.9, -2 - i * 0.5);
    const { client } = registerMotionClient(scheduler, object, i === count - 1);
    client.stats.clothParticles = 128;
    return client;
  });
  let stamp = 0;
  /** Frames in which each character with cloth takes these milliseconds, and the sheets theirs. */
  const run = (frames: number, msOfOthers: number, msSheets = 0, msOfOwn = msOfOthers) => {
    for (let i = 0; i < frames; i += 1) {
      scheduler.refresh(camera, (stamp += 1), setting, 0);
      spendOnSheets(msSheets);
      for (const { clothAllowed, local } of clients)
        if (clothAllowed) scheduler.spendCloth(local ? msOfOwn : msOfOthers);
    }
    return clients.filter(({ clothAllowed }) => clothAllowed);
  };
  return { clients, run };
}

describe('budget of the cloth', () => {
  it.each(['low', 'medium', 'high', 'ultra'] as const)('keeps to the characters of %s', (tier) => {
    const { clients, run } = crowd(12, tier);
    const moving = run(1, 0.01);
    expect(moving).toHaveLength(getWardrobeQuality(tier).maxClothCharacters);
    if (moving.length > 0) expect(moving).toContain(clients.at(-1));
  });

  it('drops the farthest characters first when the frame has no time, never the own one', () => {
    const { clients, run } = crowd(12, 'ultra');
    const moving = run(400, 0.4);
    expect(moving.length * 0.4).toBeLessThanOrEqual(1);
    expect(moving).toEqual([...clients.slice(0, moving.length - 1), clients.at(-1)]);
    expect(run(400, 5)).toEqual([clients.at(-1)]);
  });

  it('leaves the others less time while curtains move', () => {
    const { clients, run } = crowd(12, 'ultra');
    const usual = run(400, 0.2).length;
    const moving = run(400, 0.2, 0.5);
    expect(moving.length).toBeLessThan(usual);
    expect(moving.length * 0.2).toBeLessThanOrEqual(0.5);
    expect(moving).toContain(clients.at(-1));
  });

  it('knows that the cloth of the others is simpler and takes less', () => {
    const { clients, run } = crowd(12, 'high');
    clients.at(-1)!.stats.clothParticles = 200;
    run(400, 5);
    expect(run(400, 0.32, 0, 0.5)).toHaveLength(2);
  });

  it('brings them back when there is time again', () => {
    const { run } = crowd(12, 'ultra');
    run(400, 0.4);
    expect(run(1200, 0.05)).toHaveLength(getWardrobeQuality('ultra').maxClothCharacters);
  });
});
