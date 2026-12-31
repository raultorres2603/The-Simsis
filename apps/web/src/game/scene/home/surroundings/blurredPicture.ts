import * as THREE from 'three';
import { isWebGPURenderer } from '../../../settings/rendererBackend';

/**
 * A picture of a scene, blurred and kept in a texture (TASK-078). The camera of the game is
 * orthographic and never turns, so what is far away moves on the screen as one flat picture: it is
 * drawn once, and costs one textured rectangle a frame.
 */

/** Rectangles that a blurred pixel adds up, on each side of its middle. */
const TAPS = 8;

/**
 * One pass of a Gaussian blur as a stack of shifted copies that add up to one. It needs no shader of
 * its own. `isTurned` reads the picture upside down.
 */
function buildStack(stepX: number, stepY: number, isTurned: boolean): THREE.BufferGeometry {
  const weights = Array.from({ length: TAPS * 2 + 1 }, (_, index) => {
    const from = (index - TAPS) / TAPS;
    return Math.exp(-3 * from * from);
  });
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const position: number[] = [];
  const uv: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  weights.forEach((weight, copy) => {
    const [dx, dy] = [(copy - TAPS) * stepX, (copy - TAPS) * stepY];
    for (const [x, y] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ] as const) {
      position.push(x * 2 - 1, y * 2 - 1, 0);
      uv.push(x + dx, (isTurned ? 1 - y : y) + dy);
      color.push(weight / total, weight / total, weight / total);
    }
    index.push(...[0, 1, 2, 0, 2, 3].map((corner) => copy * 4 + corner));
  });
  return new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    .setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    .setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
    .setIndex(index);
}

export interface PictureSize {
  /** Pixels. */
  readonly width: number;
  readonly height: number;
  /** How far the blur reaches, in pixels. */
  readonly blur: number;
}

function createTarget({ width, height }: PictureSize, depthBuffer: boolean) {
  return new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, depthBuffer });
}

export class BlurredPicture {
  private readonly target: THREE.WebGLRenderTarget;

  constructor(private readonly size: PictureSize) {
    this.target = createTarget(size, true);
  }

  get texture(): THREE.Texture {
    return this.target.texture;
  }

  /** Draws the scene and blurs it. The renderer is left as it was. */
  take(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
    const { width, height, blur } = this.size;
    const scratch = createTarget(this.size, false);
    const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
    const stack = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        // A plain sum: additive blending would multiply by the alpha, which adds up as well.
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    stack.frustumCulled = false;
    const stage = new THREE.Scene();
    stage.background = new THREE.Color('#000000');
    stage.add(stack);

    const pass = (
      from: THREE.WebGLRenderTarget,
      to: THREE.WebGLRenderTarget,
      x: number,
      y: number,
      isTurned = false,
    ) => {
      stack.geometry.dispose();
      stack.geometry = buildStack(x, y, isTurned);
      stack.material.map = from.texture;
      gl.setRenderTarget(to);
      gl.clear();
      gl.render(stage, flat);
    };

    const previous = gl.getRenderTarget();
    try {
      gl.setRenderTarget(this.target);
      gl.clear();
      gl.render(scene, camera);
      pass(this.target, scratch, blur / TAPS / width, 0);
      // With WebGPU a picture starts at the top, so every read turns it over: two here and one in the
      // scene. One of them less, and it is upright.
      pass(scratch, this.target, 0, blur / TAPS / height, isWebGPURenderer(gl));
    } finally {
      gl.setRenderTarget(previous);
      stack.geometry.dispose();
      stack.material.dispose();
      scratch.dispose();
    }
  }

  dispose(): void {
    this.target.dispose();
  }
}
