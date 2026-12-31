import * as THREE from 'three/webgpu';
import { vec2 } from 'three/tsl';
import { describe, expect, it } from 'vitest';
import { patchShader } from '../scene/nodePatches';
import { drawnReference, drawnTexture, patchTexture } from './drawnMaterial';

/** What three's node frame passes to per-object updates. */
const frameFor = (material: THREE.Material | null) => ({ material }) as unknown as THREE.NodeFrame;

function glassWithSky(color: string) {
  const material = new THREE.MeshStandardMaterial();
  const sky = { value: new THREE.Color(color) };
  patchShader(material, {
    key: 'glass',
    glsl: () => {},
    nodes: { glass: { options: { transparent: false, sky: color }, sky } },
  });
  return { material, sky };
}

describe('drawn-material lookups', () => {
  it('reads a uniform holder from the material being drawn, not the one that built the node', () => {
    const first = glassWithSky('#ff0000');
    const second = glassWithSky('#0000ff');
    const node = drawnReference('value', 'color', first.sky, (patches) => patches.glass?.sky);

    expect(node.updateReference(frameFor(second.material))).toBe(second.sky);
    expect(node.updateReference(frameFor(first.material))).toBe(first.sky);
  });

  it('falls back to the build-time holder outside a draw or without a descriptor', () => {
    const first = glassWithSky('#ff0000');
    const node = drawnReference('value', 'color', first.sky, (patches) => patches.glass?.sky);
    expect(node.updateReference(frameFor(null))).toBe(first.sky);
    expect(node.updateReference(frameFor(new THREE.MeshStandardMaterial()))).toBe(first.sky);
  });

  it('switches a texture sample to the drawn material’s texture on each object refresh', () => {
    const a = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
    const b = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
    const node = drawnTexture(
      a.map!,
      vec2(0, 0),
      (material) => (material as THREE.MeshStandardMaterial).map,
    );

    node.update(frameFor(b));
    expect(node.value).toBe(b.map);
    node.update(frameFor(a));
    expect(node.value).toBe(a.map);
  });

  it('keeps the current texture when the drawn material has no matching descriptor', () => {
    const hairMap = new THREE.Texture();
    const node = drawnTexture(
      hairMap,
      vec2(0, 0),
      patchTexture((patches) => patches.hair?.map),
    );
    node.update(frameFor(new THREE.MeshStandardMaterial()));
    expect(node.value).toBe(hairMap);
  });
});
