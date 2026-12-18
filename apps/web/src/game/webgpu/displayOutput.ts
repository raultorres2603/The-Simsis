/**
 * Direct display output for the tiers without post-processing (Low) on WebGPU.
 *
 * `WebGPURenderer` normally draws the scene into a linear HDR buffer and tone
 * maps the finished frame. `WebGLRenderer` without a composer tone maps and
 * encodes inside each material instead, and then blends on the sRGB canvas.
 * The same scene therefore differed on Low: transparent glass and water blend
 * in another colour space, and the sky and fog colours, which WebGL shows as
 * authored, were tone mapped too.
 *
 * With this output active, every material drawn to the canvas follows the WebGL
 * order of `meshphysical.glsl.js`: tone mapping (unless `toneMapped` is off),
 * sRGB encoding, fog with the encoded fog colour, premultiplied alpha. It also
 * saves the intermediate buffer and its full-screen pass.
 *
 * three's own `DirectRenderPipeline` is close, but it tone maps the background,
 * the fog and `toneMapped: false` materials, and has no way to precompile.
 */
import {
  Color,
  LinearSRGBColorSpace,
  NoToneMapping,
  NodeMaterial,
  SRGBColorSpace,
  type Fog,
  type Node,
  type Scene,
  type WebGPURenderer,
} from 'three/webgpu';
import { context, fog, rangeFogFactor, reference, renderOutput } from 'three/tsl';
import type { DisplayOutput } from '../settings/rendererBackend';

/** Marks node builds made for the canvas; part of every pipeline cache key. */
const CONTEXT_FLAG = 'simsisDisplayOutput';

/** The parts of three's `NodeBuilder` used here (not all are in `@types/three`). */
interface OutputBuilder {
  readonly context: Record<string, unknown>;
  readonly renderer: { readonly isOutputTarget: boolean; toneMapping: number };
  readonly scene: { readonly fog: unknown } | null;
  fogNode: Node | null;
}

interface DisplayContext {
  readonly toneMapping: WebGPURenderer['toneMapping'];
}

function encodedFog(source: Fog): Node {
  const color = renderOutput(
    reference('color', 'color', source) as unknown as Node,
    NoToneMapping,
    SRGBColorSpace,
  );
  color.premultipliedAlpha = false;
  const factor = rangeFogFactor(
    reference('near', 'float', source) as unknown as Node,
    reference('far', 'float', source) as unknown as Node,
  );
  return fog(color, factor);
}

/** On the prototype itself, so a hot-reloaded copy of this module does not wrap it twice. */
const INSTALLED = Symbol.for('simsis.displayOutput');

/** Teaches every node material the WebGL output order; inert without the context flag. */
function installMaterialOutput(): void {
  const prototype = NodeMaterial.prototype as NodeMaterial & { [INSTALLED]?: true };
  if (prototype[INSTALLED]) return;
  prototype[INSTALLED] = true;
  const setupOutput = NodeMaterial.prototype.setupOutput;
  NodeMaterial.prototype.setupOutput = function (this: NodeMaterial, builder, outputNode) {
    const build = builder as unknown as OutputBuilder;
    const display = build.context[CONTEXT_FLAG] as DisplayContext | undefined;
    if (!display || !build.renderer.isOutputTarget) {
      return setupOutput.call(this, builder, outputNode);
    }
    const encoded = renderOutput(
      outputNode,
      this.toneMapped ? display.toneMapping : NoToneMapping,
      SRGBColorSpace,
    );
    // Premultiplication comes after this step, as in WebGL.
    encoded.premultipliedAlpha = false;
    const linearFog = build.fogNode;
    const source = build.scene?.fog as Fog | null | undefined;
    if (linearFog && source?.isFog) build.fogNode = encodedFog(source);
    try {
      return setupOutput.call(this, builder, encoded);
    } finally {
      build.fogNode = linearFog;
    }
  };
}

/**
 * Builds the direct output of one renderer. `run` switches the renderer between
 * the two modes, and the mode stays until the next call: `compileAsync` keeps
 * building pipelines after it returns, and three keys those on the sample count
 * and colour space that follow from this state. Every draw and compile to the
 * canvas must therefore go through `run`. Draws into render targets ignore it.
 */
export function createDisplayOutput(renderer: WebGPURenderer): DisplayOutput {
  installMaterialOutput();
  const bufferedContext = renderer.contextNode;
  let directContext = bufferedContext;
  let directToneMapping: DisplayContext['toneMapping'] | null = null;
  /** The renderer's own settings while direct mode replaces them. */
  let replaced: Pick<WebGPURenderer, 'toneMapping' | 'outputColorSpace'> | null = null;
  const encodedBackground = new Color();

  function enterDirect(): void {
    // React Three Fiber sets both values again when the canvas reconfigures.
    const untouched =
      renderer.toneMapping === NoToneMapping && renderer.outputColorSpace === LinearSRGBColorSpace;
    if (!replaced || !untouched) {
      const { toneMapping, outputColorSpace } = renderer;
      replaced = { toneMapping, outputColorSpace };
    }
    const { toneMapping } = replaced;
    if (directToneMapping !== toneMapping) {
      directToneMapping = toneMapping;
      directContext = context({
        [CONTEXT_FLAG]: { toneMapping } satisfies DisplayContext,
      }) as unknown as WebGPURenderer['contextNode'];
    }
    renderer.contextNode = directContext;
    // Both off: three then draws to the canvas without its HDR buffer.
    renderer.toneMapping = NoToneMapping;
    renderer.outputColorSpace = LinearSRGBColorSpace;
  }

  function leaveDirect(): void {
    if (!replaced) return;
    renderer.contextNode = bufferedContext;
    if (renderer.toneMapping === NoToneMapping) renderer.toneMapping = replaced.toneMapping;
    if (renderer.outputColorSpace === LinearSRGBColorSpace) {
      renderer.outputColorSpace = replaced.outputColorSpace;
    }
    replaced = null;
  }

  return {
    run(direct, scene: Scene, draw) {
      if (!direct) {
        leaveDirect();
        return draw();
      }
      enterDirect();
      const { background } = scene;
      // The clear colour reaches the canvas as it is, so it must be encoded.
      if (background instanceof Color) {
        scene.background = encodedBackground.copy(background).convertLinearToSRGB();
      }
      try {
        return draw();
      } finally {
        scene.background = background;
      }
    },
  };
}
