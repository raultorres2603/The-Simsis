import { seededRandom } from '../mall/seededRandom';

/**
 * The finishes of the home editor that are drawn and not photographed (TASK-077): the colour and the
 * relief of one tile that repeats. Everything is in metres, so the relief of a gotelé and the joint of
 * a tile keep their size, a little bigger than real where the camera would not see it.
 */

export type Rgb = readonly [number, number, number];

export interface FinishPattern {
  /** Metres covered by one repeat. */
  readonly size: readonly [width: number, height: number];
  /**
   * Colour of a pixel, 0 to 255. For a paint it is a shade of white that the colour of the paint
   * multiplies.
   */
  readonly colour: Field<Rgb>;
  /** Height over the wall, in metres. */
  readonly height: Field<number>;
}

/** `x` grows to the right and `y` up, in metres from a corner of the tile. */
type Field<T> = (x: number, y: number) => T;

/** Remembers the last answer: the colour and the height of a pixel often need the same one. */
function last<T>(field: Field<T>): Field<T> {
  let [lastX, lastY] = [Number.NaN, Number.NaN];
  let answer: T;
  return (x, y) => {
    if (x !== lastX || y !== lastY) {
      answer = field(x, y);
      lastX = x;
      lastY = y;
    }
    return answer;
  };
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));
const smooth = (from: number, to: number, value: number): number => {
  const t = clamp01((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};
const shade = ([r, g, b]: Rgb, by: number): Rgb => [r * by, g * by, b * by];
const blend = (a: Rgb, b: Rgb, t: number): Rgb => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];
const grey = (value: number): Rgb => [value, value, value];

export function hexToRgb(hex: string): Rgb {
  const value = Number.parseInt(hex.slice(1), 16);
  return [value >> 16, (value >> 8) & 255, value & 255];
}

/** Smooth noise, 0 to 1, that repeats every `period` cells. */
function valueNoise(seed: number, period: number): (u: number, v: number) => number {
  const random = seededRandom(seed);
  const lattice = Float32Array.from({ length: period * period }, () => random());
  const at = (x: number, y: number) =>
    lattice[(((y % period) + period) % period) * period + (((x % period) + period) % period)]!;
  return (u, v) => {
    const [x, y] = [Math.floor(u), Math.floor(v)];
    const [fx, fy] = [smooth(0, 1, u - x), smooth(0, 1, v - y)];
    return mix(mix(at(x, y), at(x + 1, y), fx), mix(at(x, y + 1), at(x + 1, y + 1), fx), fy);
  };
}

/** Noise at several scales over a square tile, 0 to 1. `cells` is how many blobs fit in the tile. */
function clouds(seed: number, side: number, cells: number, octaves = 4): Field<number> {
  const layers = Array.from({ length: octaves }, (_, octave) =>
    valueNoise(seed + octave * 17, cells * 2 ** octave),
  );
  const total = 2 - 2 ** (1 - octaves);
  const scale = cells / side;
  return (x, y) => {
    let sum = 0;
    let [u, v] = [x * scale, y * scale];
    let weight = 1;
    for (const noise of layers) {
      sum += noise(u, v) * weight;
      u *= 2;
      v *= 2;
      weight /= 2;
    }
    return sum / total;
  };
}

/** The nearest of some round drops that repeat with the tile, and how far into it a point is. */
function drops(
  seed: number,
  side: number,
  count: number,
  radius: readonly [number, number],
): Field<{ depth: number; size: number }> {
  const random = seededRandom(seed);
  const buckets = Math.floor(side / (radius[1] * 2));
  const grid = Array.from({ length: buckets * buckets }, () => [] as number[][]);
  const bucket = (value: number) =>
    ((Math.floor((value / side) * buckets) % buckets) + buckets) % buckets;
  for (let index = 0; index < count; index += 1) {
    const [x, y] = [random() * side, random() * side];
    const r = mix(radius[0], radius[1], random() ** 2);
    grid[bucket(y) * buckets + bucket(x)]!.push([x, y, r, 0.75 + random() * 0.5]);
  }
  const near = (a: number, b: number) => {
    const d = Math.abs(a - b);
    return Math.min(d, side - d);
  };
  return (x, y) => {
    let best = { depth: 0, size: 0 };
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const row = (bucket(y) + dy + buckets) % buckets;
        const column = (bucket(x) + dx + buckets) % buckets;
        for (const [cx, cy, r, squash] of grid[row * buckets + column]!) {
          const distance = Math.hypot(near(x, cx!) * squash!, near(y, cy!) / squash!);
          const depth = 1 - distance / r!;
          if (depth * r! > best.depth * best.size) best = { depth, size: r! };
        }
      }
    }
    return best;
  };
}

/** Projected plaster: drops, smoothed on top when they are big. */
function gotele(thick: boolean): FinishPattern {
  const side = 1;
  const field = thick ? drops(5, side, 620, [0.014, 0.034]) : drops(3, side, 2600, [0.006, 0.013]);
  const height = last((x, y) => {
    const { depth, size } = field(x, y);
    return Math.sqrt(clamp01(Math.min(depth, thick ? 0.62 : 1))) * size * (thick ? 0.34 : 0.42);
  });
  const top = thick ? 0.0085 : 0.0045;
  // The hollows between the drops gather shadow and dust.
  return {
    size: [side, side],
    height,
    colour: (x, y) => grey(mix(226, 255, smooth(0, 1, height(x, y) / top))),
  };
}

/** Polished lime: crossed strokes of the trowel, darker and lighter. */
function stucco(): FinishPattern {
  const side = 2;
  const [warpX, warpY] = [clouds(11, side, 3, 3), clouds(29, side, 3, 3)];
  const body = clouds(41, side, 4, 5);
  const field = last((x, y) => body(x + warpX(x, y) * 0.9, y + warpY(x, y) * 0.9));
  return {
    size: [side, side],
    colour: (x, y) => grey(mix(196, 255, smooth(0.25, 0.72, field(x, y)))),
    height: (x, y) => field(x, y) * 0.004,
  };
}

/** Pieces of one size with a joint between them, laid in a grid or with every other row shifted. */
function pieces(width: number, height: number, joint: number, shift = 0) {
  return (x: number, y: number) => {
    const row = Math.floor(y / height);
    const slid = x + (row % 2 === 0 ? 0 : shift * width);
    const column = Math.floor(slid / width);
    const [px, py] = [slid - column * width, y - row * height];
    const edge = Math.min(px, width - px, py, height - py) - joint / 2;
    return { row, column, px, py, edge };
  };
}

/** A number of its own for each piece, 0 to 1, that repeats with the tile. */
function pieceNumber(seed: number, columns: number, rows: number) {
  const random = seededRandom(seed);
  const table = Array.from({ length: columns * rows }, () => random());
  return (column: number, row: number) =>
    table[(((row % rows) + rows) % rows) * columns + (((column % columns) + columns) % columns)]!;
}

interface TileOptions {
  readonly tile: readonly [number, number];
  readonly count: readonly [number, number];
  readonly joint: number;
  readonly jointColour: Rgb;
  readonly shift?: number;
  /** Colour inside a piece; `tone` is the number of the piece. */
  readonly face: (at: { px: number; py: number; x: number; y: number }, tone: number) => Rgb;
  /** How much one piece may be lighter or darker than another. */
  readonly spread?: number;
  readonly bevel?: number;
  /** Unevenness of handmade pieces, in metres. */
  readonly waves?: number;
}

function tiles(options: TileOptions): FinishPattern {
  const { tile, count, joint, jointColour, shift = 0, spread = 0, bevel = 0.004 } = options;
  const [width, height] = tile;
  const size = [width * count[0], height * count[1]] as const;
  const at = pieces(width, height, joint, shift);
  const number = pieceNumber(61, count[0], count[1]);
  const wavy = options.waves ? clouds(71, size[0], count[0], 2) : null;
  return {
    size,
    colour: (x, y) => {
      const { row, column, px, py, edge } = at(x, y);
      const tone = number(column, row);
      const face = shade(options.face({ px, py, x, y }, tone), 1 + (tone - 0.5) * spread);
      return blend(jointColour, face, smooth(-0.001, 0.001, edge));
    },
    height: (x, y) => {
      const { row, column, edge } = at(x, y);
      const lift = smooth(-0.001, bevel, edge) * 0.003;
      return lift + (wavy && edge > 0 ? (wavy(x, y) + number(column, row)) * options.waves! : 0);
    },
  };
}

/** Motif of a hydraulic tile: a star in a circle, whole again where four tiles meet. */
function hydraulicFace(size: number, base: Rgb, dark: Rgb, accent: Rgb) {
  return ({ px, py }: { px: number; py: number }): Rgb => {
    const [u, v] = [(px / size) * 2 - 1, (py / size) * 2 - 1];
    const line = (inside: number) => smooth(-0.02, 0.02, inside);
    const angle = Math.atan2(v, u);
    const radius = Math.hypot(u, v);
    let colour = base;
    // Quarter circles on the corners.
    const cornerRadius = Math.hypot(1 - Math.abs(u), 1 - Math.abs(v));
    colour = blend(colour, accent, line(0.62 - cornerRadius));
    colour = blend(colour, base, line(0.44 - cornerRadius));
    colour = blend(colour, dark, line(0.26 - cornerRadius));
    // Eight petals round the middle.
    colour = blend(colour, dark, line(0.34 + 0.26 * Math.abs(Math.cos(angle * 2)) - radius));
    colour = blend(colour, accent, line(0.2 + 0.18 * Math.abs(Math.cos(angle * 2)) - radius));
    return blend(colour, base, line(0.1 - radius));
  };
}

/** Chips of stone in cement, all sizes, polished flat. */
function terrazzo(cement: Rgb, chips: readonly Rgb[]): FinishPattern {
  const side = 1;
  const layers = [
    { field: drops(13, side, 300, [0.012, 0.026]), seed: 1 },
    { field: drops(17, side, 1500, [0.004, 0.011]), seed: 2 },
  ];
  const grain = clouds(23, side, 90, 2);
  return {
    size: [side, side],
    height: () => 0,
    colour: (x, y) => {
      for (const { field, seed } of layers) {
        const { depth, size } = field(x, y);
        // The edge of a chip is not round: the noise bites it.
        if (depth > 0.16 + grain(x, y) * 0.2) {
          const pick = Math.floor(size * 1e6 * seed) % chips.length;
          return shade(chips[pick]!, 0.92 + grain(y, x) * 0.16);
        }
      }
      return shade(cement, 0.95 + grain(x, y) * 0.1);
    },
  };
}

/** Polished slabs of veined marble. */
function marble(body: Rgb, vein: Rgb, strength: number): FinishPattern {
  const side = 2;
  const [warp, fray] = [clouds(83, side, 3, 4), clouds(97, side, 9, 3)];
  const mist = clouds(101, side, 3, 4);
  const at = pieces(1, 1, 0.002);
  /** A vein that crosses the slab at a slant, bent by the noise: 1 on it, 0 away from it. */
  const line = (across: number, width: number) =>
    1 - smooth(0, width, Math.abs(across - Math.floor(across) - 0.5));
  return {
    size: [side, side],
    height: (x, y) => smooth(-0.001, 0.001, at(x, y).edge) * 0.0006,
    colour: (x, y) => {
      const { row, column, px, py, edge } = at(x, y);
      // Each of the four slabs is cut from another part of the block, and may be turned over.
      const slab = (row % 2) * 2 + (column % 2);
      const [u, v] = [(slab % 2 === 0 ? px : 1 - px) + slab * 0.61, py + slab * 0.43];
      const bend = (warp(u, v) - 0.5) * 0.85 + (fray(u, v) - 0.5) * 0.22;
      const fade = smooth(0.32, 0.62, mist(v, u));
      const main = line((u * 0.62 + v * 0.78) * 1.15 + bend, 0.05) * (0.35 + 0.65 * fade);
      const thin = line((u * 0.3 - v * 0.95) * 2.1 + bend * 1.4, 0.035) * 0.5 * (1 - fade);
      const cloud = smooth(0.35, 0.75, mist(u, v)) * 0.16;
      const colour = blend(body, vein, clamp01(Math.max(main, thin) + cloud) * strength);
      return shade(colour, edge > 0 ? 1 : 0.72);
    },
  };
}

/** Loops of wool. */
function carpet(colour: Rgb): FinishPattern {
  const side = 0.8;
  const loops = clouds(131, side, 84, 2);
  const tone = clouds(137, side, 6, 3);
  const loop = last((x, y) => smooth(0.22, 0.74, loops(x, y)));
  return {
    size: [side, side],
    height: (x, y) => loop(x, y) * 0.005,
    colour: (x, y) => shade(colour, (0.72 + loop(x, y) * 0.38) * (0.93 + tone(x, y) * 0.14)),
  };
}

/** Padded panels of cloth, sewn at the edges. */
function upholstery(colour: Rgb): FinishPattern {
  const [width, height] = [0.45, 0.675];
  const at = pieces(width, height, 0);
  const threads = 0.0045;
  const pad = (edge: number) => Math.sqrt(1 - (1 - smooth(0, 0.11, edge)) ** 2) * 0.03;
  const weave = (x: number, y: number) =>
    (Math.floor(x / threads) + Math.floor(y / threads)) % 2 === 0 ? 1 : 0;
  return {
    size: [width * 2, height],
    height: (x, y) => pad(at(x, y).edge) + weave(x, y) * 0.0004,
    colour: (x, y) =>
      shade(colour, mix(0.55, 1, smooth(0, 0.028, at(x, y).edge)) * (0.95 + weave(x, y) * 0.08)),
  };
}

/** Upright boards with a groove between them. */
export const BOARD_WIDTH = 0.12;
export function boardHeight(x: number): number {
  const px = x - Math.floor(x / BOARD_WIDTH) * BOARD_WIDTH;
  return smooth(0.002, 0.009, Math.min(px, BOARD_WIDTH - px)) * 0.006;
}
export const boardShade = (x: number): number => mix(0.42, 1, boardHeight(x) / 0.006);

function whiteBoards(): FinishPattern {
  const side = BOARD_WIDTH * 8;
  return {
    size: [side, side],
    height: boardHeight,
    colour: (x) => shade([242, 240, 233], mix(0.7, 1, boardHeight(x) / 0.006)),
  };
}

/** Wallpapers: drawings of one or two inks over a plain ground, barely embossed. */
function wallpaper(
  size: number,
  ground: Rgb,
  ink: Field<readonly [colour: Rgb, amount: number]>,
): FinishPattern {
  const paper = last(clouds(149, size, 40, 2));
  const drawn = last(ink);
  return {
    size: [size, size],
    colour: (x, y) => {
      const [colour, amount] = drawn(x, y);
      return shade(blend(ground, colour, amount), 0.97 + paper(x, y) * 0.05);
    },
    height: (x, y) => drawn(x, y)[1] * 0.0004 + paper(x, y) * 0.0002,
  };
}

const stripes = (): FinishPattern =>
  wallpaper(0.48, [226, 230, 222], (x) => {
    const px = x % 0.12;
    const wide = smooth(0.002, 0.004, px) * (1 - smooth(0.058, 0.06, px));
    const thin = smooth(0.084, 0.085, px) * (1 - smooth(0.092, 0.093, px));
    return thin > 0 ? [[196, 170, 120], thin] : [[160, 184, 172], wide];
  });

/** A leaf along +x from the origin: how far inside it a point is, in metres. */
function leafInside(x: number, y: number, length: number, width: number): number {
  if (x <= 0 || x >= length) return -1;
  return width * Math.sin((x / length) ** 0.8 * Math.PI) - Math.abs(y);
}

/** Places a drawing several times in a tile, each time turned, and keeps what is on top. */
function scattered(
  size: number,
  spots: readonly (readonly [x: number, y: number, turn: number])[],
  reach: number,
  draw: Field<readonly [Rgb, number]>,
): Field<readonly [Rgb, number]> {
  return (x, y) => {
    for (const [sx, sy, turn] of spots) {
      // The copy of the drawing that is nearest, across the edges of the tile.
      const dx = ((x - sx + size * 1.5) % size) - size / 2;
      const dy = ((y - sy + size * 1.5) % size) - size / 2;
      if (dx * dx + dy * dy > reach * reach) continue;
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      const drawn = draw(dx * cos + dy * sin, dy * cos - dx * sin);
      if (drawn[1] > 0) return drawn;
    }
    return [[0, 0, 0], 0];
  };
}

const leaves = (): FinishPattern => {
  const size = 0.72;
  const sprig = (x: number, y: number): readonly [Rgb, number] => {
    for (let pair = 0; pair < 5; pair += 1) {
      for (const side of [1, -1]) {
        const angle = side * 0.85;
        const [ox, oy] = [x - pair * 0.05, y];
        const lx = ox * Math.cos(angle) + oy * Math.sin(angle);
        const ly = oy * Math.cos(angle) - ox * Math.sin(angle);
        const inside = leafInside(lx, ly, 0.105 - pair * 0.012, 0.017);
        if (inside <= 0) continue;
        const rib = smooth(0.0008, 0.0022, Math.abs(ly));
        const green: Rgb = pair % 2 === 0 ? [92, 128, 98] : [132, 158, 124];
        return [shade(green, 0.72 + 0.28 * rib), smooth(0, 0.0015, inside)];
      }
    }
    const stem = 0.0018 - Math.abs(y);
    return [[98, 112, 82], x > -0.06 && x < 0.25 ? smooth(0, 0.001, stem) : 0];
  };
  return wallpaper(
    size,
    [235, 230, 216],
    scattered(
      size,
      [
        [0.12, 0.14, 0.9],
        [0.44, 0.08, 2.1],
        [0.62, 0.36, 1.2],
        [0.28, 0.42, 2.4],
        [0.08, 0.6, 0.5],
        [0.5, 0.64, 1.7],
      ],
      0.33,
      sprig,
    ),
  );
};

/** Rows of fans, each half hidden by the one below. */
const fans = (): FinishPattern => {
  const radius = 0.09;
  return wallpaper(radius * 4, [38, 62, 82], (x, height) => {
    const y = height % (radius * 4);
    for (let row = -1; row <= 5; row += 1) {
      const cy = row * radius - 0.001;
      const cx = (row & 1) * radius;
      const dx = ((x - cx + radius * 9) % (radius * 2)) - radius;
      const distance = Math.hypot(dx, y - cy);
      if (y < cy || distance > radius) continue;
      const ring = Math.abs((((distance / radius) * 4) % 1) - 0.5);
      return [[204, 170, 108], smooth(0.4, 0.46, ring)];
    }
    return [[0, 0, 0], 0];
  });
};

const flowers = (): FinishPattern => {
  const size = 0.6;
  const flower = (x: number, y: number): readonly [Rgb, number] => {
    const [radius, angle] = [Math.hypot(x, y), Math.atan2(y, x)];
    if (radius < 0.009) return [[206, 160, 82], smooth(0, 0.0015, 0.009 - radius)];
    const petal = 0.026 + 0.016 * Math.abs(Math.cos(angle * 2.5)) - radius;
    if (petal > 0) {
      return [
        blend([206, 122, 112], [238, 190, 176], smooth(0.008, 0.04, radius)),
        smooth(0, 0.0015, petal),
      ];
    }
    for (const turn of [0.4, 2.7]) {
      const lx = x * Math.cos(turn) + y * Math.sin(turn) - 0.03;
      const ly = y * Math.cos(turn) - x * Math.sin(turn);
      const inside = leafInside(lx, ly, 0.055, 0.011);
      if (inside > 0) return [[134, 154, 120], smooth(0, 0.0015, inside)];
    }
    return [[0, 0, 0], 0];
  };
  return wallpaper(
    size,
    [243, 230, 220],
    scattered(
      size,
      [
        [0.1, 0.1, 0],
        [0.4, 0.16, 1.1],
        [0.24, 0.36, 2.3],
        [0.52, 0.42, 0.6],
        [0.08, 0.5, 1.8],
      ],
      0.09,
      flower,
    ),
  );
};

const plainFace = (colour: Rgb) => () => colour;

/** What to draw for each finish, by kind and variant. A photographed one has no pattern. */
const PATTERNS: Readonly<Record<string, () => FinishPattern>> = {
  'gotele-fine': () => gotele(false),
  'gotele-thick': () => gotele(true),
  stucco,
  'wallpaper/stripes': stripes,
  'wallpaper/leaves': leaves,
  'wallpaper/fans': fans,
  'wallpaper/flowers': flowers,
  'upholstery/upholstery-sand': () => upholstery([205, 185, 153]),
  'upholstery/upholstery-green': () => upholstery([79, 107, 90]),
  'upholstery/upholstery-blue': () => upholstery([72, 96, 124]),
  'wall-tile/tile-white': () =>
    tiles({
      tile: [0.15, 0.15],
      count: [6, 6],
      joint: 0.004,
      jointColour: [196, 194, 188],
      face: plainFace([244, 243, 239]),
      spread: 0.025,
    }),
  'wall-tile/tile-metro': () =>
    tiles({
      tile: [0.2, 0.1],
      count: [4, 8],
      joint: 0.004,
      jointColour: [168, 164, 156],
      shift: 0.5,
      face: plainFace([242, 240, 232]),
      spread: 0.04,
      bevel: 0.013,
    }),
  'wall-tile/tile-green': () =>
    tiles({
      tile: [0.1, 0.1],
      count: [10, 10],
      joint: 0.003,
      jointColour: [206, 202, 188],
      face: (_, tone) => blend([52, 104, 86], [118, 162, 138], tone),
      spread: 0.12,
      waves: 0.0016,
    }),
  'wall-tile/tile-blue': () =>
    tiles({
      tile: [0.2, 0.2],
      count: [4, 4],
      joint: 0.003,
      jointColour: [206, 204, 196],
      face: hydraulicFace(0.2, [240, 238, 230], [46, 84, 134], [126, 160, 196]),
      spread: 0.05,
    }),
  'wall-wood/wood-white': whiteBoards,
  'floor-tile/porcelain': () => {
    const cloud = clouds(151, 1.2, 4, 5);
    return tiles({
      tile: [0.6, 0.6],
      count: [2, 2],
      joint: 0.004,
      jointColour: [156, 148, 136],
      face: ({ x, y }) => shade([211, 202, 187], 0.92 + cloud(x, y) * 0.16),
      spread: 0.05,
      bevel: 0.002,
    });
  },
  'floor-tile/tile-white': () =>
    tiles({
      tile: [0.3, 0.3],
      count: [4, 4],
      joint: 0.005,
      jointColour: [172, 170, 164],
      face: plainFace([238, 237, 232]),
      spread: 0.03,
    }),
  'floor-tile/clay': () => {
    const cloud = clouds(157, 1.2, 8, 4);
    return tiles({
      tile: [0.3, 0.3],
      count: [4, 4],
      joint: 0.01,
      jointColour: [186, 168, 146],
      face: ({ x, y }, tone) =>
        shade(blend([172, 92, 62], [204, 132, 92], tone), 0.84 + cloud(x, y) * 0.32),
      waves: 0.0012,
    });
  },
  'floor-tile/chequered': () => {
    const cloud = clouds(163, 0.8, 4, 5);
    return tiles({
      tile: [0.4, 0.4],
      count: [2, 2],
      joint: 0.002,
      jointColour: [120, 118, 114],
      face: ({ x, y }) => {
        const dark = (Math.floor(x / 0.4) + Math.floor(y / 0.4)) % 2 !== 0;
        const mist = cloud(x, y);
        return dark
          ? shade([44, 45, 48], 0.8 + mist * 0.5)
          : shade([232, 229, 221], 0.94 + mist * 0.1);
      },
      bevel: 0.002,
    });
  },
  'floor-tile/hydraulic': () =>
    tiles({
      tile: [0.2, 0.2],
      count: [4, 4],
      joint: 0.002,
      jointColour: [176, 170, 158],
      face: hydraulicFace(0.2, [226, 217, 198], [68, 90, 104], [176, 110, 82]),
      spread: 0.08,
      bevel: 0.002,
    }),
  'terrazzo/terrazzo-light': () =>
    terrazzo(
      [226, 221, 211],
      [
        [178, 160, 138],
        [142, 138, 132],
        [204, 176, 142],
        [104, 102, 100],
        [240, 236, 228],
      ],
    ),
  'terrazzo/terrazzo-dark': () =>
    terrazzo(
      [66, 67, 71],
      [
        [156, 152, 146],
        [206, 202, 194],
        [104, 106, 112],
        [134, 114, 96],
      ],
    ),
  'terrazzo/terrazzo-pink': () =>
    terrazzo(
      [224, 192, 178],
      [
        [176, 98, 82],
        [244, 234, 224],
        [150, 122, 112],
        [206, 146, 118],
      ],
    ),
  'marble/marble-white': () => marble([242, 241, 238], [134, 138, 146], 0.8),
  'marble/marble-black': () => marble([30, 31, 35], [214, 208, 196], 0.62),
  'carpet/carpet-sand': () => carpet([206, 188, 158]),
  'carpet/carpet-grey': () => carpet([146, 150, 157]),
  'carpet/carpet-green': () => carpet([112, 133, 108]),
};

/** The kinds whose variants are only a colour of paint share one drawing. */
export function patternKey(kind: string, variant: string): string | null {
  if (kind in PATTERNS) return kind;
  const own = `${kind}/${variant}`;
  return own in PATTERNS ? own : null;
}

export function buildPattern(key: string): FinishPattern | null {
  return PATTERNS[key]?.() ?? null;
}

/** Rows from the top down, as a canvas stores them. */
export interface PatternPixels {
  readonly colour: Uint8ClampedArray<ArrayBuffer>;
  readonly normal: Uint8ClampedArray<ArrayBuffer>;
}

/** Draws a tile of `side` x `side` pixels: its colour and the normals of its relief. */
export function rasterise(pattern: FinishPattern, side: number, relief = 1): PatternPixels {
  const [width, height] = pattern.size;
  const [stepX, stepY] = [width / side, height / side];
  const heights = new Float32Array(side * side);
  const colour = new Uint8ClampedArray(side * side * 4);
  const normal = new Uint8ClampedArray(side * side * 4);
  for (let row = 0; row < side; row += 1) {
    const y = (side - row - 0.5) * stepY;
    for (let column = 0; column < side; column += 1) {
      const x = (column + 0.5) * stepX;
      const index = row * side + column;
      heights[index] = pattern.height(x, y);
      const [r, g, b] = pattern.colour(x, y);
      colour.set([r, g, b, 255], index * 4);
    }
  }
  writeNormals(heights, side, [stepX, stepY], relief, normal);
  return { colour, normal };
}

/** Tangent-space normals of a relief in metres, OpenGL +Y. */
export function writeNormals(
  heights: Float32Array,
  side: number,
  [stepX, stepY]: readonly [number, number],
  relief: number,
  into: Uint8ClampedArray,
): void {
  for (let row = 0; row < side; row += 1) {
    const [above, below] = [(row + side - 1) % side, (row + 1) % side];
    for (let column = 0; column < side; column += 1) {
      const [left, right] = [(column + side - 1) % side, (column + 1) % side];
      const dx = ((heights[row * side + right]! - heights[row * side + left]!) / stepX) * 0.5;
      const dy =
        ((heights[above * side + column]! - heights[below * side + column]!) / stepY) * 0.5;
      const [nx, ny] = [-dx * relief, -dy * relief];
      const length = Math.hypot(nx, ny, 1);
      const index = (row * side + column) * 4;
      into[index] = (nx / length) * 127.5 + 127.5;
      into[index + 1] = (ny / length) * 127.5 + 127.5;
      into[index + 2] = (1 / length) * 127.5 + 127.5;
      into[index + 3] = 255;
    }
  }
}
