import { Environment } from '@react-three/drei';
import { useWorldStore } from '../../state/useWorldStore';
import { AssetBoundary } from '../loaders/AssetErrorBoundary';
import { ASSET_PATHS } from '../loaders/assetManifest';
import { useEffectiveGraphicsConfig } from '../settings/useEffectiveGraphicsConfig';
import { withoutSun } from './skyLight';
import { SKY_ROTATION_Y, SUN_POSITION, isOutdoors, shadowNormalBias } from './sunlight';

function SkyFallback() {
  return <hemisphereLight args={['#f1efe8', '#8a8070', 0.85]} />;
}

/** Skylights and shop lighting, not an open sky. The soft boxes of the tier already give most of it. */
function IndoorFill({ softBoxes }: { softBoxes: boolean }) {
  return <hemisphereLight args={['#f1efe8', '#8a8070', softBoxes ? 0.14 : 0.42]} />;
}

// Half-width of the shadow frustum per map. The mall's lit shop fronts sit
// inside a 30 x 20 box; the small flat gets much sharper shadows.
const SHADOW_EXTENT = { plaza: 24, mall: 34, mall1: 34, street: 30, house: 8 } as const;

export function Lighting() {
  const mapId = useWorldStore((state) => state.mapId);
  const extent = SHADOW_EXTENT[mapId];
  const outdoor = isOutdoors(mapId);
  // Adaptive quality may halve the shadow map; `hdri-off` exists only as a
  // forced A/B op and is never part of the automatic ladder.
  const config = useEffectiveGraphicsConfig();
  // Only the 1K HDRI ships. High/Ultra keep the stronger intensity without
  // requesting a 2K file that does not exist.
  const environmentIntensity = config.hdrResolution === '2k' ? 1 : 0.95;

  return (
    <>
      {outdoor ? null : <IndoorFill softBoxes={config.hdrEnabled} />}
      {config.hdrEnabled && outdoor ? (
        <AssetBoundary
          resetKey={ASSET_PATHS.environment1k}
          errorFallback={<SkyFallback />}
          loadingFallback={<SkyFallback />}
        >
          <Environment
            files={ASSET_PATHS.environment1k}
            background={false}
            extensions={withoutSun}
            environmentRotation={[0, SKY_ROTATION_Y, 0]}
            environmentIntensity={environmentIntensity}
          />
        </AssetBoundary>
      ) : null}

      <ambientLight color="#ffecd6" intensity={0.22} />
      <hemisphereLight args={['#e8f6ff', '#6f8f5c', outdoor ? 0.38 : 0.32]} />
      <directionalLight
        castShadow
        color="#ffe9c9"
        intensity={outdoor ? 3.1 : 2}
        position={[...SUN_POSITION]}
        shadow-mapSize-width={config.shadowMapSize}
        shadow-mapSize-height={config.shadowMapSize}
        shadow-bias={-0.0004}
        shadow-normalBias={shadowNormalBias(extent, config.shadowMapSize)}
        shadow-radius={config.shadowType === 'hard' ? 0 : 2}
      >
        <orthographicCamera
          attach="shadow-camera"
          args={[-extent, extent, extent, -extent, 1, 80]}
        />
      </directionalLight>
      {/* Sky seen by the walls that the sun does not reach. */}
      <directionalLight color="#bcdcff" intensity={outdoor ? 0.3 : 0.36} position={[16, 9, 3]} />
    </>
  );
}
