/**
 * Turns what a browser says about the graphics card into the name a player knows it by. The raw
 * texts carry the driver, the graphics library and codes around that name.
 */

export interface GpuName {
  readonly name: string;
  /** The browser gives a card of the same family on purpose, for privacy. */
  readonly isApproximate: boolean;
}

/** What `GPUAdapterInfo` has; browsers leave most of it empty. */
export interface AdapterInfo {
  readonly vendor?: string;
  readonly architecture?: string;
  readonly description?: string;
}

const MAKERS: readonly (readonly [name: string, pattern: RegExp])[] = [
  ['NVIDIA', /nvidia|geforce|quadro/i],
  ['AMD', /\bamd\b|\bati\b|radeon/i],
  ['Intel', /intel/i],
  ['Apple', /apple/i],
  ['Qualcomm', /qualcomm|adreno/i],
  ['ARM', /\barm\b|\bmali\b|immortalis/i],
  ['Imagination', /img-tec|imagination|powervr/i],
  ['Samsung', /samsung|xclipse/i],
  ['Broadcom', /broadcom|videocore/i],
];

export function makerOf(text: string | undefined): string | null {
  return MAKERS.find(([, pattern]) => pattern.test(text ?? ''))?.[0] ?? null;
}

/** The parts between the commas that are not inside brackets. */
function topLevelParts(text: string): string[] {
  const parts = [''];
  let depth = 0;
  for (const character of text) {
    if (character === '(') depth += 1;
    if (character === ')') depth -= 1;
    if (character === ',' && depth === 0) parts.push('');
    else parts[parts.length - 1] += character;
  }
  return parts.map((part) => part.trim());
}

/** `ANGLE (maker, card, driver)` has the card in the second place. */
function withoutAngle(text: string): string {
  const inner = /^ANGLE \((.*)\)$/.exec(text)?.[1];
  if (inner === undefined) return text;
  const parts = topLevelParts(inner);
  const card = parts[1] || parts[0]!;
  const viaVulkan = /^Vulkan [\d.]+ \((.*)\)$/.exec(card)?.[1];
  return (viaVulkan ?? card).replace(/^ANGLE Metal Renderer: /, '');
}

const NOISE: readonly RegExp[] = [
  /\((?:R|TM|C)\)|[®™]/gi,
  /\(0x[0-9a-f]+\)/gi,
  /\s(?:Direct3D|D3D|OpenGL).*$/i,
  /\/(?:PCIe|SSE2|AGP).*$/i,
  // The driver of Mesa and its versions.
  /\((?:radeonsi|radv|llvm|aco)\b.*$/i,
  /^Mesa (?:DRI )?/i,
];

export function cleanGpuName(raw: string | null): GpuName | null {
  if (!raw) return null;
  const exact = raw.trim().replace(/,?\s*or similar\.?$/i, '');
  let name = withoutAngle(exact);
  for (const noise of NOISE) name = name.replace(noise, ' ');
  name = name
    .replace(/\s+/g, ' ')
    .trim()
    // Vulkan drivers put the maker before a name that already has it.
    .replace(/^(\w+) (?=\1 )/i, '')
    .replace(/^(NVIDIA .+) GPU$/, '$1');
  return name ? { name, isApproximate: exact !== raw.trim() } : null;
}

const capitalised = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** Maker and family, which is all that WebGPU usually tells. */
export function describeAdapter(info: AdapterInfo | null): GpuName | null {
  if (!info) return null;
  const described = cleanGpuName(info.description ?? null);
  if (described) return described;
  const maker = makerOf(info.vendor) ?? capitalised(info.vendor ?? '');
  if (!maker) return null;
  const family = capitalised(info.architecture ?? '');
  return { name: family ? `${maker} (${family})` : maker, isApproximate: false };
}

/**
 * The card that draws with WebGPU. `webglLabel` is the name that a separate WebGL context gives; on a
 * laptop with two cards it can be that of the other one, and then only the adapter counts.
 */
export function nameWebGPUCard(
  info: AdapterInfo | null,
  webglLabel: string | null,
): GpuName | null {
  const maker = makerOf(info?.vendor);
  const model = cleanGpuName(webglLabel);
  if (!model) return describeAdapter(info);
  const isOtherCard = maker !== null && makerOf(webglLabel ?? undefined) !== maker;
  return isOtherCard ? describeAdapter(info) : model;
}
