export const SPEECH_BUBBLE_VISIBLE_MS = 5000;
export const SPEECH_BUBBLE_FADE_MS = 200;
export const SPEECH_BUBBLE_LIFETIME_MS = SPEECH_BUBBLE_VISIBLE_MS + SPEECH_BUBBLE_FADE_MS;
export const MAX_SPEECH_BUBBLES_PER_PLAYER = 2;

export interface SpeechBubblePosition {
  x: number;
  y: number;
  z: number;
}

export interface SpeechBubbleData {
  id: string;
  playerId: string;
  message: string;
  position: SpeechBubblePosition;
  createdAt: number;
  /** True for the oldest bubble while it fades after a newer message arrives. */
  fadingOut?: boolean;
}

/**
 * Drops bubbles past their lifetime, keeps the newest two fully visible, and
 * marks the displaced bubble as fading so it can animate out instead of
 * disappearing in one frame. A player never has more than one fading bubble.
 */
export function appendSpeechBubble(
  bubbles: readonly SpeechBubbleData[],
  bubble: Omit<SpeechBubbleData, 'id'> & { id: string },
  lifetimeMs = SPEECH_BUBBLE_LIFETIME_MS,
): SpeechBubbleData[] {
  const cutoff = bubble.createdAt - lifetimeMs;
  const otherPlayers = bubbles.filter(
    (entry) => entry.createdAt > cutoff && entry.playerId !== bubble.playerId,
  );
  const samePlayer = bubbles
    .filter((entry) => entry.createdAt > cutoff && entry.playerId === bubble.playerId)
    .sort((left, right) => left.createdAt - right.createdAt);

  const existingFading = samePlayer.filter((entry) => entry.fadingOut);
  const nonFading = samePlayer.filter((entry) => !entry.fadingOut);
  const combined = [...nonFading, bubble].sort((left, right) => left.createdAt - right.createdAt);
  const active = combined.slice(-MAX_SPEECH_BUBBLES_PER_PLAYER);
  const newlyFading = combined.slice(0, -MAX_SPEECH_BUBBLES_PER_PLAYER);

  const fading = [...existingFading, ...newlyFading]
    .sort((left, right) => left.createdAt - right.createdAt)
    .slice(-1)
    .map((entry) => ({ ...entry, fadingOut: true }));

  const fadingIds = new Set(fading.map((entry) => entry.id));
  return [...otherPlayers, ...active.filter((entry) => !fadingIds.has(entry.id)), ...fading];
}

export function pruneSpeechBubbles(
  bubbles: readonly SpeechBubbleData[],
  now: number,
  lifetimeMs = SPEECH_BUBBLE_LIFETIME_MS,
): SpeechBubbleData[] {
  const cutoff = now - lifetimeMs;
  return bubbles.filter((entry) => entry.createdAt > cutoff);
}
