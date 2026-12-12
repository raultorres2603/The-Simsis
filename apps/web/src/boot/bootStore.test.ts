import { beforeEach, describe, expect, it } from 'vitest';
import { bootProgress, useBootStore } from './bootStore';

describe('bootProgress', () => {
  it('reserves the first 70% for asset bytes and the rest for the scene', () => {
    expect(bootProgress(0, 0)).toBe(0);
    expect(bootProgress(1, 0)).toBeCloseTo(0.7);
    expect(bootProgress(1, 1)).toBe(1);
  });

  it('clamps out-of-range ratios', () => {
    expect(bootProgress(-1, -1)).toBe(0);
    expect(bootProgress(2, 2)).toBe(1);
  });
});

describe('useBootStore', () => {
  beforeEach(() => {
    useBootStore.getState().reset();
  });

  it('stores clamped asset and scene progress', () => {
    useBootStore.getState().setAssetProgress(0.5);
    useBootStore.getState().setSceneProgress(1.7);
    expect(useBootStore.getState().assetRatio).toBe(0.5);
    expect(useBootStore.getState().sceneRatio).toBe(1);
  });

  it('finish marks every stage complete', () => {
    useBootStore.getState().finish();
    expect(useBootStore.getState()).toMatchObject({ assetRatio: 1, sceneRatio: 1, ready: true });
  });
});
