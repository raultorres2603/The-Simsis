import { ROOM_LIMITS } from '@the-simsis/game-config';
import { Send, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { LOCAL_SPEECH_BUBBLE_ID, receiveChatMessage } from '../../game/interactions/chatReactions';
import { roomClient } from '../../net/roomClient';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { IconButton } from '../components/IconButton';
import { connectionLabelKey, isLocalDemoStatus } from '../data';

export function ChatDock() {
  const { t } = useTranslation();
  const chatMessages = useGameStore((state) => state.chatMessages);
  const chatOpen = useGameStore((state) => state.chatOpen);
  const playerName = useGameStore((state) => state.playerName);
  const appendChat = useGameStore((state) => state.appendChat);
  const showToast = useGameStore((state) => state.showToast);
  const toggleChat = useGameStore((state) => state.toggleChat);

  const status = useRoomStore((state) => state.status);
  const lastError = useRoomStore((state) => state.lastError);

  const [input, setInput] = useState('');
  const logRef = useRef<HTMLDivElement>(null);
  const reactId = useId();
  const titleId = `${reactId}-title`;
  const inputId = `${reactId}-input`;

  const localMode = isLocalDemoStatus(status);
  const hasMessages = chatMessages.length > 0;
  const lastMessageId = chatMessages.at(-1)?.id ?? '';
  const demoEntries = [
    { id: 'demo-basket', author: 'Laura', text: t('chat.seed.basket') },
    { id: 'demo-dale', author: 'Carlos', text: t('chat.seed.dale') },
    { id: 'demo-house', author: 'Marta', text: t('chat.seed.house') },
  ];

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [lastMessageId, chatOpen]);

  if (!chatOpen) return null;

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
    <section className="hud-chat" id="hud-chat" aria-labelledby={titleId}>
      <header className="chat-header">
        <div className="chat-header__text">
          <h2 id={titleId} className="chat-title">
            {t('chat.title')}
          </h2>
          <p className="chat-subtitle">{t('chat.subtitle')}</p>
        </div>
        <span className="status-chip status-chip--compact" data-status={status}>
          <span className="status-chip__dot" aria-hidden="true" />
          <span className="status-chip__text">{t(connectionLabelKey(status, lastError))}</span>
        </span>
        <IconButton label={t('panel.close')} className="chat-close" onClick={toggleChat}>
          <X size={16} aria-hidden="true" />
        </IconButton>
      </header>

      {localMode ? (
        <p className="chat-banner">{t('chat.notice.local')}</p>
      ) : status === 'error' && lastError === 'room-full' ? (
        <p className="chat-banner chat-banner--warning">{t('chat.notice.full')}</p>
      ) : null}

      <div
        ref={logRef}
        className="chat-log"
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        aria-label={t('chat.title')}
      >
        {!hasMessages && localMode
          ? demoEntries.map((entry) => (
              <article key={entry.id} className="chat-message chat-message--demo">
                <span className="chat-message__author">{entry.author}</span>
                <p className="chat-message__text">{entry.text}</p>
              </article>
            ))
          : null}

        {!hasMessages && !localMode ? <p className="chat-empty">{t('chat.empty')}</p> : null}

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
        <label className="sr-only" htmlFor={inputId}>
          {t('chat.placeholder')}
        </label>
        <input
          id={inputId}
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
