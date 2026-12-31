import { EMPTY_EQUIPMENT, type Equipment } from '@the-simsis/game-config';
import type { AvatarAppearance } from '@the-simsis/game-types';
import { useGameStore } from '../../../../state/useGameStore';
import { useRoomStore } from '../../../../state/useRoomStore';
import { resolveCosmeticColors } from '../../../cosmetics/cosmeticVisuals';
import { resolveCharacterTint } from '../../characterTint';
import type { ClothesColors } from './clothes';

/** What somebody wears, by its colours. */
function colorsOf(appearance: AvatarAppearance, equipment: Equipment): ClothesColors {
  const own = resolveCharacterTint(appearance);
  const worn = resolveCosmeticColors(appearance, equipment);
  return {
    top: worn.top ?? own.top,
    bottom: worn.bottom ?? own.bottom,
    shoes: worn.shoes ?? own.shoes,
  };
}

/** Of a player of the room, or of this window. */
export function clothesOf(playerId: string, isSelf: boolean): ClothesColors {
  if (isSelf) {
    const { appearance, equipment } = useGameStore.getState();
    return colorsOf(appearance, equipment);
  }
  const player = useRoomStore.getState().players.find((entry) => entry.id === playerId);
  const { appearance } = player ?? useGameStore.getState();
  return colorsOf(appearance, player?.equipment ?? EMPTY_EQUIPMENT);
}
