import { Environment } from '@react-three/drei';
import { useWorldStore } from '../../state/useWorldStore';
import { AssetBoundary } from '../loaders/AssetErrorBoundary';
import { ASSET_PATHS } from '../loaders/assetManifest';
import { useEffectiveGraphicsConfig } from '../settings/useEffectiveGraphicsConfig';

function SkyFallback({ indoor = false }: { indoor?: boolean }) {
  // Indoor maps get a gentler fill: skylights and shop lighting, not an open sky.
  return <hemisphereLight args={['#f1efe8', '#8a8070', indoor ? 0.42 : 0.85]} />;
}

// Half-width of the shadow frustum per map. The mall's lit shop fronts sit
// inside a 30 x 20 box; the small flat gets much sharper shadows.
const SHADOW_EXTENT = { plaza: 24, mall: 34, mall1: 34, street: 30, house: 8 } as const;

export function Lighting() {
  const mapId = useWorldStore((state) => state.mapId);
  const extent = SHADOW_EXTENT[mapId];
  const outdoor = mapId === 'plaza' || mapId === 'street';
  // Adaptive quality may halve the shadow map; `hdri-off` exists only as a
  // forced A/B op and is never part of the automatic ladder.
  const config = useEffectiveGraphicsConfig();
  // Only the 1K HDRI ships. High/Ultra keep the stronger intensity without
  // requesting a 2K file that does not exist.
  const environmentIntensity = config.hdrResolution === '2k' ? 0.72 : 0.62;

  return (
    <>
      {outdoor ? null : <SkyFallback indoor />}
      {config.hdrEnabled && outdoor ? (
        <AssetBoundary
          resetKey={ASSET_PATHS.environment1k}
          errorFallback={<SkyFallback />}
          loadingFallback={<SkyFallback />}
        >
          <Environment
            files={ASSET_PATHS.environment1k}
            background={false}
            environmentIntensity={environmentIntensity}
          />
        </AssetBoundary>
      ) : null}

      <ambientLight intensity={0.16} />
      <hemisphereLight args={['#e8f6ff', '#6f8f5c', outdoor ? 0.38 : 0.32]} />
      <directionalLight
        castShadow
        color="#fff2d8"
        intensity={outdoor ? 2.5 : 1.55}
        position={[14, 22, 10]}
        shadow-mapSize-width={config.shadowMapSize}
        shadow-mapSize-height={config.shadowMapSize}
        shadow-bias={-0.0004}
        shadow-normalBias={0.025}
        shadow-radius={config.shadowType === 'hard' ? 0 : 2}
      >
        <orthographicCamera
          attach="shadow-camera"
          args={[-extent, extent, extent, -extent, 1, 80]}
        />
      </directionalLight>
      <directionalLight
        color="#bcdcff"
        intensity={outdoor ? 0.3 : 0.36}
        position={[-12, 10, -10]}
      />
    </>
  );
}
