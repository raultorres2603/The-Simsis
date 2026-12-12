import type { MessageKey } from '@the-simsis/game-config';

/**
 * Map-generic boot preload.
 *
 * A map owns a descriptor: the heavy things it needs before its first playable
 * frame (PBR texture sets, GLTF/scene assets, environment maps, procedural
 * surface kinds). This module owns the runner and the progress channel. It never
 * imports a map, a scene, or a Plaza path; Plaza is just one entry in the map
 * registry.
 *
 * The same per-asset and per-group entry points are the future streaming hook:
 * a caller can preload one group while the player is already in another map.
 * Streaming itself is not built here.
 */

export type MapAssetGroup = 'texture' | 'model' | 'environment' | 'audio' | 'other';

export interface MapAsset {
  /** Stable id for progress reports and future per-asset streaming callers. */
  readonly id: string;
  /** Same-origin URL the loader fetches. */
  readonly url: string;
  /** Coarse category, useful for progress detail and selective preloading. */
  readonly group: MapAssetGroup;
}

export interface MapDescriptor {
  readonly id: string;
  /** Locale key the loading screen shows while this map preloads. */
  readonly labelKey: MessageKey;
  readonly assets: readonly MapAsset[];
  /** Procedural generators (from `textures.ts`) this map wants warmed. */
  readonly procedural?: readonly string[];
}

export interface MapPreloadProgress {
  /** 0..1 over the whole descriptor; monotonic within a run. */
  readonly ratio: number;
  readonly completed: number;
  readonly total: number;
  /** Asset or procedural id currently streaming, when the unit is byte-based. */
  readonly current: string | null;
}

export type MapAssetLoader = (
  asset: MapAsset,
  context: {
    readonly signal?: AbortSignal;
    /** 0..1 within this asset, called as bytes arrive. */
    readonly onProgress: (fraction: number) => void;
  },
) => Promise<number | void>;

export type MapProceduralLoader = (kind: string) => void | Promise<void>;

export interface MapPreloadOptions {
  readonly onProgress?: (progress: MapPreloadProgress) => void;
  readonly signal?: AbortSignal;
  /** Override for tests; defaults to streaming `fetch` into the HTTP cache. */
  readonly loadAsset?: MapAssetLoader;
  /** Override for tests; defaults to `warmProceduralSurface`. */
  readonly loadProcedural?: MapProceduralLoader;
  readonly concurrency?: number;
}

export interface MapPreloadResult {
  readonly mapId: string;
  readonly total: number;
  readonly completed: number;
  readonly failed: readonly string[];
  readonly bytes: number;
  readonly durationMs: number;
}

const DEFAULT_CONCURRENCY = 6;

/** Streams one URL into the HTTP cache while reporting real byte progress. */
export const fetchMapAsset: MapAssetLoader = async (asset, { signal, onProgress }) => {
  const response = await fetch(asset.url, {
    cache: 'force-cache',
    credentials: 'same-origin',
    signal,
  });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);

  const declared = Number(response.headers.get('content-length') ?? 0);
  if (!response.body) {
    const buffer = await response.arrayBuffer();
    onProgress(1);
    return buffer.byteLength;
  }

  const reader = response.body.getReader();
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
    onProgress(declared > 0 ? Math.min(0.99, received / declared) : 0.5);
  }
  onProgress(1);
  return received;
};

/**
 * Loads one asset through the shared loader contract. Exported for a future
 * streaming caller; the boot runner uses the same path.
 */
export async function loadMapAsset(
  asset: MapAsset,
  options: Pick<MapPreloadOptions, 'signal' | 'loadAsset'> & {
    onProgress?: (fraction: number) => void;
  } = {},
): Promise<number | void> {
  const loader = options.loadAsset ?? fetchMapAsset;
  return loader(asset, {
    signal: options.signal,
    onProgress: options.onProgress ?? (() => {}),
  });
}

/**
 * Preloads every asset and procedural kind in a descriptor with real progress.
 * Assets stream with bounded concurrency; procedural work runs one kind at a
 * time so it cannot create a main-thread spike of its own.
 */
export async function preloadMap(
  descriptor: MapDescriptor,
  options: MapPreloadOptions = {},
): Promise<MapPreloadResult> {
  const startedAt = performance.now();
  const loader = options.loadAsset ?? fetchMapAsset;
  const loadProcedural = options.loadProcedural;
  const procedural = loadProcedural ? (descriptor.procedural ?? []) : [];
  const total = descriptor.assets.length + procedural.length;
  const fractions = new Map<string, number>();
  const failed: string[] = [];
  let completed = 0;
  let bytes = 0;

  const emit = (current: string | null = null) => {
    let streamed = 0;
    for (const fraction of fractions.values()) streamed += fraction;
    options.onProgress?.({
      ratio: total === 0 ? 1 : Math.min(1, (completed + streamed) / total),
      completed,
      total,
      current,
    });
  };

  const queue = [...descriptor.assets];
  const runWorker = async (): Promise<void> => {
    for (;;) {
      const asset = queue.shift();
      if (!asset) return;
      try {
        const transferred = await loader(asset, {
          signal: options.signal,
          onProgress: (fraction) => {
            fractions.set(asset.id, Math.max(0, Math.min(1, fraction)));
            emit(asset.id);
          },
        });
        if (typeof transferred === 'number') bytes += transferred;
      } catch (error) {
        if (options.signal?.aborted) return;
        failed.push(asset.id);
        if (import.meta.env.DEV) {
          console.warn(`[map:${descriptor.id}] preload failed: ${asset.url}`, error);
        }
      } finally {
        fractions.delete(asset.id);
        completed += 1;
        emit();
      }
    }
  };

  const concurrency = Math.max(1, options.concurrency ?? DEFAULT_CONCURRENCY);
  await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, () => runWorker()));

  for (const kind of procedural) {
    if (options.signal?.aborted) break;
    try {
      await loadProcedural?.(kind);
    } catch (error) {
      failed.push(kind);
      if (import.meta.env.DEV) {
        console.warn(`[map:${descriptor.id}] procedural preload failed: ${kind}`, error);
      }
    } finally {
      completed += 1;
      emit();
    }
  }

  if (total > 0) options.onProgress?.({ ratio: 1, completed: total, total, current: null });

  return {
    mapId: descriptor.id,
    total,
    completed,
    failed,
    bytes,
    durationMs: Math.round(performance.now() - startedAt),
  };
}

/** Preloads one group only; the hook point for future streaming callers. */
export async function preloadMapGroup(
  descriptor: MapDescriptor,
  group: MapAssetGroup,
  options: MapPreloadOptions = {},
): Promise<MapPreloadResult> {
  const assets = descriptor.assets.filter((asset) => asset.group === group);
  return preloadMap({ ...descriptor, assets, procedural: [] }, options);
}
