import { drawMat } from './leafMatDrawing';

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<string>) => void) | null;
  postMessage(message: Uint8Array, transfer: Transferable[]): void;
};

/** Takes the address of the sheet of leaves and answers once, with the texels of the mat. */
scope.onmessage = async ({ data: url }) => {
  const sheet = await createImageBitmap(await (await fetch(url)).blob());
  const pixels = drawMat(sheet);
  if (pixels) scope.postMessage(pixels, [pixels.buffer]);
};
