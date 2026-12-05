import { translate } from '@the-simsis/game-config';
import { useEffect } from 'react';
import { GameCanvas } from './game/GameCanvas';
import { RoomConnection } from './net/RoomConnection';
import { useGameStore } from './state/useGameStore';
import { Hud } from './ui/Hud';

export function App() {
  const locale = useGameStore((state) => state.locale);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = `${translate(locale, 'brand.name')} — ${translate(locale, 'brand.area')}`;
  }, [locale]);

  return (
    <div className="app-root">
      <RoomConnection />
      <div className="scene-layer" aria-hidden="true">
        <GameCanvas />
      </div>
      <Hud />
    </div>
  );
}
