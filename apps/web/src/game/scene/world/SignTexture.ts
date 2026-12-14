import * as THREE from 'three';

export interface SignStyle {
  background: string;
  foreground: string;
  accent: string;
}

/**
 * Draws a flat storefront or portal sign onto a small canvas texture. Text is
 * rendered at runtime, so no font or image file ships with the mall.
 */
export function createSignTexture(text: string, style: SignStyle): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = style.background;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = style.accent;
    context.fillRect(0, canvas.height - 14, canvas.width, 14);
    context.fillStyle = style.foreground;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    let size = 64;
    context.font = `700 ${size}px system-ui, sans-serif`;
    while (context.measureText(text).width > canvas.width - 48 && size > 24) {
      size -= 4;
      context.font = `700 ${size}px system-ui, sans-serif`;
    }
    context.fillText(text, canvas.width / 2, (canvas.height - 14) / 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
