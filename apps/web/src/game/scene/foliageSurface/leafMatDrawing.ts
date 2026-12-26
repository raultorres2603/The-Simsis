/**
 * Lays the leaves of the mat (`leafMat.ts`). It runs in a worker: a quarter of a second of drawing
 * would be seen as a stop.
 */
import { seededRandom } from '../mall/seededRandom';
import { LEAF_MAT_MEAN, LEAF_MAT_SIDE as SIDE } from './leafMatSize';

/** Rows and columns of the sheet of loose leaves. */
const SHEET = { columns: 3, rows: 2 } as const;
/** Each layer darkens the ones under it. */
const LAYERS = 9;
const LEAVES_PER_LAYER = 46;
const LAYER_SHADE = 0.2;
/** Length of a leaf, in pixels of the mat. */
const LEAF_LENGTH = { min: 74, max: 118 } as const;
/** How far a leaf leans, as the sideways part of its normal. */
const LEAF_LEAN = 0.55;

export interface LeafPlacement {
  readonly cell: number;
  readonly x: number;
  readonly y: number;
  readonly length: number;
  readonly angle: number;
  readonly lean: readonly [number, number];
}

/** Where every leaf of a mat goes, bottom layer first. The same every time. */
export function leafLayers(): readonly (readonly LeafPlacement[])[] {
  const random = seededRandom(83);
  return Array.from({ length: LAYERS }, () =>
    Array.from({ length: LEAVES_PER_LAYER }, () => ({
      cell: Math.floor(random() * SHEET.columns * SHEET.rows),
      x: random() * SIDE,
      y: random() * SIDE,
      length: LEAF_LENGTH.min + random() * (LEAF_LENGTH.max - LEAF_LENGTH.min),
      angle: random() * Math.PI * 2,
      lean: [(random() * 2 - 1) * LEAF_LEAN, (random() * 2 - 1) * LEAF_LEAN] as const,
    })),
  );
}

/** Copies of a leaf that crosses an edge, so the mat repeats without a seam. */
export function wrappedCentres(x: number, y: number, reach: number): [number, number][] {
  const around = (at: number) => [
    at,
    ...(at < reach ? [at + SIDE] : []),
    ...(at > SIDE - reach ? [at - SIDE] : []),
  ];
  return around(x).flatMap((cx) => around(y).map((cy): [number, number] => [cx, cy]));
}

export const byte = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 255);

/**
 * Red: how bright. Green and blue: the sideways part of the normal, the lean of the leaf plus the
 * relief of its veins, which is taken from the brightness.
 */
export function packMat(light: Uint8ClampedArray, lean: Uint8ClampedArray, side: number) {
  const pixels = new Uint8Array(side * side * 4);
  let sum = 0;
  for (let index = 0; index < side * side; index += 1) sum += light[index * 4]!;
  const gain = (LEAF_MAT_MEAN * 255 * side * side) / Math.max(1, sum);
  const at = (x: number, y: number) =>
    light[(((y + side) % side) * side + ((x + side) % side)) * 4]! / 255;
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      const index = (y * side + x) * 4;
      pixels[index] = Math.min(255, light[index]! * gain);
      pixels[index + 1] = byte(lean[index]! / 255 + (at(x - 1, y) - at(x + 1, y)) * 0.5);
      pixels[index + 2] = byte(lean[index + 1]! / 255 + (at(x, y - 1) - at(x, y + 1)) * 0.5);
      pixels[index + 3] = 255;
    }
  }
  return pixels;
}

function context2d(width: number, height: number): OffscreenCanvasRenderingContext2D | null {
  return new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
}

/** The finished mat from the sheet of loose leaves, or nothing if the browser cannot draw. */
export function drawMat(sheet: ImageBitmap): Uint8Array<ArrayBuffer> | null {
  const light = context2d(SIDE, SIDE);
  const lean = context2d(SIDE, SIDE);
  const cellWidth = sheet.width / SHEET.columns;
  const cellHeight = sheet.height / SHEET.rows;
  const stamp = context2d(cellWidth, cellHeight);
  if (!light || !lean || !stamp) return null;
  light.fillStyle = '#101010';
  light.fillRect(0, 0, SIDE, SIDE);
  lean.fillStyle = 'rgb(128,128,0)';
  lean.fillRect(0, 0, SIDE, SIDE);

  const place = (
    target: OffscreenCanvasRenderingContext2D,
    image: CanvasImageSource,
    leaf: LeafPlacement,
  ) => {
    const width = (leaf.length * cellWidth) / cellHeight;
    for (const [x, y] of wrappedCentres(leaf.x, leaf.y, leaf.length)) {
      target.save();
      target.translate(x, y);
      target.rotate(leaf.angle);
      target.drawImage(image, -width / 2, -leaf.length / 2, width, leaf.length);
      target.restore();
    }
  };

  for (const layer of leafLayers()) {
    light.shadowColor = 'transparent';
    light.fillStyle = `rgba(8,8,8,${LAYER_SHADE})`;
    light.fillRect(0, 0, SIDE, SIDE);
    light.shadowColor = 'rgba(0,0,0,0.75)';
    light.shadowBlur = 9;
    for (const leaf of layer) {
      const column = leaf.cell % SHEET.columns;
      const row = Math.floor(leaf.cell / SHEET.columns);
      stamp.globalCompositeOperation = 'copy';
      stamp.drawImage(
        sheet,
        column * cellWidth,
        row * cellHeight,
        cellWidth,
        cellHeight,
        0,
        0,
        cellWidth,
        cellHeight,
      );
      place(light, stamp.canvas, leaf);
      stamp.globalCompositeOperation = 'source-in';
      stamp.fillStyle = `rgb(${leaf.lean.map((part) => byte(part / 2 + 0.5)).join(',')},0)`;
      stamp.fillRect(0, 0, cellWidth, cellHeight);
      place(lean, stamp.canvas, leaf);
    }
  }
  const whole = [0, 0, SIDE, SIDE] as const;
  return packMat(light.getImageData(...whole).data, lean.getImageData(...whole).data, SIDE);
}
