import { useEffect, type CSSProperties } from 'react';
import { restoreHeldItem } from '../game/world/heldItem';
import { refreshHome } from '../home/homeApi';
import { refreshJob } from '../jobs/jobsApi';
import { useGameStore } from '../state/useGameStore';
import { useWorldStore } from '../state/useWorldStore';
import { EditHomeButton } from './home/EditHomeButton';
import { HomeEditorHud } from './home/HomeEditorHud';
import { ActionMenu } from './hud/ActionMenu';
import { ActivityCapsule } from './hud/ActivityCapsule';
import { CareButtons } from './hud/CareButtons';
import { ChatButton } from './hud/ChatButton';
import { ChatDock } from './hud/ChatDock';
import { ChatPreview } from './hud/ChatPreview';
import { ConnectionNotice } from './hud/ConnectionNotice';
import { ControlsHint } from './hud/ControlsHint';
import { EmoteButton } from './hud/EmoteButton';
import { NEEDS_ID, useHudKeys } from './hud/hudKeys';
import { MenuButton } from './hud/MenuButton';
import { MoneyReadout } from './hud/MoneyReadout';
import { NeedsCard } from './hud/NeedsCard';
import { NeedsRings } from './hud/NeedsRings';
import { Toast } from './hud/Toast';
import { useKeyboardInset } from './hud/useKeyboardInset';
import { PanelHost } from './panels/PanelHost';
import { PayslipDialog } from './PayslipDialog';

/** Over the icons of the left: the chat or the needs, and the message that has just arrived. */
function LeftCard() {
  const chatOpen = useGameStore((state) => state.chatOpen);
  const needsOpen = useGameStore((state) => state.needsOpen);
  return (
    <>
      {needsOpen ? <NeedsCard /> : null}
      {chatOpen ? <ChatDock /> : <ChatPreview />}
    </>
  );
}

/**
 * The HUD while the player plays (TASK-106): five things at rest, and the rest when it matters.
 * What is at the bottom shares one grid, so nothing can be over anything else whatever it says.
 */
function PlayHud() {
  const keyboard = useKeyboardInset();
  useHudKeys();
  return (
    <div
      className="hud-layer hud-play"
      data-ui-layer="true"
      data-keyboard={keyboard > 0}
      style={{ '--keyboard-inset': `${keyboard}px` } as CSSProperties}
    >
      <MoneyReadout />
      <MenuButton />
      <div className="hud-notices">
        <ConnectionNotice />
        <Toast />
      </div>
      <div className="hud-bottom">
        <div className="hud-bottom__status" id={NEEDS_ID}>
          <NeedsRings />
          <ChatButton />
        </div>
        <div className="hud-bottom__card">
          <LeftCard />
        </div>
        <div className="hud-bottom__now">
          <ControlsHint />
          <ActivityCapsule />
          <CareButtons />
        </div>
        <div className="hud-bottom__hands">
          <EditHomeButton />
          <EmoteButton />
        </div>
      </div>
      <ActionMenu />
      <PanelHost />
      <PayslipDialog />
    </div>
  );
}

export function Hud() {
  const editing = useWorldStore((state) => state.homeEditor !== null);
  // The editor covers the chat, so what arrives meanwhile is not read.
  useEffect(() => {
    if (editing) useGameStore.getState().closeCards();
  }, [editing]);
  // A café item bought before a reload is back in the hand while its receipt is still valid.
  useEffect(() => restoreHeldItem(), []);
  // The menu says so while the character has no job.
  useEffect(() => void refreshJob(), []);
  // The address decides which street and which door are the player's (TASK-073).
  useEffect(() => void refreshHome(), []);

  if (!editing) return <PlayHud />;
  return (
    <div className="hud-layer" data-ui-layer="true">
      <HomeEditorHud />
      <PayslipDialog />
    </div>
  );
}
