import { DEFAULT_APPEARANCE, EMPTY_EQUIPMENT, translate } from '@the-simsis/game-config';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { resolveWornLooks } from '../../game/makehuman/wornLooks';
import type { useGameStore } from '../../state/useGameStore';
import type { CharacterStudioProps } from '../illustrations/CharacterStudio';
import { AvatarPanel } from './AvatarPanel';

type GameState = ReturnType<typeof useGameStore.getState>;

const VIKING = 'hairStyle.barber.viking-hairstyle';
const TINT = 'hairColor.barber.teal';
const BOOTS = 'shoes.stridelab.viking-boots';
const fixture = vi.hoisted(() => ({ state: {} as Partial<GameState> }));

vi.mock('../../state/useGameStore', () => ({
  useGameStore: (select: (state: GameState) => unknown) => select(fixture.state as GameState),
  useTranslation: () => ({ t: translate.bind(null, 'es') }),
}));
vi.mock('../components/PanelShell', () => ({ usePanelClose: () => () => {} }));
vi.mock('../illustrations/CharacterStudio', () => ({
  CharacterStudio: ({ appearance, equipment = EMPTY_EQUIPMENT }: CharacterStudioProps) => {
    const hair = resolveWornLooks(appearance, equipment).find(({ slot }) => slot === 'hairStyle');
    return <div data-preview-hair={hair?.asset} data-preview-tint={hair?.color} />;
  },
}));

function renderPanel(equipment: Partial<GameState['equipment']> = {}) {
  fixture.state = {
    appearance: { ...DEFAULT_APPEARANCE, characterModel: 'remy', hairStyle: 0, hairColor: 0 },
    locale: 'es',
    playerName: 'Player',
    ownedItems: [VIKING, TINT, BOOTS],
    equipment: { ...EMPTY_EQUIPMENT, ...equipment },
  };
  return renderToStaticMarkup(<AvatarPanel />);
}

const pressedStyle = /aria-pressed="true"[^>]*>Corto<\/button>/;
const pressedColor = /aria-label="Negro azabache"[^>]*aria-pressed="true"/;

describe('unified avatar panel', () => {
  it('previews the equipped Viking asset and shows it as worn without switching tabs', () => {
    const html = renderPanel({ hairStyle: VIKING });
    expect(html).not.toContain('role="tablist"');
    expect(html).toContain('data-preview-hair="hair-2616"');
    expect(html).toContain('Peinado vikingo<span class="wardrobe__badge">Puesto</span>');
    expect(html).toMatch(/Tu ropa y accesorios.*Equipar Botas vikingas/);
    expect(html).not.toMatch(/Tu ropa y accesorios.*Peinado vikingo/);
    expect(html).toMatch(/aria-pressed="false" disabled="">Corto<\/button>/);
    expect(html).not.toMatch(pressedStyle);
    expect(html).toMatch(pressedColor);
  });

  it('keeps the tint override independent when there is no equipped hairstyle', () => {
    const html = renderPanel({ hairColor: TINT });
    expect(html).toContain('Tinte turquesa<span class="wardrobe__badge">Puesto</span>');
    expect(html).toContain('data-preview-hair="hair-sys-short01" data-preview-tint="#0f9d9a"');
    expect(html).toMatch(/aria-label="Negro azabache"[^>]*disabled=""/);
    expect(html).toMatch(pressedStyle);
    expect(html).not.toMatch(pressedColor);
  });

  it('shows both base choices and no worn badge when neither barber slot is equipped', () => {
    const html = renderPanel();
    expect(html).not.toContain('data-worn="true"');
    expect(html).toMatch(pressedStyle);
    expect(html).toMatch(pressedColor);
  });
});
