import * as THREE from 'three';
import { seededRandom } from '../../mall/geometryKit';
import type { MaterialQuality } from '../../../settings/GraphicsConfig';

/** Kraft cardboard, with the marks of a fragile box and the tape: see the regions of `carton.ts`. */

const COLOUR = '#b98f62';
const INK = 'rgba(62, 40, 22, 0.78)';

/** Corrugation, fibres and stains. */
function drawBoard(context: CanvasRenderingContext2D, side: number): void {
  const random = seededRandom(82);
  context.fillStyle = COLOUR;
  context.fillRect(0, 0, side, side);
  for (let x = 0; x < side; x += side / 128) {
    context.fillStyle = `rgba(70, 44, 20, ${0.02 + random() * 0.05})`;
    context.fillRect(x, 0, side / 256, side);
  }
  for (let fibre = 0; fibre < side * 3; fibre += 1) {
    const light = random() > 0.5;
    context.fillStyle = light ? 'rgba(255, 236, 205, 0.12)' : 'rgba(60, 36, 14, 0.12)';
    context.fillRect(random() * side, random() * side, 1 + random() * (side / 60), 1);
  }
}

/** This way up, fragile and keep dry, as every box has them. No words: they need no translation. */
function drawMarks(context: CanvasRenderingContext2D, side: number): void {
  const unit = side / 1024;
  context.save();
  context.scale(unit, unit);
  context.strokeStyle = INK;
  context.fillStyle = INK;
  context.lineWidth = 12;
  context.lineJoin = 'round';
  context.strokeRect(590, 520, 370, 250);
  for (const x of [640, 710]) {
    context.beginPath();
    context.moveTo(x, 560);
    context.lineTo(x + 26, 610);
    context.lineTo(x - 26, 610);
    context.closePath();
    context.fill();
    context.fillRect(x - 8, 605, 16, 110);
  }
  context.fillRect(610, 725, 130, 12);
  // The glass.
  context.beginPath();
  context.moveTo(800, 560);
  context.lineTo(900, 560);
  context.quadraticCurveTo(896, 650, 850, 655);
  context.quadraticCurveTo(804, 650, 800, 560);
  context.fill();
  context.fillRect(844, 650, 12, 70);
  context.fillRect(815, 720, 70, 14);
  // The brand: a house with a door.
  context.beginPath();
  context.moveTo(775, 190);
  context.lineTo(890, 290);
  context.lineTo(890, 420);
  context.lineTo(660, 420);
  context.lineTo(660, 290);
  context.closePath();
  context.stroke();
  context.fillRect(745, 330, 60, 90);
  context.restore();
}

function createTexture(side: number, anisotropy: number): THREE.CanvasTexture | null {
  const canvas = document.createElement('canvas');
  canvas.width = side;
  canvas.height = side;
  const context = canvas.getContext('2d');
  if (!context) return null;
  drawBoard(context, side);
  drawMarks(context, side);
  context.fillStyle = '#9c6b34';
  context.fillRect(0, side * 0.9, side, side * 0.1);
  context.fillStyle = 'rgba(255, 232, 190, 0.35)';
  context.fillRect(0, side * 0.93, side, side * 0.02);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

/** On Low it is a plain colour. The owner calls `dispose`. */
export class Cardboard {
  readonly material: THREE.Material;
  private readonly texture: THREE.Texture | null = null;

  constructor(quality: MaterialQuality, textureScale: number, anisotropy: number) {
    if (quality === 'basic') {
      this.material = new THREE.MeshLambertMaterial({ color: COLOUR, side: THREE.DoubleSide });
      return;
    }
    this.texture = createTexture(512 * Math.min(2, textureScale), anisotropy);
    this.material = new THREE.MeshStandardMaterial({
      color: this.texture ? '#ffffff' : COLOUR,
      map: this.texture,
      roughness: 0.92,
      side: THREE.DoubleSide,
    });
  }

  dispose(): void {
    this.texture?.dispose();
    this.material.dispose();
  }
}
