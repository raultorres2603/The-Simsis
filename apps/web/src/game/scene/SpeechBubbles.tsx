import { Html } from '@react-three/drei';
import { useEffect, useState } from 'react';
import {
  SPEECH_BUBBLE_FADE_MS,
  SPEECH_BUBBLE_LIFETIME_MS,
  SPEECH_BUBBLE_VISIBLE_MS,
  type SpeechBubbleData,
} from '../../state/speechBubbles';
import { useGameStore } from '../../state/useGameStore';

interface SpeechBubbleItemProps {
  bubble: SpeechBubbleData;
  stackIndex: number;
}

function SpeechBubbleItem({ bubble, stackIndex }: SpeechBubbleItemProps) {
  const removeSpeechBubble = useGameStore((state) => state.removeSpeechBubble);
  const [opacity, setOpacity] = useState(0);

  useEffect(() => {
    const age = Math.max(0, Date.now() - bubble.createdAt);
    const visibleFor = bubble.fadingOut ? 0 : Math.max(0, SPEECH_BUBBLE_VISIBLE_MS - age);
    const fadeIn = bubble.fadingOut ? null : window.setTimeout(() => setOpacity(1), 30);
    const fadeOut = window.setTimeout(() => setOpacity(0), visibleFor);
    const remove = window.setTimeout(
      () => removeSpeechBubble(bubble.id),
      visibleFor + SPEECH_BUBBLE_FADE_MS,
    );
    return () => {
      if (fadeIn !== null) window.clearTimeout(fadeIn);
      window.clearTimeout(fadeOut);
      window.clearTimeout(remove);
    };
  }, [bubble.createdAt, bubble.fadingOut, bubble.id, removeSpeechBubble]);

  return (
    <Html
      position={[0, 2.55 + stackIndex * 0.9, 0]}
      center
      zIndexRange={[55, 0]}
      style={{ pointerEvents: 'none' }}
    >
      <div className="speech-bubble-anchor">
        <div
          className="speech-bubble"
          style={{ opacity, transition: `opacity ${SPEECH_BUBBLE_FADE_MS}ms ease-in-out` }}
          aria-hidden="true"
        >
          <div className="speech-bubble__content">{bubble.message}</div>
          <div className="speech-bubble__tail" />
        </div>
      </div>
    </Html>
  );
}

/**
 * Floating chat bubbles for one character. Newest is closest to the head; at
 * most two are kept per player by the store. The component is only rendered
 * while the character passes its LOD visibility check.
 */
export function PlayerSpeechBubbles({ playerId }: { playerId: string }) {
  const bubbles = useGameStore((state) => state.speechBubbles);
  const removeSpeechBubble = useGameStore((state) => state.removeSpeechBubble);

  useEffect(() => {
    const now = Date.now();
    for (const bubble of bubbles) {
      if (bubble.playerId === playerId && now - bubble.createdAt > SPEECH_BUBBLE_LIFETIME_MS) {
        removeSpeechBubble(bubble.id);
      }
    }
  }, [bubbles, playerId, removeSpeechBubble]);

  const visible = bubbles
    .filter((bubble) => bubble.playerId === playerId)
    .sort((left, right) => right.createdAt - left.createdAt);

  return (
    <>
      {visible.map((bubble, index) => (
        <SpeechBubbleItem key={bubble.id} bubble={bubble} stackIndex={index} />
      ))}
    </>
  );
}
