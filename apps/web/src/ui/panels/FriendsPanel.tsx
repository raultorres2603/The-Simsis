import { MapPin } from 'lucide-react';
import { useState } from 'react';
import type { MessageKey } from '@the-simsis/game-config';
import type { AvatarAppearance } from '@the-simsis/game-types';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { AvatarPortrait } from '../components/AvatarPortrait';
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

export function FriendsPanel() {
  const { t } = useTranslation();
  const players = useRoomStore((state) => state.players);
  const selfId = useRoomStore((state) => state.selfId);
  const showToast = useGameStore((state) => state.showToast);
  const [invited, setInvited] = useState<Set<string>>(() => new Set());

  const rows: FriendRow[] = [
    ...FRIEND_FIXTURES.map((friend) => ({
      key: `fixture:${friend.id}`,
      name: friend.name,
      appearance: friend.appearance,
      location: friend.location,
      online: friend.status === 'online',
    })),
    ...players
      .filter((player) => player.id !== selfId)
      .map((player) => ({
        key: `room:${player.id}`,
        name: player.name,
        appearance: player.appearance,
        location: 'plaza' as const,
        online: true,
      })),
  ];

  const onlineCount = rows.filter((row) => row.online).length;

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

  return (
    <div className="friends-panel">
      <div className="friends-summary">
        <span className="friends-summary__count">
          {t('friends.status.online', { count: onlineCount })}
        </span>
      </div>

      <ul className="friend-list">
        {rows.map((row) => {
          const isInvited = invited.has(row.key);

          return (
            <li key={row.key} className="friend-row">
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
                onClick={() => toggleInvite(row)}
              >
                {t(isInvited ? 'friends.invited' : 'friends.invite')}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
