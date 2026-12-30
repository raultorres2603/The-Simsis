import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import garments from './clothGarments.json';
import { decodeClothFile } from './clothFile';

const files = garments.flatMap((id) => [`${id}.female.cloth`, `${id}.male.cloth`]);
const urlOf = (name: string) =>
  new URL(`../../../public/assets/makehuman/worn/${name}`, import.meta.url);

function read(name: string): ArrayBuffer {
  const bytes = readFileSync(urlOf(name));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

describe('cloth files', () => {
  it('has one for each garment of the list and each body', () => {
    expect(files.filter((name) => !existsSync(urlOf(name)))).toEqual([]);
  });

  it.each(files)('%s has whole grids and only follows its own parts', (name) => {
    const { parts, partOf, vertexCount } = decodeClothFile(read(name));
    expect(parts.length).toBeGreaterThan(0);
    expect(partOf).toHaveLength(vertexCount);
    expect(Math.max(...partOf)).toBe(parts.length);
    for (const { columns, rows, places } of parts) {
      expect(columns).toBeGreaterThan(2);
      expect(rows).toBeGreaterThan(1);
      expect(places.every(Number.isFinite)).toBe(true);
    }
  });

  it('refuses what is not a cloth file', () => {
    expect(() => decodeClothFile(new ArrayBuffer(4))).toThrow();
    expect(() => decodeClothFile(new TextEncoder().encode('<!doctype html>').buffer)).toThrow();
    const whole = read(files[0]!);
    expect(() => decodeClothFile(whole.slice(0, whole.byteLength / 2))).toThrow();
  });
});
