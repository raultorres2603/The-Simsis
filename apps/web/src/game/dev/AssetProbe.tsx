/* eslint-disable react-hooks/immutability -- The dev probe must save/restore the renderer's gl.info.autoReset flag to accumulate whole-frame counters; mutating the renderer returned by useThree is the supported Three/R3F pattern, not React state. */
import {
  Environment,
  OrbitControls,
  useAnimations,
  useProgress,
  useTexture,
} from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useState, type CSSProperties } from 'react';
import type * as THREE from 'three';
import { AssetBoundary, AssetErrorPlaceholder } from '../loaders/AssetErrorBoundary';
import {
  ALL_ASSET_ENTRIES,
  ASSET_ENTRIES,
  ASSET_MANIFEST,
  ASSET_PATHS,
  getAllAssetPaths,
  getAssetFilePaths,
  resolutionForTextureScale,
  selectTextureVariant,
} from '../loaders/assetManifest';
import { computeModelFit, findAnimationClip, useGLTFInstance } from '../loaders/useAssetGLTF';
import { usePBRMaterial } from '../loaders/usePBRMaterial';
import { useGameStore } from '../../state/useGameStore';
import { getGraphicsConfig } from '../settings/GraphicsConfig';
import { getRendererLabelSnapshot } from '../settings/rendererInfo';
import {
  captureVisualFidelitySnapshot,
  summarizeTextureInventory,
  type VisualFidelitySnapshot,
} from './renderStats';
import { TrafficCarBatch } from '../scene/TrafficCars';
import { Foliage } from '../scene/Foliage';

const CHARACTER_HEIGHT = 1.75;

const overlayStyle: CSSProperties = {
  position: 'fixed',
  top: 16,
  left: 16,
  zIndex: 10,
  width: 'min(560px, calc(100vw - 32px))',
  padding: '14px 16px',
  borderRadius: 12,
  background: 'rgba(12, 18, 26, 0.82)',
  color: '#f4f7fa',
  font: '12px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace',
  pointerEvents: 'none',
  backdropFilter: 'blur(8px)',
  boxShadow: '0 10px 30px rgba(0, 0, 0, 0.35)',
};

const errorStyle: CSSProperties = {
  marginTop: 6,
  padding: '6px 8px',
  borderRadius: 6,
  background: 'rgba(255, 45, 149, 0.18)',
  color: '#ff8bc4',
};

const listStyle: CSSProperties = {
  margin: '8px 0 0',
  padding: 0,
  listStyle: 'none',
  display: 'grid',
  gap: 2,
};

const linkStyle: CSSProperties = {
  display: 'inline-block',
  marginTop: 8,
  color: '#9fd8ff',
  pointerEvents: 'auto',
};

function ProbeGroundFallback() {
  return (
    <mesh receiveShadow rotation-x={-Math.PI / 2}>
      <planeGeometry args={[12, 12]} />
      <meshStandardMaterial color="#5f6f55" roughness={0.95} />
    </mesh>
  );
}

function ProbeGround() {
  const material = usePBRMaterial(ASSET_ENTRIES.grass, {
    resolution: '1k',
    repeat: [5, 5],
    anisotropy: 8,
  });

  return (
    <mesh receiveShadow rotation-x={-Math.PI / 2}>
      <planeGeometry args={[12, 12]} />
      <primitive object={material} attach="material" />
    </mesh>
  );
}

interface ProbeCharacterProps {
  clip: string;
  position: [number, number, number];
  rotation: [number, number, number];
}

function ProbeCharacter({ clip, position, rotation }: ProbeCharacterProps) {
  const { scene, animations } = useGLTFInstance(ASSET_PATHS.humanoid);
  const { mixer, clips } = useAnimations(animations, scene);
  const fit = useMemo(() => computeModelFit(scene, CHARACTER_HEIGHT), [scene]);

  useEffect(() => {
    const target = findAnimationClip(clips, clip);
    if (!target) {
      return;
    }

    const action = mixer.clipAction(target);
    action.reset().play();
    return () => {
      action.stop();
    };
  }, [clip, clips, mixer]);

  return (
    <group
      position={[position[0], position[1] + fit.offsetY, position[2]]}
      rotation={rotation}
      scale={fit.scale}
    >
      <primitive object={scene} />
    </group>
  );
}

function ProbeBench() {
  const { scene } = useGLTFInstance(ASSET_PATHS.bench);
  return (
    <group position={[1.55, 0, 0.35]} rotation-y={-0.55} scale={2.1}>
      <primitive object={scene} />
    </group>
  );
}

/** Actual production foliage: one tree at the fixed probe position, all-near. */
function ProbeTree() {
  const trees = useMemo(
    () => [{ key: 'probe-tree', position: [-2.6, -1.8] as const, scale: 0.65, rotation: 0.4 }],
    [],
  );
  const bushes = useMemo(() => [], []);
  return <Foliage trees={trees} bushes={bushes} lodOverride="near" tierOverride="high" />;
}

/** Actual procedural car from the production factory, one static transform. */
function ProbeCar() {
  return (
    <TrafficCarBatch
      tier="high"
      transforms={[{ x: 0, y: 0, z: 0, rotationY: 0 }]}
      colors={['#5e8fb7']}
      position={[0, 0, -1.8]}
      rotationY={-0.25}
    />
  );
}

interface ProbeMaterialCubeProps {
  asset:
    | typeof ASSET_ENTRIES.road
    | typeof ASSET_ENTRIES.pavement
    | typeof ASSET_ENTRIES.facade
    | typeof ASSET_ENTRIES.bark;
  position: readonly [number, number, number];
  color: string;
  normalScale: number;
  repeat: readonly [number, number];
}

/** One 0.65-unit material sample using the production PBR parameters. */
function ProbeMaterialCube({
  asset,
  position,
  color,
  normalScale,
  repeat,
}: ProbeMaterialCubeProps) {
  const material = usePBRMaterial(asset, {
    resolution: '512',
    anisotropy: 8,
    repeat,
    color,
    normalScale,
  });
  return (
    <mesh castShadow receiveShadow position={[position[0], position[1], position[2]]}>
      <boxGeometry args={[0.65, 0.65, 0.65]} />
      <primitive object={material} attach="material" />
    </mesh>
  );
}

const PROBE_MATERIAL_CUBES = [
  {
    key: 'road',
    asset: ASSET_ENTRIES.road,
    position: [2.25, 0.5, -1.8] as const,
    color: '#b9d2eb',
    normalScale: 0.35,
    repeat: [1, 1] as const,
  },
  {
    key: 'pavement',
    asset: ASSET_ENTRIES.pavement,
    position: [2.95, 0.5, -1.8] as const,
    color: '#d8c5aa',
    normalScale: 0.55,
    repeat: [1, 1] as const,
  },
  {
    key: 'facade',
    asset: ASSET_ENTRIES.facade,
    position: [2.25, 1.25, -1.8] as const,
    color: '#f1e2cc',
    normalScale: 0.45,
    repeat: [2, 2] as const,
  },
  {
    key: 'bark',
    asset: ASSET_ENTRIES.bark,
    position: [2.95, 1.25, -1.8] as const,
    color: '#a67c5b',
    normalScale: 0.9,
    repeat: [2, 3] as const,
  },
];

/**
 * Inspection views. The probe tree sits at [-2.6, 0, -1.8]; the four tree
 * views keep the same distance and elevation as the initial probe camera and
 * center the tree, because the absolute scene-orbit positions put the tree
 * outside the frame from two sides. `surfaces` frames the four material cubes
 * and the car for close surface inspection.
 */
const PROBE_VIEWS = {
  front: { target: [-2.6, 1.5, -1.8] as const, position: [1.8, 3.7, 3.8] as const },
  right: { target: [-2.6, 1.5, -1.8] as const, position: [-7.0, 3.7, 3.8] as const },
  back: { target: [-2.6, 1.5, -1.8] as const, position: [1.8, 3.7, -7.4] as const },
  left: { target: [-2.6, 1.5, -1.8] as const, position: [-7.0, 3.7, -7.4] as const },
  surfaces: { target: [1.8, 0.8, -1.8] as const, position: [5.6, 2.8, 1.8] as const },
} as const;

export type ProbeView = keyof typeof PROBE_VIEWS;

interface ProbeStats extends VisualFidelitySnapshot {
  /** RGBA8-equivalent bytes of every decoded TASK-016 WebP, independent of the scene. */
  decodeAllEstimatedBytes: number;
  decodeAllEstimatedMiB: number;
}

interface ProbeApi {
  setView(view: ProbeView): boolean;
  getStats(): ProbeStats;
}

declare global {
  interface Window {
    /** Development-only asset probe controls for scripted screenshot capture. */
    __simsisAssetProbe?: ProbeApi;
  }
}

const probeRenderStats = { calls: 0, triangles: 0 };
const probeDecodedTextures: { current: THREE.Texture[] } = { current: [] };

/** Whole-frame counter for the probe, mirroring the plaza debug sampler. */
function ProbeRenderSampler() {
  const gl = useThree((state) => state.gl);

  useEffect(() => {
    const info = gl.info;
    const previous = info.autoReset;
    info.autoReset = false;
    return () => {
      info.autoReset = previous;
    };
  }, [gl]);

  useFrame(() => {
    probeRenderStats.calls = gl.info.render.calls;
    probeRenderStats.triangles = gl.info.render.triangles;
    gl.info.reset();
  });

  return null;
}

/**
 * Decodes every TASK-016 WebP derivative so the probe proves all 24 new files
 * load, independent of which material samples are visible.
 */
function ProbeTextureDecode() {
  const urls = useMemo(
    () => getAllAssetPaths().filter((assetPath) => assetPath.endsWith('.webp')),
    [],
  );
  const textures = useTexture(urls);
  useEffect(() => {
    probeDecodedTextures.current = Array.isArray(textures) ? textures : [textures];
  }, [textures]);
  return null;
}

function ProbeDevApi() {
  const camera = useThree((state) => state.camera);
  const controls = useThree((state) => state.controls) as {
    target: THREE.Vector3;
    update: () => void;
  } | null;
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);

  useEffect(() => {
    const api: ProbeApi = {
      setView(view) {
        const preset = PROBE_VIEWS[view];
        if (!preset) return false;
        camera.position.set(preset.position[0], preset.position[1], preset.position[2]);
        camera.lookAt(preset.target[0], preset.target[1], preset.target[2]);
        if (controls) {
          controls.target.set(preset.target[0], preset.target[1], preset.target[2]);
          controls.update();
        }
        return true;
      },
      getStats() {
        const state = useGameStore.getState();
        const config = getGraphicsConfig(state.graphics);
        const resolution = resolutionForTextureScale(config.textureScale);
        const selectedResolutions: Record<string, string> = {};
        for (const [key, asset] of Object.entries(ASSET_MANIFEST.textures)) {
          selectedResolutions[key] = selectTextureVariant(asset, resolution).resolution;
        }
        const snapshot = captureVisualFidelitySnapshot({
          gl,
          scene,
          renderer: getRendererLabelSnapshot(),
          tier: state.graphics,
          selectedResolutions,
          traffic: [],
          scope: 'probe-decode-all',
        });
        const decodeInventory = summarizeTextureInventory(probeDecodedTextures.current);
        return {
          ...snapshot,
          calls: probeRenderStats.calls,
          triangles: probeRenderStats.triangles,
          decodeAllEstimatedBytes: decodeInventory.estimatedBytes,
          decodeAllEstimatedMiB: Number(decodeInventory.estimatedMiB.toFixed(2)),
        };
      },
    };
    window.__simsisAssetProbe = api;
    probeStatsProvider.current = api.getStats;
    return () => {
      if (window.__simsisAssetProbe === api) {
        delete window.__simsisAssetProbe;
      }
      probeStatsProvider.current = null;
    };
  }, [camera, controls, gl, scene]);

  return null;
}

const probeStatsProvider: { current: (() => VisualFidelitySnapshot) | null } = { current: null };

function ProbeLighting() {
  return (
    <>
      <AssetBoundary
        resetKey={ASSET_PATHS.environment1k}
        errorFallback={<hemisphereLight args={['#dbefff', '#5c7350', 1.1]} />}
      >
        <Environment
          files={ASSET_PATHS.environment1k}
          background
          backgroundBlurriness={0.45}
          environmentIntensity={0.85}
        />
      </AssetBoundary>
      <ambientLight intensity={0.08} />
      <hemisphereLight args={['#e8f6ff', '#6f8f5c', 0.35]} />
      <directionalLight
        castShadow
        color="#ffe7c2"
        intensity={2.4}
        position={[4, 6.5, 3]}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-bias={-0.0003}
        shadow-normalBias={0.02}
      >
        <orthographicCamera attach="shadow-camera" args={[-5, 5, 5, -5, 0.5, 20]} />
      </directionalLight>
    </>
  );
}

function ProbeScene() {
  return (
    <>
      <color attach="background" args={['#101820']} />
      <ProbeLighting />

      <AssetBoundary
        resetKey={ASSET_PATHS.grass.albedo}
        errorFallback={<ProbeGroundFallback />}
        loadingFallback={<ProbeGroundFallback />}
      >
        <ProbeGround />
      </AssetBoundary>

      <AssetBoundary
        resetKey={ASSET_PATHS.humanoid}
        errorFallback={
          <group position={[-1.05, 0, 0.25]}>
            <AssetErrorPlaceholder height={CHARACTER_HEIGHT} />
          </group>
        }
      >
        <ProbeCharacter clip="Idle" position={[-1.05, 0, 0.25]} rotation={[0, 0.5, 0]} />
      </AssetBoundary>

      <AssetBoundary
        resetKey={`${ASSET_PATHS.humanoid}:walk`}
        errorFallback={
          <group position={[0.1, 0, 0.25]}>
            <AssetErrorPlaceholder height={CHARACTER_HEIGHT} />
          </group>
        }
      >
        <ProbeCharacter clip="Walk" position={[0.1, 0, 0.25]} rotation={[0, -0.25, 0]} />
      </AssetBoundary>

      <AssetBoundary
        resetKey={ASSET_PATHS.bench}
        errorFallback={
          <group position={[1.55, 0, 0.35]}>
            <AssetErrorPlaceholder height={0.6} />
          </group>
        }
      >
        <ProbeBench />
      </AssetBoundary>

      <ProbeCar />
      <ProbeTree />
      {PROBE_MATERIAL_CUBES.map((cube) => (
        <AssetBoundary key={cube.key} resetKey={cube.key} errorFallback={null}>
          <ProbeMaterialCube
            asset={cube.asset}
            position={cube.position}
            color={cube.color}
            normalScale={cube.normalScale}
            repeat={cube.repeat}
          />
        </AssetBoundary>
      ))}
      <AssetBoundary resetKey="task016-textures" errorFallback={null}>
        <ProbeTextureDecode />
      </AssetBoundary>
      <ProbeRenderSampler />
      <ProbeDevApi />
    </>
  );
}

function AssetProbeOverlay() {
  const { active, errors, loaded, progress, total } = useProgress();
  const [stats, setStats] = useState<VisualFidelitySnapshot | null>(null);
  const clipList = ASSET_ENTRIES.humanoid.clips?.join(', ') ?? 'none';

  useEffect(() => {
    const interval = window.setInterval(() => {
      setStats(probeStatsProvider.current?.() ?? null);
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  return (
    <div style={overlayStyle}>
      <div>
        <strong>ASSET PROBE</strong> — dev only — <code>?assetProbe=1</code>
      </div>
      <div>
        {active ? 'loading' : 'loaded'} {loaded}/{total} resources · {Math.round(progress)}%
      </div>
      {errors.length > 0 && <div style={errorStyle}>{errors.join(' · ')}</div>}
      <ul style={listStyle}>
        {ALL_ASSET_ENTRIES.map((entry) => (
          <li key={entry.id}>
            {entry.title} — {entry.author} — {entry.license} — {getAssetFilePaths(entry).length}{' '}
            file(s)
          </li>
        ))}
      </ul>
      <div style={{ marginTop: 8 }}>humanoid clips: {clipList}</div>
      <div>grass: 1K albedo + normal + roughness · HDRI: 1K environment lighting</div>
      <div>
        TASK-016: 24 new WebP files decoded · car, tree, and material samples use the production
        factories
      </div>
      {stats && (
        <div>
          probe decode-all: {stats.textures} GL textures · {stats.uniqueTextureDimensions.length}{' '}
          unique sizes · {stats.estimatedTextureMiB} MiB RGBA8+mip estimate · calls {stats.calls} ·
          tris {stats.triangles}
        </div>
      )}
      <a href="/" style={linkStyle}>
        plaza
      </a>
    </div>
  );
}

/**
 * Developer-only scene that proves the loader pipeline without touching the
 * plaza. It is lazy-loaded only when `import.meta.env.DEV` is true in App.tsx.
 */
export default function AssetProbe() {
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#101820' }}>
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [4.4, 3.1, 5.6], fov: 38, near: 0.1, far: 100 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <Suspense fallback={null}>
          <ProbeScene />
        </Suspense>
        <OrbitControls
          makeDefault
          target={[0, 0.9, 0]}
          enablePan={false}
          minDistance={3.5}
          maxDistance={11}
          maxPolarAngle={Math.PI / 2 - 0.08}
        />
      </Canvas>
      <AssetProbeOverlay />
    </div>
  );
}
