import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useGameStore } from '../../state/useGameStore';
import { connectionProblem } from './ConnectionNotice';
import { CONTROLS_HINT_VISITS } from './controlsHint';
import { keyboardInset } from './useKeyboardInset';

const say = (text: string, self = false) =>
  useGameStore.getState().appendChat({ author: 'Ana', text, self, system: false });

beforeEach(() => {
  useGameStore.setState({ chatOpen: false, needsOpen: false, unreadChat: 0, chatMessages: [] });
});

describe('the messages to read (TASK-106)', () => {
  it('counts what others write while the chat is closed, and nothing else', () => {
    say('one');
    say('mine', true);
    useGameStore.getState().appendSystemChat('Ana joined');
    say('two');
    expect(useGameStore.getState().unreadChat).toBe(2);
  });

  it('forgets them when the chat opens, and counts none while it is open', () => {
    say('one');
    useGameStore.getState().toggleChat();
    say('two');
    expect(useGameStore.getState().unreadChat).toBe(0);
  });

  it('leaves nothing of the chat to the next account', () => {
    say('one');
    useGameStore.getState().setChatDraft('half');
    useGameStore.getState().resetWallet();
    const { chatMessages, unreadChat, chatDraft } = useGameStore.getState();
    expect({ chatMessages, unreadChat, chatDraft }).toEqual({
      chatMessages: [],
      unreadChat: 0,
      chatDraft: '',
    });
  });

  it('gives one place to the chat and the needs', () => {
    useGameStore.getState().toggleChat();
    useGameStore.getState().toggleNeeds();
    expect(useGameStore.getState()).toMatchObject({ chatOpen: false, needsOpen: true });
    useGameStore.getState().toggleChat();
    expect(useGameStore.getState()).toMatchObject({ chatOpen: true, needsOpen: false });
  });
});

describe('the balance', () => {
  it('tells a balance that is read from money that is earned or spent', () => {
    const { loadWallet, setWallet } = useGameStore.getState();
    loadWallet({ coins: 20, gems: 1 });
    expect(useGameStore.getState()).toMatchObject({ coins: 20, gems: 1, coinChange: 0 });
    setWallet({ coins: 15, gems: 1 });
    setWallet({ coins: 15, gems: 2 });
    expect(useGameStore.getState().coinChange).toBe(-5);
    loadWallet({ coins: 90, gems: 1 });
    expect(useGameStore.getState().coinChange).toBe(0);
  });
});

describe('the notice of the connection', () => {
  it('says nothing while all is well', () => {
    expect(connectionProblem('online', null)).toBeNull();
  });

  it('tells a full square from a failure', () => {
    expect(connectionProblem('error', 'room-full')).toBe('chat.notice.full');
    expect(connectionProblem('error', null)).toBe('connection.error');
    expect(connectionProblem('reconnecting', null)).toBe('connection.reconnecting');
  });
});

describe('the keyboard of the phone', () => {
  it('measures what it covers and ignores bars and an enlarged page', () => {
    expect(keyboardInset({ height: 500, offsetTop: 0, scale: 1 }, 844)).toBe(344);
    expect(keyboardInset({ height: 780, offsetTop: 0, scale: 1 }, 844)).toBe(0);
    expect(keyboardInset({ height: 400, offsetTop: 0, scale: 2 }, 844)).toBe(0);
  });
});

describe('the help with the controls', () => {
  it('goes once used, and stays away after the first visits', async () => {
    const kept = new Map<string, string>();
    const storage = {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
    };
    for (let visit = 0; visit < CONTROLS_HINT_VISITS; visit += 1) {
      vi.resetModules(); // each visit loads the page again
      const hint = await import('./controlsHint');
      expect(hint.shouldShowControlsHint(storage)).toBe(true);
      hint.noteControlsUsed(storage);
      hint.noteControlsUsed(storage);
      expect(hint.shouldShowControlsHint(storage)).toBe(false);
    }
    vi.resetModules();
    const later = await import('./controlsHint');
    expect(later.shouldShowControlsHint(storage)).toBe(false);
  });

  it('works with a storage that is blocked', async () => {
    vi.resetModules();
    const hint = await import('./controlsHint');
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(hint.shouldShowControlsHint(blocked)).toBe(true);
    expect(() => hint.noteControlsUsed(blocked)).not.toThrow();
  });
});
