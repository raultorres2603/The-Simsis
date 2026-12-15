import { PLAZA_WORLD } from '@the-simsis/game-config';
import { CameraRig } from '../systems/CameraRig';
import { Cafe } from './Cafe';
import { Npcs, PlayerAvatar, RemoteAvatars } from './Characters';
import { DistantScene } from './DistantScene';
import { Fountain } from './Fountain';
import { Ground } from './Ground';
import { House } from './House';
import { Lighting } from './Lighting';
import { Nature } from './Nature';
import { NeighborhoodDecor } from './NeighborhoodDecor';
import { PlazaEdge } from './PlazaEdge';
import { Playground } from './Playground';
import { Residence } from './Residence';
import { StreetFurniture } from './StreetFurniture';
import { PortalGate } from './world/PortalGate';

export function PlazaScene() {
  return (
    <>
      <Lighting />
      <Ground />
      <DistantScene />
      <Fountain />
      <Cafe />
      <Residence />
      <House />
      <Playground />
      <Nature />
      <StreetFurniture />
      <NeighborhoodDecor />
      <PlazaEdge />
      {PLAZA_WORLD.portals.map((portal) => (
        <PortalGate key={portal.id} portal={portal} />
      ))}
      <Npcs />
      <PlayerAvatar />
      <RemoteAvatars />
      <CameraRig />
    </>
  );
}
