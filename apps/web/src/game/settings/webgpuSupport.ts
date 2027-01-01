/**
 * Which graphics card draws with WebGPU, and whether any can. Asked before the canvas of the game is
 * touched and before the code of WebGPU is downloaded. three would also accept a software adapter or
 * one without the core features.
 */
import { canDrawOnPage, type ProbedAdapter } from './adapterProbe';
import { WebGPUFailure } from './rendererBackend';

export type PowerPreference = 'high-performance' | 'low-power';

interface AdapterLike {
  /** Where browsers had it first. */
  readonly isFallbackAdapter?: boolean;
  readonly info?: {
    readonly isFallbackAdapter?: boolean;
    readonly vendor?: string;
    readonly architecture?: string;
    readonly device?: string;
  };
}

/** The part of `navigator.gpu` the choice needs. */
export interface GpuLike {
  requestAdapter(options?: { powerPreference?: PowerPreference }): Promise<AdapterLike | null>;
}

const browserGpu = (): GpuLike | undefined =>
  (globalThis.navigator as { gpu?: GpuLike } | undefined)?.gpu;

const isSoftware = (adapter: AdapterLike): boolean =>
  adapter.info?.isFallbackAdapter ?? adapter.isFallbackAdapter ?? false;

const cardOf = ({ info }: AdapterLike): string =>
  [info?.vendor, info?.architecture, info?.device].join('|');

/** Throws a `WebGPUFailure` when this preference gives no graphics card. */
async function requestCard(gpu: GpuLike, powerPreference: PowerPreference): Promise<AdapterLike> {
  let adapter: AdapterLike | null;
  try {
    // Without a feature level the browser only answers with an adapter that has the core features.
    adapter = await gpu.requestAdapter({ powerPreference });
  } catch (error) {
    throw new WebGPUFailure('no-adapter', `The adapter request failed: ${String(error)}`);
  }
  if (!adapter) throw new WebGPUFailure('no-adapter', 'No WebGPU adapter is available.');
  if (isSoftware(adapter)) {
    throw new WebGPUFailure('software', 'The only WebGPU adapter is a software one.');
  }
  return adapter;
}

/**
 * The preference to start WebGPU with. Who asks for the fast card gets the dedicated one when the
 * device has two and that one can draw on the page, and the integrated one otherwise. With a single
 * card there is nothing to choose and nothing is tried. Throws a `WebGPUFailure` without a card.
 */
export async function chooseWebGPUCard(
  wanted: PowerPreference,
  gpu: GpuLike | undefined = browserGpu(),
  canDraw: (adapter: AdapterLike) => Promise<boolean> = (adapter) =>
    canDrawOnPage(adapter as ProbedAdapter),
): Promise<PowerPreference> {
  if (!gpu) throw new WebGPUFailure('no-webgpu', 'This browser does not expose WebGPU.');
  if (wanted === 'low-power') {
    await requestCard(gpu, 'low-power');
    return 'low-power';
  }
  const [fast, frugal] = await Promise.allSettled([
    requestCard(gpu, 'high-performance'),
    requestCard(gpu, 'low-power'),
  ]);
  if (frugal.status === 'rejected') {
    if (fast.status === 'rejected') throw fast.reason;
    return 'high-performance';
  }
  if (fast.status === 'rejected') return 'low-power';
  const hasOneCard = cardOf(fast.value) === cardOf(frugal.value);
  return hasOneCard || (await canDraw(fast.value)) ? 'high-performance' : 'low-power';
}
