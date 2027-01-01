/**
 * The contact shadows of `settings/contactOcclusion.ts` as a node, so both renderers darken the
 * same places. Same two steps: a few reads of the depth in a small target, then the mean of each
 * 4 x 4 block when the picture is put together.
 *
 * Two things differ from the GLSL: textures start at the top, and depth goes from 0 to 1.
 */
import {
  Fn,
  float,
  int,
  ivec2,
  passTexture,
  screenCoordinate,
  textureSize,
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
  RGFormat,
  RenderTarget,
  RendererUtils,
  Vector2,
  type Camera,
  type NodeFrame,
  type PassNode,
  type TextureNode,
} from 'three/webgpu';
import type { ContactOcclusionOptions } from '../settings/contactOcclusion';
import { CONTACT_OCCLUSION } from '../settings/effectPresets';

type IVec2Node = Node<'ivec2'>;
type Vec2Node = Node<'vec2'>;
type Vec3Node = Node<'vec3'>;
type FloatNode = Node<'float'>;

/** Turn between two reads that never lines up with an earlier one. */
const GOLDEN_ANGLE = 2.3999632;

/**
 * Place of a pixel in a 4 x 4 ordered pattern, 0 to 15: neighbours are as far apart as possible.
 * The same numbers as the table `ORDER` of the GLSL.
 */
export function orderedCell(x: number, y: number): number {
  const mixed = x ^ y;
  return (mixed & 1) * 8 + (y & 1) * 4 + ((mixed >> 1) & 1) * 2 + ((y >> 1) & 1);
}

function orderedCellNode(x: Node<'int'>, y: Node<'int'>): FloatNode {
  const mixed = x.bitXor(y);
  const low = mixed
    .bitAnd(int(1))
    .mul(8)
    .add(y.bitAnd(int(1)).mul(4));
  const high = mixed.shiftRight(int(1)).bitAnd(int(1)).mul(2);
  return float(low.add(high).add(y.shiftRight(int(1)).bitAnd(int(1))));
}

/** three types the size of a texture as a plain node. */
function sizeOf(node: TextureNode): IVec2Node {
  return ivec2(textureSize(node, int(0)) as unknown as IVec2Node);
}

const quad = /*@__PURE__*/ new QuadMesh(new NodeMaterial());
const drawingBufferSize = /*@__PURE__*/ new Vector2();
let rendererState: RendererUtils.RendererState;

export class ContactOcclusionNode extends Node<'vec4'> {
  static get type(): string {
    return 'ContactOcclusionNode';
  }

  private readonly target = new RenderTarget(1, 1, {
    depthBuffer: false,
    format: RGFormat,
    type: HalfFloatType,
  });
  private readonly material = new NodeMaterial();
  private readonly result: TextureNode;
  private readonly projection;
  private readonly projectionInverse;

  constructor(
    private readonly depthNode: TextureNode,
    camera: Camera,
    private readonly options: ContactOcclusionOptions,
  ) {
    super('vec4');
    this.updateBeforeType = NodeUpdateType.FRAME;
    this.target.texture.name = 'ContactOcclusion';
    // The camera writes into these two matrices, so a zoom needs nothing here.
    this.projection = uniform(camera.projectionMatrix);
    this.projectionInverse = uniform(camera.projectionMatrixInverse);
    // passTexture only needs a node that renders before its texture is read.
    this.result = passTexture(this as unknown as PassNode, this.target.texture);
  }

  /** The position is that of the texel which is read, or flat ground gets stripes. */
  private viewPosition(texel: IVec2Node, size: IVec2Node): Vec3Node {
    const inside = ivec2(vec2(texel).clamp(vec2(0), vec2(size.sub(1))));
    const depth = (this.depthNode.load(inside) as unknown as Node<'vec4'>).r;
    const at = vec2(inside).add(0.5).div(vec2(size));
    const clip = vec4(at.x.mul(2).sub(1), at.y.mul(2).oneMinus(), depth, 1);
    const view = this.projectionInverse.mul(clip).toVar();
    return view.xyz.div(view.w).toVar();
  }

  /** The slope towards the neighbour on the same surface: the one with the smaller step in depth. */
  private slope(here: Vec3Node, texel: IVec2Node, along: IVec2Node, size: IVec2Node): Vec3Node {
    const back = here.sub(this.viewPosition(texel.sub(along), size)).toVar();
    const ahead = this.viewPosition(texel.add(along), size).sub(here).toVar();
    return back.z.abs().lessThan(ahead.z.abs()).select(back, ahead);
  }

  private buildOcclusion(): Node<'vec4'> {
    const { samples } = this.options;
    const { reach, bias } = CONTACT_OCCLUSION;
    return Fn(() => {
      const size = sizeOf(this.depthNode).toVar();
      const texel = ivec2(uv().mul(vec2(size))).toVar();
      const here = this.viewPosition(texel, size);
      const right = this.slope(here, texel, ivec2(1, 0), size);
      const up = this.slope(here, texel, ivec2(0, -1), size);
      const normal = right.cross(up).normalize().toVar();

      const { projection } = this;
      const w = projection.mul(vec4(here, 1)).w;
      // The first two numbers of the diagonal: how many half pictures a metre is.
      const scale = vec2(projection.mul(vec4(1, 0, 0, 0)).x, projection.mul(vec4(0, 1, 0, 0)).y);
      const pixels = vec2(size)
        .mul(scale)
        .mul(0.5 * reach)
        .div(w)
        .toVar();
      const turn = orderedCellNode(int(screenCoordinate.x), int(screenCoordinate.y))
        .div(16)
        .toVar();
      const start = turn.mul(5).add(0.5).fract().toVar();

      const hidden = float(0).toVar();
      for (let read = 0; read < samples; read += 1) {
        const share = start.add(read).div(samples);
        const angle = turn.mul(Math.PI * 2).add(read * GOLDEN_ANGLE);
        const offset = pixels.mul(share).mul(vec2(angle.cos(), angle.sin()));
        const there = this.viewPosition(texel.add(ivec2(offset.round())), size)
          .sub(here)
          .toVar();
        const squared = there.dot(there).toVar();
        const near = squared
          .div(reach * reach)
          .oneMinus()
          .max(0);
        const over = there.dot(normal).sub(bias).max(0);
        hidden.addAssign(near.mul(over).div(squared.add(0.01)));
      }
      return vec4(hidden.mul(reach / samples), here.z.negate(), 0, 1);
    })();
  }

  override setup(): TextureNode {
    this.material.name = 'ContactOcclusion';
    this.material.fragmentNode = this.buildOcclusion();
    return this.result;
  }

  /** What is left of the light at `at`: 1 where nothing is near. */
  lightAt(at: Vec2Node): FloatNode {
    return Fn(() => {
      const full = sizeOf(this.depthNode).toVar();
      const distance = this.viewPosition(ivec2(at.mul(vec2(full))), full).z.negate();
      const size = vec2(sizeOf(this.result)).toVar();
      const corner = at.mul(size).add(0.5).floor().toVar();
      const hidden = float(0).toVar();
      const total = float(0).toVar();
      // Each read sits between four texels, where the filter of the texture returns their mean.
      for (const [x, y] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ] as const) {
        const block = vec3(
          (this.result.sample(corner.add(vec2(x, y)).div(size)) as unknown as Node<'vec4'>).rgb,
        ).toVar();
        const away = block.g.sub(distance).div(CONTACT_OCCLUSION.depthTolerance);
        const weight = away.mul(away).add(1).reciprocal().toVar();
        hidden.addAssign(block.r.mul(weight));
        total.addAssign(weight);
      }
      return hidden.div(total).mul(-this.options.strength).exp();
    })();
  }

  override updateBefore({ renderer }: NodeFrame): undefined {
    if (!renderer) return;
    rendererState = RendererUtils.resetRendererState(renderer, rendererState);
    const { width, height } = renderer.getDrawingBufferSize(drawingBufferSize);
    const { resolutionScale } = this.options;
    this.target.setSize(
      Math.max(1, Math.round(width * resolutionScale)),
      Math.max(1, Math.round(height * resolutionScale)),
    );
    quad.material = this.material;
    quad.name = 'ContactOcclusion';
    renderer.setRenderTarget(this.target);
    quad.render(renderer);
    RendererUtils.restoreRendererState(renderer, rendererState);
  }

  override dispose(): void {
    super.dispose();
    this.target.dispose();
    this.material.dispose();
  }
}
