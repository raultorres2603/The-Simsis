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
  /** Another engine is starting in a map that was already on screen (TASK-105). */
  restarting: boolean;
  setAssetProgress: (ratio: number) => void;
  /** Only goes forward: after the limit of the boot, a compile that is still running reports less. */
  setSceneProgress: (ratio: number) => void;
  /** The canvas was replaced: the scene has to compile again. */
  restartScene: () => void;
  finish: () => void;
  reset: () => void;
}

const clampRatio = (value: number): number => Math.min(1, Math.max(0, value));

export const useBootStore = create<BootState>()((set) => ({
  assetRatio: 0,
  sceneRatio: 0,
  ready: false,
  restarting: false,
  setAssetProgress: (ratio) => set({ assetRatio: clampRatio(ratio) }),
  setSceneProgress: (ratio) =>
    set((state) => ({
      sceneRatio: Math.max(state.sceneRatio, clampRatio(ratio)),
      restarting: state.restarting && ratio < 1,
    })),
  restartScene: () =>
    set((state) => ({
      sceneRatio: 0,
      restarting: state.restarting || (state.assetRatio >= 1 && state.sceneRatio >= 1),
    })),
  finish: () => set({ assetRatio: 1, sceneRatio: 1, ready: true, restarting: false }),
  reset: () => set({ assetRatio: 0, sceneRatio: 0, ready: false, restarting: false }),
}));

const ASSET_SHARE = 0.7;

/** Overall bar ratio: assets own the first 70%, scene compile the rest. */
export function bootProgress(assetRatio: number, sceneRatio: number): number {
  return clampRatio(assetRatio * ASSET_SHARE + sceneRatio * (1 - ASSET_SHARE));
}
