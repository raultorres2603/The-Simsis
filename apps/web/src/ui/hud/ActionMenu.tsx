import { ACTIONS, getAnchoredExecution } from '@the-simsis/game-config';
import { findInteractable } from '../../game/world/activeWorld';
import type { ActionId } from '@the-simsis/game-types';
import { X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import {
  isObjectFull,
  occupiedMessageKey,
  requestObjectAction,
} from '../../game/interactions/actionExecutor';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { useWorldStore } from '../../state/useWorldStore';
import { ACTION_ICON_COMPONENTS } from './actionIcons';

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
  // Subscribed so the menu re-renders when another player takes or frees a seat.
  useRoomStore((state) => state.latestActions);
  const heldKind = useWorldStore((state) =>
    state.heldItem?.status === 'held' ? state.heldItem.kind : null,
  );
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

  // State-aware (TASK-055): a full bed or bench says so before the player walks over. The room
  // still decides; this is only what the latest broadcasts show.
  const full = menu ? isObjectFull(menu.objectId) : false;

  if (!menu) return null;
  const object = findInteractable(menu.objectId);
  if (!object) return null;

  const actions = object.actions
    .filter((id) => id !== 'dine' || heldKind !== null)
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
          const Icon = ACTION_ICON_COMPONENTS[action.icon];
          const anchored = getAnchoredExecution(action.id) !== null;
          const blocked = anchored && full;
          const name = t(
            action.id === 'dine' && heldKind === 'drink' ? 'actions.dineDrink' : action.label,
          );
          const label = blocked ? `${name} · ${t(occupiedMessageKey(action.id))}` : name;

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
              aria-disabled={blocked ? 'true' : undefined}
              onMouseEnter={() => setHovered(action.id)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(action.id)}
              onBlur={() => setHovered(null)}
              onClick={() => {
                if (blocked) {
                  useGameStore.getState().showToast(t(occupiedMessageKey(action.id)));
                  return;
                }
                requestObjectAction(object.id, action.id);
              }}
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
