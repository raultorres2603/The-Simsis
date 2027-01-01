import { translate, type MapId, type MessageKey } from '@the-simsis/game-config';
import { lazy, Suspense, useEffect } from 'react';
import { GameCanvas } from './game/GameCanvas';
import { handleSceneContextMenu } from './game/systems/sceneContextMenu';
import { useAuthBootstrap } from './auth/authSession';
import { LoginScreen } from './auth/LoginScreen';
import { useAuthStore } from './auth/useAuthStore';
import { BootScreen } from './boot/BootScreen';
import { bootViewFor } from './boot/bootView';
import { useBootStore } from './boot/bootStore';
import { preloadBootMap } from './boot/preloadWorld';
import { getMapDescriptor } from './game/maps/registry';
import { useLiveEngine } from './game/settings/rendererInfo';
import { finishTravel } from './game/world/travel';
import { RoomConnection } from './net/RoomConnection';
import { useGameStore } from './state/useGameStore';
import { useWorldStore } from './state/useWorldStore';
import { Hud } from './ui/Hud';
import { CafeDialog } from './ui/cafe/CafeDialog';
import { ShopDialog } from './ui/shop/ShopDialog';
import { TravelFade } from './ui/TravelFade';

// The probe is compiled out of production builds and never replaces the plaza
// unless the dev server is opened with ?assetProbe=1.
// The fitting room is only needed after the player picks "Try on"; load it on demand so the
// first paint does not carry the studio, cart and receipt code.
const FittingRoom = lazy(() =>
  import('./ui/shop/FittingRoom').then((module) => ({ default: module.FittingRoom })),
);

const AssetProbe = import.meta.env.DEV ? lazy(() => import('./game/dev/AssetProbe')) : null;
const MallProbe = import.meta.env.DEV ? lazy(() => import('./game/dev/MallProbe')) : null;
const PlazaProbe = import.meta.env.DEV ? lazy(() => import('./game/dev/PlazaProbe')) : null;
const CharacterProbe = import.meta.env.DEV ? lazy(() => import('./game/dev/CharacterProbe')) : null;

const BOOT_FALLBACK_MS = 15000;

const AREA_NAME: Readonly<Record<MapId, MessageKey>> = {
  plaza: 'brand.area',
  mall: 'map.mall',
  mall1: 'map.mall',
  street: 'map.street',
  house: 'map.home',
};

// Page-lifetime guard: StrictMode mounts the effect twice and the canvas can
// remount after an adapter change, but each map visit is fetched exactly once.
// The key is the map plus its visit counter, so travelling to another map (or
// back) runs the preload again behind the loading screen.
const bootPreloadStarted = new Set<string>();

function isAssetProbeRequested(): boolean {
  return (
    import.meta.env.DEV && new URLSearchParams(window.location.search).get('assetProbe') === '1'
  );
}

function isMallProbeRequested(): boolean {
  return (
    import.meta.env.DEV && new URLSearchParams(window.location.search).get('mallProbe') === '1'
  );
}

function isCharacterProbeRequested(): boolean {
  return (
    import.meta.env.DEV && new URLSearchParams(window.location.search).get('characterProbe') === '1'
  );
}

function isPlazaProbeRequested(): boolean {
  return (
    import.meta.env.DEV && new URLSearchParams(window.location.search).get('plazaProbe') === '1'
  );
}

export function App() {
  const locale = useGameStore((state) => state.locale);
  const assetRatio = useBootStore((state) => state.assetRatio);
  const sceneRatio = useBootStore((state) => state.sceneRatio);
  const restarting = useBootStore((state) => state.restarting);
  const authStatus = useAuthStore((state) => state.status);
  // The map to boot is configured, not assumed: `?map=` picks the first one and
  // portals change it later. The session gate below never reads it.
  const mapId = useWorldStore((state) => state.mapId);
  const generation = useWorldStore((state) => state.generation);
  const fittingShopId = useWorldStore((state) => state.fittingShopId);
  const bootMap = getMapDescriptor(mapId);
  const hasEngine = useLiveEngine() !== null;
  useAuthBootstrap();

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = `${translate(locale, 'brand.name')} — ${translate(locale, AREA_NAME[mapId])}`;
  }, [locale, mapId]);

  // The module set makes the boot preload idempotent under React StrictMode
  // and across a Canvas remount: each map visit is fetched exactly once.
  useEffect(() => {
    const visit = `${mapId}:${generation}`;
    if (bootPreloadStarted.has(visit)) return;
    bootPreloadStarted.add(visit);
    void preloadBootMap(getMapDescriptor(mapId), {
      onProgress: ({ ratio }) => useBootStore.getState().setAssetProgress(ratio),
    }).then((result) => {
      useBootStore.getState().setAssetProgress(1);
      if (import.meta.env.DEV && result.failed.length > 0) {
        console.warn(
          `[boot:${result.mapId}] ${result.failed.length} asset(s) could not be preloaded`,
        );
      }
    });
  }, [mapId, generation]);

  // A lost context or a driver that refuses async compilation must not leave
  // the player on the loading screen forever. The time counts from the start of the engine, which has
  // a limit of its own.
  useEffect(() => {
    if (!hasEngine) return undefined;
    const timer = window.setTimeout(() => useBootStore.getState().finish(), BOOT_FALLBACK_MS);
    return () => window.clearTimeout(timer);
  }, [generation, hasEngine]);

  // While another engine starts, the player stays in the room and in the place, behind the
  // loading screen.
  const ready = assetRatio >= 1 && (sceneRatio >= 1 || restarting);
  const view = bootViewFor({ ready, authStatus });
  const loginActive = view === 'login';

  // A map change keeps the screen covered until the new map is playable.
  useEffect(() => {
    if (view === 'plaza') finishTravel();
  }, [view]);

  if (MallProbe && isMallProbeRequested()) {
    return (
      <Suspense fallback={null}>
        <MallProbe />
      </Suspense>
    );
  }

  if (PlazaProbe && isPlazaProbeRequested()) {
    return (
      <Suspense fallback={null}>
        <PlazaProbe />
      </Suspense>
    );
  }

  if (CharacterProbe && isCharacterProbeRequested()) {
    return (
      <Suspense fallback={null}>
        <CharacterProbe />
      </Suspense>
    );
  }

  if (AssetProbe && isAssetProbeRequested()) {
    return (
      <Suspense fallback={null}>
        <AssetProbe />
      </Suspense>
    );
  }

  return (
    <div className="app-root" onContextMenu={(event) => handleSceneContextMenu(event.nativeEvent)}>
      <div
        className={`scene-layer${loginActive ? ' scene-layer--blurred' : ''}`}
        aria-hidden="true"
      >
        <GameCanvas />
      </div>
      {view === 'loading' || (view === 'plaza' && restarting) ? (
        <BootScreen mapLabelKey={bootMap.labelKey} />
      ) : null}
      {view === 'login' ? <LoginScreen /> : null}
      {view === 'plaza' ? (
        <>
          <RoomConnection />
          <Hud />
          <ShopDialog />
          <CafeDialog />
          {fittingShopId ? (
            <Suspense fallback={null}>
              <FittingRoom />
            </Suspense>
          ) : null}
        </>
      ) : null}
      <TravelFade />
    </div>
  );
}
