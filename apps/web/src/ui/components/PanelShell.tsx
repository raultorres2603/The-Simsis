import { X } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  type ReactNode,
} from 'react';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { IconButton } from './IconButton';

interface PanelCloseContextValue {
  close: () => void;
}

const PanelCloseContext = createContext<PanelCloseContextValue | null>(null);

export function usePanelClose(): () => void {
  const context = useContext(PanelCloseContext);
  if (!context) throw new Error('usePanelClose must be used inside PanelShell');
  return context.close;
}

export interface PanelShellProps {
  title: string;
  subtitle?: string;
  size?: 'default' | 'wide' | 'creator' | 'menu';
  children: ReactNode;
  footer?: ReactNode;
}

export function PanelShell({
  title,
  subtitle,
  size = 'default',
  children,
  footer,
}: PanelShellProps) {
  const { t } = useTranslation();
  const closePanel = useGameStore((state) => state.closePanel);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const subtitleId = useId();

  const close = useCallback(() => {
    const dialog = dialogRef.current;
    if (dialog?.open) dialog.close();
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => closePanel();
    dialog.addEventListener('close', handleClose);

    if (!dialog.open) dialog.showModal();

    return () => {
      dialog.removeEventListener('close', handleClose);
    };
  }, [closePanel]);

  // From the menu to one of its panels the dialog is the same one, so closing it gives the focus
  // back to the menu button. What had the focus is gone with the menu, though, and the keyboard
  // needs somewhere to go on.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog?.open || dialog.contains(document.activeElement)) return;
    dialog.querySelector<HTMLElement>('.panel-close')?.focus();
  }, [title]);

  return (
    <dialog
      ref={dialogRef}
      className={size === 'default' ? 'panel-dialog' : `panel-dialog panel-dialog--${size}`}
      aria-labelledby={titleId}
      aria-describedby={subtitle ? subtitleId : undefined}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <PanelCloseContext.Provider value={{ close }}>
        <div className="panel-surface">
          <header className="panel-header">
            <div className="panel-header__text">
              <h2 id={titleId} className="panel-title">
                {title}
              </h2>
              {subtitle ? (
                <p id={subtitleId} className="panel-subtitle">
                  {subtitle}
                </p>
              ) : null}
            </div>
            <IconButton label={t('panel.close')} className="panel-close" onClick={close}>
              <X size={20} aria-hidden="true" />
            </IconButton>
          </header>

          <div className="panel-content">{children}</div>

          {footer ? <footer className="panel-footer">{footer}</footer> : null}
        </div>
      </PanelCloseContext.Provider>
    </dialog>
  );
}
