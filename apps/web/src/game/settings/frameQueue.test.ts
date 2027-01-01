import { describe, expect, it, vi } from 'vitest';
import { FrameQueue, MAX_WAITING_FRAMES, queueOf } from './frameQueue';

/** A queue whose card already has all the frames it takes. */
function fullQueue() {
  const frames: { resolve: () => void; reject: (error: Error) => void }[] = [];
  const card = {
    onSubmittedWorkDone: () =>
      new Promise<void>((resolve, reject) => {
        frames.push({ resolve, reject });
      }),
  };
  const queue = new FrameQueue();
  for (let i = 0; i < MAX_WAITING_FRAMES; i++) queue.request(() => queue.track(card));
  return { queue, frames };
}

const settled = () => new Promise((resolve) => setTimeout(resolve));

describe('FrameQueue', () => {
  it('draws at once while the card keeps up', () => {
    expect(fullQueue().frames).toHaveLength(MAX_WAITING_FRAMES);
  });

  it('draws only the newest frame, once, when the card ends one', async () => {
    const { queue, frames } = fullQueue();
    const [older, newest] = [vi.fn(), vi.fn()];
    queue.request(older);
    queue.request(newest);
    expect(newest).not.toHaveBeenCalled();
    for (const frame of frames) frame.resolve();
    await settled();
    expect(older).not.toHaveBeenCalled();
    expect(newest).toHaveBeenCalledOnce();
  });

  it('goes on when the card is lost', async () => {
    const { queue, frames } = fullQueue();
    for (const frame of frames) frame.reject(new Error('lost'));
    await settled();
    const draw = vi.fn();
    queue.request(draw);
    expect(draw).toHaveBeenCalledOnce();
  });

  it('draws nothing after the loop stopped', async () => {
    const { queue, frames } = fullQueue();
    const draw = vi.fn();
    queue.request(draw);
    queue.clear();
    frames[0]?.resolve();
    await settled();
    expect(draw).not.toHaveBeenCalled();
  });

  it('never holds WebGL back', () => {
    const queue = new FrameQueue();
    const draw = vi.fn(() => queue.track(queueOf({ isWebGLRenderer: true })));
    for (let i = 0; i < 10; i++) queue.request(draw);
    expect(draw).toHaveBeenCalledTimes(10);
  });
});
