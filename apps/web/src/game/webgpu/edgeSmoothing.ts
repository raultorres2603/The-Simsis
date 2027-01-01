/**
 * SMAA of a finished picture, as the composer of WebGL does it (`docs/specs/webgpu-live-effects.md`).
 *
 * three's node does the same steps with more work: every step in half floats, and the smoothed
 * picture in a target of its own that is then copied to the canvas. That picture is already screen
 * colour, so 8 bits per channel hold all of it, and the last step can draw on the canvas.
 */
import { smaa } from 'three/addons/tsl/display/SMAANode.js';
import { convertToTexture } from 'three/tsl';
import {
  QuadMesh,
  RendererUtils,
  UnsignedByteType,
  Vector2,
  type Node,
  type NodeBuilder,
  type NodeFrame,
  NodeMaterial,
  type RenderTarget,
  type WebGPURenderer,
} from 'three/webgpu';

/** The parts of three's `SMAANode` that its types leave out. */
interface SmoothingSteps {
  readonly _renderTargetEdges: RenderTarget;
  readonly _renderTargetWeights: RenderTarget;
  readonly _materialEdges: NodeMaterial;
  readonly _materialWeights: NodeMaterial;
  readonly _materialBlend: NodeMaterial;
  setSize(width: number, height: number): void;
  setup(builder: NodeBuilder): Node | null;
  updateBefore(frame: NodeFrame): void;
}

const quad = /*@__PURE__*/ new QuadMesh(new NodeMaterial());
const size = /*@__PURE__*/ new Vector2();
let rendererState: RendererUtils.RendererState;

function drawStep(renderer: WebGPURenderer, target: RenderTarget, material: NodeMaterial): void {
  renderer.setRenderTarget(target);
  quad.material = material;
  quad.render(renderer);
}

/** Makes the last step the output of the node. The two before it still have their targets. */
function blendOnCanvas(steps: SmoothingSteps): void {
  const buildSteps = steps.setup.bind(steps);
  steps.setup = (builder) => {
    buildSteps(builder);
    return steps._materialBlend.fragmentNode;
  };
  steps.updateBefore = (frame) => {
    const renderer = frame.renderer as WebGPURenderer;
    rendererState = RendererUtils.resetRendererState(renderer, rendererState);
    const { width, height } = renderer.getDrawingBufferSize(size);
    steps.setSize(width, height);
    drawStep(renderer, steps._renderTargetEdges, steps._materialEdges);
    drawStep(renderer, steps._renderTargetWeights, steps._materialWeights);
    RendererUtils.restoreRendererState(renderer, rendererState);
  };
}

/** What it creates goes on `owned`, for whoever takes the picture down. */
export function smoothEdges(picture: Node, owned: { dispose: () => void }[]): Node {
  const finished = convertToTexture(picture, null, null, {
    type: UnsignedByteType,
    depthBuffer: false,
  });
  const edges = smaa(finished);
  const steps = edges as unknown as SmoothingSteps;
  steps._renderTargetEdges.texture.type = UnsignedByteType;
  steps._renderTargetWeights.texture.type = UnsignedByteType;
  blendOnCanvas(steps);
  owned.push(edges, finished);
  return edges;
}
