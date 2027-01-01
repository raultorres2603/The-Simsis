import { useEffect, useState, type CSSProperties } from 'react';
import { useGameStore, type ChatEntry } from '../../state/useGameStore';

/** How long a new message is shown over the icon of the chat. */
const PREVIEW_MS = 6_000;

/** The last thing that somebody else wrote and the player has not read. */
function useNewMessage(): ChatEntry | null {
  const latest = useGameStore((state) =>
    state.unreadChat > 0
      ? state.chatMessages.filter((entry) => !entry.self && !entry.system).at(-1)
      : undefined,
  );
  const [goneId, setGoneId] = useState<string | null>(null);
  useEffect(() => {
    if (!latest) return undefined;
    const left = latest.sentAt + PREVIEW_MS - Date.now();
    const timer = setTimeout(() => setGoneId(latest.id), Math.max(0, left));
    return () => clearTimeout(timer);
  }, [latest]);
  return latest && latest.id !== goneId ? latest : null;
}

/**
 * While the chat is closed, each new message for a moment. The region is always there, so it is
 * also read out.
 */
export function ChatPreview() {
  const message = useNewMessage();
  return (
    <div className="chat-preview" role="status">
      {message ? (
        <p
          key={message.id}
          className="chat-preview__message hud-card"
          style={{ '--shown-for': `${PREVIEW_MS}ms` } as CSSProperties}
        >
          <strong>{message.author}</strong> <span>{message.text}</span>
        </p>
      ) : null}
    </div>
  );
}
