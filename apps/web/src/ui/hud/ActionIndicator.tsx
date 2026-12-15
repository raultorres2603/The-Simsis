import { ACTIONS, type ActionId } from '@the-simsis/game-config';
import { Armchair } from 'lucide-react';
import { ACTION_ICON_COMPONENTS } from './actionIcons';

/**
 * Small in-world cue for a persistent action. It lives inside the existing
 * name-tag `Html` so it stays anchored above the head without a second
 * screen-space layer, and it is decorative because the action menu and the
 * animation already communicate the state.
 */
export function ActionIndicator({ actionId }: { actionId: ActionId }) {
  const action = ACTIONS[actionId];
  const Icon = ACTION_ICON_COMPONENTS[action.icon] ?? Armchair;

  return (
    <span className="action-indicator" aria-hidden="true">
      <Icon size={12} />
    </span>
  );
}
