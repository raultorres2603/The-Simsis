import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { DetailLevel } from '../settings/GraphicsConfig';

/** Five separate petals read as a flower at isometric distance instead of a coloured pebble. */
export function createFlowerHeadGeometry(detail: DetailLevel): THREE.BufferGeometry {
  if (detail === 'low') return new THREE.IcosahedronGeometry(0.075, 0);
  const petals: THREE.BufferGeometry[] = [];
  for (let index = 0; index < 5; index += 1) {
    const angle = (index / 5) * Math.PI * 2;
    const petal = new THREE.SphereGeometry(0.058, 8, 4);
    petal.scale(0.78, 0.22, 1.25);
    petal.rotateY(angle);
    petal.translate(Math.sin(angle) * 0.052, 0, Math.cos(angle) * 0.052);
    petals.push(petal);
  }
  const merged = mergeGeometries(petals, false);
  for (const petal of petals) petal.dispose();
  if (!merged) throw new Error('Could not build flower petals');
  return merged;
}

export interface PlazaPlanterGeometry {
  readonly wood: THREE.BufferGeometry;
  readonly soil: THREE.BufferGeometry;
}

/** Octagonal timber bed with coping and metal straps; one shared geometry for all four beds. */
export function createPlazaPlanterGeometry(): PlazaPlanterGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const body = new THREE.CylinderGeometry(1.16, 1.24, 0.36, 8);
  body.translate(0, 0.18, 0);
  parts.push(body);
  for (const y of [0.045, 0.36]) {
    const rim = new THREE.TorusGeometry(1.13, 0.052, 6, 8);
    rim.rotateX(Math.PI / 2);
    rim.translate(0, y, 0);
    parts.push(rim);
  }
  for (let index = 0; index < 8; index += 1) {
    const angle = (index / 8) * Math.PI * 2;
    const strap = new THREE.BoxGeometry(0.045, 0.32, 0.055);
    strap.rotateY(angle);
    strap.translate(Math.sin(angle) * 1.18, 0.19, Math.cos(angle) * 1.18);
    parts.push(strap);
  }
  const wood = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  if (!wood) throw new Error('Could not build plaza planter');
  const soil = new THREE.CylinderGeometry(1.03, 1.03, 0.08, 24);
  soil.translate(0, 0.33, 0);
  return { wood, soil };
}

function arc(
  startRadius: number,
  startY: number,
  controlRadius: number,
  controlY: number,
  endRadius: number,
  endY: number,
  angle: number,
  detail: DetailLevel,
): THREE.BufferGeometry {
  const point = (radius: number, y: number) =>
    new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
  const curve = new THREE.QuadraticBezierCurve3(
    point(startRadius, startY),
    point(controlRadius, controlY),
    point(endRadius, endY),
  );
  return new THREE.TubeGeometry(curve, detail === 'ultra' ? 20 : 14, 0.018, 5, false);
}

/** Two merged sets of curved water streams: upper bowl to middle, middle to the lower pool. */
export function createFountainArcGeometry(detail: DetailLevel): THREE.BufferGeometry | null {
  if (detail === 'low') return null;
  const topCount = detail === 'medium' ? 4 : detail === 'high' ? 8 : 10;
  const lowerCount = detail === 'medium' ? 6 : detail === 'high' ? 10 : 12;
  const parts: THREE.BufferGeometry[] = [];
  for (let index = 0; index < topCount; index += 1) {
    const angle = (index / topCount) * Math.PI * 2;
    parts.push(arc(0.14, 2.88, 0.95, 3.12, 1.65, 1.16, angle, detail));
  }
  for (let index = 0; index < lowerCount; index += 1) {
    const angle = (index / lowerCount) * Math.PI * 2 + 0.17;
    parts.push(arc(0.82, 2.18, 1.85, 2.38, 2.78, 0.54, angle, detail));
  }
  const merged = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  if (!merged) throw new Error('Could not build fountain streams');
  return merged;
}
