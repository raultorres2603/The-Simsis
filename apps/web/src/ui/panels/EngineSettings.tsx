/** The choice of the graphics engine and what the browser tells about the device (TASK-105). */
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { MessageKey } from '@the-simsis/game-config';
import { chooseRenderer } from '../../game/settings/chooseRenderer';
import { readGpu, readProcessor, type ProcessorInfo } from '../../game/settings/deviceInfo';
import type { GpuName } from '../../game/settings/gpuName';
import { getAdapterPowerPreference } from '../../game/settings/GraphicsConfig';
import {
  RENDERER_PREFERENCES,
  getWebGPUFallback,
  readForcedRenderer,
  subscribeWebGPUFallback,
  type RendererBackend,
  type RendererPreference,
  type WebGPUFailureReason,
} from '../../game/settings/rendererBackend';
import { useLiveEngine } from '../../game/settings/rendererInfo';
import { useGameStore, useTranslation } from '../../state/useGameStore';

type Translate = ReturnType<typeof useTranslation>['t'];

const PREFERENCE_LABEL_KEYS: Record<RendererPreference, MessageKey> = {
  auto: 'settings.engine.auto',
  webgpu: 'settings.engine.webgpu',
  webgl: 'settings.engine.webgl',
};

const ENGINE_LABEL_KEYS: Record<RendererBackend, MessageKey> = {
  webgpu: 'settings.engine.webgpu',
  webgl: 'settings.engine.webgl',
};

const REASON_KEYS: Record<WebGPUFailureReason, MessageKey> = {
  'no-webgpu': 'settings.engine.reason.no-webgpu',
  'no-adapter': 'settings.engine.reason.no-adapter',
  software: 'settings.engine.reason.software',
  remembered: 'settings.engine.reason.remembered',
  download: 'settings.engine.reason.download',
  slow: 'settings.engine.reason.slow',
  failed: 'settings.engine.reason.failed',
  lost: 'settings.engine.reason.lost',
};

export function EngineSection() {
  const { t } = useTranslation();
  const preference = useGameStore((state) => state.rendererPreference);
  return (
    <section className="settings-section settings-section--wide">
      <h3 className="panel-section-title">{t('settings.engine')}</h3>
      <div className="segmented segmented--wrap" role="group" aria-label={t('settings.engine')}>
        {RENDERER_PREFERENCES.map((option) => (
          <button
            key={option}
            type="button"
            className="segmented__button"
            aria-pressed={preference === option}
            onClick={() => chooseRenderer(option)}
          >
            {t(PREFERENCE_LABEL_KEYS[option])}
          </button>
        ))}
      </div>
      <p className="settings-hint">{t('settings.engine.description')}</p>
    </section>
  );
}

function describeGpu(t: Translate, gpu: GpuName | null): string {
  if (!gpu) return t('settings.device.unavailable');
  return gpu.isApproximate ? t('settings.device.gpu.approximate', { name: gpu.name }) : gpu.name;
}

function describeProcessor(t: Translate, processor: ProcessorInfo | null): string {
  if (!processor) return t('settings.device.unavailable');
  const { cores, architecture, bits, tier } = processor;
  const family =
    architecture &&
    t(architecture === 'arm' ? 'settings.device.cpu.arm' : 'settings.device.cpu.x86');
  const parts = [
    cores && t('settings.device.cpu.cores', { count: cores }),
    family && (bits ? t('settings.device.cpu.bits', { architecture: family, bits }) : family),
    tier && t('settings.device.cpu.tier', { tier }),
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : t('settings.device.unavailable');
}

/** Read when Settings opens; it stays in this component. */
function useProcessor(): ProcessorInfo | null {
  const [processor, setProcessor] = useState<ProcessorInfo | null>(null);
  useEffect(() => {
    let isOpen = true;
    void readProcessor().then((info) => {
      if (isOpen) setProcessor(info);
    });
    return () => {
      isOpen = false;
    };
  }, []);
  return processor;
}

/** Why WebGL draws although WebGPU was wanted. */
function useFallbackReason(): MessageKey | null {
  const preference = useGameStore((state) => state.rendererPreference);
  const { reason } = useSyncExternalStore(subscribeWebGPUFallback, getWebGPUFallback);
  const wanted = readForcedRenderer(window.location.search) ?? preference;
  return reason && wanted !== 'webgl' ? REASON_KEYS[reason] : null;
}

type CopyState = 'idle' | 'copied' | 'failed';

const COPY_STATUS_KEYS: Record<Exclude<CopyState, 'idle'>, MessageKey> = {
  copied: 'settings.device.copied',
  failed: 'settings.device.copyFailed',
};

export function DeviceSection() {
  const { t } = useTranslation();
  const engine = useLiveEngine();
  const reasonKey = useFallbackReason();
  const adapter = useGameStore((state) => state.graphicsAdapter);
  const gpu = useMemo(() => readGpu(engine, getAdapterPowerPreference(adapter)), [engine, adapter]);
  const processor = useProcessor();
  const [copyState, setCopyState] = useState<CopyState>('idle');

  const facts = [
    {
      label: t('settings.device.engine'),
      value: t(engine ? ENGINE_LABEL_KEYS[engine.backend] : 'settings.device.unavailable'),
      note: engine?.backend === 'webgl' && reasonKey ? t(reasonKey) : null,
    },
    { label: t('settings.device.gpu'), value: describeGpu(t, gpu), note: null },
    {
      label: t('settings.device.cpu'),
      value: describeProcessor(t, processor),
      note: t('settings.device.cpu.note'),
    },
  ];

  const copy = async () => {
    const lines = facts.map(({ label, value, note }) =>
      [`${label}: ${value}`, note].filter(Boolean).join('. '),
    );
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  };

  return (
    <section className="settings-section settings-section--wide">
      <h3 className="panel-section-title">{t('settings.device')}</h3>
      <dl className="device-facts" aria-live="polite">
        {facts.map(({ label, value, note }) => (
          <div key={label} className="device-facts__row">
            <dt>{label}</dt>
            <dd>
              {value}
              {note ? <span className="device-facts__note">{note}</span> : null}
            </dd>
          </div>
        ))}
      </dl>
      <button type="button" className="button button--ghost" onClick={() => void copy()}>
        {t('settings.device.copy')}
      </button>
      <p className="settings-hint" role="status">
        {t(copyState === 'idle' ? 'settings.device.privacy' : COPY_STATUS_KEYS[copyState])}
      </p>
    </section>
  );
}
