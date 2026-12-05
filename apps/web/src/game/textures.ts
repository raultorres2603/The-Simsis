import * as THREE from 'three';

function createCanvas(size: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

function mulberry32(seed: number): () => number {
  let value = seed;
  return () => {
    value |= 0;
    value = (value + 0x6d2b79f5) | 0;
    let result = Math.imul(value ^ (value >>> 15), 1 | value);
    result = (result + Math.imul(result ^ (result >>> 7), 61 | result)) ^ result;
    return ((result ^ (result >>> 14)) >>> 0) / 4294967296;
  };
}

export function createPavementTexture(): THREE.Texture {
  const size = 512;
  const canvas = createCanvas(size);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas is not available');

  const random = mulberry32(7);
  context.fillStyle = '#d8c5aa';
  context.fillRect(0, 0, size, size);

  const brickWidth = 64;
  const brickHeight = 32;
  for (let row = 0; row < size / brickHeight; row += 1) {
    const offset = row % 2 === 0 ? 0 : -brickWidth / 2;
    for (let column = -1; column < size / brickWidth + 1; column += 1) {
      const x = column * brickWidth + offset;
      const y = row * brickHeight;
      const shade = Math.floor(12 + random() * 18);
      context.fillStyle = `rgb(${216 - shade}, ${197 - shade}, ${170 - shade})`;
      context.fillRect(x + 2, y + 2, brickWidth - 4, brickHeight - 4);
    }
  }

  context.globalAlpha = 0.16;
  for (let index = 0; index < 1800; index += 1) {
    const value = random() > 0.5 ? 255 : 80;
    context.fillStyle = `rgb(${value}, ${value}, ${value})`;
    context.fillRect(random() * size, random() * size, 1.5, 1.5);
  }
  context.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(7, 7);
  texture.anisotropy = 4;
  return texture;
}

export function createGrassTexture(): THREE.Texture {
  const size = 256;
  const canvas = createCanvas(size);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas is not available');

  const random = mulberry32(21);
  context.fillStyle = '#8cb873';
  context.fillRect(0, 0, size, size);

  const colors = ['#7fa968', '#98c67e', '#74a05e', '#a5cf8c', '#6c9858'];
  for (let index = 0; index < 3200; index += 1) {
    context.fillStyle = colors[Math.floor(random() * colors.length)] ?? '#8cb873';
    const x = random() * size;
    const y = random() * size;
    context.fillRect(x, y, 1 + random() * 2, 1 + random() * 3);
  }

  context.globalAlpha = 0.12;
  context.fillStyle = '#f7e5a5';
  for (let index = 0; index < 80; index += 1) {
    context.beginPath();
    context.arc(random() * size, random() * size, 1 + random() * 2, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(20, 20);
  texture.anisotropy = 4;
  return texture;
}
