import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Slice 40E accessory meshes: one geometry per same-origin GLB, loaded off the
 * render path. Until a geometry is loaded the caller keeps the procedural
 * fallback parts, so a slow or failed load never blocks or breaks the avatar.
 * Draco/Meshopt/KTX2 are not wired: the GLBs are plain float32 vertex-colour
 * meshes (see scripts/prepare-accessory-glbs.mjs).
 */

const geometries = new Map<string, THREE.BufferGeometry>();
const pending = new Map<string, Promise<void>>();
const failed = new Set<string>();
const listeners = new Set<() => void>();

let loader: GLTFLoader | null = null;

/** The loaded geometry for a registry path, or undefined while it loads. */
export function getAccessoryGeometry(path: string): THREE.BufferGeometry | undefined {
  return geometries.get(path);
}

/** Starts loading a GLB (idempotent). Resolves when loaded or failed. */
export function loadAccessoryMesh(path: string): Promise<void> {
  if (geometries.has(path) || failed.has(path)) return Promise.resolve();
  const existing = pending.get(path);
  if (existing) return existing;
  loader ??= new GLTFLoader();
  const task = loader
    .loadAsync(path)
    .then((gltf) => {
      let found: THREE.BufferGeometry | undefined;
      gltf.scene.traverse((object) => {
        if (!found && object instanceof THREE.Mesh) found = object.geometry as THREE.BufferGeometry;
      });
      if (found) geometries.set(path, found);
      else failed.add(path);
    })
    .catch(() => {
      failed.add(path);
    })
    .finally(() => {
      pending.delete(path);
      for (const listener of listeners) listener();
    });
  pending.set(path, task);
  return task;
}

/**
 * Loads the given GLBs and returns a counter that changes whenever one of them
 * finishes, so an effect depending on it re-applies the cosmetics.
 */
export function useAccessoryMeshes(paths: readonly string[]): number {
  const [version, setVersion] = useState(0);
  const key = paths.join('|');
  useEffect(() => {
    if (key === '') return;
    const bump = () => setVersion((value) => value + 1);
    listeners.add(bump);
    for (const path of key.split('|')) void loadAccessoryMesh(path);
    return () => {
      listeners.delete(bump);
    };
  }, [key]);
  return version;
}

/** Registers an already-built geometry (tests, and the fitting room preview). */
export function registerAccessoryGeometry(path: string, geometry: THREE.BufferGeometry): void {
  geometries.set(path, geometry);
}

/** Test hook: forget every cached geometry and failure. */
export function resetAccessoryMeshesForTests(): void {
  geometries.clear();
  pending.clear();
  failed.clear();
  listeners.clear();
  loader = null;
}
