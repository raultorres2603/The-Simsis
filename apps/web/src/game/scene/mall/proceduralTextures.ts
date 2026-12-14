import * as THREE from 'three';
import { seededRandom } from './geometryKit';

/**
 * Small canvas-drawn textures for the mall. Nothing ships as an image file: weave, grain and
 * tile are drawn once per quality change and shared. They return `null` outside a browser so
 * unit tests that only build geometry never touch a canvas.
 */

function canvasOf(
  size: number,
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  return ctx ? { canvas, ctx } : null;
}

function finish(
  canvas: HTMLCanvasElement,
  options: { repeatX: number; repeatY: number; anisotropy: number; srgb: boolean },
): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(options.repeatX, options.repeatY);
  texture.anisotropy = options.anisotropy;
  texture.colorSpace = options.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return texture;
}

/** Turns a greyscale height canvas into a tangent-space normal map. */
function normalFromHeight(
  height: CanvasRenderingContext2D,
  size: number,
  strength: number,
): HTMLCanvasElement | null {
  const target = canvasOf(size);
  if (!target) return null;
  const source = height.getImageData(0, 0, size, size).data;
  const output = target.ctx.createImageData(size, size);
  const at = (x: number, y: number) =>
    source[(((y + size) % size) * size + ((x + size) % size)) * 4]! / 255;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const length = Math.hypot(dx, dy, 1);
      const index = (y * size + x) * 4;
      output.data[index] = ((-dx / length) * 0.5 + 0.5) * 255;
      output.data[index + 1] = ((dy / length) * 0.5 + 0.5) * 255;
      output.data[index + 2] = ((1 / length) * 0.5 + 0.5) * 255;
      output.data[index + 3] = 255;
    }
  }
  target.ctx.putImageData(output, 0, 0);
  return target.canvas;
}

/** Plain-weave normal map: over-under threads with a little irregularity. */
export function createWeaveNormal(anisotropy: number, repeat = 6): THREE.CanvasTexture | null {
  const size = 128;
  const draw = canvasOf(size);
  if (!draw) return null;
  const random = seededRandom(11);
  const threads = 16;
  const cell = size / threads;
  for (let row = 0; row < threads; row += 1) {
    for (let column = 0; column < threads; column += 1) {
      const over = (row + column) % 2 === 0;
      const base = over ? 190 : 90;
      const value = base + (random() - 0.5) * 24;
      const gradient = draw.ctx.createLinearGradient(
        column * cell,
        row * cell,
        over ? column * cell : (column + 1) * cell,
        over ? (row + 1) * cell : row * cell,
      );
      gradient.addColorStop(0, `rgb(${value + 25},${value + 25},${value + 25})`);
      gradient.addColorStop(1, `rgb(${value - 40},${value - 40},${value - 40})`);
      draw.ctx.fillStyle = gradient;
      draw.ctx.fillRect(column * cell, row * cell, cell, cell);
    }
  }
  const normal = normalFromHeight(draw.ctx, size, 2.2);
  return normal
    ? finish(normal, { repeatX: repeat, repeatY: repeat, anisotropy, srgb: false })
    : null;
}

/** Warm hardwood grain: long streaks over a base tone, plus a few knots. */
export function createWoodGrain(anisotropy: number): THREE.CanvasTexture | null {
  const size = 256;
  const draw = canvasOf(size);
  if (!draw) return null;
  const random = seededRandom(23);
  draw.ctx.fillStyle = '#b08a60';
  draw.ctx.fillRect(0, 0, size, size);
  for (let line = 0; line < 120; line += 1) {
    const y = random() * size;
    const shade = random() > 0.5 ? 'rgba(70,40,20,0.12)' : 'rgba(255,230,190,0.1)';
    draw.ctx.strokeStyle = shade;
    draw.ctx.lineWidth = 0.6 + random() * 1.6;
    draw.ctx.beginPath();
    draw.ctx.moveTo(0, y);
    draw.ctx.bezierCurveTo(
      size * 0.3,
      y + (random() - 0.5) * 6,
      size * 0.6,
      y + (random() - 0.5) * 6,
      size,
      y,
    );
    draw.ctx.stroke();
  }
  return finish(draw.canvas, { repeatX: 1, repeatY: 1, anisotropy, srgb: true });
}

/** Large-format travertine slabs: warm cream, soft strata, tiny pits and fine grout. */
export function createTileFloor(anisotropy: number, repeatX: number, repeatY: number) {
  const size = 512;
  const draw = canvasOf(size);
  if (!draw) return null;
  const random = seededRandom(31);
  const half = size / 2;
  const tones = ['#e6dcc6', '#dfd4bc', '#eae1cd', '#dcd0b7'];
  for (let row = 0; row < 2; row += 1) {
    for (let column = 0; column < 2; column += 1) {
      draw.ctx.fillStyle = tones[(row * 2 + column) % tones.length]!;
      draw.ctx.fillRect(column * half, row * half, half, half);
      // Soft horizontal strata, the signature of travertine.
      for (let band = 0; band < 9; band += 1) {
        const y = row * half + random() * half;
        draw.ctx.fillStyle = `rgba(${150 + random() * 30},${128 + random() * 24},${96 + random() * 20},${0.05 + random() * 0.07})`;
        draw.ctx.fillRect(column * half, y, half, 1 + random() * 5);
      }
      for (let vein = 0; vein < 4; vein += 1) {
        draw.ctx.strokeStyle = `rgba(140,120,92,${0.05 + random() * 0.06})`;
        draw.ctx.lineWidth = 0.5 + random() * 1.1;
        draw.ctx.beginPath();
        const x = column * half + random() * half;
        const y = row * half + random() * half;
        draw.ctx.moveTo(x, y);
        draw.ctx.bezierCurveTo(
          x + 60 + random() * 80,
          y + (random() - 0.5) * 20,
          x + 120 + random() * 80,
          y + (random() - 0.5) * 30,
          x + 160 + random() * 100,
          y + (random() - 0.5) * 40,
        );
        draw.ctx.stroke();
      }
      // Tiny pits.
      for (let pit = 0; pit < 40; pit += 1) {
        draw.ctx.fillStyle = `rgba(120,102,78,${0.08 + random() * 0.1})`;
        draw.ctx.fillRect(column * half + random() * half, row * half + random() * half, 1.5, 1);
      }
    }
  }
  draw.ctx.strokeStyle = 'rgba(150,134,108,0.75)';
  draw.ctx.lineWidth = 2;
  for (const line of [0, half]) {
    draw.ctx.beginPath();
    draw.ctx.moveTo(line, 0);
    draw.ctx.lineTo(line, size);
    draw.ctx.moveTo(0, line);
    draw.ctx.lineTo(size, line);
    draw.ctx.stroke();
  }
  return finish(draw.canvas, { repeatX, repeatY, anisotropy, srgb: true });
}

/** Engineered oak planks for shop interiors and the cafe zone. */
export function createPlankFloor(anisotropy: number, repeatX: number, repeatY: number) {
  const size = 512;
  const draw = canvasOf(size);
  if (!draw) return null;
  const random = seededRandom(47);
  const plank = size / 8;
  for (let row = 0; row < 8; row += 1) {
    const shift = random() * size;
    for (let index = 0; index < 2; index += 1) {
      const tone = 150 + Math.floor(random() * 40);
      draw.ctx.fillStyle = `rgb(${tone + 25},${tone - 5},${tone - 55})`;
      const x = (shift + index * (size / 2)) % size;
      draw.ctx.fillRect(x, row * plank, size / 2, plank);
      draw.ctx.fillRect(x - size, row * plank, size / 2, plank);
      draw.ctx.strokeStyle = 'rgba(90,60,30,0.35)';
      for (let grain = 0; grain < 5; grain += 1) {
        draw.ctx.lineWidth = 0.6;
        const y = row * plank + random() * plank;
        draw.ctx.beginPath();
        draw.ctx.moveTo(x, y);
        draw.ctx.lineTo(x + size / 2, y + (random() - 0.5) * 3);
        draw.ctx.stroke();
      }
    }
    draw.ctx.fillStyle = 'rgba(50,30,15,0.65)';
    draw.ctx.fillRect(0, row * plank, size, 2);
  }
  return finish(draw.canvas, { repeatX, repeatY, anisotropy, srgb: true });
}

/** Mown lawn: mottled greens with a few lighter stripes. */
export function createLawn(anisotropy: number): THREE.CanvasTexture | null {
  const size = 128;
  const draw = canvasOf(size);
  if (!draw) return null;
  const random = seededRandom(59);
  draw.ctx.fillStyle = '#5a8c3a';
  draw.ctx.fillRect(0, 0, size, size);
  for (let blade = 0; blade < 1400; blade += 1) {
    const light = random() > 0.5;
    draw.ctx.fillStyle = light ? 'rgba(150,200,90,0.35)' : 'rgba(30,70,25,0.3)';
    draw.ctx.fillRect(random() * size, random() * size, 1 + random() * 2, 1 + random() * 3);
  }
  return finish(draw.canvas, { repeatX: 3, repeatY: 3, anisotropy, srgb: true });
}

/** A woven living-room rug: bordered field with a repeating diamond motif. */
export function createRug(anisotropy: number): THREE.CanvasTexture | null {
  const size = 256;
  const draw = canvasOf(size);
  if (!draw) return null;
  draw.ctx.fillStyle = '#d9cfbd';
  draw.ctx.fillRect(0, 0, size, size);
  draw.ctx.strokeStyle = '#8c6b4f';
  draw.ctx.lineWidth = 10;
  draw.ctx.strokeRect(10, 10, size - 20, size - 20);
  draw.ctx.strokeStyle = '#b89873';
  draw.ctx.lineWidth = 3;
  draw.ctx.strokeRect(26, 26, size - 52, size - 52);
  draw.ctx.fillStyle = '#9fb3a6';
  for (let row = 0; row < 4; row += 1) {
    for (let column = 0; column < 4; column += 1) {
      const cx = 56 + column * 48;
      const cy = 56 + row * 48;
      draw.ctx.beginPath();
      draw.ctx.moveTo(cx, cy - 16);
      draw.ctx.lineTo(cx + 16, cy);
      draw.ctx.lineTo(cx, cy + 16);
      draw.ctx.lineTo(cx - 16, cy);
      draw.ctx.closePath();
      draw.ctx.fill();
    }
  }
  const random = seededRandom(71);
  for (let fibre = 0; fibre < 900; fibre += 1) {
    draw.ctx.fillStyle = `rgba(80,60,40,${random() * 0.08})`;
    draw.ctx.fillRect(random() * size, random() * size, 1, 1 + random() * 2);
  }
  return finish(draw.canvas, { repeatX: 1, repeatY: 1, anisotropy, srgb: true });
}
