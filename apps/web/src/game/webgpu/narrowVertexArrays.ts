/**
 * three's WebGPU back end replaces the 8 and 16 bit integers of a model (the `skinIndex` of every
 * character) with 32 bit copies on the attribute itself. The models are shared with the WebGL canvas
 * of the avatar studio and with the one that takes over when WebGPU fails, and WebGL binds 32 bit
 * integers in a way that its skinning shader rejects: the characters disappear there.
 *
 * WebGPU reads vectors of 8 and 16 bit integers as they are (`uint16x4`), so they need no copy. three
 * widens only what is not `normalized`, and looks at that flag for nothing else during the upload.
 */
interface IntegerAttribute {
  readonly array: ArrayLike<number>;
  readonly itemSize: number;
  normalized: boolean;
  readonly isStorageBufferAttribute?: boolean;
  readonly isStorageInstancedBufferAttribute?: boolean;
}

/** The part of three's `WebGPUBackend` this needs. */
export interface UploadingBackend {
  attributeUtils?: { createAttribute(attribute: unknown, usage: number): void };
}

function isNarrowVector(attribute: IntegerAttribute): boolean {
  const { array, itemSize } = attribute;
  if (attribute.isStorageBufferAttribute || attribute.isStorageInstancedBufferAttribute) {
    return false;
  }
  // A single number has no narrow format in three, and an index is one number.
  return (
    itemSize > 1 &&
    !attribute.normalized &&
    (array instanceof Uint8Array ||
      array instanceof Uint16Array ||
      array instanceof Int8Array ||
      array instanceof Int16Array)
  );
}

export function keepNarrowVertexArrays(backend: UploadingBackend): void {
  const utils = backend.attributeUtils;
  if (!utils) return;
  const create = utils.createAttribute.bind(utils);
  utils.createAttribute = (target, usage) => {
    const attribute = target as IntegerAttribute;
    if (!isNarrowVector(attribute)) return create(target, usage);
    attribute.normalized = true;
    try {
      create(target, usage);
    } finally {
      attribute.normalized = false;
    }
  };
}
