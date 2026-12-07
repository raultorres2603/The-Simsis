import { describe, expect, it } from 'vitest';
import {
  MAX_SPEECH_BUBBLES_PER_PLAYER,
  SPEECH_BUBBLE_LIFETIME_MS,
  appendSpeechBubble,
  pruneSpeechBubbles,
  type SpeechBubbleData,
} from './speechBubbles';

function bubble(id: string, playerId: string, createdAt: number): SpeechBubbleData {
  return {
    id,
    playerId,
    message: `message ${id}`,
    position: { x: 0, y: 0, z: 0 },
    createdAt,
  };
}

describe('speech bubble store helpers', () => {
  it('keeps two visible bubbles and fades the displaced oldest', () => {
    let bubbles: SpeechBubbleData[] = [];
    bubbles = appendSpeechBubble(bubbles, bubble('a', 'p1', 1000));
    bubbles = appendSpeechBubble(bubbles, bubble('b', 'p1', 1001));
    bubbles = appendSpeechBubble(bubbles, bubble('c', 'p1', 1002));

    const visible = bubbles.filter((entry) => !entry.fadingOut).map((entry) => entry.id);
    const fading = bubbles.filter((entry) => entry.fadingOut).map((entry) => entry.id);
    expect(visible).toEqual(['b', 'c']);
    expect(visible).toHaveLength(MAX_SPEECH_BUBBLES_PER_PLAYER);
    expect(fading).toEqual(['a']);
  });

  it('keeps at most one fading bubble when messages arrive rapidly', () => {
    let bubbles: SpeechBubbleData[] = [];
    for (const [index, id] of ['a', 'b', 'c', 'd'].entries()) {
      bubbles = appendSpeechBubble(bubbles, bubble(id, 'p1', 1000 + index));
    }
    expect(bubbles.filter((entry) => entry.fadingOut)).toHaveLength(1);
    expect(bubbles.filter((entry) => !entry.fadingOut)).toHaveLength(MAX_SPEECH_BUBBLES_PER_PLAYER);
  });

  it('keeps per-player limits independent', () => {
    let bubbles: SpeechBubbleData[] = [];
    bubbles = appendSpeechBubble(bubbles, bubble('a1', 'p1', 1000));
    bubbles = appendSpeechBubble(bubbles, bubble('a2', 'p1', 1001));
    bubbles = appendSpeechBubble(bubbles, bubble('b1', 'p2', 1002));

    expect(bubbles.filter((entry) => entry.playerId === 'p1')).toHaveLength(2);
    expect(bubbles.filter((entry) => entry.playerId === 'p2')).toHaveLength(1);
  });

  it('prunes bubbles past the fade lifetime', () => {
    const bubbles = [bubble('old', 'p1', 0), bubble('new', 'p2', SPEECH_BUBBLE_LIFETIME_MS)];
    const pruned = pruneSpeechBubbles(bubbles, SPEECH_BUBBLE_LIFETIME_MS);
    expect(pruned.map((entry) => entry.id)).toEqual(['new']);
  });

  it('drops an expired newest bubble before appending', () => {
    const bubbles = appendSpeechBubble([], bubble('expired', 'p1', 1000));
    const next = appendSpeechBubble(
      bubbles,
      bubble('fresh', 'p1', 1000 + SPEECH_BUBBLE_LIFETIME_MS + 1),
    );
    expect(next.map((entry) => entry.id)).toEqual(['fresh']);
  });
});
