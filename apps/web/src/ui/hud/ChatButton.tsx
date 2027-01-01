import { MessageCircle } from 'lucide-react';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { IconButton } from '../components/IconButton';
import { CHAT_BUTTON_ID, openChatToWrite } from './hudKeys';

export function ChatButton() {
  const { t } = useTranslation();
  const isOpen = useGameStore((state) => state.chatOpen);
  const unread = useGameStore((state) => state.unreadChat);
  const toggleChat = useGameStore((state) => state.toggleChat);

  const press = () => {
    // On a touch screen the focus would bring the keyboard over the messages.
    if (!isOpen && window.matchMedia('(pointer: fine)').matches) openChatToWrite();
    else toggleChat();
  };
  return (
    <IconButton
      id={CHAT_BUTTON_ID}
      label={unread > 0 ? t('chat.buttonUnread', { count: unread }) : t('chat.button')}
      className="hud-control"
      expanded={isOpen}
      onClick={press}
    >
      <MessageCircle size={20} aria-hidden="true" />
      {unread > 0 ? (
        <span className="hud-count" aria-hidden="true">
          {unread}
        </span>
      ) : null}
    </IconButton>
  );
}
