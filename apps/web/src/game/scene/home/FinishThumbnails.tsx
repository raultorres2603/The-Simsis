import {
  FINISHES,
  STARTER_STRUCTURE,
  coverCells,
  finishesOf,
  homePlan,
  isPaint,
  type FinishDefinition,
} from '@the-simsis/game-config';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { addThumbnail, finishPictureKey, getThumbnails } from '../../../home/thumbnails';
import { useGameStore } from '../../../state/useGameStore';
import { getGraphicsConfig } from '../../settings/GraphicsConfig';
import { isWebGPURenderer } from '../../settings/rendererBackend';
import { PieceStudio } from './HomeThumbnails';
import { FinishMaterials, type FinishSlot } from './finishMaterials';
import { buildCeiling, disposeSurfaces, mapByPlace, type SurfaceGeometries } from './homeSurfaces';

/** Side of the sample of a wall or a floor, in metres. */
const SAMPLE = 0.9;
/** Pictures whose textures are asked for at once. */
const AHEAD = 4;

/** The paints of a kind differ only in their colour, which the editor shows as such. */
const PICTURED: readonly FinishDefinition[] = FINISHES.filter(
  (finish) => !isPaint(finish) || finishesOf(finish.kind)[0] === finish,
);

/** A slab of wall or floor, or the ceiling of the bathroom of the starter flat. */
function sampleOf({ surface, code }: FinishDefinition): SurfaceGeometries {
  if (surface === 'ceiling') {
    const { rooms, roomOf } = homePlan(STARTER_STRUCTURE);
    const nothing = { ...STARTER_STRUCTURE, ceiling: ' '.repeat(roomOf.length) };
    const { 'ceiling: ': rest, ...own } = buildCeiling(
      coverCells(nothing, 'ceiling', rooms[roomOf[0]!]!.cells, code),
    );
    rest?.dispose();
    return own;
  }
  const wall = surface === 'wall';
  const slab = wall
    ? new THREE.BoxGeometry(SAMPLE, SAMPLE, 0.06)
    : new THREE.BoxGeometry(SAMPLE, 0.06, SAMPLE);
  return { [`${surface}:${code}`]: mapByPlace(slab, (x, y, z) => (wall ? [x + z, y] : [x, -z])) };
}

/** Takes the missing pictures of the finishes, one a frame, while the works are open (TASK-077). */
export function FinishThumbnails() {
  const { materialQuality } = getGraphicsConfig(useGameStore((state) => state.graphics));
  const studio = useMemo(() => new PieceStudio(), []);
  useEffect(() => () => studio.dispose(), [studio]);
  // Small textures of their own: the ones of the flat are made when a finish is chosen.
  const finishes = useMemo(
    () =>
      new FinishMaterials({
        quality: materialQuality === 'basic' ? 'basic' : 'standard',
        anisotropy: 1,
        textureScale: 0.5,
        patternSide: 160,
        relief: materialQuality !== 'basic',
      }),
    [materialQuality],
  );
  useEffect(() => finishes.hold(), [finishes]);

  useFrame(({ gl, scene }) => {
    if (isWebGPURenderer(gl)) return;
    const missing = PICTURED.filter((finish) => !getThumbnails().has(finishPictureKey(finish)));
    const ready = missing.slice(0, AHEAD).find((finish) => {
      const slot: FinishSlot = `${finish.surface}:${finish.code}`;
      const relief: FinishSlot = `ceiling:${finish.code}:relief`;
      return finishes.isReady(slot) && (finish.surface !== 'ceiling' || finishes.isReady(relief));
    });
    if (!ready) return;
    const sample = sampleOf(ready);
    const subject = new THREE.Group();
    for (const [slot, geometry] of Object.entries(sample)) {
      subject.add(new THREE.Mesh(geometry, finishes.get(slot as FinishSlot)));
    }
    if (ready.surface === 'ceiling') subject.rotation.x = Math.PI;
    // A wall faces the camera and gets less of the light from above.
    const light = ready.surface === 'wall' ? 1.7 : ready.surface === 'floor' ? 1.2 : 0.8;
    // Flat-lit materials take all of it, and white would lose its joints.
    const strength = materialQuality === 'basic' ? light * 0.72 : light;
    addThumbnail(
      finishPictureKey(ready),
      studio.shoot(gl, subject, scene.environment, strength) ?? '',
    );
    disposeSurfaces(sample);
  });

  return null;
}
