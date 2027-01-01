/**
 * The WebGL composer's mipmap bloom (`postprocessing` BloomEffect with
 * `mipmapBlur`) as a node, so both renderers glow the same.
 *
 * Three's own `BloomNode` is a different effect: it adds five blur levels on
 * top of each other, about three times the light, which hazed window panes,
 * roofs and grass next to bright walls. This one keeps the total light:
 * a soft luminance cut at half size, seven steps down, then six steps back up
 * that mix each level with the blurred one below it.
 *
 * `blendBloom` adds the result with the composer's screen blend.
 */
import {
  Fn,
  float,
  luminance,
  mix,
  passTexture,
  smoothstep,
  step,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import {
  HalfFloatType,
  Node,
  NodeMaterial,
  NodeUpdateType,
  QuadMesh,
  RenderTarget,
  RendererUtils,
  Vector2,
  type NodeFrame,
  type PassNode,
  type TextureNode,
} from 'three/webgpu';

/** What `HalfSizeBloomEffect` runs with; the unit test compares them. */
export const BLOOM_LEVELS = 7;
export const BLOOM_SPREAD = 0.85;
export const BLOOM_SMOOTHING = 0.03;

/** One texture read: x and y offset in source texels, and its weight. */
type Tap = readonly [x: number, y: number, weight: number];

const INNER = 0.125;
const OUTER = 0.05556;
export const DOWNSAMPLE_TAPS: readonly Tap[] = [
  [-1, 1, INNER],
  [1, 1, INNER],
  [-1, -1, INNER],
  [1, -1, INNER],
  [-2, 2, OUTER],
  [0, 2, OUTER],
  [2, 2, OUTER],
  [-2, 0, OUTER],
  [2, 0, OUTER],
  [-2, -2, OUTER],
  [0, -2, OUTER],
  [2, -2, OUTER],
  [0, 0, OUTER],
];
export const UPSAMPLE_TAPS: readonly Tap[] = [
  [-1, 1, 0.0625],
  [0, 1, 0.125],
  [1, 1, 0.0625],
  [-1, 0, 0.125],
  [0, 0, 0.25],
  [1, 0, 0.125],
  [-1, -1, 0.0625],
  [0, -1, 0.125],
  [1, -1, 0.0625],
];

/** Buffer sizes from the largest blur level to the smallest, rounded as the composer does. */
export function mipmapSizes(width: number, height: number): [number, number][] {
  const sizes: [number, number][] = [];
  let w = width;
  let h = height;
  for (let level = 0; level < BLOOM_LEVELS; level += 1) {
    w = Math.round(w * 0.5);
    h = Math.round(h * 0.5);
    sizes.push([w, h]);
  }
  return sizes;
}

function createTarget(name: string): RenderTarget {
  const target = new RenderTarget(1, 1, { depthBuffer: false, type: HalfFloatType });
  target.texture.name = name;
  target.texture.generateMipmaps = false;
  return target;
}

const quad = /*@__PURE__*/ new QuadMesh(new NodeMaterial());
const drawingBufferSize = /*@__PURE__*/ new Vector2();
let rendererState: RendererUtils.RendererState;

export class MipmapBloomNode extends Node<'vec4'> {
  static get type(): string {
    return 'MipmapBloomNode';
  }

  private readonly bright = createTarget('Bloom.Bright');
  private readonly down = Array.from({ length: BLOOM_LEVELS }, (_, i) =>
    createTarget(`Bloom.Down${i}`),
  );
  private readonly up = Array.from({ length: BLOOM_LEVELS - 1 }, (_, i) =>
    createTarget(`Bloom.Up${i}`),
  );

  private readonly source = texture(this.bright.texture);
  private readonly support = texture(this.down[0]!.texture);
  private readonly texel = uniform(new Vector2());

  private readonly brightMaterial = new NodeMaterial();
  private readonly downMaterial = new NodeMaterial();
  private readonly upMaterial = new NodeMaterial();
  private readonly result: TextureNode;

  constructor(
    private readonly inputNode: Node<'vec4'>,
    private readonly threshold: number,
  ) {
    super('vec4');
    this.updateBeforeType = NodeUpdateType.FRAME;
    // passTexture only needs a node that renders before its texture is read.
    this.result = passTexture(this as unknown as PassNode, this.up[0]!.texture);
  }

  override setup(): TextureNode {
    const { source, support, texel } = this;

    this.brightMaterial.name = 'Bloom_bright';
    this.brightMaterial.fragmentNode = Fn(() => {
      const color = this.inputNode.rgb.toVar();
      const start = float(this.threshold);
      return vec4(color.mul(smoothstep(start, start.add(BLOOM_SMOOTHING), luminance(color))), 1);
    })();

    this.downMaterial.name = 'Bloom_down';
    this.downMaterial.fragmentNode = Fn(() => {
      const sum = vec3(0).toVar();
      for (const [x, y, weight] of DOWNSAMPLE_TAPS) {
        const at = uv().add(texel.mul(vec2(x, y)));
        // Outside the frame counts as black, as in the composer.
        const inside = step(0, at.x).mul(step(at.x, 1)).mul(step(0, at.y)).mul(step(at.y, 1));
        sum.addAssign(source.sample(at).rgb.mul(inside.mul(weight)));
      }
      return vec4(sum, 1);
    })();

    this.upMaterial.name = 'Bloom_up';
    this.upMaterial.fragmentNode = Fn(() => {
      const sum = vec3(0).toVar();
      for (const [x, y, weight] of UPSAMPLE_TAPS) {
        sum.addAssign(source.sample(uv().add(texel.mul(vec2(x, y)))).rgb.mul(weight));
      }
      return vec4(mix(support.sample(uv()).rgb, sum, BLOOM_SPREAD), 1);
    })();

    return this.result;
  }

  override updateBefore({ renderer }: NodeFrame): undefined {
    if (!renderer) return;
    rendererState = RendererUtils.resetRendererState(renderer, rendererState);

    const { width, height } = renderer.getDrawingBufferSize(drawingBufferSize);
    const [halfWidth, halfHeight] = [Math.ceil(width / 2), Math.ceil(height / 2)];
    this.bright.setSize(halfWidth, halfHeight);
    mipmapSizes(halfWidth, halfHeight).forEach(([w, h], level) => {
      this.down[level]!.setSize(w, h);
      this.up[level]?.setSize(w, h);
    });

    const draw = (material: NodeMaterial, target: RenderTarget): void => {
      quad.material = material;
      quad.name = `Bloom [ ${target.texture.name} ]`;
      renderer.setRenderTarget(target);
      quad.render(renderer);
    };
    const read = (from: RenderTarget): void => {
      this.source.value = from.texture;
      this.texel.value.set(1 / from.width, 1 / from.height);
    };

    draw(this.brightMaterial, this.bright);
    let previous = this.bright;
    for (const target of this.down) {
      read(previous);
      draw(this.downMaterial, target);
      previous = target;
    }
    for (let level = this.up.length - 1; level >= 0; level -= 1) {
      read(previous);
      this.support.value = this.down[level]!.texture;
      previous = this.up[level]!;
      draw(this.upMaterial, previous);
    }

    RendererUtils.restoreRendererState(renderer, rendererState);
  }

  override dispose(): void {
    super.dispose();
    for (const target of [this.bright, ...this.down, ...this.up]) target.dispose();
    for (const material of [this.brightMaterial, this.downMaterial, this.upMaterial]) {
      material.dispose();
    }
  }
}

/** The composer's screen blend: bright areas take less glow than dark ones. */
export function blendBloom(color: Node<'vec3'>, glow: Node<'vec3'>): Node<'vec3'> {
  return color.add(glow).sub(color.mul(glow).min(1));
}
