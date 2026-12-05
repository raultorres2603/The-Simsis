import { CameraRig } from '../systems/CameraRig';
import { Cafe } from './Cafe';
import { Npcs, PlayerAvatar, RemoteAvatars } from './Characters';
import { DistantScene } from './DistantScene';
import { Fountain } from './Fountain';
import { Ground } from './Ground';
import { House } from './House';
import { Lighting } from './Lighting';
import { Nature } from './Nature';
import { Playground } from './Playground';
import { Residence } from './Residence';
import { StreetFurniture } from './StreetFurniture';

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
      <Npcs />
      <PlayerAvatar />
      <RemoteAvatars />
      <CameraRig />
    </>
  );
}
