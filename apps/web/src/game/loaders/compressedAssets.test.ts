import { existsSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import {
  BASIS_TRANSCODER_PATH,
  isCompressedAssetPilotRequested,
  isKtx2Url,
  PILOT_MODEL_SOURCES,
  PILOT_TEXTURE_SOURCES,
  runtimeModelUrl,
  runtimeTextureUrl,
  setCompressedAssetPilotEnabled,
} from './compressedAssets';

const publicFile = (assetPath: string) => new URL(`../../../public${assetPath}`, import.meta.url);

describe('compressed-asset pilot (TASK-047)', () => {
  afterEach(() => setCompressedAssetPilotEnabled(false));

  it('is on by default and switched off with ?ktx2=0', () => {
    expect(isCompressedAssetPilotRequested('')).toBe(true);
    expect(isCompressedAssetPilotRequested('?debugFps=1&ktx2=1')).toBe(true);
    expect(isCompressedAssetPilotRequested('?debugFps=1&ktx2=0')).toBe(false);
  });

  it('keeps source URLs while the pilot is off', () => {
    setCompressedAssetPilotEnabled(false);
    const texture = '/assets/textures/grass/grass_ground_albedo_2048.webp';
    const model = '/assets/models/props/bench.glb';
    expect(runtimeTextureUrl(texture)).toBe(texture);
    expect(runtimeModelUrl(model)).toBe(model);
  });

  it('maps pilot sources to optimized outputs while on', () => {
    setCompressedAssetPilotEnabled(true);
    expect(runtimeTextureUrl('/assets/textures/grass/grass_ground_diff_1k.jpg')).toBe(
      '/assets/optimized/textures/grass/grass_ground_diff_1k.ktx2',
    );
    expect(runtimeModelUrl('/assets/models/props/park-seesaw.glb')).toBe(
      '/assets/optimized/models/props/park-seesaw.glb',
    );
  });

  it('leaves assets outside the pilot untouched while on', () => {
    setCompressedAssetPilotEnabled(true);
    const mall = '/assets/textures/mall/marble_01_albedo_2048.webp';
    expect(runtimeTextureUrl(mall)).toBe(mall);
    const avatar = '/assets/models/characters/base.glb';
    expect(runtimeModelUrl(avatar)).toBe(avatar);
  });

  it('points every pilot source at a committed optimized file', () => {
    setCompressedAssetPilotEnabled(true);
    for (const source of PILOT_TEXTURE_SOURCES) {
      const url = runtimeTextureUrl(source);
      expect(isKtx2Url(url)).toBe(true);
      expect(existsSync(publicFile(url)), url).toBe(true);
    }
    for (const source of PILOT_MODEL_SOURCES) {
      const url = runtimeModelUrl(source);
      expect(existsSync(publicFile(url)), url).toBe(true);
    }
  });

  it('self-hosts the Basis transcoder', () => {
    expect(BASIS_TRANSCODER_PATH.startsWith('/')).toBe(true);
    expect(existsSync(publicFile(`${BASIS_TRANSCODER_PATH}basis_transcoder.js`))).toBe(true);
    expect(existsSync(publicFile(`${BASIS_TRANSCODER_PATH}basis_transcoder.wasm`))).toBe(true);
  });
});
