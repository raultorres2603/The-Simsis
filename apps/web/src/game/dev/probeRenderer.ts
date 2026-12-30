import type { CanvasProps } from '@react-three/fiber';

/** For the test pages with `renderer=webgpu`. The canvas says which back end it got. */
export const createProbeWebGPURenderer: CanvasProps['gl'] = async ({ canvas }) => {
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error('A WebGPU test page needs an HTML canvas.');
  }
  const { WebGPURenderer } = await import('three/webgpu');
  const renderer = new WebGPURenderer({ canvas, antialias: true });
  await renderer.init();
  canvas.dataset.renderer =
    'isWebGPUBackend' in renderer.backend && renderer.backend.isWebGPUBackend === true
      ? 'webgpu'
      : 'webgpu-webgl2-fallback';
  return renderer;
};
