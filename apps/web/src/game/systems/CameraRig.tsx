/* eslint-disable react-hooks/immutability -- React Three Fiber drives the camera imperatively inside useFrame; mutating the camera returned by useThree is the supported render-loop pattern, not React state. */
import { CAMERA_LIMITS } from '@the-simsis/game-config';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../../state/useGameStore';
import { localPlayerRuntime } from './localPlayer';

const CAMERA_OFFSET = new THREE.Vector3(23, 27, 23);
const FOLLOW_FACTOR = 0.32;

export function CameraRig() {
  const { camera, gl, size } = useThree();
  const zoomMultiplier = useGameStore((state) => state.zoomMultiplier);
  const resetToken = useGameStore((state) => state.cameraResetToken);
  const target = useRef(new THREE.Vector3());
  const desiredPosition = useRef(new THREE.Vector3());
  const snap = useRef(true);

  useEffect(() => {
    snap.current = true;
  }, [resetToken]);

  useEffect(() => {
    const canvas = gl.domElement;

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const direction = event.deltaY > 0 ? -1 : 1;
      useGameStore.getState().nudgeZoom(direction * 0.07);
    };

    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [gl]);

  useFrame((_, delta) => {
    const safeDelta = Math.min(delta, 0.05);
    if (!(camera instanceof THREE.OrthographicCamera)) return;

    target.current.set(
      localPlayerRuntime.position.x * FOLLOW_FACTOR,
      0.4,
      localPlayerRuntime.position.z * FOLLOW_FACTOR,
    );
    desiredPosition.current.copy(target.current).add(CAMERA_OFFSET);

    const baseZoom =
      size.width < 720
        ? Math.min(size.width / 20, size.height / 24)
        : Math.min(size.width / 33, size.height / 25);
    const desiredZoom = baseZoom * zoomMultiplier;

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
