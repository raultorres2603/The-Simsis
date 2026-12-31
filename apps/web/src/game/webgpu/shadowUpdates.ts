/**
 * `WebGLRenderer` skips the shadow pass while `shadowMap.autoUpdate` is off, which is how a planar
 * reflection reuses the shadows of the frame. The WebGPU renderer ignores that flag and draws them
 * again for every camera, mirrors included. This gives the flag its meaning back.
 */
import { ShadowNode } from 'three/webgpu';

interface ShadowFrame {
  readonly renderer: { readonly shadowMap: { readonly autoUpdate?: boolean } };
}

type UpdateShadow = (this: unknown, frame: ShadowFrame) => unknown;

/** On the prototype itself, so a hot-reloaded copy of this module does not wrap it twice. */
const INSTALLED = Symbol.for('simsis.shadowUpdates');

export function installShadowUpdates(
  prototype: object = ShadowNode.prototype as unknown as object,
): void {
  const node = prototype as { updateBefore: UpdateShadow; [INSTALLED]?: true };
  if (node[INSTALLED]) return;
  node[INSTALLED] = true;
  const updateBefore = node.updateBefore;
  node.updateBefore = function (frame) {
    if (frame.renderer.shadowMap.autoUpdate === false) return undefined;
    return updateBefore.call(this, frame);
  };
}
