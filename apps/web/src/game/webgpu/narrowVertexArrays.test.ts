import { BufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';
import { keepNarrowVertexArrays } from './narrowVertexArrays';

/** As three r187: integers that are not normalized become 32 bit on the attribute. */
function upload(attribute: BufferAttribute): BufferAttribute {
  const backend = {
    attributeUtils: {
      createAttribute(target: unknown) {
        const owner = target as BufferAttribute;
        if (!owner.normalized && owner.array instanceof Uint16Array) {
          owner.array = new Uint32Array(owner.array);
        }
      },
    },
  };
  keepNarrowVertexArrays(backend);
  backend.attributeUtils.createAttribute(attribute);
  return attribute;
}

describe('narrow vertex arrays on WebGPU', () => {
  it('leaves the bone indices of a shared model as they were loaded', () => {
    const skinIndex = upload(new BufferAttribute(new Uint16Array([0, 3, 65535, 7]), 4));
    expect(skinIndex.array).toBeInstanceOf(Uint16Array);
    expect(skinIndex.normalized).toBe(false);
  });

  it('lets three widen single numbers, which have no narrow format', () => {
    expect(upload(new BufferAttribute(new Uint16Array([1, 2]), 1)).array).toBeInstanceOf(
      Uint32Array,
    );
  });

  it('does not touch an attribute that is normalized', () => {
    expect(upload(new BufferAttribute(new Uint16Array([1, 2]), 2, true)).normalized).toBe(true);
  });

  it('does nothing without the attribute utilities of three', () => {
    expect(() => keepNarrowVertexArrays({})).not.toThrow();
  });
});
