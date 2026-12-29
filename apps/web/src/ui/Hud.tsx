import { useEffect } from 'react';
import { restoreHeldItem } from '../game/world/heldItem';
import { refreshHome } from '../home/homeApi';
import { refreshJob } from '../jobs/jobsApi';
import { useWorldStore } from '../state/useWorldStore';
import { AssemblyStatus } from './home/AssemblyStatus';
import { BathroomStatus } from './home/BathroomStatus';
import { DeliveryStatus } from './home/DeliveryStatus';
import { HomeEditorHud } from './home/HomeEditorHud';
import { KitchenStatus } from './home/KitchenStatus';
import { ActionMenu } from './hud/ActionMenu';
import { BottomDock } from './hud/BottomDock';
import { ChatDock } from './hud/ChatDock';
import { LeftNav } from './hud/LeftNav';
import { Toast } from './hud/Toast';
import { TopBar } from './hud/TopBar';
import { ZoomControls } from './hud/ZoomControls';
import { PanelHost } from './panels/PanelHost';
import { PayslipDialog } from './PayslipDialog';

export function Hud() {
  const editing = useWorldStore((state) => state.homeEditor !== null);
  // A café item bought before a reload is back in the hand while its receipt is still valid.
  useEffect(() => restoreHeldItem(), []);
  // The navigation shows a badge while the character has no job.
  useEffect(() => void refreshJob(), []);
  // The address decides which street and which door are the player's (TASK-073).
  useEffect(() => void refreshHome(), []);

  if (editing) {
    return (
      <div className="hud-layer" data-ui-layer="true">
        <HomeEditorHud />
        <Toast />
        <PayslipDialog />
      </div>
    );
  }

  return (
    <div className="hud-layer" data-ui-layer="true">
      <TopBar />
      <LeftNav />
      <div className="home-status">
        <DeliveryStatus />
        <AssemblyStatus />
        <KitchenStatus />
        <BathroomStatus />
      </div>
      <ChatDock />
      <BottomDock />
      <ZoomControls />
      <ActionMenu />
      <Toast />
      <PanelHost />
      <PayslipDialog />
    </div>
  );
}
