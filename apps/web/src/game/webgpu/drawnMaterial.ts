/**
 * Per-draw value lookups for the ported materials.
 *
 * three builds one node graph per render-object cache key and reuses it for
 * every material with the same key. That key comes from the material the scene
 * holds: its `customProgramCacheKey()` (the GLSL key, such as
 * `building-surface:trim:2`) and on/off flags for its properties, not the
 * colour or texture values. The trim, window-frame and sill materials of one
 * building therefore share a graph. A node that captures one material's colour,
 * texture or uniform holder would feed that value to all of them.
 *
 * The helpers below read the value from the material being drawn instead, the
 * way three's own `materialReference` does. three runs them whenever it
 * refreshes an object's bindings: on its first draw and when the material
 * changes, and on every draw for materials marked node-driven.
 */
import type * as THREE from 'three/webgpu';
import { materialReference, reference, texture } from 'three/tsl';
import { getNodePatches, type NodePatches } from '../scene/nodePatches';

/** The material drawn now, or null while three is not drawing an object. */
type DrawnMaterial = THREE.Material | null;

/** A built-in property of the drawn material, such as `color` or `normalScale`. */
export function drawnProperty<const T extends string>(name: string, type: T) {
  return materialReference(name, type) as unknown as ReturnType<
    typeof reference<T, THREE.Material>
  >;
}

/**
 * `object[property]` of an object the drawn material's descriptor names, such
 * as a uniform holder's `value`. `initial` is used before the first draw.
 */
export function drawnReference<const T extends string, O extends object>(
  property: string,
  type: T,
  initial: O,
  pick: (patches: Readonly<NodePatches>) => O | undefined,
) {
  const node = reference(property, type, initial);
  node.updateReference = (state: { material?: DrawnMaterial }) => {
    const patches = state.material ? getNodePatches(state.material) : undefined;
    node.reference = (patches && pick(patches)) ?? initial;
    return node.reference;
  };
  return node;
}

/** A texture sample whose texture is the one the drawn material's descriptor names. */
export function drawnTexture(
  initial: THREE.Texture,
  at: THREE.Node<'vec2'>,
  pick: (material: THREE.Material) => THREE.Texture | null | undefined,
): THREE.TextureNode {
  return texture(initial, at).onObjectUpdate(({ material }) =>
    material ? (pick(material) ?? undefined) : undefined,
  );
}

/** The descriptor-aware texture pick for a node patch. */
export function patchTexture(
  pick: (patches: Readonly<NodePatches>) => THREE.Texture | null | undefined,
): (material: THREE.Material) => THREE.Texture | null | undefined {
  return (material) => {
    const patches = getNodePatches(material);
    return patches ? pick(patches) : undefined;
  };
}
