// The web app has no @types/node; the GLB checks in accessoryAssets.test.ts only
// need these two file-system calls (vitest runs them in Node).
declare module 'node:fs' {
  export function existsSync(path: URL): boolean;
  export function readFileSync(path: URL): Uint8Array;
}
