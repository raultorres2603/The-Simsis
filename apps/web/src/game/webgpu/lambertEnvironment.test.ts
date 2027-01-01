import { texture, vec3 } from 'three/tsl';
import { EnvironmentNode, MeshLambertNodeMaterial, type NodeBuilder } from 'three/webgpu';
import { describe, expect, it, vi } from 'vitest';
import { lightFromEnvironment } from './lambertEnvironment';

function litMaterial(): MeshLambertNodeMaterial {
  const material = new MeshLambertNodeMaterial();
  lightFromEnvironment(material);
  return material;
}

describe('the sky on Lambert materials', () => {
  it('lights them with the environment of the scene, and with nothing when there is none', () => {
    const lit = { environmentNode: texture() } as unknown as NodeBuilder;
    expect(litMaterial().setupEnvironment(lit)).toBeInstanceOf(EnvironmentNode);
    expect(litMaterial().setupEnvironment({} as NodeBuilder)).toBeNull();
  });

  it('adds that light to the one the material already spreads', () => {
    const irradiance = vec3(0);
    const iblIrradiance = vec3(1);
    const addAssign = vi.fn();
    Object.defineProperty(irradiance, 'addAssign', { value: addAssign });
    const material = new MeshLambertNodeMaterial();
    const model = material.setupLightingModel();
    const indirect = vi.spyOn(model, 'indirect').mockImplementation(() => undefined);
    material.setupLightingModel = () => model;
    lightFromEnvironment(material);

    const builder = { context: { irradiance, iblIrradiance } } as unknown as NodeBuilder;
    material.setupLightingModel().indirect(builder);
    expect(addAssign).toHaveBeenCalledWith(iblIrradiance);
    expect(indirect).toHaveBeenCalledWith(builder);
  });
});
