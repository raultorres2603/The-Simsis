/**
 * three's WebGPU renderer keeps one record for each object and pass it has drawn, with its buffers on
 * the card, and lets go of it only when the material or the object is disposed. The materials of the
 * game are shared and outlive a map, so the records of every map left behind piled up: about 1.2 MB
 * for each change of map (TASK-105). Here the records go with the object that left the scene.
 */
import type { Object3D } from 'three';

export interface DrawRecord {
  readonly object: Object3D;
  readonly scene: Object3D;
  /** `null` while it is being built. */
  readonly _bindings: unknown;
  dispose(): void;
}

/** The part of three's `RenderObjects` this needs. */
export interface DrawRecords {
  readonly _renderObjects: ReadonlySet<DrawRecord>;
  createRenderObject(...args: unknown[]): DrawRecord;
}

/** Long enough for a map to finish its first frames, which make most of the records. */
const SWEEP_DELAY_MS = 2000;

/**
 * An object may already be out when it is recorded: a map compiles in the background while its meshes
 * are merged again. Full-screen passes are drawn with an empty scene, and nothing says when they end.
 */
function hasLeft({ object, scene, _bindings }: DrawRecord): boolean {
  // To dispose one that is half built would take away what others share with it. The next sweep does it.
  if (_bindings === null || scene.children.length === 0) return false;
  let root = object;
  while (root.parent) root = root.parent;
  return root !== scene;
}

/** An object that comes back to the scene later is only recorded again. */
export function forgetRemovedObjects(records: DrawRecords): void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const sweep = (): void => {
    timer = null;
    for (const record of [...records._renderObjects]) if (hasLeft(record)) record.dispose();
  };
  const create = records.createRenderObject.bind(records);
  records.createRenderObject = (...args) => {
    timer ??= setTimeout(sweep, SWEEP_DELAY_MS);
    return create(...args);
  };
}
