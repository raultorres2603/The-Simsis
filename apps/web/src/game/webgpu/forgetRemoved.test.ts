import { Object3D, Scene } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetRemovedObjects, type DrawRecord } from './forgetRemoved';

function setUp() {
  const kept = new Set<DrawRecord>();
  const records = {
    _renderObjects: kept,
    createRenderObject(...[object, scene]: unknown[]): DrawRecord {
      const record: DrawRecord = {
        object: object as Object3D,
        scene: scene as Object3D,
        _bindings: [],
        dispose: () => void kept.delete(record),
      };
      kept.add(record);
      return record;
    },
  };
  forgetRemovedObjects(records);
  return records;
}

describe('records of what left the scene on WebGPU', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('goes with the object, also when a parent was the one removed', () => {
    const records = setUp();
    const scene = new Scene();
    const map = new Object3D();
    const house = new Object3D();
    const player = new Object3D();
    scene.add(map.add(house), player);
    records.createRenderObject(house, scene);
    const stays = records.createRenderObject(player, scene);
    vi.runAllTimers();
    expect(records._renderObjects.size).toBe(2);

    map.removeFromParent();
    const next = new Object3D();
    scene.add(next);
    const added = records.createRenderObject(next, scene);
    vi.runAllTimers();
    expect([...records._renderObjects]).toEqual([stays, added]);
  });

  it('goes too when the object had already left as it was recorded', () => {
    const records = setUp();
    const scene = new Scene();
    scene.add(new Object3D());
    records.createRenderObject(new Object3D(), scene);
    vi.runAllTimers();
    expect(records._renderObjects.size).toBe(0);
  });

  it('waits for the next sweep when the record is still being built', () => {
    const records = setUp();
    const scene = new Scene();
    const stays = new Object3D();
    scene.add(stays);
    const record = records.createRenderObject(new Object3D(), scene);
    Object.assign(record, { _bindings: null });
    vi.runAllTimers();
    expect(records._renderObjects.size).toBe(1);
    Object.assign(record, { _bindings: [] });
    const next = records.createRenderObject(stays, scene);
    vi.runAllTimers();
    expect([...records._renderObjects]).toEqual([next]);
  });

  it('keeps full-screen passes and hidden objects', () => {
    const records = setUp();
    const scene = new Scene();
    const hidden = new Object3D();
    scene.add(hidden);
    records.createRenderObject(new Object3D(), new Scene());
    records.createRenderObject(hidden, scene);
    hidden.visible = false;
    vi.runAllTimers();
    expect(records._renderObjects.size).toBe(2);
  });
});
