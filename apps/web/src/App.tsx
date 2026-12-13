import { translate } from '@the-simsis/game-config';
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
import { getMapDescriptor, resolveBootMapId } from './game/maps/registry';
import { RoomConnection } from './net/RoomConnection';
import { useGameStore } from './state/useGameStore';
import { Hud } from './ui/Hud';

// The probe is compiled out of production builds and never replaces the plaza
// unless the dev server is opened with ?assetProbe=1.
const AssetProbe = import.meta.env.DEV ? lazy(() => import('./game/dev/AssetProbe')) : null;

const BOOT_FALLBACK_MS = 15000;

// Page-lifetime guard: StrictMode mounts the effect twice and the canvas can
// remount after an adapter change, but the world is fetched exactly once.
let bootPreloadStarted = false;

// The map to boot is configured, not assumed. `?map=` selects another registry
// entry; the session gate below never reads it.
const bootMap = getMapDescriptor(resolveBootMapId(window.location.search));

function isAssetProbeRequested(): boolean {
  return (
    import.meta.env.DEV && new URLSearchParams(window.location.search).get('assetProbe') === '1'
  );
}

export function App() {
  const locale = useGameStore((state) => state.locale);
  const assetRatio = useBootStore((state) => state.assetRatio);
  const sceneRatio = useBootStore((state) => state.sceneRatio);
  const authStatus = useAuthStore((state) => state.status);
  useAuthBootstrap();

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = `${translate(locale, 'brand.name')} — ${translate(locale, 'brand.area')}`;
  }, [locale]);

  // The module flag makes the boot preload idempotent under React StrictMode
  // and across a Canvas remount: the world is fetched exactly once.
  useEffect(() => {
    if (bootPreloadStarted) return;
    bootPreloadStarted = true;
    void preloadBootMap(bootMap, {
      onProgress: ({ ratio }) => useBootStore.getState().setAssetProgress(ratio),
    }).then((result) => {
      useBootStore.getState().setAssetProgress(1);
      if (import.meta.env.DEV && result.failed.length > 0) {
        console.warn(
          `[boot:${result.mapId}] ${result.failed.length} asset(s) could not be preloaded`,
        );
      }
    });
  }, []);

  // A lost context or a driver that refuses async compilation must not leave
  // the player on the loading screen forever.
  useEffect(() => {
    const timer = window.setTimeout(() => useBootStore.getState().finish(), BOOT_FALLBACK_MS);
    return () => window.clearTimeout(timer);
  }, []);

  if (AssetProbe && isAssetProbeRequested()) {
    return (
      <Suspense fallback={null}>
        <AssetProbe />
      </Suspense>
    );
  }

  const ready = assetRatio >= 1 && sceneRatio >= 1;
  const view = bootViewFor({ ready, authStatus });
  const loginActive = view === 'login';

  return (
    <div className="app-root" onContextMenu={(event) => handleSceneContextMenu(event.nativeEvent)}>
      <div
        className={`scene-layer${loginActive ? ' scene-layer--blurred' : ''}`}
        aria-hidden="true"
      >
        <GameCanvas />
      </div>
      {view === 'loading' ? <BootScreen mapLabelKey={bootMap.labelKey} /> : null}
      {view === 'login' ? <LoginScreen /> : null}
      {view === 'plaza' ? (
        <>
          <RoomConnection />
          <Hud />
        </>
      ) : null}
    </div>
  );
}
