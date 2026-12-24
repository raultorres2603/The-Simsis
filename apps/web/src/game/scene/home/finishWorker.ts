import { buildPattern, rasterise } from './finishPatterns';

/** Draws the finishes away from the frames of the game: the slowest takes a second (TASK-077). */
export interface PatternRequest {
  readonly key: string;
  readonly side: number;
}

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<PatternRequest>) => void) | null;
  postMessage(message: unknown, transfer: Transferable[]): void;
};

scope.onmessage = ({ data: { key, side } }) => {
  const pattern = buildPattern(key);
  if (!pattern) return;
  const { colour, normal } = rasterise(pattern, side);
  scope.postMessage({ key, side, size: pattern.size, colour, normal }, [
    colour.buffer,
    normal.buffer,
  ]);
};
