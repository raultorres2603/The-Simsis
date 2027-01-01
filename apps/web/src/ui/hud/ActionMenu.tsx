import { X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { useWorldStore } from '../../state/useWorldStore';
import { ACTION_ICON_COMPONENTS, HOME_ICON_COMPONENTS } from './actionIcons';
import { chooseOption, menuOptions } from './menuOptions';

const ICONS = { ...ACTION_ICON_COMPONENTS, ...HOME_ICON_COMPONENTS };

const MENU_RADIUS = 78;
const VIEWPORT_MARGIN = 112;
/** The same, over and under: there the HUD has its own row of icons. */
const VIEWPORT_MARGIN_Y = 200;
/** Half of the widest name of an action, and some air. */
const TOOLTIP_REACH = 118;
const DOUBLE_CLICK_GUARD_MS = 250;

function clampToViewport(value: number, size: number, margin: number): number {
  const min = Math.min(margin, size / 2);
  const max = Math.max(size - margin, size / 2);
  return Math.min(Math.max(value, min), max);
}

/**
 * Radial menu of what can be done with something: a seat, some food or a dirty plate. The click position is
 * stored in screen space by the canvas hit test, then clamped so the whole ring stays on screen.
 */
export function ActionMenu() {
  const { t } = useTranslation();
  const menu = useGameStore((state) => state.actionMenu);
  const closeActionMenu = useGameStore((state) => state.closeActionMenu);
  // Subscribed so the menu re-renders when another player takes or frees a seat.
  useRoomStore((state) => state.latestActions);
  // The same with what is in the hands, and with the food and the plates at home.
  useWorldStore((state) => state.heldItem);
  useWorldStore((state) => state.kitchen);
  useWorldStore((state) => state.bathrooms);
  const [hovered, setHovered] = useState<string | null>(null);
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

  const options = menu ? menuOptions(menu.target) : [];
  if (!menu || options.length === 0) return null;

  const screenX = clampToViewport(menu.screenX, window.innerWidth, VIEWPORT_MARGIN);
  const screenY = clampToViewport(menu.screenY, window.innerHeight, VIEWPORT_MARGIN_Y);
  const angleStep = (Math.PI * 2) / options.length;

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

        {options.map((option, index) => {
          const angle = index * angleStep - Math.PI / 2;
          const x = Math.cos(angle) * MENU_RADIUS;
          const y = Math.sin(angle) * MENU_RADIUS;
          // How far the name has to move aside to stay on the screen.
          const itemX = screenX + x;
          const aside = clampToViewport(itemX, window.innerWidth, TOOLTIP_REACH) - itemX;
          const Icon = ICONS[option.icon];
          const name = t(option.label);
          const label = option.blocked ? `${name} · ${t(option.blocked)}` : name;

          return (
            <button
              key={option.id}
              ref={index === 0 ? firstActionRef : undefined}
              type="button"
              role="menuitem"
              className="action-menu__item"
              style={
                {
                  '--action-x': `${x}px`,
                  '--action-y': `${y}px`,
                  '--tooltip-aside': `${aside}px`,
                } as CSSProperties
              }
              aria-label={label}
              aria-disabled={option.blocked ? 'true' : undefined}
              onMouseEnter={() => setHovered(option.id)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(option.id)}
              onBlur={() => setHovered(null)}
              onClick={() => chooseOption(option, t)}
            >
              <Icon size={26} aria-hidden="true" />
              {hovered === option.id ? (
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
