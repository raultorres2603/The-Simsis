import * as THREE from 'three';
import { useGameStore } from '../../../state/useGameStore';
import { getGraphicsConfig } from '../../settings/GraphicsConfig';

export interface SignStyle {
  background: string;
  foreground: string;
  accent: string;
}

/**
 * Draws a flat storefront or portal sign onto a small canvas texture. Text is
 * rendered at runtime, so no font or image file ships with the mall.
 */
export function createSignTexture(
  text: string,
  style: SignStyle,
  size: { width: number; height: number } = { width: 512, height: 128 },
): THREE.CanvasTexture {
  // TASK-043: High and Ultra draw signs at twice the pixel size for crisp lettering.
  const scale = getGraphicsConfig(useGameStore.getState().graphics).textureScale >= 2 ? 2 : 1;
  const canvas = document.createElement('canvas');
  canvas.width = size.width * scale;
  canvas.height = size.height * scale;
  const context = canvas.getContext('2d');
  if (context) {
    context.scale(scale, scale);
    context.fillStyle = style.background;
    context.fillRect(0, 0, size.width, size.height);
    context.fillStyle = style.accent;
    const band = Math.round(size.height * 0.11);
    context.fillRect(0, size.height - band, size.width, band);
    context.fillStyle = style.foreground;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    let fontSize = Math.round(size.height * 0.5);
    const margin = Math.round(size.width * 0.09);
    context.font = `700 ${fontSize}px system-ui, sans-serif`;
    while (context.measureText(text).width > size.width - margin && fontSize > 12) {
      fontSize -= 2;
      context.font = `700 ${fontSize}px system-ui, sans-serif`;
    }
    context.fillText(text, size.width / 2, (size.height - band) / 2 + size.height * 0.02);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
