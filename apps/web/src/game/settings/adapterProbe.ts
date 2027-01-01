/**
 * Whether a graphics card can really put a picture on the page. On a device with two cards the
 * browser may offer the dedicated one although the page is drawn by the other and they cannot share
 * a picture: Chrome on Linux loses the card at its first frame. A small canvas of its own finds out
 * before the one of the game is touched.
 */

/** A dedicated card that sleeps needs a moment to wake up; longer than this, the other one starts. */
export const PROBE_LIMIT_MS = 4000;

const SIDE = 16;

/** The few parts of WebGPU that the probe uses; the DOM types of TypeScript have none. */
interface ProbeDevice extends EventTarget {
  readonly queue: { submit(commands: readonly unknown[]): void };
  createCommandEncoder(): {
    beginRenderPass(pass: object): { end(): void };
    finish(): unknown;
  };
  destroy(): void;
}

interface ProbeContext {
  configure(options: { device: ProbeDevice; format: string }): void;
  getCurrentTexture(): { createView(): unknown };
  unconfigure(): void;
}

export interface ProbedAdapter {
  requestDevice(): Promise<ProbeDevice>;
}

const contextOf = (canvas: HTMLCanvasElement): ProbeContext | null =>
  canvas.getContext('webgpu') as unknown as ProbeContext | null;

const canvasFormat = (): string =>
  (
    navigator as unknown as { gpu: { getPreferredCanvasFormat(): string } }
  ).gpu.getPreferredCanvasFormat();

/** Paints the canvas green with the card. */
function paint(device: ProbeDevice, canvas: HTMLCanvasElement): void {
  const context = contextOf(canvas);
  if (!context) throw new Error('The canvas has no WebGPU context.');
  context.configure({ device, format: canvasFormat() });
  const encoder = device.createCommandEncoder();
  const view = context.getCurrentTexture().createView();
  encoder
    .beginRenderPass({
      colorAttachments: [{ view, clearValue: [0, 1, 0, 1], loadOp: 'clear', storeOp: 'store' }],
    })
    .end();
  device.queue.submit([encoder.finish()]);
}

/** Reads it back through the page, which is where a card that cannot share fails. */
function isGreen(canvas: HTMLCanvasElement): boolean {
  const copy = document.createElement('canvas');
  copy.width = copy.height = 1;
  const context = copy.getContext('2d');
  context?.drawImage(canvas, 0, 0, 1, 1);
  return (context?.getImageData(0, 0, 1, 1).data[1] ?? 0) > 200;
}

async function tryCard(adapter: ProbedAdapter): Promise<boolean> {
  const device = await adapter.requestDevice();
  // The failure is expected and has an answer: it must not reach the console.
  device.addEventListener('uncapturederror', (event) => event.preventDefault());
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIDE;
  try {
    paint(device, canvas);
    return isGreen(canvas);
  } finally {
    contextOf(canvas)?.unconfigure();
    device.destroy();
  }
}

export function canDrawOnPage(
  adapter: ProbedAdapter,
  attempt: (adapter: ProbedAdapter) => Promise<boolean> = tryCard,
): Promise<boolean> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), PROBE_LIMIT_MS);
    attempt(adapter)
      .catch(() => false)
      .then((canDraw) => {
        clearTimeout(timer);
        resolve(canDraw);
      });
  });
}
