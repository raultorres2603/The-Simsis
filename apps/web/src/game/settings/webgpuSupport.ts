/**
 * Whether WebGPU can draw the game here, asked before any canvas is touched and before its code is
 * downloaded. three would also accept a software adapter or one without the core features.
 */
import { WebGPUFailure } from './rendererBackend';

export type PowerPreference = 'high-performance' | 'low-power';

interface AdapterLike {
  /** Where browsers had it first. */
  readonly isFallbackAdapter?: boolean;
  readonly info?: { readonly isFallbackAdapter?: boolean };
}

/** The part of `navigator.gpu` the check needs. */
export interface GpuLike {
  requestAdapter(options?: { powerPreference?: PowerPreference }): Promise<AdapterLike | null>;
}

const browserGpu = (): GpuLike | undefined =>
  (globalThis.navigator as { gpu?: GpuLike } | undefined)?.gpu;

/** Throws a `WebGPUFailure` when WebGPU cannot be used. */
export async function assertWebGPUSupport(
  powerPreference: PowerPreference,
  gpu: GpuLike | undefined = browserGpu(),
): Promise<void> {
  if (!gpu) throw new WebGPUFailure('no-webgpu', 'This browser does not expose WebGPU.');
  let adapter: AdapterLike | null;
  try {
    // Without a feature level the browser only answers with an adapter that has the core features.
    adapter = await gpu.requestAdapter({ powerPreference });
  } catch (error) {
    throw new WebGPUFailure('no-adapter', `The adapter request failed: ${String(error)}`);
  }
  if (!adapter) throw new WebGPUFailure('no-adapter', 'No WebGPU adapter is available.');
  if (adapter.info?.isFallbackAdapter ?? adapter.isFallbackAdapter) {
    throw new WebGPUFailure('software', 'The only WebGPU adapter is a software one.');
  }
}
