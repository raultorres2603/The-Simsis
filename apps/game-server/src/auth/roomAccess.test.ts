import { houseRoomId } from '@the-simsis/game-config';
import { describe, expect, it } from 'vitest';
import { mayEnterRoom } from './roomAccess';

const ANA = '00000000-0000-4000-8000-000000000a73';
const BEA = '00000000-0000-4000-8000-000000000b73';

describe('mayEnterRoom', () => {
  it('opens a home only to the account that lives there', () => {
    expect(mayEnterRoom(houseRoomId(ANA), ANA)).toBe(true);
    expect(mayEnterRoom(houseRoomId(ANA), BEA)).toBe(false);
    expect(mayEnterRoom(houseRoomId(ANA), undefined)).toBe(false);
    // Another spelling would be another room: only the exact id passes.
    expect(mayEnterRoom(houseRoomId(ANA.toUpperCase()), ANA)).toBe(false);
  });

  it('leaves the public rooms open', () => {
    for (const room of ['plaza:001', 'mall:001', 'street:012']) {
      expect(mayEnterRoom(room, BEA)).toBe(true);
    }
  });
});
