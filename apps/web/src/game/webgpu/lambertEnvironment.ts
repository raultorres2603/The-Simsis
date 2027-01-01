/**
 * The light of the sky on Lambert materials.
 *
 * `WebGLRenderer` lights them with `scene.environment`, as it does with the standard ones. The
 * WebGPU renderer gives it to the standard ones alone, so tape, cardboard and beards came out darker.
 */
import {
  EnvironmentNode,
  type MeshLambertNodeMaterial,
  type Node,
  type NodeBuilder,
} from 'three/webgpu';

interface LitBuilder extends NodeBuilder {
  /** `scene.environment` as a node; the types of three leave it out. */
  readonly environmentNode?: Node | null;
}

/** What `EnvironmentNode` and the lights write, each on its own. */
interface IndirectLight {
  readonly irradiance: Node<'vec3'>;
  readonly iblIrradiance: Node<'vec3'>;
}

export function lightFromEnvironment(material: MeshLambertNodeMaterial): void {
  const setupEnvironment = material.setupEnvironment.bind(material);
  material.setupEnvironment = (builder) => {
    const own = setupEnvironment(builder);
    const { environmentNode } = builder as LitBuilder;
    return own ?? (environmentNode ? new EnvironmentNode(environmentNode) : null);
  };
  const setupLightingModel = material.setupLightingModel.bind(material);
  material.setupLightingModel = () => {
    const model = setupLightingModel();
    const indirect = model.indirect.bind(model);
    model.indirect = (builder) => {
      const light = builder.context as unknown as IndirectLight;
      light.irradiance.addAssign(light.iblIrradiance);
      indirect(builder);
    };
    return model;
  };
}
