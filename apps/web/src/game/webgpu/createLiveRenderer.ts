/**
 * Opt-in `WebGPURenderer` for the live game (`?renderer=webgpu`, see
 * `docs/specs/webgpu-live-effects.md`). Loaded lazily, so the default WebGL
 * bundle never contains `three/webgpu`.
 *
 * - Node material patches (water, planar reflections) are installed before the
 *   first build.
 * - The direct canvas output of the Low tier is registered (`displayOutput.ts`).
 * - `canvas.dataset.renderer` names the back end that actually runs:
 *   `webgpu`, or `webgpu-webgl2-fallback` when the browser has no WebGPU.
 * - Uncaptured GPU errors are counted in `canvas.dataset.gpuErrors` and each one is
 *   logged, so a verification run can assert zero errors.
 * - Before it touches the canvas, it checks that the browser exposes WebGPU and
 *   an adapter. If not, it throws `WebGPUUnavailableError` and the caller
 *   starts the default WebGL renderer on the same canvas.
 * - A lost device sets `canvas.dataset.deviceLost` and calls `onFailure`, which
 *   switches the live canvas to WebGL (`liveRendererFactory.ts`).
 * - Before that switch, and on `dispose()`, integer vertex arrays that the
 *   WebGPU back end widened on shared models get their original type back, so
 *   WebGL (or the next WebGPU renderer) sees the arrays the models loaded with.
 * - `dispose()` unconfigures the canvas before three destroys the device, so
 *   the replacement canvas keeps receiving animation frames.
 */
import { WebGPURenderer } from 'three/webgpu';
import { WebGPUUnavailableError, registerDisplayOutput } from '../settings/rendererBackend';
import { createDisplayOutput } from './displayOutput';
import { installNodeMaterialPatches } from './nodeMaterialPatches';

/** The part of `navigator.gpu` the availability check needs. */
interface GpuLike {
  requestAdapter(options?: {
    powerPreference?: 'high-performance' | 'low-power';
    featureLevel?: string;
  }): Promise<unknown>;
}

/** Throws `WebGPUUnavailableError` when WebGPU cannot start. Does not touch any canvas. */
export async function assertWebGPUAvailable(
  powerPreference: 'high-performance' | 'low-power',
  gpu: GpuLike | undefined = (globalThis.navigator as { gpu?: GpuLike } | undefined)?.gpu,
): Promise<void> {
  if (!gpu) throw new WebGPUUnavailableError('This browser does not expose WebGPU.');
  let adapter: unknown;
  try {
    // Same options as three's WebGPU back end.
    adapter = await gpu.requestAdapter({ powerPreference, featureLevel: 'compatibility' });
  } catch (error) {
    throw new WebGPUUnavailableError(
      `The WebGPU adapter request failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (!adapter) throw new WebGPUUnavailableError('No WebGPU adapter is available.');
}

export async function createLiveRenderer(
  canvas: unknown,
  powerPreference: 'high-performance' | 'low-power',
  onFailure: (reason: string) => void,
): Promise<WebGPURenderer> {
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new WebGPUUnavailableError('The WebGPU renderer needs an HTML canvas.');
  }
  await assertWebGPUAvailable(powerPreference);
  const renderer = new WebGPURenderer({ canvas, antialias: true, powerPreference });
  installNodeMaterialPatches(renderer);
  registerDisplayOutput(renderer, createDisplayOutput(renderer));

  let errors = 0;
  canvas.dataset.gpuErrors = '0';
  // Typed as a string, but r187 passes `{ api, type, message }`.
  renderer.onError = (info: unknown) => {
    errors += 1;
    canvas.dataset.gpuErrors = String(errors);
    const detail = info as { type?: string; message?: string } | string;
    console.error(
      typeof detail === 'string'
        ? `[webgpu] ${detail}`
        : `[webgpu] ${detail.type}: ${detail.message}`,
    );
  };
  const restoreVertexArrays = trackWidenedVertexArrays(
    renderer.backend as unknown as WidenedArrayBackend,
  );
  const handleDeviceLost = renderer.onDeviceLost.bind(renderer);
  renderer.onDeviceLost = (info) => {
    canvas.dataset.deviceLost = info.reason ?? 'unknown';
    handleDeviceLost(info);
    // The WebGL canvas that replaces this one reuses the cached models.
    restoreVertexArrays();
    onFailure(`The WebGPU device was lost (${info.reason ?? 'unknown'}): ${info.message}`);
  };

  // A rejected start leaves the renderer undisposed on purpose: three's
  // dispose() would start initialisation again. The canvas is replaced instead.
  await renderer.init();
  const webgpuBackend =
    'isWebGPUBackend' in renderer.backend && renderer.backend.isWebGPUBackend === true;
  canvas.dataset.renderer = webgpuBackend ? 'webgpu' : 'webgpu-webgl2-fallback';
  // A later renderer (GPU adapter change, hot reload) must see the original
  // arrays, or it records nothing and a later device loss breaks WebGL.
  restoreOnDispose(renderer, restoreVertexArrays);
  if (webgpuBackend) releaseCanvasOnDispose(renderer, canvas);
  return renderer;
}

/** Runs `restore` once the renderer's own `dispose()` has finished, even if it failed. */
export function restoreOnDispose(
  renderer: Pick<WebGPURenderer, 'dispose'>,
  restore: () => void,
): void {
  const dispose = renderer.dispose.bind(renderer);
  renderer.dispose = async () => {
    try {
      await dispose();
    } finally {
      restore();
    }
  };
}

type IntegerArray = Int8Array | Int16Array | Int32Array | Uint8Array | Uint16Array | Uint32Array;
type IntegerArrayConstructor = new (source: ArrayLike<number>) => IntegerArray;

/** Something that owns a vertex array: a `BufferAttribute` or an `InterleavedBuffer`. */
interface ArrayOwner {
  array: ArrayLike<number>;
}

/** The parts of three's `WebGPUBackend` that `trackWidenedVertexArrays` needs. */
export interface WidenedArrayBackend {
  attributeUtils?: { createAttribute(attribute: unknown, usage: number): void };
  getBufferAttribute(attribute: unknown): ArrayOwner;
}

/**
 * three's WebGPU back end replaces some narrow integer vertex arrays (for
 * example a model's 16 bit `skinIndex`) with wider copies on the shared
 * attribute and keeps them. WebGL binds 32 bit integers as integer attributes,
 * which the float `skinIndex` input of the WebGL shaders rejects, so skinned
 * models do not draw after a switch to WebGL. This records each widened array;
 * the returned function puts the original integer type back. It runs when the
 * device is lost and when the renderer is disposed.
 */
export function trackWidenedVertexArrays(backend: WidenedArrayBackend): () => void {
  const utils = backend.attributeUtils;
  if (!utils) return () => {};
  const widened = new Set<{
    owner: WeakRef<ArrayOwner>;
    wide: WeakRef<IntegerArray>;
    narrow: IntegerArrayConstructor;
  }>();
  const create = utils.createAttribute.bind(utils);
  utils.createAttribute = (attribute, usage) => {
    const owner = backend.getBufferAttribute(attribute);
    const before = owner.array;
    create(attribute, usage);
    if (owner.array !== before) {
      widened.add({
        owner: new WeakRef(owner),
        wide: new WeakRef(owner.array as IntegerArray),
        narrow: before.constructor as IntegerArrayConstructor,
      });
    }
  };
  return () => {
    for (const { owner, wide, narrow } of widened) {
      const current = owner.deref();
      const array = wide.deref();
      // Values came from the narrow type, so they fit it again.
      if (current && array && current.array === array) current.array = new narrow(array);
    }
    widened.clear();
  };
}

/** The part of `GPUCanvasContext` that `releaseCanvasOnDispose` needs. */
interface ConfigurableContext {
  unconfigure(): void;
}

/**
 * three's `dispose()` destroys the GPU device but leaves the canvas configured
 * with it. Firefox then stops `requestAnimationFrame` for the whole page, so
 * the canvas that replaces this one (a remount after a device loss, or a GPU
 * adapter change) never draws. Unconfiguring the canvas first avoids that.
 */
export function releaseCanvasOnDispose(
  renderer: Pick<WebGPURenderer, 'dispose'>,
  canvas: Pick<HTMLCanvasElement, 'getContext'>,
): void {
  const dispose = renderer.dispose.bind(renderer);
  renderer.dispose = () => {
    try {
      // The canvas already holds this renderer's WebGPU context; this returns it.
      (canvas.getContext('webgpu') as ConfigurableContext | null)?.unconfigure();
    } catch (error) {
      console.warn('[webgpu] Could not release the canvas context.', error);
    }
    return dispose();
  };
}
