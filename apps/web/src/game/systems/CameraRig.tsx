/* eslint-disable react-hooks/immutability -- React Three Fiber drives the camera imperatively inside useFrame; mutating the camera returned by useThree is the supported render-loop pattern, not React state. */
import { CAMERA_LIMITS } from '@the-simsis/game-config';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useAuthStore } from '../../auth/useAuthStore';
import { useBootStore } from '../../boot/bootStore';
import { useReducedMotion } from '../../boot/useReducedMotion';
import { useGameStore } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';
import { getActiveWorld } from '../world/activeWorld';
import { editorView } from '../../home/editorView';
import { localPlayerRuntime } from './localPlayer';
import { attachPinchZoom } from './pinchZoom';

const CAMERA_OFFSET = new THREE.Vector3(23, 27, 23);
const LOGIN_TARGET = new THREE.Vector3(0, 1.2, 0);
const LOGIN_ORBIT_RADIANS = 0.1;
const LOGIN_ORBIT_SPEED = 0.07;
const LOGIN_LIFT = 0.7;
const LOGIN_LIFT_SPEED = 0.05;
const LOGIN_ZOOM = 0.94;
/** The whole flat fits between the bar and the catalog of the home editor (TASK-076). */
const EDITOR_ZOOM = 0.86;

export function CameraRig() {
  const { camera, gl, size } = useThree();
  const zoomMultiplier = useGameStore((state) => state.zoomMultiplier);
  const resetToken = useGameStore((state) => state.cameraResetToken);
  const authLocked = useAuthStore((state) => state.status !== 'signed-in');
  const worldLocked = useBootStore((state) => state.assetRatio < 1 || state.sceneRatio < 1);
  const locked = authLocked || worldLocked;
  const reducedMotion = useReducedMotion();
  const generation = useWorldStore((state) => state.generation);
  const target = useRef(new THREE.Vector3());
  const desiredPosition = useRef(new THREE.Vector3());
  const snap = useRef(true);

  useEffect(() => {
    snap.current = true;
  }, [resetToken, generation]);

  // A successful sign-in hands the camera from the gate drift back to the
  // player follow without a visible glide across the plaza.
  useEffect(() => {
    if (!locked) snap.current = true;
  }, [locked]);

  useEffect(() => {
    const canvas = gl.domElement;

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const direction = event.deltaY > 0 ? -1 : 1;
      useGameStore.getState().nudgeZoom(direction * 0.07);
    };

    canvas.addEventListener('wheel', onWheel, { passive: false });
    const detachPinch = attachPinchZoom(canvas, (ratio) => {
      const { zoomMultiplier: zoom, setZoomMultiplier } = useGameStore.getState();
      setZoomMultiplier(zoom * ratio);
    });
    return () => {
      canvas.removeEventListener('wheel', onWheel);
      detachPinch();
    };
  }, [gl]);

  useFrame((state, delta) => {
    const safeDelta = Math.min(delta, 0.05);
    if (!(camera instanceof THREE.OrthographicCamera)) return;

    const baseZoom =
      size.width < 720
        ? Math.min(size.width / 20, size.height / 24)
        : Math.min(size.width / 33, size.height / 25);

    // Entry gate: slow orbit over the plaza. Reduced motion keeps the exact
    // same composition as a static frame (no bobbing, no rotation).
    if (locked) {
      const elapsed = state.clock.elapsedTime;
      const orbit = reducedMotion ? 0 : Math.sin(elapsed * LOGIN_ORBIT_SPEED) * LOGIN_ORBIT_RADIANS;
      const angle = Math.PI / 4 + orbit;
      const radius = Math.hypot(CAMERA_OFFSET.x, CAMERA_OFFSET.z);
      const lift = reducedMotion ? 0 : Math.sin(elapsed * LOGIN_LIFT_SPEED) * LOGIN_LIFT;
      camera.position.set(
        Math.sin(angle) * radius,
        CAMERA_OFFSET.y + lift,
        Math.cos(angle) * radius,
      );
      camera.zoom = baseZoom * zoomMultiplier * LOGIN_ZOOM;
      camera.lookAt(LOGIN_TARGET);
      camera.updateProjectionMatrix();
      snap.current = true;
      return;
    }

    // Each map sets how closely the camera follows: the open plaza pans a
    // third of the way, the mall (a wide, shallow box) tracks the player.
    const { cameraFollow: follow, cameraZoom = 1 } = getActiveWorld();
    const editing = useWorldStore.getState().homeEditor !== null;
    if (editing) {
      target.current.set(editorView.x, 0.4, editorView.z);
    } else {
      target.current.set(
        localPlayerRuntime.position.x * follow,
        0.4,
        localPlayerRuntime.position.z * follow,
      );
    }
    desiredPosition.current.copy(target.current).add(CAMERA_OFFSET);

    const desiredZoom = baseZoom * cameraZoom * zoomMultiplier * (editing ? EDITOR_ZOOM : 1);

    if (snap.current) {
      camera.position.copy(desiredPosition.current);
      camera.zoom = desiredZoom;
      camera.lookAt(target.current);
      camera.updateProjectionMatrix();
      snap.current = false;
      return;
    }

    const smoothing = 1 - Math.exp(-safeDelta * 3.2);
    camera.position.lerp(desiredPosition.current, smoothing);
    const previousZoom = camera.zoom;
    camera.zoom += (desiredZoom - camera.zoom) * Math.min(1, safeDelta * 7);
    camera.lookAt(target.current);
    // Orthographic projection depends only on zoom and viewport inputs. Walking
    // and follow smoothing leave the zoom untouched, so only a real zoom change
    // needs a projection rebuild; resize/reset still flow through this path.
    if (camera.zoom !== previousZoom) {
      camera.updateProjectionMatrix();
    }
  });

  useEffect(() => {
    const clamped = Math.min(
      Math.max(zoomMultiplier, CAMERA_LIMITS.minZoomMultiplier),
      CAMERA_LIMITS.maxZoomMultiplier,
    );
    if (clamped !== zoomMultiplier) {
      useGameStore.getState().setZoomMultiplier(clamped);
    }
  }, [zoomMultiplier]);

  return null;
}
