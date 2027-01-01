import { ROOM_LIMITS } from '@the-simsis/game-config';
import { Send, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { LOCAL_SPEECH_BUBBLE_ID, receiveChatMessage } from '../../game/interactions/chatReactions';
import { roomClient } from '../../net/roomClient';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { IconButton } from '../components/IconButton';
import { isLocalDemoStatus } from '../data';
import { CHAT_INPUT_ID, closeHudCard } from './hudKeys';

export function ChatDock() {
  const { t } = useTranslation();
  const chatMessages = useGameStore((state) => state.chatMessages);
  const playerName = useGameStore((state) => state.playerName);
  const appendChat = useGameStore((state) => state.appendChat);
  const showToast = useGameStore((state) => state.showToast);

  const status = useRoomStore((state) => state.status);

  const [input, setInput] = useState('');
  const logRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  const localMode = isLocalDemoStatus(status);
  const hasMessages = chatMessages.length > 0;
  const lastMessageId = chatMessages.at(-1)?.id ?? '';

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [lastMessageId]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = input.trim();
    setInput('');

    if (!text) return;

    const sent = roomClient.sendChat(text);
    if (sent) return;

    if (localMode) {
      appendChat({ author: playerName, text, self: true, system: false });
      receiveChatMessage(LOCAL_SPEECH_BUBBLE_ID, text);
    } else {
      showToast(t('chat.sendFailed'));
    }
  };

  return (
    <section className="hud-chat hud-card" aria-labelledby={titleId}>
      <header className="hud-card__header">
        <h2 id={titleId} className="hud-card__title">
          {t('chat.title')}
        </h2>
        <IconButton label={t('panel.close')} className="hud-card__close" onClick={closeHudCard}>
          <X size={16} aria-hidden="true" />
        </IconButton>
      </header>

      <div
        ref={logRef}
        className="chat-log"
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        aria-label={t('chat.title')}
      >
        {hasMessages ? null : <p className="chat-empty">{t('chat.empty')}</p>}

        {chatMessages.map((entry) =>
          entry.system ? (
            <p key={entry.id} className="chat-message chat-message--system">
              {entry.text}
            </p>
          ) : (
            <article
              key={entry.id}
              className={entry.self ? 'chat-message chat-message--self' : 'chat-message'}
            >
              <span className="chat-message__author">
                {entry.self ? t('chat.you') : entry.author}
              </span>
              <p className="chat-message__text">{entry.text}</p>
            </article>
          ),
        )}
      </div>

      <form className="chat-composer" onSubmit={handleSubmit}>
        <label className="sr-only" htmlFor={CHAT_INPUT_ID}>
          {t('chat.placeholder')}
        </label>
        <input
          id={CHAT_INPUT_ID}
          className="chat-input"
          type="text"
          value={input}
          maxLength={ROOM_LIMITS.maxChatLength}
          placeholder={t('chat.placeholder')}
          autoComplete="off"
          onChange={(event) => setInput(event.target.value)}
        />
        <button type="submit" className="chat-send">
          <Send size={16} aria-hidden="true" />
          <span>{t('chat.send')}</span>
        </button>
      </form>
    </section>
  );
}
