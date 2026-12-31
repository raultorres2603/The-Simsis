import { translate, type Locale } from '@the-simsis/game-config';
import type * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  WebGPUFailure,
  recordWebGPUFallback,
  resetWebGPUFallback,
  type RendererPreference,
  type WebGPUFailureReason,
} from '../../game/settings/rendererBackend';
import { publishLiveEngine, type LiveEngine } from '../../game/settings/rendererInfo';
import { DeviceSection, EngineSection } from './EngineSettings';

const fixture = vi.hoisted(() => ({
  locale: 'es' as Locale,
  rendererPreference: 'auto' as RendererPreference,
}));

vi.mock('../../state/useGameStore', () => ({
  useGameStore: (select: (state: unknown) => unknown) =>
    select({ graphicsAdapter: 'auto', rendererPreference: fixture.rendererPreference }),
  useTranslation: () => ({ t: translate.bind(null, fixture.locale) }),
}));
vi.mock('react', async (original) => {
  const react = await original<typeof React>();
  // The markup is made on a server, where the state of a store is its first one.
  return {
    ...react,
    useSyncExternalStore: (_subscribe: unknown, read: () => unknown) => read(),
  };
});

const webgl = (label: string | null): LiveEngine => ({ backend: 'webgl', label });

function render(engine: LiveEngine | null, reason?: WebGPUFailureReason): string {
  vi.stubGlobal('window', { location: { search: '' } });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  publishLiveEngine(engine);
  if (reason) recordWebGPUFallback(new WebGPUFailure(reason, 'test'), { remount: false });
  return renderToStaticMarkup(<DeviceSection />);
}

describe('engine and device in Settings', () => {
  afterEach(() => {
    fixture.locale = 'es';
    fixture.rendererPreference = 'auto';
    publishLiveEngine(null);
    resetWebGPUFallback();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('marks the chosen engine', () => {
    fixture.rendererPreference = 'webgl';
    expect(renderToStaticMarkup(<EngineSection />)).toMatch(/aria-pressed="true"[^>]*>WebGL 2</);
  });

  it('shows the engine that draws and the clean name of the card', () => {
    const markup = render(webgl('ANGLE (Intel, Mesa Intel(R) Graphics (ARL), OpenGL 4.6)'));
    expect(markup).toContain('WebGL 2');
    expect(markup).toContain('Intel Graphics (ARL)');
    expect(markup).toContain('El navegador no permite ver el modelo del procesador.');
  });

  it('explains why WebGPU is not in use, also when the player asked for it', () => {
    fixture.rendererPreference = 'webgpu';
    expect(render(webgl('Apple M1'), 'no-webgpu')).toContain('Este navegador no tiene WebGPU.');
  });

  it('gives no reason to a player who chose WebGL', () => {
    fixture.rendererPreference = 'webgl';
    expect(render(webgl('Apple M1'), 'no-webgpu')).not.toContain('no tiene WebGPU');
  });

  it('says so when the browser gives a similar card', () => {
    fixture.locale = 'en';
    expect(render(webgl('NVIDIA GeForce GTX 980, or similar'))).toContain(
      'NVIDIA GeForce GTX 980 or similar',
    );
  });

  it('has a text for everything that is missing', () => {
    expect(render(null).match(/No disponible/g)).toHaveLength(3);
    fixture.locale = 'en';
    expect(render(webgl(null)).match(/Not available/g)).toHaveLength(2);
  });
});
