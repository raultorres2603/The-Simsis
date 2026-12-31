import { describe, expect, it } from 'vitest';

/**
 * WebGPU ignores GLSL without a word, so a shader change that has no version for it only shows as a
 * different picture (TASK-105). `patchShader` asks for both versions; this keeps it the only way.
 */
const MODULES = import.meta.glob<string>(['../../**/*.{ts,tsx}', '!../../**/*.test.{ts,tsx}'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** Code by its path from `src`; the keys of Vite are relative to this folder. */
const SOURCES = new Map(
  Object.entries(MODULES).map(([key, code]) => {
    const { pathname } = new URL(key, 'file:///game/webgpu/');
    return [pathname.slice(1), code];
  }),
);

const GLSL_ONLY =
  /\bonBeforeCompile\s*=|\bonBeforeCompile\s*:|\b(?:Raw)?ShaderMaterial\b|\bshaderMaterial\(/;

/** Files that may write GLSL by themselves, and why. */
const ALLOWED: Readonly<Record<string, string>> = {
  'game/scene/nodePatches.ts': 'patchShader itself',
  'game/settings/contactOcclusion.ts':
    'a WebGL effect; ContactOcclusionNode.ts is its WebGPU version',
};

const read = (path: string): string => SOURCES.get(path)!;

/** What a material change says without its comments. */
const withoutComments = (code: string): string =>
  code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('shader changes in both engines', () => {
  it('are made with patchShader, which asks for the WebGPU version', () => {
    const paths = [...SOURCES.keys()];
    expect(paths.length).toBeGreaterThan(100);
    const others = paths.filter(
      (path) => !(path in ALLOWED) && GLSL_ONLY.test(withoutComments(read(path))),
    );
    expect(others).toEqual([]);
  });

  it('has no exception that is not needed any more', () => {
    for (const path of Object.keys(ALLOWED)) {
      expect(GLSL_ONLY.test(withoutComments(read(path))), path).toBe(true);
    }
  });

  it('has an implementation for every kind of descriptor', () => {
    const descriptors = /export interface NodePatches \{([\s\S]*?)\n\}/.exec(
      read('game/scene/nodePatches.ts'),
    )![1]!;
    const kinds = [...withoutComments(descriptors).matchAll(/^ {2}(\w+)\?:/gm)].map(
      ([, kind]) => kind,
    );
    const applied = read('game/webgpu/nodeMaterialPatches.ts');
    expect(kinds.length).toBeGreaterThan(5);
    for (const kind of kinds) expect(applied, kind).toMatch(new RegExp(`if \\(${kind}\\b`));
  });
});
