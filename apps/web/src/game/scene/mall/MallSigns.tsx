import {
  CAFE_NAME_KEYS,
  DRINKS,
  MALL1_STOREFRONT_NAMES,
  MALL_FLOOR_BOUNDS,
  MALL_GATE,
  MALL_PAVILION,
  SHOP_NAME_KEYS,
  translate,
  type Locale,
  type WorldDefinition,
} from '@the-simsis/game-config';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../../../state/useGameStore';
import { createSignTexture } from '../world/SignTexture';

const SHOP_ACCENT = {
  kinetik: '#e4572e',
  strideLab: '#2e86ab',
  atelierNorte: '#8a6f4d',
  olaStreet: '#7b4bb3',
  barber: '#2a9d8f',
} as const;

const STOREFRONT_ACCENTS = ['#b9794a', '#6b4f3a', '#3f6f8a', '#e0a21b', '#4f8a4f'] as const;

/**
 * Disposes the textures when the array changes or the component unmounts. Pass a memoized array:
 * a new array each render would free and re-upload live textures on every re-render.
 */
function useDisposed<T extends THREE.Texture>(textures: readonly T[]): void {
  useEffect(
    () => () => {
      for (const texture of textures) texture.dispose();
    },
    [textures],
  );
}

/** Menu board: a dark slate with the drink list and prices, drawn at runtime. */
function createMenuTexture(title: string, rows: readonly { name: string; price: string }[]) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#23201d';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = '#c9a24b';
    ctx.lineWidth = 6;
    ctx.strokeRect(12, 12, 488, 488);
    ctx.fillStyle = '#f3e7cf';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 44px Georgia, serif';
    ctx.fillText(title, 256, 62);
    ctx.fillRect(96, 94, 320, 2);
    ctx.font = '500 30px Georgia, serif';
    rows.forEach((row, index) => {
      const y = 140 + index * 44;
      ctx.textAlign = 'left';
      ctx.fillText(row.name, 56, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#e3c98a';
      ctx.fillText(row.price, 456, y);
      ctx.fillStyle = '#f3e7cf';
    });
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function menuRows(locale: Locale) {
  return DRINKS.map((drink) => ({
    name: translate(locale, drink.nameKey),
    price: String(drink.priceCoins),
  }));
}

/** Canvas size for a sign whose plane is `width` x `height` metres: sharp text, no stretching. */
function signCanvas(width: number, height: number): { width: number; height: number } {
  const pixelWidth = width > 9 ? 2048 : 1024;
  return { width: pixelWidth, height: Math.max(48, Math.round((pixelWidth * height) / width)) };
}

const STORE_SIGN = { width: 8.4, height: 1.25 } as const;

/** Shop names over each unit (ground floor) and storefront names (first floor). */
export function StoreSigns({ world, floor }: { world: WorldDefinition; floor: 0 | 1 }) {
  const locale = useGameStore((state) => state.locale);
  const textures = useMemo(() => {
    if (floor === 0) {
      return world.shops.map((shop) =>
        createSignTexture(
          translate(locale, SHOP_NAME_KEYS[shop.id]).toUpperCase(),
          {
            background: '#14171b',
            foreground: '#ffffff',
            accent: SHOP_ACCENT[shop.id],
          },
          signCanvas(STORE_SIGN.width, STORE_SIGN.height),
        ),
      );
    }
    return MALL1_STOREFRONT_NAMES.map((name, index) =>
      createSignTexture(name, {
        background: '#2a2622',
        foreground: '#f6ecd8',
        accent: STOREFRONT_ACCENTS[index]!,
      }),
    );
  }, [world, floor, locale]);
  useDisposed(textures);

  const centres =
    floor === 0
      ? world.shops.map((shop) => shop.counter.x)
      : world.fixtures
          // The showroom keeps its storefront sign (TASK-055), so names stay in unit order.
          .filter((item) => item.kind === 'displayUnit' || item.kind === 'showroom')
          .map((item) => item.position.x);

  return (
    <>
      {centres.map((x, index) => (
        <mesh key={x} position={floor === 0 ? [x, 3.82, -11.98] : [x, 3.95, -11.93]}>
          <planeGeometry args={floor === 0 ? [STORE_SIGN.width, STORE_SIGN.height] : [6, 1.5]} />
          <meshBasicMaterial map={textures[index]} toneMapped={false} />
        </mesh>
      ))}
    </>
  );
}

/** Cafe name plate and the drink menu board on the wall behind each counter. */
export function CafeSigns({ world }: { world: WorldDefinition }) {
  const locale = useGameStore((state) => state.locale);
  const textures = useMemo(
    () =>
      world.cafes.map((cafe) => ({
        plate: createSignTexture(translate(locale, CAFE_NAME_KEYS[cafe.id]), {
          background: '#2b2018',
          foreground: '#f3e7cf',
          accent: '#c9a24b',
        }),
        menu: createMenuTexture(translate(locale, 'cafe.title'), menuRows(locale)),
      })),
    [world, locale],
  );
  const owned = useMemo(() => textures.flatMap((pair) => [pair.plate, pair.menu]), [textures]);
  useDisposed(owned);

  return (
    <>
      {world.cafes.map((cafe, index) => (
        <group key={cafe.id} position={[cafe.counter.x, 0, MALL_PAVILION.minZ + 0.22]}>
          <mesh position={[0, 3.05, 0]}>
            <planeGeometry args={[3.6, 0.9]} />
            <meshBasicMaterial map={textures[index]!.plate} toneMapped={false} />
          </mesh>
          <mesh position={[-3.3, 2.05, 0]}>
            <planeGeometry args={[1.7, 1.7]} />
            <meshBasicMaterial map={textures[index]!.menu} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </>
  );
}

/**
 * Window-shop names. TECH, FASHION, HOME & LIVING, BOOKS and TOYS are universal category words,
 * the first-floor names are invented brands. Proper nouns and signage, not i18n.
 */
const WINDOW_SHOPS: Record<string, { name: string; accent: string }> = {
  'mall-shop-toys': { name: 'TOYS', accent: '#f1c84a' },
  'mall-shop-home': { name: 'HOME & LIVING', accent: '#e0a21b' },
  'mall-shop-tech': { name: 'TECH', accent: '#35c2f0' },
  'mall-shop-fashion': { name: 'FASHION', accent: '#e4572e' },
  'mall-shop-books': { name: 'BOOKS', accent: '#3fb0a0' },
  'mall1-shop-a': { name: 'LUNA', accent: '#b9794a' },
  'mall1-shop-b': { name: 'PIXEL', accent: '#35c2f0' },
  'mall1-shop-c': { name: 'NOVA', accent: '#e0a21b' },
  'mall1-shop-d': { name: 'ALBA', accent: '#4f8a4f' },
  'mall1-shop-e': { name: 'ORBE', accent: '#7b4bb3' },
};

/** A blue restroom pictogram: a white standing figure (with a skirt for the woman) on blue. */
function createRestroomTexture(woman: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1b5fc4';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.strokeRect(6, 6, 116, 116);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(64, 30, 11, 0, Math.PI * 2);
    ctx.fill();
    if (woman) {
      ctx.beginPath();
      ctx.moveTo(64, 46);
      ctx.lineTo(86, 88);
      ctx.lineTo(42, 88);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(52, 88, 8, 26);
      ctx.fillRect(68, 88, 8, 26);
    } else {
      ctx.fillRect(48, 46, 32, 40);
      ctx.fillRect(48, 86, 13, 30);
      ctx.fillRect(67, 86, 13, 30);
      ctx.fillRect(38, 48, 9, 34);
      ctx.fillRect(81, 48, 9, 34);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const WC_DOORS = [
  { x: 33.4, woman: false },
  { x: 35.0, woman: true },
] as const;

/**
 * Lettering of the atrium dressing: window-shop fascias, the information desk hoop, the burger
 * kiosk canopy, the pavilion door plate and the restroom doors by the escalator. Proper nouns
 * and universal pictogram labels (INFO, WC), so they stay outside the translation tables.
 */
export function AtriumSigns({ world, floor }: { world: WorldDefinition; floor: 0 | 1 }) {
  const locale = useGameStore((state) => state.locale);
  const cafeName = world.cafes[0] ? translate(locale, CAFE_NAME_KEYS[world.cafes[0].id]) : '';
  const entries = useMemo(() => {
    const result: {
      key: string;
      position: [number, number, number];
      rotationY: number;
      size: [number, number];
      texture: THREE.CanvasTexture;
    }[] = [];
    for (const item of world.fixtures) {
      const { x, z } = item.position;
      if (item.kind === 'shopWindow') {
        const brand = WINDOW_SHOPS[item.id] ?? { name: 'SHOP', accent: '#888888' };
        const width = item.halfZ * 2 - 1.0;
        result.push({
          key: item.id,
          position: [x + item.halfX - 0.01, 3.95, z],
          rotationY: Math.PI / 2,
          size: [width, 1.0],
          texture: createSignTexture(
            brand.name,
            { background: '#14171b', foreground: '#ffffff', accent: brand.accent },
            signCanvas(width, 1.0),
          ),
        });
      } else if (item.kind === 'infoDesk') {
        const radius = Math.min(item.halfX, item.halfZ) - 0.1;
        const texture = createSignTexture('INFO', {
          background: '#1b4f8a',
          foreground: '#ffffff',
          accent: '#ffffff',
        });
        result.push({
          key: `${item.id}-s`,
          position: [x, 2.75, z + radius * 0.95 + 0.06],
          rotationY: 0,
          size: [1.8, 0.45],
          texture,
        });
        result.push({
          key: `${item.id}-e`,
          position: [x + radius * 0.95 + 0.06, 2.75, z],
          rotationY: Math.PI / 2,
          size: [1.8, 0.45],
          texture,
        });
      } else if (item.kind === 'foodKiosk') {
        const alongZ = item.halfZ > item.halfX;
        const length = (alongZ ? item.halfZ : item.halfX) * 2;
        const width = length * 0.55;
        const texture = createSignTexture(
          'BURGER',
          { background: '#b9252b', foreground: '#fff4dc', accent: '#f1c84a' },
          signCanvas(width, 0.62),
        );
        result.push({
          key: item.id,
          position: alongZ ? [x + item.halfX - 0.1, 2.95, z] : [x, 2.95, z + item.halfZ - 0.1],
          rotationY: alongZ ? Math.PI / 2 : 0,
          size: [width, 0.62],
          texture,
        });
      } else if (item.kind === 'pavilion' && cafeName) {
        result.push({
          key: item.id,
          position: [MALL_PAVILION.doorCenterX, 4.25, z + item.halfZ + 0.3],
          rotationY: 0,
          size: [3.8, 0.76],
          texture: createSignTexture(cafeName.toUpperCase(), {
            background: '#14171b',
            foreground: '#f3e7cf',
            accent: '#c9a24b',
          }),
        });
      }
    }
    if (floor === 0) {
      for (const door of WC_DOORS) {
        result.push({
          key: `wc-${door.x}`,
          position: [door.x, 3.2, MALL_FLOOR_BOUNDS.minZ + 0.1],
          rotationY: 0,
          size: [0.95, 0.95],
          texture: createRestroomTexture(door.woman),
        });
      }
      result.push({
        key: 'gate-arch',
        position: [0, 4.2, MALL_FLOOR_BOUNDS.maxZ + 0.35 + 0.46],
        rotationY: 0,
        size: [MALL_GATE.halfWidth * 2 + 1.6, 0.95],
        texture: createSignTexture(
          'SHOPPING CENTER',
          { background: '#14171b', foreground: '#ffffff', accent: '#14171b' },
          signCanvas(MALL_GATE.halfWidth * 2 + 1.6, 0.95),
        ),
      });
    }
    return result;
  }, [world, floor, cafeName]);
  const owned = useMemo(() => entries.map((entry) => entry.texture), [entries]);
  useDisposed(owned);

  return (
    <>
      {entries.map((entry) => (
        <mesh key={entry.key} position={entry.position} rotation={[0, entry.rotationY, 0]}>
          <planeGeometry args={entry.size} />
          <meshBasicMaterial map={entry.texture} toneMapped={false} />
        </mesh>
      ))}
    </>
  );
}
