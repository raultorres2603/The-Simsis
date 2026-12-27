import { getRecipe, type RecipeId } from '@the-simsis/game-config';
import * as THREE from 'three';
import { block, lump, merged, round, sector } from './foodPaint';

/**
 * How the dishes of the kitchen look (TASK-087): a serving on its plate, bite by bite; the whole dish in its
 * vessel, serving by serving; and what is in the pan. Every geometry stands on y = 0 and is built once.
 */

type Geometry = THREE.BufferGeometry;

/** Spreads points evenly over a disc, always the same ones. */
const spiral = (index: number, count: number, radius: number): readonly [number, number] => {
  const away = radius * Math.sqrt((index + 0.5) / count);
  return [Math.cos(index * 2.4) * away, Math.sin(index * 2.4) * away];
};

const LEAVES = ['#5c9e3f', '#86b84f', '#3f7d33'] as const;
const CRUST = '#b9772f';
const CRUMB = '#ecd3a0';
const EGG = { top: '#d9a531', rim: '#c98f2b', cut: '#f0cf6a' } as const;
const PIZZA = { top: '#c8452c', rim: '#c9893f', cut: '#e6c58c' } as const;
const CHEESE = '#f4e3b4';
const SKIN = '#b8692c';
const MEAT = '#a85a24';
const POTATO = '#dfae4a';
const SALMON = '#e2805a';
const SAUCE = '#b93c22';
const PASTA = '#e8b352';

// ---------------------------------------------------------------------------
// Things that dishes are made of
// ---------------------------------------------------------------------------

/** One leaf, or a bit of tomato, cucumber or onion. */
function saladBit(index: number, x: number, y: number, z: number): Geometry {
  const turn = [Math.sin(index * 1.7) * 0.6, index * 1.3, 0] as const;
  switch (index % 5) {
    case 3:
      return lump('#d8452f', 0.013, [x, y + 0.004, z]);
    case 4:
      return round('#cfe0a4', [0.014, 0.004], [x, y + 0.006, z], turn);
    default:
      return lump(LEAVES[index % 3]!, 0.023, [x, y, z], { scale: [1, 0.28, 0.72], turn });
  }
}

function macaroni(index: number, x: number, y: number, z: number): Geometry {
  const color = index % 4 === 3 ? '#d98a3a' : PASTA;
  return round(color, [0.0068, 0.03], [x, y, z], [Math.PI / 2 - 0.25, index * 1.9, 0], 8);
}

const basil = (x: number, y: number, z: number, turn = 0): Geometry =>
  lump('#3f8a35', 0.012, [x, y, z], { scale: [1.2, 0.25, 0.7], turn: [0.2, turn, 0] });

function potatoWedge(index: number, x: number, y: number, z: number): Geometry {
  return lump(index % 2 ? POTATO : '#c98f35', 0.017, [x, y + 0.011, z], {
    scale: [1.35, 0.75, 0.8],
    turn: [0, index * 1.1, 0.2],
  });
}

const broccoli = (x: number, z: number, y = 0): Geometry[] => [
  round('#9cbf6b', [0.006, 0.018], [x, y + 0.009, z], [0, 0, 0], 8),
  lump('#3f7d33', 0.015, [x, y + 0.024, z], { scale: [1, 0.8, 1] }),
];

/** A part of a fillet that runs along x, with the marks of the grill. */
function salmonPart(x: number, length: number, z: number, y = 0): Geometry[] {
  return [
    lump(SALMON, 0.5, [x, y + 0.012, z], { scale: [length * 1.12, 0.024, 0.056] }),
    block('#8c4326', [0.004, 0.003, 0.044], [x, y + 0.0235, z], [0, 0.5, 0]),
  ];
}

/** Half of a roast chicken, to one side of its middle: the breast, and the leg if it still has it. */
function chickenHalf(
  side: 1 | -1,
  part: 'breast' | 'leg' | 'both',
  x: number,
  z: number,
): Geometry[] {
  const breast = [
    lump(SKIN, 0.5, [x + side * 0.024, 0.045, z], { scale: [0.072, 0.09, 0.155] }),
    lump(MEAT, 0.022, [x + side * 0.058, 0.05, z - 0.035], { scale: [0.7, 0.8, 1.9] }),
  ];
  const leg = [
    lump(SKIN, 0.034, [x + side * 0.055, 0.036, z + 0.038], { scale: [0.9, 0.9, 1.25] }),
    lump(MEAT, 0.02, [x + side * 0.046, 0.04, z + 0.082], { scale: [0.85, 0.85, 1.6] }),
    round('#efe3cd', [0.0055, 0.03], [x + side * 0.043, 0.043, z + 0.118], [Math.PI / 2, 0, 0], 8),
  ];
  return part === 'breast' ? breast : part === 'leg' ? leg : [...breast, ...leg];
}

/** Layers of pasta, tomato and vegetables under the browned cheese. */
function lasagnaBlock(x: number, z: number, width: number, depth: number): Geometry[] {
  const layers: readonly (readonly [string, number, number])[] = [
    ['#e9c987', 0.009, 1],
    ['#b8432a', 0.008, 0.985],
    ['#e9c987', 0.006, 1],
    ['#6f8f3f', 0.007, 0.985],
    ['#e9c987', 0.006, 1],
    ['#dd9f4b', 0.007, 1],
  ];
  let y = 0;
  const blocks = layers.map(([color, height, share]) => {
    y += height;
    return block(color, [width * share, height, depth * share], [x, y - height / 2, z]);
  });
  const spots = [0.25, -0.2, 0.05].map((shift, index) =>
    lump(
      index === 1 ? '#a9622a' : '#f0cf8a',
      width * 0.16,
      [x + shift * width, y, z - shift * depth],
      {
        scale: [1.4, 0.12, 1],
      },
    ),
  );
  return [...blocks, ...spots];
}

function baguette(x: number, y: number, z: number, length = 0.2): Geometry[] {
  return [
    lump(CRUST, 0.5, [x, y + 0.042, z], { scale: [length, 0.04, 0.066] }),
    lump(CRUMB, 0.5, [x, y + 0.016, z], { scale: [length * 0.98, 0.032, 0.066] }),
    block('#6fa34a', [length * 0.84, 0.005, 0.07], [x, y + 0.031, z]),
    block('#d98a86', [length * 0.82, 0.006, 0.066], [x, y + 0.026, z]),
  ];
}

// ---------------------------------------------------------------------------
// A serving, bite by bite
// ---------------------------------------------------------------------------

/** The plate of the home: its rim, the height of it, and of what is put on it. */
export const HOME_PLATE = { radius: 0.12, height: 0.024, surface: 0.007 } as const;

const plateShape = (radius: number, height: number): Geometry =>
  new THREE.LatheGeometry(
    [
      [0, 0.004],
      [0.55, 0.004],
      [0.58, 0],
      [0.66, 0.003],
      [1, height],
      [0.985, height + 0.002],
      [0.66, 0.007],
      [0, 0.007],
    ].map(([share, y]) => new THREE.Vector2(share! * radius, y)),
    36,
  );

const cache = new Map<string, Geometry>();
/** Builds a geometry the first time it is asked for. */
function once(key: string, build: () => Geometry): Geometry {
  let geometry = cache.get(key);
  if (!geometry) {
    geometry = build();
    cache.set(key, geometry);
  }
  return geometry;
}

export const homePlateGeometry = (): Geometry =>
  once('plate', () => plateShape(HOME_PLATE.radius, HOME_PLATE.height));

/** The bites of a slice, from its point to its rim. */
function sliceBites(
  bites: number,
  length: number,
  height: number,
  colors: Parameters<typeof sector>[1],
  topping: (radius: number, index: number) => Geometry[],
): Geometry[] {
  const half = 0.42;
  return Array.from({ length: bites }, (_, index) => {
    const [inner, outer] = [(length * index) / bites, (length * (index + 1)) / bites];
    const shape = { inner, outer, from: -half, to: half, bottom: 0, top: height };
    const isRim = index === bites - 1;
    const side = isRim ? colors.rim : colors.cut;
    return merged([
      sector(shape, { ...colors, rim: side }),
      ...topping((inner + outer) / 2, index),
    ]).translate(0, 0, -length / 2);
  });
}

type Bites = readonly Geometry[];

/** The mouthfuls of a serving, in the order they are eaten. */
const SERVINGS: Readonly<Record<RecipeId, (bites: number) => Bites>> = {
  // The end that is bitten first is at +z, as any bread.
  'ham-baguette': (bites) =>
    Array.from({ length: bites }, (_, index) => {
      const length = 0.22 / bites;
      const z = 0.11 - length * (index + 0.5);
      const isEnd = index === 0 || index === bites - 1;
      const narrow = isEnd ? 0.8 : 1;
      return merged([
        lump(CRUST, 0.5, [0, 0.012, z], { scale: [0.062 * narrow, 0.036, length * 1.25] }),
        lump(CRUMB, 0.5, [0, -0.012, z], { scale: [0.06 * narrow, 0.03, length * 1.25] }),
        block('#6fa34a', [0.07 * narrow, 0.005, length], [0, 0.002, z]),
        block('#d98a86', [0.066 * narrow, 0.006, length], [0, -0.004, z]),
      ]);
    }),
  'garden-salad': (bites) => pileBites(bites, 5, 0.066, 0.03, saladBit),
  'tomato-pasta': (bites) =>
    pileBites(bites, 7, 0.06, 0.03, (index, x, y, z) =>
      index === 0
        ? merged([macaroni(index, x, y, z), basil(0, 0.05, 0), basil(0.012, 0.051, 0.008, 1.2)])
        : index % 7 === 3
          ? lump(SAUCE, 0.014, [x, y, z], { scale: [1.3, 0.5, 1] })
          : macaroni(index, x, y, z),
    ),
  'potato-omelette': (bites) => sliceBites(bites, 0.13, 0.034, EGG, () => []),
  'margherita-pizza': (bites) =>
    sliceBites(bites, 0.155, 0.008, PIZZA, (radius, index) =>
      index === bites - 1
        ? []
        : [
            lump(CHEESE, 0.013, [((index % 2) - 0.5) * radius * 0.35, 0.008, radius], {
              scale: [1.3, 0.22, 1],
            }),
            ...(index % 2 ? [basil(0.012, 0.011, radius, index)] : []),
          ],
    ),
  'grilled-salmon': (bites) => {
    const parts = bites - 2;
    const fish = Array.from({ length: parts }, (_, index) =>
      merged(salmonPart(0.045 - (index * 0.12) / parts, 0.14 / parts, 0.022)),
    );
    const green = [
      merged([...broccoli(-0.03, -0.042), ...broccoli(0.002, -0.054)]),
      merged([...broccoli(0.034, -0.045), lump('#f1d34c', 0.012, [0.062, 0.008, -0.02])]),
    ];
    return [...fish, ...green];
  },
  'roast-chicken': (bites) => {
    const leg: Geometry[] = [
      lump(SKIN, 0.034, [0.03, 0.026, 0.012], { scale: [1.2, 0.8, 1] }),
      lump(MEAT, 0.027, [-0.004, 0.024, 0.018], { scale: [1.1, 0.85, 0.9] }),
      lump(SKIN, 0.021, [-0.032, 0.022, 0.024], { scale: [1.2, 0.85, 0.85] }),
    ];
    const potatoes = Array.from({ length: bites - leg.length }, (_, index) => {
      const x = 0.05 - index * 0.042;
      return merged([
        potatoWedge(index, x, 0, -0.045),
        potatoWedge(index + 3, x - 0.012, 0, -0.026),
      ]);
    });
    return leg.flatMap((bite, index) => [bite, potatoes[index]!].filter(Boolean));
  },
  'vegetable-lasagna': (bites) => {
    const columns = bites / 2;
    return Array.from({ length: bites }, (_, index) => {
      const x = 0.055 - (0.11 * (Math.floor(index / 2) + 0.5)) / columns;
      return merged(lasagnaBlock(x, index % 2 ? 0.026 : -0.026, 0.11 / columns, 0.052));
    });
  },
};

/** A heap that goes down from its top. */
function pileBites(
  bites: number,
  each: number,
  radius: number,
  height: number,
  bit: (index: number, x: number, y: number, z: number) => Geometry,
): Geometry[] {
  const total = bites * each;
  return Array.from({ length: bites }, (_, bite) =>
    merged(
      Array.from({ length: each }, (_unused, piece) => {
        const order = bite * each + piece;
        const depth = order / total;
        const [x, z] = spiral((order * 5) % total, total, radius * (0.55 + depth * 0.45));
        const slope = Math.hypot(x, z) / radius;
        return bit(order, x, 0.008 + height * (1 - depth) * (1 - slope * 0.6), z);
      }),
    ),
  );
}

/** What stays on the plate at the end. */
function leftovers(recipeId: RecipeId): Geometry {
  const stain = (color: string, x: number, z: number, size: number) =>
    lump(color, size, [x, 0.0004, z], { scale: [1.5, 0.03, 1], turn: [0, x * 40, 0] });
  switch (recipeId) {
    case 'roast-chicken':
      return merged([
        stain('#c98f4a', 0.01, -0.02, 0.03),
        round('#efe3cd', [0.005, 0.07], [0.005, 0.006, 0.01], [Math.PI / 2, 1.2, 0], 8),
        lump('#efe3cd', 0.009, [0.036, 0.007, 0.022]),
        lump('#a85a24', 0.008, [-0.026, 0.006, -0.002]),
      ]);
    case 'garden-salad':
      return merged([
        stain('#cfd58a', 0, 0, 0.034),
        saladBit(1, 0.03, 0.003, 0.02),
        saladBit(3, -0.034, 0, -0.01),
      ]);
    case 'potato-omelette':
      return merged([
        stain('#e5c765', 0.01, 0.012, 0.026),
        lump(EGG.top, 0.007, [-0.02, 0.004, -0.016]),
        lump(EGG.cut, 0.005, [0.034, 0.003, -0.008]),
      ]);
    default:
      return merged([
        stain(SAUCE, 0.012, 0.01, 0.03),
        stain('#c95a34', -0.03, -0.018, 0.018),
        lump('#c98f4a', 0.006, [0.03, 0.003, -0.024]),
        lump('#c98f4a', 0.005, [-0.012, 0.003, 0.034]),
      ]);
  }
}

const stagesOf = new Map<string, readonly Geometry[]>();

/** The serving after each bite; the last one is what stays on the plate. */
export function servingStages(recipeId: string): readonly Geometry[] {
  let stages = stagesOf.get(recipeId);
  if (!stages) {
    const recipe = getRecipe(recipeId)!;
    const bites = SERVINGS[recipe.id](recipe.portions);
    const rest = leftovers(recipe.id);
    stages = [
      ...bites.map((_, taken) => merged(bites.slice(taken).map((bite) => bite.clone()))),
      rest,
    ];
    for (const bite of bites) bite.dispose();
    stagesOf.set(recipeId, stages);
  }
  return stages;
}

// ---------------------------------------------------------------------------
// The whole dish
// ---------------------------------------------------------------------------

export type Vessel = 'board' | 'bowl' | 'platter' | 'tray' | 'disc';

const VESSELS: Readonly<Record<RecipeId, Vessel>> = {
  'ham-baguette': 'board',
  'garden-salad': 'bowl',
  'tomato-pasta': 'bowl',
  'potato-omelette': 'platter',
  'grilled-salmon': 'platter',
  'roast-chicken': 'tray',
  'vegetable-lasagna': 'tray',
  'margherita-pizza': 'disc',
};

export const vesselOf = (recipeId: RecipeId): Vessel => VESSELS[recipeId];

/** Metres across of what is made for so many. */
const sizeFor = (servings: number, small: number, big: number): number =>
  small + ((big - small) * Math.min(servings, 8)) / 8;

const ROUND = { small: 0.1, big: 0.15 } as const;
const TRAY = { halfX: 0.155, halfZ: 0.115, wall: 0.008, height: 0.05 } as const;

/** Where the food rests in each vessel. */
export const VESSEL_FLOOR: Readonly<Record<Vessel, number>> = {
  board: 0.018,
  bowl: 0.01,
  platter: 0.007,
  tray: 0.008,
  disc: 0.006,
};

function vesselGeometry(vessel: Vessel, servings: number): Geometry {
  const radius = sizeFor(servings, ROUND.small, ROUND.big);
  switch (vessel) {
    case 'board':
      return new THREE.BoxGeometry(0.31, 0.018, 0.22).translate(0, 0.009, 0);
    case 'bowl':
      return new THREE.LatheGeometry(
        [
          [0, 0.004],
          [0.45, 0.004],
          [0.48, 0],
          [0.56, 0.006],
          [0.86, 0.04],
          [1, 0.076],
          [0.97, 0.077],
          [0.82, 0.042],
          [0.5, 0.01],
          [0, 0.01],
        ].map(([share, y]) => new THREE.Vector2(share! * radius, y)),
        36,
      );
    case 'platter':
      return plateShape(radius + 0.025, 0.02);
    case 'disc':
      return new THREE.LatheGeometry(
        [
          [0, 0],
          [1, 0],
          [1.03, 0.012],
          [1.01, 0.012],
          [0.98, 0.006],
          [0, 0.006],
        ].map(([share, y]) => new THREE.Vector2(share! * (radius + 0.008), y)),
        36,
      );
    case 'tray': {
      const { halfX, halfZ, wall, height } = TRAY;
      return merged([
        new THREE.BoxGeometry(halfX * 2, 0.008, halfZ * 2).translate(0, 0.004, 0),
        ...[-1, 1].flatMap((side) => [
          new THREE.BoxGeometry(wall, height, halfZ * 2).translate(side * halfX, height / 2, 0),
          new THREE.BoxGeometry(halfX * 2 + wall, height, wall).translate(
            0,
            height / 2,
            side * halfZ,
          ),
          // Handles at both ends.
          new THREE.BoxGeometry(0.03, 0.01, 0.09).translate(
            side * (halfX + 0.016),
            height - 0.008,
            0,
          ),
        ]),
      ]);
    }
  }
}

/** The same for every dish of a size. */
export const dishVessel = (recipeId: RecipeId, servings: number): Geometry =>
  once(`vessel:${VESSELS[recipeId]}:${servings}`, () =>
    vesselGeometry(VESSELS[recipeId], servings),
  );

/** What goes into the vessel as it is, and what is cut or poured over it. */
export interface DishPart {
  readonly main: Geometry | null;
  readonly cut: Geometry | null;
}

const grid = (index: number, columns: number, rows: number, halfX: number, halfZ: number) => ({
  x: -halfX + (halfX * 2 * ((index % columns) + 0.5)) / columns,
  z: -halfZ + (halfZ * 2 * (Math.floor(index / columns) + 0.5)) / rows,
});

function pileParts(
  servings: number,
  each: number,
  height: number,
  bit: (index: number, x: number, y: number, z: number) => Geometry,
): DishPart[] {
  const radius = sizeFor(servings, ROUND.small, ROUND.big) * 0.86;
  const total = servings * each;
  // The last serving is the bottom of the bowl, and the first one that is taken its top.
  return Array.from({ length: servings }, (_, serving) => ({
    main: null,
    cut: merged(
      Array.from({ length: each }, (_unused, piece) => {
        const level = (serving + piece / each) / servings;
        const order = serving * each + piece;
        const [x, z] = spiral((order * 7) % total, total, radius * (0.6 + level * 0.4));
        const slope = Math.hypot(x, z) / radius;
        return bit(order, x, 0.006 + height * level * (1 - slope * slope * 0.45), z);
      }),
    ),
  }));
}

function roundParts(
  servings: number,
  build: (from: number, to: number, radius: number, index: number) => DishPart,
): DishPart[] {
  const radius = sizeFor(servings, ROUND.small, ROUND.big);
  const angle = (Math.PI * 2) / servings;
  return Array.from({ length: servings }, (_, index) => {
    const gap = servings > 1 ? 0.012 : 0;
    return build(index * angle + gap, (index + 1) * angle - gap, radius, index);
  });
}

const DISHES: Readonly<Record<RecipeId, (servings: number) => DishPart[]>> = {
  'ham-baguette': (servings) =>
    Array.from({ length: servings }, (_, index) => {
      // Three side by side, and more on top.
      const layer = Math.floor(index / 3);
      const inLayer = Math.min(3, servings - layer * 3);
      const z = ((index % 3) - (inLayer - 1) / 2) * 0.072;
      return { main: null, cut: merged(baguette(0, layer * 0.058, z)) };
    }),
  'garden-salad': (servings) => pileParts(servings, servings > 4 ? 14 : 20, 0.066, saladBit),
  'tomato-pasta': (servings) =>
    pileParts(servings, servings > 4 ? 16 : 24, 0.062, (index, x, y, z) =>
      index % 9 === 4
        ? lump(SAUCE, 0.018, [x, y, z], { scale: [1.4, 0.5, 1] })
        : index % 23 === 11
          ? basil(x, y + 0.012, z, index)
          : macaroni(index, x, y, z),
    ),
  'potato-omelette': (servings) =>
    roundParts(servings, (from, to, outer) => ({
      main: null,
      cut: sector({ inner: 0, outer, from, to, bottom: 0, top: 0.036 }, EGG),
    })),
  'margherita-pizza': (servings) =>
    roundParts(servings, (from, to, outer, index) => {
      const at = (share: number, radius: number): readonly [number, number] => {
        const angle = from + (to - from) * share;
        return [Math.sin(angle) * radius, Math.cos(angle) * radius];
      };
      const spots = Math.max(2, Math.round(16 / servings));
      const toppings = Array.from({ length: spots }, (_, spot) => {
        const [x, z] = at((spot + 0.5) / spots, outer * (spot % 2 ? 0.42 : 0.7));
        return lump(CHEESE, 0.014, [x, 0.0095, z], { scale: [1.3, 0.22, 1] });
      });
      const [leafX, leafZ] = at(0.4, outer * 0.56);
      const dough = { top: '#e2b877', rim: PIZZA.rim, cut: PIZZA.cut };
      return {
        main: merged([
          sector({ inner: 0, outer: outer * 0.88, from, to, bottom: 0, top: 0.007 }, dough),
          sector({ inner: outer * 0.88, outer, from, to, bottom: 0, top: 0.014 }, dough),
        ]),
        cut: merged([
          sector({ inner: 0, outer: outer * 0.87, from, to, bottom: 0.006, top: 0.0088 }, PIZZA),
          ...toppings,
          basil(leafX, 0.013, leafZ, index),
        ]),
      };
    }),
  'grilled-salmon': (servings) => {
    const radius = sizeFor(servings, ROUND.small, ROUND.big);
    const columns = servings > 2 ? 2 : 1;
    const rows = Math.ceil(servings / columns);
    return Array.from({ length: servings }, (_, index) => {
      const spot = grid(index, columns, rows, radius * (columns > 1 ? 0.84 : 0.4), radius * 0.84);
      const length = columns > 1 ? 0.105 : 0.13;
      const fish = Array.from({ length: 4 }, (_unused, part) =>
        salmonPart(spot.x + ((part - 1.5) * length) / 4, length / 4 + 0.012, spot.z),
      ).flat();
      return {
        main: merged(fish),
        cut: merged(broccoli(spot.x + length * 0.42, spot.z + 0.022, 0.004)),
      };
    });
  },
  'roast-chicken': (servings) => {
    const birds = Math.ceil(servings / 4);
    return Array.from({ length: servings }, (_, index) => {
      const bird = Math.floor(index / 4);
      const place = index % 4;
      const side = place % 2 ? -1 : 1;
      const x = (bird - (birds - 1) / 2) * 0.152;
      // For one or two, each has half a chicken; for more, a leg or a breast.
      const isShared = Math.min(4, servings - bird * 4) > 2;
      const part = isShared ? (place < 2 ? 'breast' : 'leg') : 'both';
      const potatoes = Array.from({ length: 4 }, (_unused, piece) => {
        const spot = grid(
          (index * 4 + piece * 5) % 24,
          8,
          3,
          TRAY.halfX - 0.014,
          TRAY.halfZ - 0.012,
        );
        const isUnderBird = Math.abs(spot.x - x) < 0.065;
        const edge = spot.z >= 0 ? TRAY.halfZ - 0.026 : -TRAY.halfZ + 0.026;
        return potatoWedge(index + piece, spot.x, 0, isUnderBird ? edge : spot.z);
      });
      return { main: merged(chickenHalf(side, part, x, -0.012)), cut: merged(potatoes) };
    });
  },
  'vegetable-lasagna': (servings) => {
    const columns = Math.max(1, Math.ceil(servings / 2));
    const rows = servings > 1 ? 2 : 1;
    const { halfX, halfZ, wall } = TRAY;
    const [width, depth] = [(halfX - wall) * 2, (halfZ - wall) * 2];
    return Array.from({ length: servings }, (_, index) => {
      const { x, z } = grid(index, columns, rows, width / 2, depth / 2);
      const size = [width / columns - 0.003, depth / rows - 0.003] as const;
      return { main: null, cut: merged(lasagnaBlock(x, z, ...size)) };
    });
  },
};

const dishes = new Map<string, readonly DishPart[]>();

/** What each serving of a dish looks like in its vessel. The last ones are taken first. */
export function dishParts(recipeId: RecipeId, servings: number): readonly DishPart[] {
  const key = `${recipeId}:${servings}`;
  let parts = dishes.get(key);
  if (!parts) {
    parts = DISHES[recipeId](servings);
    dishes.set(key, parts);
  }
  return parts;
}

// ---------------------------------------------------------------------------
// In the pan
// ---------------------------------------------------------------------------

/** Radius of the food in a pan or a pot. */
const PAN = 0.1;

/** What is stirred on the hob, or null for what is never there. */
export function panFood(recipeId: RecipeId): Geometry | null {
  const heap = (count: number, bit: (index: number, x: number, z: number) => Geometry) =>
    merged(Array.from({ length: count }, (_, index) => bit(index, ...spiral(index, count, PAN))));
  const build: Partial<Record<RecipeId, () => Geometry>> = {
    'potato-omelette': () =>
      merged([
        round('#e8c14e', [PAN + 0.004, 0.012], [0, 0.006, 0], [0, 0, 0], 32),
        heap(22, (index, x, z) => potatoWedge(index, x * 0.92, 0.002, z * 0.92)),
      ]),
    'tomato-pasta': () =>
      merged([
        round(SAUCE, [PAN + 0.002, 0.016], [0, 0.008, 0], [0, 0, 0], 32),
        heap(40, (index, x, z) => macaroni(index, x * 0.92, 0.019 + (index % 3) * 0.004, z * 0.92)),
      ]),
    'grilled-salmon': () =>
      merged(
        [-0.036, 0.036].flatMap((z) =>
          [-0.045, -0.015, 0.015, 0.045].flatMap((x) => salmonPart(x, 0.042, z)),
        ),
      ),
    'vegetable-lasagna': () =>
      merged([
        round(SAUCE, [PAN + 0.002, 0.014], [0, 0.007, 0], [0, 0, 0], 32),
        heap(30, (index, x, z) =>
          block(
            ['#6f8f3f', '#e07b39', '#d8452f'][index % 3]!,
            [0.014, 0.011, 0.014],
            [x * 0.9, 0.016, z * 0.9],
            [0, index, 0],
          ),
        ),
      ]),
  };
  const make = build[recipeId];
  return make ? once(`pan:${recipeId}`, make) : null;
}

// ---------------------------------------------------------------------------
// What is cut
// ---------------------------------------------------------------------------

/** Something that is cut in slices along its length. */
export interface Ingredient {
  readonly skin: string;
  readonly flesh: string;
  readonly length: number;
  readonly radius: number;
  /** 0 is the same all along and 1 is round, as a tomato. */
  readonly roundness: number;
}

const food = (
  skin: string,
  flesh: string,
  length: number,
  radius: number,
  roundness: number,
): Ingredient => ({ skin, flesh, length, radius, roundness });

const TOMATO = food('#c9341f', '#e2604a', 0.066, 0.034, 1);
const POTATO_RAW = food('#b98f55', '#f0dfa0', 0.1, 0.034, 0.8);
const ONION = food('#c9a15a', '#f4efe0', 0.06, 0.031, 1);
const CARROT = food('#dd7427', '#ee9a4c', 0.16, 0.018, 0.35);
const COURGETTE = food('#3f7d33', '#dfe8b4', 0.17, 0.022, 0.25);
const CUCUMBER = food('#4a8a3a', '#d5e6ac', 0.18, 0.021, 0.2);

export const INGREDIENTS: Readonly<Record<RecipeId, readonly Ingredient[]>> = {
  'ham-baguette': [food(CRUST, '#f3e2bd', 0.25, 0.034, 0.3), TOMATO],
  'garden-salad': [CUCUMBER, TOMATO, ONION],
  'potato-omelette': [POTATO_RAW, POTATO_RAW, ONION],
  'tomato-pasta': [TOMATO, TOMATO, ONION],
  'grilled-salmon': [COURGETTE, CARROT],
  'roast-chicken': [POTATO_RAW, POTATO_RAW, CARROT],
  'vegetable-lasagna': [COURGETTE, CARROT, TOMATO],
  'margherita-pizza': [TOMATO, food('#f6efdc', '#fffaf0', 0.08, 0.034, 0.9)],
};

/** Half thickness of an ingredient at a point of its length, from 0 to 1. */
export function radiusAt({ radius, roundness }: Ingredient, along: number): number {
  const round_ = Math.sqrt(Math.max(0, 1 - (along * 2 - 1) ** 2));
  const tube = Math.min(1, Math.min(along, 1 - along) * 9 + 0.45);
  return radius * (tube + (Math.max(0.28, round_) - tube) * roundness);
}
