import { Environment, Lightformer } from '@react-three/drei';
import type { GraphicsConfig } from '../../settings/GraphicsConfig';

/** Warm local lights; the tier still caps their count and none casts a shadow. */
function MallLights({ config, floor }: { config: GraphicsConfig; floor: 0 | 1 }) {
  if (!config.pointLights || config.maxPointLights === 0) return null;
  const spots: [number, number, number, string, number][] = [
    [-19, 2.8, 14.5, '#ffcf8a', 18],
    [0, 3.4, 4.5, '#fff0d4', 14],
    [13, 3, 5, '#ffd9a0', 12],
    [27, 3, 0, '#e8f4d8', 10],
    [-8, 3, 1.4, '#d8f0ff', 10],
  ];
  return (
    <>
      {spots.slice(0, config.maxPointLights).map(([x, y, z, colour, intensity]) => (
        <pointLight
          key={`${floor}-${x}-${z}`}
          position={[x, y, z]}
          color={colour}
          intensity={intensity}
          distance={18}
          decay={2}
        />
      ))}
    </>
  );
}

/** Procedural soft boxes and ceiling strips reflected by polished stone, glass and metal. */
function MallEnvironment({ intensity }: { intensity: number }) {
  return (
    <Environment resolution={256} frames={1} environmentIntensity={intensity}>
      <Lightformer
        form="rect"
        intensity={2.2}
        color="#fff4e0"
        position={[0, 9, 0]}
        rotation-x={Math.PI / 2}
        scale={[30, 14, 1]}
      />
      {[-18, -6, 6, 18].map((x) => (
        <Lightformer
          key={x}
          form="rect"
          intensity={1.25}
          color="#fff9ed"
          position={[x, 7, 1]}
          rotation-x={Math.PI / 2}
          scale={[2.4, 18, 1]}
        />
      ))}
      <Lightformer
        form="rect"
        intensity={1.5}
        color="#dfeaff"
        position={[-14, 4, 6]}
        rotation-y={Math.PI / 2}
        scale={[16, 6, 1]}
      />
      <Lightformer
        form="rect"
        intensity={1.25}
        color="#ffe0b8"
        position={[14, 4, -6]}
        rotation-y={-Math.PI / 2}
        scale={[16, 6, 1]}
      />
      <Lightformer form="ring" intensity={0.85} color="#ffffff" position={[0, 3, 12]} scale={6} />
    </Environment>
  );
}

/** Shared by gameplay and the no-login visual probe so both show the same material response. */
export function MallAtmosphere({ config, floor }: { config: GraphicsConfig; floor: 0 | 1 }) {
  return (
    <>
      {config.hdrEnabled ? (
        <MallEnvironment intensity={config.materialQuality === 'physical' ? 0.62 : 0.45} />
      ) : null}
      <MallLights config={config} floor={floor} />
    </>
  );
}
