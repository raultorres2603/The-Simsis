import { useEffect } from 'react';
import { restoreHeldItem } from '../game/world/heldItem';
import { ActionMenu } from './hud/ActionMenu';
import { BottomDock } from './hud/BottomDock';
import { ChatDock } from './hud/ChatDock';
import { LeftNav } from './hud/LeftNav';
import { Toast } from './hud/Toast';
import { TopBar } from './hud/TopBar';
import { ZoomControls } from './hud/ZoomControls';
import { PanelHost } from './panels/PanelHost';

export function Hud() {
  // A café item bought before a reload is back in the hand while its receipt is still valid.
  useEffect(() => restoreHeldItem(), []);

  return (
    <div className="hud-layer" data-ui-layer="true">
      <TopBar />
      <LeftNav />
      <ChatDock />
      <BottomDock />
      <ZoomControls />
      <ActionMenu />
      <Toast />
      <PanelHost />
    </div>
  );
}
