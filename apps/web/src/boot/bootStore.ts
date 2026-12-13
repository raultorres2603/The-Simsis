import { create } from 'zustand';

/**
 * Boot progress shared between the DOM overlay and the R3F scene compiler.
 *
 * `assetRatio` is real download progress: the completed asset units plus the
 * bytes already streamed for the current one. `sceneRatio` only advances at
 * real checkpoints (materials compiled, programs linked, first steady frames),
 * never on a timer, so the bar cannot claim progress that has not happened.
 */
interface BootState {
  assetRatio: number;
  sceneRatio: number;
  ready: boolean;
  setAssetProgress: (ratio: number) => void;
  setSceneProgress: (ratio: number) => void;
  finish: () => void;
  reset: () => void;
}

const clampRatio = (value: number): number => Math.min(1, Math.max(0, value));

export const useBootStore = create<BootState>()((set) => ({
  assetRatio: 0,
  sceneRatio: 0,
  ready: false,
  setAssetProgress: (ratio) => set({ assetRatio: clampRatio(ratio) }),
  setSceneProgress: (ratio) => set({ sceneRatio: clampRatio(ratio) }),
  finish: () => set({ assetRatio: 1, sceneRatio: 1, ready: true }),
  reset: () => set({ assetRatio: 0, sceneRatio: 0, ready: false }),
}));

const ASSET_SHARE = 0.7;

/** Overall bar ratio: assets own the first 70%, scene compile the rest. */
export function bootProgress(assetRatio: number, sceneRatio: number): number {
  return clampRatio(assetRatio * ASSET_SHARE + sceneRatio * (1 - ASSET_SHARE));
}
