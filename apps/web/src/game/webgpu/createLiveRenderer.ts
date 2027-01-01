/**
 * The `WebGPURenderer` of the live game (TASK-105, `docs/specs/webgpu-live-effects.md`). Loaded
 * lazily, after `settings/webgpuSupport.ts` found an adapter, so who plays with WebGL never
 * downloads `three/webgpu`.
 *
 * - Node material patches are installed before the first build.
 * - The direct canvas output of the Low tier is registered (`displayOutput.ts`).
 * - `canvas.dataset.renderer` is `webgpu` once it draws. three would swap a back end that fails for
 *   its own WebGL 2 one; that way is closed, because the game falls back to `WebGLRenderer`.
 * - Uncaptured GPU errors are counted in `canvas.dataset.gpuErrors` and each one is
 *   logged, so a verification run can assert zero errors.
 * - A lost device sets `canvas.dataset.deviceLost` and calls `onLost`, which
 *   switches the live canvas to WebGL (`liveRendererFactory.ts`).
 * - `dispose()` unconfigures the canvas before three destroys the device, so
 *   the replacement canvas keeps receiving animation frames.
 */
import { WebGPURenderer } from 'three/webgpu';
import { onLeafMatArrival } from '../scene/foliageSurface/leafMat';
import { registerDisplayOutput } from '../settings/rendererBackend';
import type { PowerPreference } from '../settings/webgpuSupport';
import { compileCoversAtOnce, type CompilingBackend } from './coversFirst';
import { createDisplayOutput } from './displayOutput';
import { forgetRemovedObjects, type DrawRecords } from './forgetRemoved';
import { keepNarrowVertexArrays, type UploadingBackend } from './narrowVertexArrays';
import { installNodeMaterialPatches } from './nodeMaterialPatches';
import { installShadowUpdates } from './shadowUpdates';

export async function createLiveRenderer(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  powerPreference: PowerPreference,
  onLost: (reason: string) => void,
): Promise<WebGPURenderer> {
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error('The WebGPU renderer needs an HTML canvas.');
  }
  const renderer = new WebGPURenderer({ canvas, antialias: true, powerPreference });
  (renderer as unknown as { _getFallback: null })._getFallback = null;
  installNodeMaterialPatches(renderer);
  installShadowUpdates();
  keepNarrowVertexArrays(renderer.backend as unknown as UploadingBackend);
  compileCoversAtOnce(renderer.backend as unknown as CompilingBackend);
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
  const handleDeviceLost = renderer.onDeviceLost.bind(renderer);
  renderer.onDeviceLost = (info) => {
    canvas.dataset.deviceLost = info.reason ?? 'unknown';
    handleDeviceLost(info);
    onLost(`The WebGPU device was lost (${info.reason ?? 'unknown'}): ${info.message}`);
  };

  // A rejected start leaves the renderer undisposed on purpose: three's
  // dispose() would start initialisation again. The canvas is replaced instead.
  await renderer.init();
  forgetRemovedObjects((renderer as unknown as { _objects: DrawRecords })._objects);
  canvas.dataset.renderer = 'webgpu';
  const stopWaiting = onLeafMatArrival((mat) => renderer.initTexture(mat));
  releaseCanvasOnDispose(renderer, canvas, stopWaiting);
  return renderer;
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
  onDispose?: () => void,
): void {
  const dispose = renderer.dispose.bind(renderer);
  renderer.dispose = () => {
    onDispose?.();
    try {
      // The canvas already holds this renderer's WebGPU context; this returns it.
      (canvas.getContext('webgpu') as ConfigurableContext | null)?.unconfigure();
    } catch (error) {
      console.warn('[webgpu] Could not release the canvas context.', error);
    }
    return dispose();
  };
}
