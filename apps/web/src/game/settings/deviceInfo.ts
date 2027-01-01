/**
 * What the browser tells about the player's device, for the block of Settings (TASK-105). It is read
 * when Settings opens and only shown: never stored, sent or logged.
 */
import { cleanGpuName, nameWebGPUCard, type GpuName } from './gpuName';
import { parseRendererLabel, type LiveEngine } from './rendererInfo';
import type { PowerPreference } from './webgpuSupport';

/** The name of the card from a WebGL context of its own, never from the canvas of the game. */
export function readWebGLCard(
  powerPreference: PowerPreference,
  canvas: Pick<HTMLCanvasElement, 'getContext' | 'width' | 'height'> = document.createElement(
    'canvas',
  ),
): string | null {
  canvas.width = 1;
  canvas.height = 1;
  try {
    const gl = canvas.getContext('webgl2', { powerPreference }) as WebGL2RenderingContext | null;
    const label = parseRendererLabel(gl);
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return label;
  } catch {
    return null;
  }
}

export function readGpu(
  engine: LiveEngine | null,
  powerPreference: PowerPreference,
  readWebGL: typeof readWebGLCard = readWebGLCard,
): GpuName | null {
  if (!engine) return null;
  if (engine.backend === 'webgl') return cleanGpuName(engine.label);
  return nameWebGPUCard(engine.adapter, readWebGL(powerPreference));
}

export interface ProcessorInfo {
  readonly cores: number | null;
  readonly architecture: 'x86' | 'arm' | null;
  readonly bits: 32 | 64 | null;
  /** 1 is the slowest group of devices. */
  readonly tier: number | null;
}

/** The parts of `navigator` that only some browsers have. */
export interface ProcessorSource {
  readonly hardwareConcurrency?: number;
  readonly cpuPerformance?: number;
  readonly userAgentData?: {
    getHighEntropyValues(
      hints: readonly string[],
    ): Promise<{ readonly architecture?: string; readonly bitness?: string }>;
  };
}

const positive = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;

export async function readProcessor(
  source: ProcessorSource = navigator as ProcessorSource,
): Promise<ProcessorInfo> {
  // Some browsers reject the question instead of leaving the answer out.
  const { architecture, bitness } =
    (await source.userAgentData
      ?.getHighEntropyValues(['architecture', 'bitness'])
      .catch(() => null)) ?? {};
  return {
    cores: positive(source.hardwareConcurrency),
    architecture: architecture === 'x86' || architecture === 'arm' ? architecture : null,
    bits: bitness === '64' ? 64 : bitness === '32' ? 32 : null,
    tier: positive(source.cpuPerformance),
  };
}
