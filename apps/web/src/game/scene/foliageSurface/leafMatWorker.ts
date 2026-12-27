import { drawMat } from './leafMatDrawing';

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<string>) => void) | null;
  postMessage(message: LeafMatAnswer, transfer: Transferable[]): void;
};

/** The texels of the mat, or null when the sheet could not be read or drawn. */
export type LeafMatAnswer = Uint8Array<ArrayBuffer> | null;

async function matOf(url: string): Promise<LeafMatAnswer> {
  return drawMat(await createImageBitmap(await (await fetch(url)).blob()));
}

/**
 * Takes the address of the sheet of leaves and always answers once. A promise that is rejected in
 * here does not reach `onerror` in the page, which would keep the worker for the whole visit.
 */
scope.onmessage = async ({ data: url }) => {
  const mat = await matOf(url).catch(() => null);
  scope.postMessage(mat, mat ? [mat.buffer] : []);
};
