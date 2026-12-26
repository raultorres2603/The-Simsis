import { Canvas } from '@react-three/fiber';
import { Cafe } from '../scene/Cafe';
import { DistantScene } from '../scene/DistantScene';
import { Fountain } from '../scene/Fountain';
import { Ground } from '../scene/Ground';
import { House } from '../scene/House';
import { Lighting } from '../scene/Lighting';
import { Nature } from '../scene/Nature';
import { NeighborhoodDecor } from '../scene/NeighborhoodDecor';
import { PlazaEdge } from '../scene/PlazaEdge';
import { Playground } from '../scene/Playground';
import { Residence } from '../scene/Residence';
import { fogStart } from '../scene/sunlight';
import { StreetFurniture } from '../scene/StreetFurniture';
import { useGameStore } from '../../state/useGameStore';
import { getGraphicsConfig } from '../settings/GraphicsConfig';
import { GraphicsEffects } from '../settings/GraphicsEffects';

/** No-login, no-people view of the real plaza for matched visual review screenshots. */
export default function PlazaProbe() {
  const params = new URLSearchParams(window.location.search);
  const graphics = useGameStore((state) => state.graphics);
  const config = getGraphicsConfig(graphics);
  const zoom = Number(params.get('zoom') ?? 42);
  const cx = Number(params.get('cx') ?? 0);
  const cz = Number(params.get('cz') ?? 0);

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#cfe6f3' }}>
      <Canvas
        orthographic
        shadows={config.shadowType === 'hard' ? 'basic' : 'percentage'}
        dpr={[1, config.dprCap]}
        camera={{ position: [cx + 23, 27, cz + 23], zoom, near: 0.1, far: 200 }}
        gl={{ antialias: true, preserveDrawingBuffer: true }}
        onCreated={({ camera }) => camera.lookAt(cx, 0.4, cz)}
      >
        <color attach="background" args={['#cfe6f3']} />
        <fog
          attach="fog"
          args={['#cfe6f3', fogStart('plaza', config.materialQuality), config.fogFar]}
        />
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
        <GraphicsEffects />
      </Canvas>
    </div>
  );
}
