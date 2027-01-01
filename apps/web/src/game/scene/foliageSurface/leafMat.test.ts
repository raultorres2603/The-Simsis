import { afterEach, describe, expect, it, vi } from 'vitest';
import { leafMatTexture } from './leafMat';
import { leafLayers, packMat, wrappedCentres } from './leafMatDrawing';
import { LEAF_MAT_MEAN, LEAF_MAT_SIDE as SIDE } from './leafMatSize';

describe('leafLayers', () => {
  it('lays the same leaves every time, all inside the mat', () => {
    const layers = leafLayers();
    expect(leafLayers()).toEqual(layers);
    for (const leaf of layers.flat()) {
      expect(leaf.cell).toBeLessThan(6);
      expect(Math.max(leaf.x, leaf.y)).toBeLessThan(SIDE);
      expect(Math.hypot(...leaf.lean)).toBeLessThan(1);
    }
  });
});

describe('wrappedCentres', () => {
  it('repeats a leaf on the other side of each edge that it crosses', () => {
    expect(wrappedCentres(256, 256, 60)).toEqual([[256, 256]]);
    expect(wrappedCentres(10, 256, 60)).toEqual([
      [10, 256],
      [522, 256],
    ]);
    expect(wrappedCentres(10, 505, 60)).toHaveLength(4);
  });
});

describe('packMat', () => {
  it('brings the brightness to one mean and keeps the lean of flat leaves', () => {
    const light = new Uint8ClampedArray(4 * 4 * 4).fill(60);
    const lean = new Uint8ClampedArray(4 * 4 * 4).fill(200);
    const pixels = packMat(light, lean, 4);
    expect(pixels[0]! / 255).toBeCloseTo(LEAF_MAT_MEAN, 1);
    expect([pixels[1], pixels[2]]).toEqual([200, 200]);
  });
});

describe('leafMatTexture', () => {
  it('is one shared texture that can be drawn before the photograph has loaded', () => {
    const texture = leafMatTexture();
    expect(leafMatTexture()).toBe(texture);
    // The size of the finished mat, so it never has to be made again on the GPU.
    expect(texture.image.width).toBe(SIDE);
    // Middle grey, leaning nowhere.
    expect([...(texture.image.data as Uint8Array).slice(-4)]).toEqual([128, 128, 128, 255]);
  });
});

describe('the worker that draws the mat', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  /** What the page is told when the worker cannot fetch, or cannot draw, the sheet. */
  async function answerOfWorker(globals: Record<string, unknown>): Promise<unknown> {
    const scope = {
      onmessage: null as ((event: { data: string }) => Promise<void>) | null,
      postMessage: vi.fn(),
    };
    vi.stubGlobal('self', scope);
    for (const [name, value] of Object.entries(globals)) vi.stubGlobal(name, value);
    await import('./leafMatWorker');
    await scope.onmessage!({ data: 'https://example.test/leaves.webp' });
    expect(scope.postMessage).toHaveBeenCalledTimes(1);
    return scope.postMessage.mock.calls[0]![0];
  }

  it('answers that there is no mat when the download fails', async () => {
    const answer = await answerOfWorker({
      fetch: () => Promise.reject(new TypeError('Failed to fetch')),
      createImageBitmap: async () => ({ width: 6, height: 4 }),
    });
    expect(answer).toBeNull();
  });

  it('answers that there is no mat when it cannot draw', async () => {
    const answer = await answerOfWorker({
      fetch: async () => new Response('leaves'),
      createImageBitmap: async () => ({ width: 6, height: 4 }),
      OffscreenCanvas: class {
        getContext = () => null;
      },
    });
    expect(answer).toBeNull();
  });

  /** The texture and the worker of a page that has just asked for the mat. */
  async function askForMat() {
    const workers: FakeWorker[] = [];
    class FakeWorker {
      onmessage: ((event: { data: Uint8Array | null }) => void) | null = null;
      onerror: (() => void) | null = null;
      postMessage = vi.fn();
      terminate = vi.fn();
      constructor() {
        workers.push(this);
      }
    }
    vi.stubGlobal('Worker', FakeWorker);
    vi.stubGlobal('location', { href: 'https://example.test/' });
    const fresh = await import('./leafMat');
    const texture = fresh.leafMatTexture();
    expect(workers).toHaveLength(1);
    return { texture, worker: workers[0]!, plain: texture.image.data, fresh };
  }

  it('is closed and leaves the plain mat when there is no mat', async () => {
    const { texture, worker, plain } = await askForMat();
    worker.onmessage!({ data: null });
    expect(worker.terminate).toHaveBeenCalledTimes(1);
    expect(texture.image.data).toBe(plain);
  });

  it('is closed and leaves the plain mat when its file does not load', async () => {
    const { texture, worker, plain } = await askForMat();
    worker.onerror!();
    expect(worker.terminate).toHaveBeenCalledTimes(1);
    expect(texture.image.data).toBe(plain);
  });

  it('tells who waits for the mat, until they stop waiting', async () => {
    const { texture, worker, fresh } = await askForMat();
    const waiting = vi.fn();
    const gone = vi.fn();
    fresh.onLeafMatArrival(waiting);
    fresh.onLeafMatArrival(gone)();
    worker.onmessage!({ data: new Uint8Array(4) });
    expect(waiting).toHaveBeenCalledExactlyOnceWith(texture);
    expect(gone).not.toHaveBeenCalled();
  });

  it('is closed once the mat is on the texture', async () => {
    const { texture, worker } = await askForMat();
    const mat = new Uint8Array(4);
    worker.onmessage!({ data: mat });
    expect(worker.terminate).toHaveBeenCalledTimes(1);
    expect(texture.image.data).toBe(mat);
  });
});
