import { ACTIONS, getInteractableById, type ActionIcon } from '@the-simsis/game-config';
import type { ActionId } from '@the-simsis/game-types';
import {
  Armchair,
  Footprints,
  Hand,
  HandsFolded,
  MessageCircle,
  PartyPopper,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { requestObjectAction } from '../../game/interactions/actionExecutor';
import { useGameStore, useTranslation } from '../../state/useGameStore';

const ICON_COMPONENTS: Record<ActionIcon, LucideIcon> = {
  Armchair,
  MessageCircle,
  Hand,
  PartyPopper,
  Hands: HandsFolded,
  Footprints,
};

const MENU_RADIUS = 78;
const VIEWPORT_MARGIN = 112;
const DOUBLE_CLICK_GUARD_MS = 250;

function clampToViewport(value: number, size: number): number {
  const min = Math.min(VIEWPORT_MARGIN, size / 2);
  const max = Math.max(size - VIEWPORT_MARGIN, size / 2);
  return Math.min(Math.max(value, min), max);
}

/**
 * Radial object-action menu. The click position is stored in screen space by
 * the canvas hit test, then clamped so the whole ring stays on screen.
 */
export function ActionMenu() {
  const { t } = useTranslation();
  const menu = useGameStore((state) => state.actionMenu);
  const closeActionMenu = useGameStore((state) => state.closeActionMenu);
  const [hovered, setHovered] = useState<ActionId | null>(null);
  const firstActionRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (menu) firstActionRef.current?.focus();
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      closeActionMenu();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menu, closeActionMenu]);

  if (!menu) return null;
  const object = getInteractableById(menu.objectId);
  if (!object) return null;

  const actions = object.actions
    .map((id) => ACTIONS[id])
    .filter((action): action is NonNullable<typeof action> => Boolean(action));
  if (actions.length === 0) return null;

  const screenX = clampToViewport(menu.screenX, window.innerWidth);
  const screenY = clampToViewport(menu.screenY, window.innerHeight);
  const angleStep = (Math.PI * 2) / actions.length;

  return (
    <div
      className="action-menu"
      role="presentation"
      onPointerDown={(event) => {
        if (event.target !== event.currentTarget) return;
        // Absorb the second click of a double-click on the object.
        if (Date.now() - menu.openedAt <= DOUBLE_CLICK_GUARD_MS) return;
        closeActionMenu();
      }}
    >
      <div
        className="action-menu__radial"
        role="menu"
        aria-labelledby={titleId}
        style={{ left: screenX, top: screenY }}
      >
        <span id={titleId} className="sr-only">
          {t('action.menuLabel')}
        </span>
        <span className="action-menu__center" aria-hidden="true" />
        <button
          type="button"
          className="action-menu__close"
          aria-label={t('action.close')}
          onClick={closeActionMenu}
        >
          <X size={16} aria-hidden="true" />
        </button>

        {actions.map((action, index) => {
          const angle = index * angleStep - Math.PI / 2;
          const x = Math.cos(angle) * MENU_RADIUS;
          const y = Math.sin(angle) * MENU_RADIUS;
          const Icon = ICON_COMPONENTS[action.icon];
          const label = t(action.label);

          return (
            <button
              key={action.id}
              ref={index === 0 ? firstActionRef : undefined}
              type="button"
              role="menuitem"
              className="action-menu__item"
              style={
                {
                  '--action-x': `${x}px`,
                  '--action-y': `${y}px`,
                } as CSSProperties
              }
              aria-label={label}
              onMouseEnter={() => setHovered(action.id)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(action.id)}
              onBlur={() => setHovered(null)}
              onClick={() => requestObjectAction(object.id, action.id)}
            >
              <Icon size={26} aria-hidden="true" />
              {hovered === action.id ? (
                <span className="action-menu__tooltip" aria-hidden="true">
                  {label}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
