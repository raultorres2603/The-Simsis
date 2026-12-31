import { describe, expect, it } from 'vitest';
import { cleanGpuName, describeAdapter, nameWebGPUCard } from './gpuName';

const RTX_LINUX =
  'ANGLE (NVIDIA Corporation, NVIDIA GeForce RTX 5070 Laptop GPU/PCIe/SSE2, OpenGL 4.5.0)';

describe('cleanGpuName', () => {
  it.each([
    // Chrome and Edge
    [
      'ANGLE (NVIDIA, NVIDIA GeForce RTX 5070 Laptop GPU (0x00002F18) Direct3D11 vs_5_0 ps_5_0, D3D11)',
      'NVIDIA GeForce RTX 5070 Laptop',
    ],
    [RTX_LINUX, 'NVIDIA GeForce RTX 5070 Laptop'],
    [
      'ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)',
      'AMD Radeon Graphics',
    ],
    [
      'ANGLE (AMD, AMD Radeon RX 6800 (radeonsi, navi21, LLVM 15.0.7, DRM 3.49, 6.1.0), OpenGL 4.6)',
      'AMD Radeon RX 6800',
    ],
    [
      'ANGLE (Intel, Mesa Intel(R) Graphics (RPL-S), OpenGL 4.6 (Core Profile) Mesa 25.1.0)',
      'Intel Graphics (RPL-S)',
    ],
    [
      'ANGLE (NVIDIA, Vulkan 1.3.242 (NVIDIA NVIDIA GeForce RTX 3080 (0x00002206)), NVIDIA-535.54.3)',
      'NVIDIA GeForce RTX 3080',
    ],
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)', 'Apple M1 Pro'],
    ['ANGLE (Qualcomm, Adreno (TM) 740, OpenGL ES 3.2 V@0676.0)', 'Adreno 740'],
    // Safari
    ['Apple GPU', 'Apple GPU'],
    // Android without ANGLE
    ['Mali-G78', 'Mali-G78'],
  ])('reads the model in %s', (raw, name) => {
    expect(cleanGpuName(raw)).toEqual({ name, isApproximate: false });
  });

  it.each([
    // Firefox
    ['NVIDIA GeForce RTX 3080, or similar', 'NVIDIA GeForce RTX 3080'],
    [
      'ANGLE (NVIDIA, NVIDIA GeForce GTX 980 Direct3D11 vs_5_0 ps_5_0), or similar',
      'NVIDIA GeForce GTX 980',
    ],
    ['Intel(R) HD Graphics, or similar', 'Intel HD Graphics'],
    ['Radeon R9 200 Series, or similar', 'Radeon R9 200 Series'],
  ])('says that %s is approximate', (raw, name) => {
    expect(cleanGpuName(raw)).toEqual({ name, isApproximate: true });
  });

  it('has no name for an empty answer', () => {
    expect(cleanGpuName(null)).toBeNull();
    expect(cleanGpuName('  ')).toBeNull();
  });
});

describe('the card that draws with WebGPU', () => {
  it('takes the model of WebGL when both have the same maker', () => {
    const info = { vendor: 'nvidia', architecture: 'blackwell', description: '' };
    expect(nameWebGPUCard(info, RTX_LINUX)?.name).toBe('NVIDIA GeForce RTX 5070 Laptop');
  });

  it('keeps to the adapter when WebGL runs on the other card', () => {
    expect(nameWebGPUCard({ vendor: 'intel', architecture: 'xe' }, RTX_LINUX)?.name).toBe(
      'Intel (Xe)',
    );
  });

  it('takes the model of WebGL when the adapter says nothing', () => {
    expect(nameWebGPUCard({ vendor: '' }, 'Apple GPU')?.name).toBe('Apple GPU');
    expect(nameWebGPUCard(null, 'Apple GPU')?.name).toBe('Apple GPU');
  });

  it('manages with whatever is missing', () => {
    expect(nameWebGPUCard({ vendor: 'amd' }, null)?.name).toBe('AMD');
    expect(nameWebGPUCard(null, null)).toBeNull();
    expect(describeAdapter({ vendor: '', architecture: '' })).toBeNull();
    expect(describeAdapter({ vendor: 'acme', architecture: 'one' })?.name).toBe('Acme (One)');
  });
});
