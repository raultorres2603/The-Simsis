import { X } from 'lucide-react';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { IconButton } from '../components/IconButton';

export function Toast() {
  const { t } = useTranslation();
  const toast = useGameStore((state) => state.toast);
  const dismissToast = useGameStore((state) => state.dismissToast);

  if (!toast) return null;

  return (
    <div className="hud-toast" role="status" aria-live="polite">
      <span className="hud-toast__text">{toast}</span>
      <IconButton label={t('panel.close')} className="toast-close" onClick={dismissToast}>
        <X size={16} aria-hidden="true" />
      </IconButton>
    </div>
  );
}
