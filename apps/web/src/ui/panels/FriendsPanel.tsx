import { MapPin } from 'lucide-react';
import { useState } from 'react';
import type { MessageKey } from '@the-simsis/game-config';
import type { AvatarAppearance } from '@the-simsis/game-types';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { AvatarPortrait } from '../components/AvatarPortrait';
import { DemoNotice } from '../components/DemoNotice';
import { FRIEND_FIXTURES, type FriendLocation } from '../data';

const LOCATION_KEYS: Record<FriendLocation, MessageKey> = {
  plaza: 'friends.location.plaza',
  cafe: 'friends.location.cafe',
  home: 'friends.location.home',
};

interface FriendRow {
  key: string;
  name: string;
  appearance: AvatarAppearance;
  location: FriendLocation;
  online: boolean;
}

/** Nobody: they show what the panel will be. They never mix with who is really in the room. */
const EXAMPLES: readonly FriendRow[] = FRIEND_FIXTURES.map((friend) => ({
  key: `fixture:${friend.id}`,
  name: friend.name,
  appearance: friend.appearance,
  location: friend.location,
  online: friend.status === 'online',
}));

function Friend({
  row,
  isInvited,
  onToggle,
}: {
  row: FriendRow;
  isInvited: boolean;
  onToggle: () => void;
}) {
  const { t } = useTranslation();
  return (
    <li className="friend-row">
      <AvatarPortrait appearance={row.appearance} className="friend-row__portrait" />

      <div className="friend-row__identity">
        <span className="friend-row__name">{row.name}</span>
        <span className="friend-row__location">
          <MapPin size={14} aria-hidden="true" />
          {t(LOCATION_KEYS[row.location])}
        </span>
      </div>

      <span
        className={
          row.online
            ? 'friend-row__status friend-row__status--online'
            : 'friend-row__status friend-row__status--away'
        }
      >
        <span className="friend-row__dot" aria-hidden="true" />
        {t(row.online ? 'commons.online' : 'commons.away')}
      </span>

      <button
        type="button"
        className={
          isInvited
            ? 'button button--ghost friend-row__invite is-invited'
            : 'button button--ghost friend-row__invite'
        }
        aria-pressed={isInvited}
        onClick={onToggle}
      >
        {t(isInvited ? 'friends.invited' : 'friends.invite')}
      </button>
    </li>
  );
}

export function FriendsPanel() {
  const { t } = useTranslation();
  const players = useRoomStore((state) => state.players);
  const selfId = useRoomStore((state) => state.selfId);
  const showToast = useGameStore((state) => state.showToast);
  const [invited, setInvited] = useState<Set<string>>(() => new Set());

  const neighbours: FriendRow[] = players
    .filter((player) => player.id !== selfId)
    .map((player) => ({
      key: `room:${player.id}`,
      name: player.name,
      appearance: player.appearance,
      location: 'plaza',
      online: true,
    }));

  const toggleInvite = (row: FriendRow) => {
    const next = new Set(invited);
    if (next.has(row.key)) {
      next.delete(row.key);
    } else {
      next.add(row.key);
      showToast(t('toast.invite', { name: row.name }));
    }
    setInvited(next);
  };

  const list = (rows: readonly FriendRow[]) => (
    <ul className="friend-list">
      {rows.map((row) => (
        <Friend
          key={row.key}
          row={row}
          isInvited={invited.has(row.key)}
          onToggle={() => toggleInvite(row)}
        />
      ))}
    </ul>
  );

  return (
    <div className="friends-panel">
      <div className="friends-summary">
        <span className="friends-summary__count">
          {t('friends.status.online', { count: neighbours.length })}
        </span>
      </div>
      {list(neighbours)}
      <DemoNotice textKey="friends.demo" />
      {list(EXAMPLES)}
    </div>
  );
}
