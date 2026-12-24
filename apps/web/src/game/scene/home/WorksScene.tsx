import { HOME_CELL, HOME_GRID, HOUSE_WALL_THICKNESS, type WallSpan } from '@the-simsis/game-config';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type * as THREE from 'three';
import { homeBrush, type HomeTool, type ToolPreview } from '../../../home/homeBrush';
import type { HomeEditor } from '../../../home/homeEditor';
import { CUT_HEIGHT, WALL_HEIGHT } from './homeSurfaces';
import { DOOR_HEIGHT } from './innerWalls';

const COLOURS = { good: '#3fbf6b', bad: '#e5484d', gone: '#ff9f43' } as const;

/** Middle and size of a stretch of wall, a little thicker than it. */
function boxOf({ axis, line, from, to }: WallSpan) {
  const along = ((from + to) / 2) * HOME_CELL;
  const length = (to - from) * HOME_CELL;
  const thick = HOUSE_WALL_THICKNESS + 0.03;
  return axis === 'x'
    ? {
        x: HOME_GRID.originX + along,
        z: HOME_GRID.originZ + line * HOME_CELL,
        width: length,
        depth: thick,
      }
    : {
        x: HOME_GRID.originX + line * HOME_CELL,
        z: HOME_GRID.originZ + along,
        width: thick,
        depth: length,
      };
}

/** The wall a tool would build, open or pull down: green or orange, and red when it cannot. */
function SpanMark({ tool, preview }: { tool: HomeTool; preview: ToolPreview }) {
  if (!preview.span) return null;
  const { x, z, width, depth } = boxOf(preview.span);
  const height = (tool.kind === 'door' ? DOOR_HEIGHT : CUT_HEIGHT) + 0.05;
  const colour = preview.issue
    ? COLOURS.bad
    : tool.kind === 'demolish'
      ? COLOURS.gone
      : COLOURS.good;
  return (
    <mesh position={[x, height / 2, z]} renderOrder={9}>
      <boxGeometry args={[width, height, depth]} />
      <meshBasicMaterial color={colour} transparent opacity={0.6} depthWrite={false} />
    </mesh>
  );
}

/** Where the arrow keys, or the first click of a wall, have left the tool. */
function BrushMark({ lookUp }: { lookUp: boolean }) {
  const mark = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const mesh = mark.current;
    if (!mesh) return;
    const { target, anchor, keyboard } = homeBrush;
    const at = keyboard ? target : anchor;
    mesh.visible = at !== null;
    if (at) mesh.position.set(at.point.x, lookUp ? WALL_HEIGHT - 0.05 : 0.05, at.point.z);
  });
  return (
    <mesh ref={mark} visible={false} renderOrder={10}>
      <sphereGeometry args={[0.09, 16, 12]} />
      <meshBasicMaterial color={COLOURS.good} depthTest={false} transparent opacity={0.95} />
    </mesh>
  );
}

/** What the tools of the works show over the flat (TASK-077). */
export function WorksScene({ editor }: { editor: HomeEditor }) {
  const { tool, preview, lookUp } = editor;
  if (!tool) return null;
  return (
    <>
      {preview ? <SpanMark tool={tool} preview={preview} /> : null}
      <BrushMark lookUp={lookUp} />
    </>
  );
}
