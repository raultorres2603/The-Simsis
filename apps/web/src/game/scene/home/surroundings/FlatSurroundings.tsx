import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../../../../state/useGameStore';
import { BlurredPicture } from './blurredPicture';
import {
  planSurroundings,
  type HomeAddressAndNeighbours,
  type SurroundingsPlan,
} from './surroundingsPlan';
import { SURROUNDINGS_COLOUR, buildSurroundings } from './surroundingsScene';

/** Metres of the picture on the screen: the widest view, wherever the camera may move. */
const VIEW = { width: 72, height: 54 } as const;
const PIXELS_PER_METRE = 14;
/** How far the blur reaches, in metres. */
const BLUR = 0.5;
/** The same direction as the camera of the game (`CameraRig`). */
const TOWARDS_CAMERA = new THREE.Vector3(23, 27, 23).normalize();
/** Behind everything there is in the flat. */
const BEHIND = 40;

/** Until the address is known, a first floor on the first street. */
const ANY_ADDRESS: HomeAddressAndNeighbours = { building: 1, unit: 1, residents: [] };

function pictureCamera(): THREE.OrthographicCamera {
  const [x, y] = [VIEW.width / 2, VIEW.height / 2];
  const camera = new THREE.OrthographicCamera(-x, x, y, -y, 1, 240);
  camera.position.copy(TOWARDS_CAMERA).multiplyScalar(120);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  return camera;
}

/** Changes the background of the canvas, a blue sky on the other maps; the result puts it back. */
function darken(scene: THREE.Scene): () => void {
  const previous = scene.background;
  scene.background = new THREE.Color(SURROUNDINGS_COLOUR);
  return () => {
    scene.background = previous;
  };
}

/** What there is outside the flat of the player, out of focus: see `surroundingsPlan.ts`. */
export function FlatSurroundings() {
  // Reading the home again gives equal neighbours in another array: only what is drawn counts.
  const plan = useGameStore((state) => JSON.stringify(planSurroundings(state.home ?? ANY_ADDRESS)));
  const scene = useThree((state) => state.scene);
  const canvas = useThree((state) => state.gl.domElement);
  const camera = useMemo(() => pictureCamera(), []);
  const picture = useMemo(
    () =>
      new BlurredPicture({
        width: VIEW.width * PIXELS_PER_METRE,
        height: VIEW.height * PIXELS_PER_METRE,
        blur: BLUR * PIXELS_PER_METRE,
      }),
    [],
  );
  useEffect(() => () => picture.dispose(), [picture]);
  useLayoutEffect(() => darken(scene), [scene]);

  const stale = useRef(true);
  useEffect(() => {
    stale.current = true;
  }, [plan, picture]);
  useEffect(() => {
    // A restored context has lost the picture.
    const onRestored = () => {
      stale.current = true;
    };
    canvas.addEventListener('webglcontextrestored', onRestored);
    return () => canvas.removeEventListener('webglcontextrestored', onRestored);
  }, [canvas]);

  useFrame(({ gl }) => {
    if (!stale.current) return;
    stale.current = false;
    const surroundings = buildSurroundings(JSON.parse(plan) as SurroundingsPlan);
    picture.take(gl, surroundings.scene, camera);
    surroundings.dispose();
  });

  return (
    <mesh position={TOWARDS_CAMERA.clone().multiplyScalar(-BEHIND)} quaternion={camera.quaternion}>
      <planeGeometry args={[VIEW.width, VIEW.height]} />
      <meshBasicMaterial map={picture.texture} fog={false} depthWrite={false} />
    </mesh>
  );
}
