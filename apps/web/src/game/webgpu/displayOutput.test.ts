import { describe, expect, it } from 'vitest';
import {
  ACESFilmicToneMapping,
  Color,
  Fog,
  LinearSRGBColorSpace,
  NeutralToneMapping,
  NoToneMapping,
  NodeMaterial,
  SRGBColorSpace,
  Scene,
  type Node,
  type NodeBuilder,
  type WebGPURenderer,
} from 'three/webgpu';
import { context, vec4 } from 'three/tsl';
import { createDisplayOutput } from './displayOutput';

/** `RenderOutputNode` members that `@types/three` leaves out. */
interface RenderOutput {
  readonly isRenderOutputNode?: true;
  readonly outputColorSpace: string;
  readonly premultipliedAlpha: boolean;
  getToneMapping(): number;
}

function fakeRenderer() {
  return {
    contextNode: context({}),
    toneMapping: NoToneMapping,
    outputColorSpace: SRGBColorSpace,
  } as unknown as WebGPURenderer;
}

describe('WebGPU display output', () => {
  it('keeps the direct state for `compileAsync` and returns every setting afterwards', () => {
    const renderer = fakeRenderer();
    const buffered = renderer.contextNode;
    const output = createDisplayOutput(renderer);
    // React Three Fiber sets the tone mapping after the renderer exists.
    renderer.toneMapping = ACESFilmicToneMapping;
    const scene = new Scene();

    output.run(true, scene, () => {});
    // three builds the queued pipelines now; their cache key follows this state.
    expect(renderer.toneMapping).toBe(NoToneMapping);
    expect(renderer.outputColorSpace).toBe(LinearSRGBColorSpace);
    const direct = renderer.contextNode;
    expect(direct).not.toBe(buffered);
    // A new context would rebuild every pipeline, so it must be stable.
    expect(output.run(true, scene, () => renderer.contextNode)).toBe(direct);

    // Post-processing after Low: no second tone mapping or encoding is left.
    output.run(false, scene, () => {
      expect(renderer.contextNode).toBe(buffered);
      expect(renderer.toneMapping).toBe(ACESFilmicToneMapping);
      expect(renderer.outputColorSpace).toBe(SRGBColorSpace);
    });
    expect(output.run(true, scene, () => renderer.contextNode)).toBe(direct);
  });

  it('follows a tone mapping that the canvas sets during direct output', () => {
    const renderer = fakeRenderer();
    const output = createDisplayOutput(renderer);
    const scene = new Scene();
    renderer.toneMapping = ACESFilmicToneMapping;
    const before = output.run(true, scene, () => renderer.contextNode);

    renderer.toneMapping = NeutralToneMapping;
    renderer.outputColorSpace = SRGBColorSpace;
    expect(output.run(true, scene, () => renderer.contextNode)).not.toBe(before);
    expect(renderer.toneMapping).toBe(NoToneMapping);
    output.run(false, scene, () => {});
    expect(renderer.toneMapping).toBe(NeutralToneMapping);
    expect(renderer.outputColorSpace).toBe(SRGBColorSpace);
  });

  it('encodes the background only while it draws, also when drawing fails', () => {
    const output = createDisplayOutput(fakeRenderer());
    const scene = new Scene();
    const background = new Color(0.5, 0.2, 0.1);
    scene.background = background;
    expect(() =>
      output.run(true, scene, () => {
        const drawn = (scene.background as Color).toArray();
        new Color(0.5, 0.2, 0.1)
          .convertLinearToSRGB()
          .toArray()
          .forEach((channel, i) => expect(drawn[i]).toBeCloseTo(channel, 5));
        throw new Error('lost');
      }),
    ).toThrow('lost');
    expect(scene.background).toBe(background);
    expect(background.toArray()).toEqual([0.5, 0.2, 0.1]);
  });

  describe('material output', () => {
    /** Records what three's fog and premultiplication steps receive. */
    function outputOf(
      material: NodeMaterial,
      { isOutputTarget = true, direct = true }: { isOutputTarget?: boolean; direct?: boolean } = {},
    ) {
      const renderer = fakeRenderer();
      renderer.toneMapping = ACESFilmicToneMapping;
      const output = createDisplayOutput(renderer);
      const current = output.run(direct, new Scene(), () => renderer.contextNode);
      const color = vec4(0.2, 0.4, 0.6, 0.5) as unknown as Node<'vec4'>;
      const linearFog = vec4(0) as unknown as Node;
      const builder = {
        context: (current as unknown as { value: object }).value,
        renderer: { isOutputTarget },
        scene: { fog: new Fog(0x88aacc, 10, 50) },
        fogNode: linearFog,
      };
      const steps: string[] = [];
      let received: unknown = null;
      let fogNode: Node | null = null;
      Object.assign(material, {
        premultipliedAlpha: true,
        setupFog: (_builder: unknown, node: Node) => {
          steps.push('fog');
          received = node;
          fogNode = builder.fogNode;
          return node;
        },
        setupPremultipliedAlpha: (_builder: unknown, node: Node) => {
          steps.push('premultiply');
          return node;
        },
      });
      material.setupOutput(builder as unknown as NodeBuilder, color);
      return {
        steps,
        encoded: received as RenderOutput,
        untouched: received === color && fogNode === linearFog,
        fogEncoded: fogNode !== linearFog,
        fogRestored: builder.fogNode === linearFog,
      };
    }

    it('tone maps and encodes before an encoded fog and premultiplication', () => {
      const result = outputOf(new NodeMaterial());
      expect(result.encoded.isRenderOutputNode).toBe(true);
      expect(result.encoded.getToneMapping()).toBe(ACESFilmicToneMapping);
      expect(result.encoded.outputColorSpace).toBe(SRGBColorSpace);
      expect(result.encoded.premultipliedAlpha).toBe(false);
      expect(result.steps).toEqual(['fog', 'premultiply']);
      expect(result.fogEncoded).toBe(true);
      expect(result.fogRestored).toBe(true);
    });

    it('keeps `toneMapped: false` colours as authored', () => {
      const material = new NodeMaterial();
      material.toneMapped = false;
      expect(outputOf(material).encoded.getToneMapping()).toBe(NoToneMapping);
    });

    it('leaves render targets and the buffered mode linear', () => {
      expect(outputOf(new NodeMaterial(), { isOutputTarget: false }).untouched).toBe(true);
      expect(outputOf(new NodeMaterial(), { direct: false }).untouched).toBe(true);
    });
  });
});
