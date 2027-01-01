import { useGameStore } from '../../state/useGameStore';
import { changeRendererPreference, type RendererPreference } from './rendererBackend';
import { rendererHealth } from './rendererHealth';

/** The player chooses an engine in Settings: earlier failures no longer count. */
export function chooseRenderer(preference: RendererPreference): void {
  const { rendererPreference, setRendererPreference } = useGameStore.getState();
  if (preference === rendererPreference) return;
  rendererHealth.forget();
  if (preference === 'webgl') rendererHealth.close();
  setRendererPreference(preference);
  changeRendererPreference(window.location.search, rendererPreference, preference);
}
