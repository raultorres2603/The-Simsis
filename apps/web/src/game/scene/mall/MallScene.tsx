import { MALL_WORLD, SHOP_NAME_KEYS, translate, type ShopId } from '@the-simsis/game-config';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../../../state/useGameStore';
import { CameraRig } from '../../systems/CameraRig';
import { getGraphicsConfig } from '../../settings/GraphicsConfig';
import { Npcs, PlayerAvatar, RemoteAvatars } from '../Characters';
import { Lighting } from '../Lighting';
import { createSignTexture } from '../world/SignTexture';
import { PortalGate } from '../world/PortalGate';

const { bounds } = MALL_WORLD.geometry;
const WIDTH = bounds.maxX - bounds.minX;
const DEPTH = bounds.maxZ - bounds.minZ;
const WALL_HEIGHT = 4.5;
const DIVIDER_HEIGHT = 1.3;
const UNIT_WIDTH = 10;
const UNIT_DEPTH = 8;
const BACK_Z = -20;
const COUNTER_Z = -16;

const SHOP_ACCENT: Record<ShopId, string> = {
  kinetik: '#e4572e',
  strideLab: '#2e86ab',
  atelierNorte: '#8a6f4d',
  olaStreet: '#7b4bb3',
  barber: '#2a9d8f',
};

const RACK_COLORS = ['#c0392b', '#2980b9', '#27ae60', '#f39c12', '#8e44ad', '#ecf0f1'] as const;

const shops = MALL_WORLD.shops;

/** Tiled floor; Low keeps a flat colour and skips the texture entirely. */
function useFloorTexture(enabled: boolean): THREE.CanvasTexture | null {
  const texture = useMemo(() => {
    if (!enabled) return null;
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.fillStyle = '#ddd6c8';
    context.fillRect(0, 0, 128, 128);
    context.fillStyle = '#d2cab9';
    context.fillRect(0, 0, 64, 64);
    context.fillRect(64, 64, 64, 64);
    const created = new THREE.CanvasTexture(canvas);
    created.wrapS = THREE.RepeatWrapping;
    created.wrapT = THREE.RepeatWrapping;
    created.repeat.set(WIDTH / 4, DEPTH / 4);
    created.colorSpace = THREE.SRGBColorSpace;
    return created;
  }, [enabled]);
  useEffect(() => () => texture?.dispose(), [texture]);
  return texture;
}

function Floor() {
  const graphics = useGameStore((state) => state.graphics);
  const textured = getGraphicsConfig(graphics).textureScale > 0.5;
  const texture = useFloorTexture(textured);
  return (
    <>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[(bounds.minX + bounds.maxX) / 2, 0, (bounds.minZ + bounds.maxZ) / 2]}
        receiveShadow
      >
        <planeGeometry args={[WIDTH, DEPTH]} />
        <meshStandardMaterial color="#ddd6c8" map={texture} roughness={0.9} />
      </mesh>
      {shops.map((shop) => (
        <mesh
          key={shop.id}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[shop.counter.x, 0.012, BACK_Z + UNIT_DEPTH / 2]}
          receiveShadow
        >
          <planeGeometry args={[UNIT_WIDTH - 0.4, UNIT_DEPTH]} />
          <meshStandardMaterial
            color={SHOP_ACCENT[shop.id]}
            roughness={0.95}
            opacity={0.35}
            transparent
          />
        </mesh>
      ))}
    </>
  );
}

function Walls() {
  return (
    <>
      <mesh position={[0, WALL_HEIGHT / 2, BACK_Z - 0.2]} castShadow receiveShadow>
        <boxGeometry args={[WIDTH + 0.8, WALL_HEIGHT, 0.4]} />
        <meshStandardMaterial color="#efe9df" roughness={0.95} />
      </mesh>
      <mesh position={[bounds.minX - 0.2, WALL_HEIGHT / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.4, WALL_HEIGHT, DEPTH]} />
        <meshStandardMaterial color="#e6dfd2" roughness={0.95} />
      </mesh>
      {[-25, -15, -5, 5, 15, 25].map((wallX) => (
        <mesh
          key={wallX}
          position={[wallX, DIVIDER_HEIGHT / 2, BACK_Z + UNIT_DEPTH / 2]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[0.3, DIVIDER_HEIGHT, UNIT_DEPTH]} />
          <meshStandardMaterial color="#c9c1b2" roughness={0.9} />
        </mesh>
      ))}
    </>
  );
}

/** One text sign per shop, hung on the back wall above its counter. */
function ShopSigns() {
  const locale = useGameStore((state) => state.locale);
  const textures = useMemo(
    () =>
      shops.map((shop) =>
        createSignTexture(translate(locale, SHOP_NAME_KEYS[shop.id]), {
          background: '#1f2933',
          foreground: '#ffffff',
          accent: SHOP_ACCENT[shop.id],
        }),
      ),
    [locale],
  );
  useEffect(
    () => () => {
      for (const texture of textures) texture.dispose();
    },
    [textures],
  );

  return (
    <>
      {shops.map((shop, index) => (
        <mesh key={shop.id} position={[shop.counter.x, 3.3, BACK_Z + 0.04]}>
          <planeGeometry args={[6, 1.5]} />
          <meshBasicMaterial map={textures[index]} toneMapped={false} />
        </mesh>
      ))}
    </>
  );
}

function Counters() {
  return (
    <>
      {shops.map((shop) => (
        <group key={shop.id} position={[shop.counter.x, 0, COUNTER_Z]}>
          <mesh position={[0, 0.5, 0]} castShadow receiveShadow>
            <boxGeometry args={[4.4, 1, 1]} />
            <meshStandardMaterial color={SHOP_ACCENT[shop.id]} roughness={0.6} />
          </mesh>
          <mesh position={[0, 1.04, 0]} castShadow>
            <boxGeometry args={[4.6, 0.08, 1.2]} />
            <meshStandardMaterial color="#f5f1e8" roughness={0.4} />
          </mesh>
        </group>
      ))}
    </>
  );
}

/**
 * Racks as two InstancedMeshes (frames and garments) shared by every shop:
 * two draw calls for ten racks. The barber unit gets chairs from the same
 * frame mesh instead of garments, so it reads as a different shop.
 */
function Racks() {
  const frames = useRef<THREE.InstancedMesh>(null);
  const garments = useRef<THREE.InstancedMesh>(null);

  const placements = useMemo(() => {
    const list: { x: number; z: number; shopIndex: number }[] = [];
    shops.forEach((shop, shopIndex) => {
      list.push({ x: shop.counter.x - 4.2, z: -16.5, shopIndex });
      list.push({ x: shop.counter.x + 4.2, z: -16.5, shopIndex });
    });
    return list;
  }, []);

  useEffect(() => {
    const frameMesh = frames.current;
    const garmentMesh = garments.current;
    if (!frameMesh || !garmentMesh) return;
    const matrix = new THREE.Matrix4();
    const color = new THREE.Color();
    placements.forEach((placement, index) => {
      matrix.makeTranslation(placement.x, 0.9, placement.z);
      frameMesh.setMatrixAt(index, matrix);
      matrix.makeTranslation(placement.x, 1.25, placement.z);
      garmentMesh.setMatrixAt(index, matrix);
      color.set(RACK_COLORS[(placement.shopIndex * 2 + index) % RACK_COLORS.length] ?? '#ffffff');
      garmentMesh.setColorAt(index, color);
    });
    frameMesh.instanceMatrix.needsUpdate = true;
    garmentMesh.instanceMatrix.needsUpdate = true;
    if (garmentMesh.instanceColor) garmentMesh.instanceColor.needsUpdate = true;
  }, [placements]);

  return (
    <>
      <instancedMesh ref={frames} args={[undefined, undefined, placements.length]} castShadow>
        <boxGeometry args={[1.2, 1.8, 5.8]} />
        <meshStandardMaterial color="#8b7355" roughness={0.8} />
      </instancedMesh>
      <instancedMesh ref={garments} args={[undefined, undefined, placements.length]}>
        <boxGeometry args={[1, 0.7, 5.2]} />
        <meshStandardMaterial roughness={0.9} />
      </instancedMesh>
    </>
  );
}

function Concourse() {
  return (
    <>
      {[-9, 9].map((x) => (
        <group key={x} position={[x, 0, 3]}>
          <mesh position={[0, 0.4, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[1.1, 1.1, 0.8, 16]} />
            <meshStandardMaterial color="#9a8f7c" roughness={0.9} />
          </mesh>
          <mesh position={[0, 1.2, 0]} castShadow>
            <sphereGeometry args={[0.9, 12, 10]} />
            <meshStandardMaterial color="#4f8a4f" roughness={1} />
          </mesh>
        </group>
      ))}
      <group position={[0, 0, 3]}>
        <mesh position={[0, 0.6, 0]} castShadow receiveShadow>
          <boxGeometry args={[3, 1.2, 3]} />
          <meshStandardMaterial color="#f2c14e" roughness={0.7} />
        </mesh>
        <mesh position={[0, 2.2, 0]} castShadow>
          <boxGeometry args={[3.4, 0.2, 3.4]} />
          <meshStandardMaterial color="#c0392b" roughness={0.7} />
        </mesh>
      </group>
      {[-20, 20].map((x) => (
        <mesh key={x} position={[x, 1.2, 0.4]} castShadow receiveShadow>
          <boxGeometry args={[0.8, 2.4, 0.8]} />
          <meshStandardMaterial color="#b8b0a0" roughness={0.9} />
        </mesh>
      ))}
    </>
  );
}

/**
 * The mall: one open hall with five shop units along the back wall. Entirely
 * procedural (flat colours, instanced racks, canvas-drawn signs), so it needs
 * no downloads and stays light on every graphics tier.
 */
export function MallScene() {
  return (
    <>
      <Lighting />
      <Floor />
      <Walls />
      <ShopSigns />
      <Counters />
      <Racks />
      <Concourse />
      {MALL_WORLD.portals.map((portal) => (
        <PortalGate key={portal.id} portal={portal} />
      ))}
      <Npcs />
      <PlayerAvatar />
      <RemoteAvatars />
      <CameraRig />
    </>
  );
}
