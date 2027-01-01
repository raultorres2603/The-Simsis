import type { CanvasProps } from '@react-three/fiber';
import type { WebGLRenderer } from 'three';

/** The WebGPU renderer of the game, with its patches, and no way back to WebGL. */
const createProbeWebGPURenderer = async ({
  canvas,
}: {
  canvas: HTMLCanvasElement | OffscreenCanvas;
}): Promise<WebGLRenderer> => {
  const { createLiveRenderer } = await import('../webgpu/createLiveRenderer');
  const renderer = await createLiveRenderer(canvas, 'high-performance', console.error);
  return renderer as unknown as WebGLRenderer;
};

/** The `gl` of a test page: WebGL, or WebGPU with `renderer=webgpu`. The canvas says which. */
export const probeRenderer = (params: URLSearchParams): CanvasProps['gl'] =>
  params.get('renderer') === 'webgpu'
    ? (createProbeWebGPURenderer as unknown as CanvasProps['gl'])
    : { antialias: true, preserveDrawingBuffer: true };
