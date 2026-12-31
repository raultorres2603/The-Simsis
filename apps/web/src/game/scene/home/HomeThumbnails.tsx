import { FURNITURE, type FurnitureDefinition } from '@the-simsis/game-config';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { WebGPURenderer } from 'three/webgpu';
import { awaitThumbnail, isThumbnailMissing } from '../../../home/thumbnails';
import { isWebGPURenderer } from '../../settings/rendererBackend';
import type { HomeKit } from './HomeFurniture';
import { disposeHomeGeometries, type HomeSlot } from './homeGeometry';

const SIZE = 160;
/** Sky, key and fill. */
const LAMP_INTENSITY = [1.5, 2.6, 0.9] as const;

/** Linear light to the 8-bit values a picture stores. */
const TO_SRGB = Uint8ClampedArray.from({ length: 256 }, (_, value) => {
  const linear = value / 255;
  return 255 * (linear <= 0.0031308 ? linear * 12.92 : 1.055 * linear ** (1 / 2.4) - 0.055);
});

interface Pixels {
  readonly data: ArrayLike<number>;
  readonly isBottomUp: boolean;
}

/** WebGL answers at once with the rows from the bottom up; WebGPU later, from the top down. */
async function readPixels(
  gl: THREE.WebGLRenderer,
  target: THREE.WebGLRenderTarget,
): Promise<Pixels> {
  if (isWebGPURenderer(gl)) {
    const { readRenderTargetPixelsAsync: read } = gl as unknown as WebGPURenderer;
    return { data: await read.call(gl, target, 0, 0, SIZE, SIZE), isBottomUp: false };
  }
  const data = new Uint8Array(SIZE * SIZE * 4);
  gl.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, data);
  return { data, isBottomUp: true };
}

/** The colour of a soft edge is mixed with the empty background. */
function toPicture({ data: pixels, isBottomUp }: Pixels): string | null {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const image = context.createImageData(SIZE, SIZE);
  for (let row = 0; row < SIZE; row += 1) {
    for (let column = 0; column < SIZE; column += 1) {
      const from = ((isBottomUp ? SIZE - 1 - row : row) * SIZE + column) * 4;
      const to = (row * SIZE + column) * 4;
      const alpha = pixels[from + 3]!;
      if (alpha === 0) continue;
      for (let channel = 0; channel < 3; channel += 1) {
        const value = Math.min(255, Math.round((pixels[from + channel]! * 255) / alpha));
        image.data[to + channel] = TO_SRGB[value]!;
      }
      image.data[to + 3] = alpha;
    }
  }
  context.putImageData(image, 0, 0);
  return canvas.toDataURL('image/png');
}

/** A small set of its own, outside the scene of the game: lights, a camera and a picture to fill. */
export class PieceStudio {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 40);
  private readonly target = new THREE.WebGLRenderTarget(SIZE, SIZE, { samples: 4 });

  private readonly lamps: readonly THREE.Light[];

  constructor() {
    const key = new THREE.DirectionalLight('#fff4e4');
    key.position.set(2, 5, 4);
    const fill = new THREE.DirectionalLight('#dfe9ff');
    fill.position.set(5, 2, -1);
    this.lamps = [new THREE.HemisphereLight('#ffffff', '#b9ad9c'), key, fill];
    this.scene.add(...this.lamps);
  }

  /** Points the camera so that the corners of the piece fill the picture. */
  private frame(subject: THREE.Object3D): void {
    const { camera } = this;
    const box = new THREE.Box3().setFromObject(subject);
    const centre = box.getCenter(new THREE.Vector3());
    camera.position.copy(centre).add(new THREE.Vector3(9, 8, 12));
    camera.lookAt(centre);
    camera.updateMatrixWorld();
    let extent = 0;
    for (let corner = 0; corner < 8; corner += 1) {
      const point = new THREE.Vector3(
        corner & 1 ? box.max.x : box.min.x,
        corner & 2 ? box.max.y : box.min.y,
        corner & 4 ? box.max.z : box.min.z,
      ).applyMatrix4(camera.matrixWorldInverse);
      extent = Math.max(extent, Math.abs(point.x), Math.abs(point.y));
    }
    camera.zoom = 0.94 / extent;
    camera.updateProjectionMatrix();
  }

  take(
    gl: THREE.WebGLRenderer,
    piece: FurnitureDefinition,
    { library, palette }: HomeKit,
    environment: THREE.Texture | null,
  ): Promise<string | null> {
    const geometries = library.single(piece);
    const subject = new THREE.Group();
    for (const [slot, geometry] of Object.entries(geometries)) {
      subject.add(new THREE.Mesh(geometry, palette.get(slot as HomeSlot)));
    }
    const picture = this.shoot(gl, subject, environment);
    disposeHomeGeometries(geometries);
    return picture;
  }

  /** The subject can be thrown away on return; only its pixels are waited for. */
  shoot(
    gl: THREE.WebGLRenderer,
    subject: THREE.Object3D,
    environment: THREE.Texture | null,
    /** More light, for what is flat and faces the camera. */
    light = 1,
  ): Promise<string | null> {
    const { scene, camera, target } = this;
    scene.environment = environment;
    // On the tiers with an environment the lamps add to it, and pale pieces would lose their pattern.
    scene.environmentIntensity = 0.35;
    this.lamps.forEach((lamp, index) => {
      lamp.intensity = LAMP_INTENSITY[index]! * (environment ? 0.55 : 1) * light;
    });
    scene.add(subject);
    this.frame(subject);

    const previousTarget = gl.getRenderTarget();
    const previousAlpha = gl.getClearAlpha();
    const previousColour = gl.getClearColor(new THREE.Color());
    gl.setRenderTarget(target);
    gl.setClearColor('#000000', 0);
    gl.clear();
    gl.render(scene, camera);
    const pixels = readPixels(gl, target);
    gl.setRenderTarget(previousTarget);
    gl.setClearColor(previousColour, previousAlpha);
    scene.remove(subject);
    return pixels.then(toPicture);
  }

  dispose(): void {
    this.target.dispose();
  }
}

/** Takes the missing pictures of the catalog, one a frame, while the editor is open. */
export function HomeThumbnails(kit: HomeKit) {
  const studio = useMemo(() => new PieceStudio(), []);
  useEffect(() => () => studio.dispose(), [studio]);

  useFrame(({ gl, scene }) => {
    const piece = FURNITURE.find(({ sku }) => isThumbnailMissing(sku));
    if (piece) void awaitThumbnail(piece.sku, studio.take(gl, piece, kit, scene.environment));
  });

  return null;
}
