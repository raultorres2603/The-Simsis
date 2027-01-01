/**
 * Keeps WebGPU from getting ahead of the graphics card (TASK-105).
 *
 * WebGL makes the page wait when the card is behind. WebGPU takes every frame at once and queues it,
 * so a busy card shows them in bursts: the same number of frames, unevenly spaced. Here at most two
 * are with the card, and the next one is drawn as soon as one of them ends.
 */

/** One that the card draws and one ready behind it. With one alone the card has to wait. */
export const MAX_WAITING_FRAMES = 2;

interface QueueLike {
  onSubmittedWorkDone(): Promise<unknown>;
}

/** The queue of a WebGPU renderer; nothing with WebGL. */
export function queueOf(renderer: unknown): QueueLike | null {
  const { backend } = renderer as { backend?: { device?: { queue?: QueueLike } | null } };
  return backend?.device?.queue ?? null;
}

export class FrameQueue {
  private withCard = 0;
  private next: (() => void) | null = null;

  /** Draws now or, when the card is behind, as soon as it ends a frame. Only the newest one waits. */
  request(draw: () => void): void {
    if (this.withCard < MAX_WAITING_FRAMES) {
      this.next = null;
      draw();
    } else {
      this.next = draw;
    }
  }

  /** Call it after the work of a frame was sent. */
  track(queue: QueueLike | null): void {
    if (!queue) return;
    this.withCard += 1;
    const leave = () => {
      this.withCard -= 1;
      const { next } = this;
      this.next = null;
      next?.();
    };
    // A lost card may reject; its frames are over too.
    queue.onSubmittedWorkDone().then(leave, leave);
  }

  /** Forgets the frame that waits. */
  clear(): void {
    this.next = null;
  }
}
