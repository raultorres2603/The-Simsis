import { describe, expect, it } from 'vitest';
import { createSocketAttachment } from './attachment';

describe('createSocketAttachment', () => {
  it('keeps the per-socket player id and records a verified account id', () => {
    const attachment = createSocketAttachment('plaza:001', 'socket-1', 'user-123');
    expect(attachment).toMatchObject({
      roomId: 'plaza:001',
      playerId: 'socket-1',
      authUid: 'user-123',
      player: null,
      seat: null,
    });
  });

  it('omits authUid for a guest socket', () => {
    const attachment = createSocketAttachment('plaza:001', 'socket-2');
    expect(attachment.authUid).toBeUndefined();
    expect(attachment.playerId).toBe('socket-2');
  });
});
