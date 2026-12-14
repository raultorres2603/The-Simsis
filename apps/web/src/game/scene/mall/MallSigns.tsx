import {
  CAFE_NAME_KEYS,
  DRINKS,
  MALL1_STOREFRONT_NAMES,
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

/** Shop names over each unit (ground floor) and storefront names (first floor). */
export function StoreSigns({ world, floor }: { world: WorldDefinition; floor: 0 | 1 }) {
  const locale = useGameStore((state) => state.locale);
  const textures = useMemo(() => {
    if (floor === 0) {
      return world.shops.map((shop) =>
        createSignTexture(translate(locale, SHOP_NAME_KEYS[shop.id]), {
          background: '#1f2933',
          foreground: '#ffffff',
          accent: SHOP_ACCENT[shop.id],
        }),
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
      : world.fixtures.filter((item) => item.kind === 'displayUnit').map((item) => item.position.x);

  return (
    <>
      {centres.map((x, index) => (
        <mesh key={x} position={[x, 3.95, -11.93]}>
          <planeGeometry args={[6, 1.5]} />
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
  useDisposed(textures.flatMap((pair) => [pair.plate, pair.menu]));

  return (
    <>
      {world.cafes.map((cafe, index) => (
        <group key={cafe.id} position={[cafe.counter.x, 0, -19.92]}>
          <mesh position={[0, 3.55, 0]}>
            <planeGeometry args={[4.2, 1.05]} />
            <meshBasicMaterial map={textures[index]!.plate} toneMapped={false} />
          </mesh>
          <mesh position={[-3.2, 2.1, 0]}>
            <planeGeometry args={[1.9, 1.9]} />
            <meshBasicMaterial map={textures[index]!.menu} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </>
  );
}
