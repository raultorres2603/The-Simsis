/* eslint-disable react-hooks/immutability -- the outline and the pieces in the air follow the pointer inside useFrame, which is the supported R3F render-loop pattern. */
import {
  HOME_CELL,
  HOUSE_BOUNDS,
  cellsToWorld,
  footprint,
  getFurniture,
  pieceCentre,
  restingHeight,
  frontArea,
  type GridRect,
} from '@the-simsis/game-config';
import type { HomeItem } from '@the-simsis/game-types';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getHomeEditor, homeCarry, type HomeEditor } from '../../../home/homeEditor';
import { useWorldStore } from '../../../state/useWorldStore';
import { HomeMeshes, type HomeKit } from './HomeFurniture';
import { FinishThumbnails } from './FinishThumbnails';
import { HomeThumbnails } from './HomeThumbnails';
import { WorksScene } from './WorksScene';
import { attachEditorPointer, outlinedBox } from './editorPointer';
import { disposeHomeGeometries } from './homeGeometry';

const COLOURS = {
  grid: '#ffffff',
  use: '#4aa3ff',
  good: '#3fbf6b',
  bad: '#e5484d',
  selected: '#ffb347',
} as const;

/** Heights over the floor, so the layers do not fight for the same depth. */
const LAYER = { grid: 0.018, use: 0.021, footprint: 0.024 } as const;

function lineGrid(): THREE.BufferGeometry {
  const { minX, maxX, minZ, maxZ } = HOUSE_BOUNDS;
  const points: number[] = [];
  const step = HOME_CELL * 2;
  for (let x = minX; x <= maxX + 1e-6; x += step) points.push(x, 0, minZ, x, 0, maxZ);
  for (let z = minZ; z <= maxZ + 1e-6; z += step) points.push(minX, 0, z, maxX, 0, z);
  return new THREE.BufferGeometry().setAttribute(
    'position',
    new THREE.Float32BufferAttribute(points, 3),
  );
}

/** Flat rectangles over some cells in one geometry; null without any. */
function cellGeometry(areas: readonly GridRect[]): THREE.BufferGeometry | null {
  if (areas.length === 0) return null;
  const parts = areas.map((cells) => {
    const { minX, maxX, minZ, maxZ } = cellsToWorld(cells);
    const inset = 0.02;
    return new THREE.PlaneGeometry(maxX - minX - inset * 2, maxZ - minZ - inset * 2)
      .rotateX(-Math.PI / 2)
      .translate((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
  });
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}

function Cells({
  areas,
  colour,
  height,
  opacity,
}: {
  areas: readonly GridRect[];
  colour: string;
  height: number;
  opacity: number;
}) {
  const geometry = useMemo(() => cellGeometry(areas), [areas]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  return geometry ? (
    <mesh geometry={geometry} position-y={height}>
      <meshBasicMaterial color={colour} transparent opacity={opacity} depthWrite={false} />
    </mesh>
  ) : null;
}

/** Cells to keep free in front of each placed piece, and the pieces that are badly placed. */
function DraftCells({ editor }: { editor: HomeEditor }) {
  const { draft, issues, carry } = editor;
  const [free, bad] = useMemo(() => {
    const placed = draft.filter((item) => item.at && !carry?.ids.includes(item.id));
    const areasOf = (items: readonly HomeItem[], area: typeof frontArea) =>
      items.flatMap((item) => area(getFurniture(item.sku)!, item.at!) ?? []);
    return [
      areasOf(placed, frontArea),
      areasOf(
        placed.filter((item) => issues.has(item.id)),
        footprint,
      ),
    ];
  }, [draft, issues, carry?.ids]);
  return (
    <>
      <Cells areas={free} colour={COLOURS.use} height={LAYER.use} opacity={0.2} />
      <Cells areas={bad} colour={COLOURS.bad} height={LAYER.footprint} opacity={0.55} />
    </>
  );
}

function stretch(mesh: THREE.Object3D | null, cells: GridRect | null): void {
  if (!mesh) return;
  mesh.visible = cells !== null;
  if (!cells) return;
  const { minX, maxX, minZ, maxZ } = cellsToWorld(cells);
  mesh.position.x = (minX + maxX) / 2;
  mesh.position.z = (minZ + maxZ) / 2;
  mesh.scale.set(maxX - minX, 1, maxZ - minZ);
}

/** What the player holds: the pieces themselves, their cells and an outline round them. */
function Carried({ library, palette, ids }: HomeKit & { ids: readonly string[] }) {
  const groups = useRef<(THREE.Group | null)[]>([]);
  const built = useMemo(
    () =>
      ids.map((id) => {
        const item = homeCarry.pieces.find((entry) => entry.id === id);
        const piece = item && getFurniture(item.sku);
        return piece ? library.single(piece) : {};
      }),
    [library, ids],
  );
  useEffect(() => () => built.forEach(disposeHomeGeometries), [built]);

  useFrame(() => {
    const editor = getHomeEditor();
    if (!editor) return;
    const all = [...editor.draft.filter((item) => !ids.includes(item.id)), ...homeCarry.pieces];
    ids.forEach((id, index) => {
      const group = groups.current[index];
      const item = homeCarry.pieces.find((entry) => entry.id === id);
      if (!group || !item?.at) return;
      const { x, z, rotation } = pieceCentre(getFurniture(item.sku)!, item.at);
      group.position.set(x, restingHeight(item, all), z);
      group.rotation.y = rotation;
    });
  });

  return (
    <>
      {built.map((geometries, index) => (
        <group
          key={ids[index]}
          ref={(group) => {
            groups.current[index] = group;
          }}
        >
          <HomeMeshes geometries={geometries} palette={palette} />
        </group>
      ))}
    </>
  );
}

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const UNIT_EDGES = new THREE.EdgesGeometry(UNIT_BOX);
const UNIT_FLOOR = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

/** Outline and cells of the selected piece: green where it fits, red where it does not. */
function Selection() {
  const outline = useRef<THREE.LineSegments>(null);
  const cells = useRef<THREE.Mesh>(null);
  const front = useRef<THREE.Mesh>(null);
  const size = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    const editor = getHomeEditor();
    const lines = outline.current;
    if (!lines) return;
    const box = outlinedBox();
    lines.visible = box !== null;
    const item = editor?.carry
      ? homeCarry.pieces[0]
      : editor?.draft.find((e) => e.id === editor.selectedId);
    const piece = item && getFurniture(item.sku);
    const at = item?.at;
    stretch(cells.current, piece && at ? footprint(piece, at) : null);
    stretch(front.current, piece && at ? frontArea(piece, at) : null);
    if (!editor || !box) return;
    box.getCenter(lines.position);
    lines.scale.copy(box.getSize(size).addScalar(0.03));
    const issue = editor.carry ? editor.carry.issue : editor.issues.get(editor.selectedId ?? '');
    const colour = issue ? COLOURS.bad : editor.carry ? COLOURS.good : COLOURS.selected;
    (lines.material as THREE.LineBasicMaterial).color.set(colour);
    (cells.current?.material as THREE.MeshBasicMaterial | undefined)?.color.set(colour);
  });

  return (
    <>
      <lineSegments ref={outline} geometry={UNIT_EDGES} renderOrder={10} visible={false}>
        <lineBasicMaterial depthTest={false} transparent />
      </lineSegments>
      <mesh ref={cells} geometry={UNIT_FLOOR} position-y={LAYER.footprint} visible={false}>
        <meshBasicMaterial transparent opacity={0.45} depthWrite={false} />
      </mesh>
      <mesh ref={front} geometry={UNIT_FLOOR} position-y={LAYER.footprint} visible={false}>
        <meshBasicMaterial color={COLOURS.use} transparent opacity={0.4} depthWrite={false} />
      </mesh>
    </>
  );
}

function OpenEditor({ editor, ...kit }: HomeKit & { editor: HomeEditor }) {
  const camera = useThree((state) => state.camera);
  const canvas = useThree((state) => state.gl.domElement);
  const grid = useMemo(() => lineGrid(), []);
  useEffect(() => () => grid.dispose(), [grid]);
  useEffect(() => {
    if (!(camera instanceof THREE.OrthographicCamera)) return undefined;
    // The browser must not scroll or zoom the page while a piece is dragged on a touch screen.
    const { touchAction } = canvas.style;
    canvas.style.touchAction = 'none';
    const detach = attachEditorPointer(canvas, camera);
    return () => {
      canvas.style.touchAction = touchAction;
      detach();
    };
  }, [camera, canvas]);

  // The grid would hide what is being painted.
  const works = editor.mode === 'works';
  const gridShown = !editor.lookUp && !(works && editor.tool?.kind === 'finish');
  return (
    <>
      <lineSegments geometry={grid} position-y={LAYER.grid} visible={gridShown}>
        <lineBasicMaterial color={COLOURS.grid} transparent opacity={0.4} depthWrite={false} />
      </lineSegments>
      {editor.lookUp || (works && editor.issues.size === 0) ? null : <DraftCells editor={editor} />}
      {editor.carry ? <Carried key={editor.carry.id} {...kit} ids={editor.carry.ids} /> : null}
      <Selection />
      {works ? <WorksScene editor={editor} /> : null}
      <HomeThumbnails {...kit} />
      {works ? <FinishThumbnails /> : null}
    </>
  );
}

/** The grid, the cells and the pieces in the air of the home editor (TASK-076). */
export function HomeEditorScene(kit: HomeKit) {
  const editor = useWorldStore((state) => state.homeEditor);
  return editor ? <OpenEditor {...kit} editor={editor} /> : null;
}
