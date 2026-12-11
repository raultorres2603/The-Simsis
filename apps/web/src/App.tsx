import { translate } from '@the-simsis/game-config';
import { lazy, Suspense, useEffect } from 'react';
import { GameCanvas } from './game/GameCanvas';
import { handleSceneContextMenu } from './game/systems/sceneContextMenu';
import { useAuthBootstrap } from './auth/authSession';
import { RoomConnection } from './net/RoomConnection';
import { useGameStore } from './state/useGameStore';
import { Hud } from './ui/Hud';

// The probe is compiled out of production builds and never replaces the plaza
// unless the dev server is opened with ?assetProbe=1.
const AssetProbe = import.meta.env.DEV ? lazy(() => import('./game/dev/AssetProbe')) : null;

function isAssetProbeRequested(): boolean {
  return (
    import.meta.env.DEV && new URLSearchParams(window.location.search).get('assetProbe') === '1'
  );
}

export function App() {
  const locale = useGameStore((state) => state.locale);
  useAuthBootstrap();

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = `${translate(locale, 'brand.name')} — ${translate(locale, 'brand.area')}`;
  }, [locale]);

  if (AssetProbe && isAssetProbeRequested()) {
    return (
      <Suspense fallback={null}>
        <AssetProbe />
      </Suspense>
    );
  }

  return (
    <div className="app-root" onContextMenu={(event) => handleSceneContextMenu(event.nativeEvent)}>
      <RoomConnection />
      <div className="scene-layer" aria-hidden="true">
        <GameCanvas />
      </div>
      <Hud />
    </div>
  );
}
