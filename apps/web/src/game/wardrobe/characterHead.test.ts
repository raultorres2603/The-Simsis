import { describe, expect, it, vi } from 'vitest';
import { cloneAssetScene } from '../loaders/useAssetGLTF';
import { analyzeBodyRig } from './bodyRig';
import { refineCharacterHead } from './characterHead';
import { createMannequin } from './mannequin.testutil';

describe('character head refinement', () => {
  it('reshapes a shared copy of the face without changing the source skin weights or topology', () => {
    const { root } = createMannequin();
    const source = analyzeBodyRig(root)!.parts.get('skin')!.geometry;
    const sourcePosition = [...source.getAttribute('position').array];
    const first = cloneAssetScene(root);
    const second = cloneAssetScene(root);

    refineCharacterHead(first);
    const fitted = analyzeBodyRig(first)!.parts.get('skin')!.geometry;
    refineCharacterHead(first);
    refineCharacterHead(second);

    expect(fitted).not.toBe(source);
    expect(analyzeBodyRig(first)!.parts.get('skin')!.geometry).toBe(fitted);
    expect(analyzeBodyRig(second)!.parts.get('skin')!.geometry).toBe(fitted);
    expect([...source.getAttribute('position').array]).toEqual(sourcePosition);
    expect([...fitted.getAttribute('position').array]).not.toEqual(sourcePosition);
    expect(fitted.getAttribute('skinWeight').array).toEqual(
      source.getAttribute('skinWeight').array,
    );
    expect(fitted.getIndex()!.array).toEqual(source.getIndex()!.array);

    const dispose = vi.spyOn(fitted, 'dispose');
    source.dispose();
    expect(dispose).toHaveBeenCalledOnce();
  });
});
