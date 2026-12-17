/**
 * Opt-in `WebGPURenderer` for the live game (`?renderer=webgpu`, see
 * `docs/specs/webgpu-live-effects.md`). Loaded lazily, so the default WebGL
 * bundle never contains `three/webgpu`.
 *
 * - Node material patches (water, planar reflections) are installed before the
 *   first build.
 * - `canvas.dataset.renderer` names the back end that actually runs:
 *   `webgpu`, or `webgpu-webgl2-fallback` when the browser has no WebGPU.
 * - Uncaptured GPU errors are counted in `canvas.dataset.gpuErrors` and each one is
 *   logged, so a verification run can assert zero errors.
 * - A lost device sets `canvas.dataset.deviceLost`; recovery is out of scope.
 */
import { WebGPURenderer } from 'three/webgpu';
import { installNodeMaterialPatches } from './nodeMaterialPatches';

export async function createLiveRenderer(
  canvas: unknown,
  powerPreference: 'high-performance' | 'low-power',
): Promise<WebGPURenderer> {
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error('The WebGPU renderer needs an HTML canvas.');
  }
  const renderer = new WebGPURenderer({ canvas, antialias: true, powerPreference });
  installNodeMaterialPatches(renderer);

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
  };

  await renderer.init();
  canvas.dataset.renderer =
    'isWebGPUBackend' in renderer.backend && renderer.backend.isWebGPUBackend === true
      ? 'webgpu'
      : 'webgpu-webgl2-fallback';
  return renderer;
}
