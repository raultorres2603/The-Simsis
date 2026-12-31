/**
 * TASK-096: the simple mesh that moves a garment. Pure geometry, without files.
 *
 * A loose part of a garment (a skirt, a sleeve) is seen as a tube around an axis. Rays from the axis
 * find the fabric, and a grid of places on it is what the game simulates. Every vertex of the part
 * gets its place on that grid as two numbers, `u` around the axis and `v` from the top to the hem,
 * so lining, ruffles and buttons follow the fabric under them. A grid is used, and not the mesh
 * with fewer triangles, because many garments are several layers or dozens of loose pieces.
 */

/** Lines along the axis and rays around it that look for the fabric. */
const LEVELS = 72;
const RAYS = 96;
/** Bind units (centimetres) between the body and a fabric that is not loose. */
const TIGHT_GAP = 1.2;
/** The share of the levels a direction must miss to be the opening of a coat. */
const OPEN_SHARE = 0.55;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a) => {
  const length = Math.hypot(...a);
  return a.map((value) => value / length);
};
const mix = (a, b, t) => a + (b - a) * t;

/** Coordinates around the axis from `from` to `to`; angle 0 points along `front`. */
function axisFrame({ from, to, front }) {
  const span = sub(to, from);
  const length = Math.hypot(...span);
  const along = unit(span);
  const side = unit(cross(along, front));
  const ahead = cross(side, along);
  return {
    length,
    /** `[angle 0..1, distance along the axis 0..1, radius]` */
    locate(point) {
      const offset = sub(point, from);
      const x = dot(offset, ahead);
      const y = dot(offset, side);
      const turn = Math.atan2(y, x) / (2 * Math.PI);
      return [turn < 0 ? turn + 1 : turn, dot(offset, along) / length, Math.hypot(x, y)];
    },
    place(turn, t, radius) {
      const x = Math.cos(turn * 2 * Math.PI) * radius;
      const y = Math.sin(turn * 2 * Math.PI) * radius;
      return from.map((value, k) => value + along[k] * t * length + ahead[k] * x + side[k] * y);
    },
  };
}

/** Where a triangle crosses the plane at `t`, as a segment in the plane; null when it does not. */
function crossing(corners, t) {
  const points = [];
  for (let k = 0; k < 3; k += 1) {
    const [a, b] = [corners[k], corners[(k + 1) % 3]];
    if (a[2] > t === b[2] > t) continue;
    const s = (t - a[2]) / (b[2] - a[2]);
    points.push([mix(a[0], b[0], s), mix(a[1], b[1], s)]);
  }
  return points.length === 2 ? points : null;
}

/** Radius of the innermost fabric for each level and ray; NaN where there is none. */
function sampleRadii(frame, triangles, tMin, tMax) {
  const radii = new Float64Array(LEVELS * RAYS).fill(Infinity);
  const flat = triangles.map((triangle) =>
    triangle.map((point) => {
      const [turn, t, radius] = frame.locate(point);
      const angle = turn * 2 * Math.PI;
      return [Math.cos(angle) * radius, Math.sin(angle) * radius, t];
    }),
  );
  for (let level = 0; level < LEVELS; level += 1) {
    const t = mix(tMin, tMax, (level + 0.5) / LEVELS);
    for (const corners of flat) {
      const segment = crossing(corners, t);
      if (!segment) continue;
      const [[ax, ay], [bx, by]] = segment;
      const start = Math.atan2(ay, ax);
      let sweep = Math.atan2(by, bx) - start;
      if (sweep > Math.PI) sweep -= 2 * Math.PI;
      if (sweep < -Math.PI) sweep += 2 * Math.PI;
      const step = (2 * Math.PI) / RAYS;
      const [low, high] = sweep < 0 ? [start + sweep, start] : [start, start + sweep];
      for (let ray = Math.ceil(low / step); ray * step <= high; ray += 1) {
        const angle = ray * step;
        const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
        const area = dx * (by - ay) - dy * (bx - ax);
        if (Math.abs(area) < 1e-9) continue;
        const radius = (ax * (by - ay) - ay * (bx - ax)) / area;
        const at = level * RAYS + (((ray % RAYS) + RAYS) % RAYS);
        if (radius > 0 && radius < radii[at]) radii[at] = radius;
      }
    }
  }
  return radii.map((radius) => (Number.isFinite(radius) ? radius : NaN));
}

/** The widest run of rays without fabric, as `[first ray, how many]`; null on a closed tube. */
function findOpening(radii) {
  const isEmpty = Array.from({ length: RAYS }, (_, ray) => {
    let missing = 0;
    for (let level = 0; level < LEVELS; level += 1)
      if (Number.isNaN(radii[level * RAYS + ray])) missing += 1;
    return missing > LEVELS * OPEN_SHARE;
  });
  let best = null;
  for (let first = 0; first < RAYS; first += 1) {
    if (!isEmpty[first] || isEmpty[(first + RAYS - 1) % RAYS]) continue;
    let count = 0;
    while (count < RAYS && isEmpty[(first + count) % RAYS]) count += 1;
    if (!best || count > best[1]) best = [first, count];
  }
  return best;
}

function smooth(values, isRing, rounds) {
  let current = values;
  for (let round = 0; round < rounds; round += 1) {
    const last = current.length - 1;
    current = current.map((value, i) => {
      const before = isRing ? current[(i + last) % (last + 1)] : current[Math.max(0, i - 1)];
      const after = isRing ? current[(i + 1) % (last + 1)] : current[Math.min(last, i + 1)];
      return (before + 2 * value + after) / 4;
    });
  }
  return current;
}

/** Edges of an open tube for each level: `[start, end]` in turns, `end` over `start`. */
function openEdges(radii, [first, count]) {
  const middle = first + count / 2;
  const reach = Math.floor(RAYS * 0.45);
  const edge = (level, way) => {
    for (let k = 0; k < reach; k += 1) {
      const ray = Math.round(middle + way * k);
      if (!Number.isNaN(radii[level * RAYS + (((ray % RAYS) + RAYS) % RAYS)])) return k;
    }
    return NaN;
  };
  const side = (way) => {
    const found = Array.from({ length: LEVELS }, (_, level) => edge(level, way));
    return smooth(fill(found), false, 4);
  };
  const [after, before] = [side(1), side(-1)];
  return Array.from({ length: LEVELS }, (_, level) => [
    (middle + after[level]) / RAYS,
    (middle - before[level]) / RAYS + 1,
  ]);
}

/** Gaps take the nearest known value along the list. */
function fill(values) {
  const known = values.flatMap((value, i) => (Number.isNaN(value) ? [] : [i]));
  if (known.length === 0) throw new Error('nothing to fill from');
  return values.map((value, i) =>
    Number.isNaN(value)
      ? values[known.reduce((a, b) => (Math.abs(b - i) < Math.abs(a - i) ? b : a))]
      : value,
  );
}

/**
 * @param part `{ axis: {from, to, front}, columns, rows, triangles, vertices }`: the triangles of
 *   the garment that belong to it, as points, and the vertices that are to follow it.
 * @param gapAt distance from a point to the body.
 * @returns `{ isOpen, columns, rows, places, gaps, coordinates }`, or null when it is tight.
 *   `coordinates` has `[u, v]` in 0..1 for each vertex, or null above the loose part.
 */
export function buildTube(part, gapAt) {
  const { axis, columns, rows, triangles, vertices, isClosed } = part;
  const frame = axisFrame(axis);
  const radii = sampleRadii(frame, triangles, 0, 1);
  const opening = isClosed ? null : findOpening(radii);
  const isOpen = opening !== null && opening[1] >= 3;
  const edges = isOpen ? openEdges(radii, opening) : null;
  const levelOf = (t) => Math.min(LEVELS - 1, Math.max(0, t * LEVELS - 0.5));
  const edgeAt = (t) => {
    if (!edges) return [0, 1];
    const level = levelOf(t);
    const low = Math.floor(level);
    const high = Math.min(LEVELS - 1, low + 1);
    return [0, 1].map((k) => mix(edges[low][k], edges[high][k], level - low));
  };
  const turnAt = (u, t) => {
    const [start, end] = edgeAt(t);
    return mix(start, end, u);
  };
  const lines = isOpen ? columns : columns + 1;
  const uAt = (column) => column / (lines - 1);

  /**
   * The innermost fabric around a place, looking further and further: the folds of a pleat then lie
   * outside the surface that touches the body, and not inside it.
   */
  const radiusAt = (turn, t) => {
    const level = Math.round(levelOf(t));
    const ray = Math.round(turn * RAYS);
    for (let reach = 1; reach < RAYS / 2; reach += 1) {
      let least = Infinity;
      for (let l = Math.max(0, level - reach); l <= Math.min(LEVELS - 1, level + reach); l += 1)
        for (let k = -reach; k <= reach; k += 1)
          least = Math.min(
            least,
            radii[l * RAYS + ((((ray + k) % RAYS) + RAYS) % RAYS)] || Infinity,
          );
      if (least < Infinity) return least;
    }
    throw new Error('no fabric around the axis');
  };

  const isRing = !isOpen;
  // The lowest fabric of each column, so the rows follow a hem that is not level.
  const hem = Array.from({ length: columns }, (_, column) => {
    for (let level = LEVELS - 1; level >= 0; level -= 1) {
      const t = (level + 0.5) / LEVELS;
      const ray = Math.round(turnAt(uAt(column), t) * RAYS);
      for (const k of [0, -1, 1])
        if (!Number.isNaN(radii[level * RAYS + ((((ray + k) % RAYS) + RAYS) % RAYS)]))
          return Math.min(1, t + 0.5 / LEVELS);
    }
    return NaN;
  });
  const hems = smooth(fill(hem), isRing, 1);

  // It starts at the lowest level where the fabric still touches the body.
  let top = 0;
  for (let level = 0; level < LEVELS * 0.8; level += 1) {
    const t = (level + 0.5) / LEVELS;
    const gaps = Array.from({ length: columns }, (_, column) => {
      const turn = turnAt(uAt(column), t);
      return gapAt(frame.place(turn, t, radiusAt(turn, t)));
    }).sort((a, b) => a - b);
    if (gaps[Math.floor(columns * 0.8)] < TIGHT_GAP) top = t;
  }

  const places = [];
  const gaps = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const t = mix(top, Math.max(hems[column], top + 0.02), row / (rows - 1));
      const turn = turnAt(uAt(column), t);
      const point = frame.place(turn, t, radiusAt(turn, t));
      places.push(point);
      gaps.push(gapAt(point));
    }
  }

  const hemAt = (u) => {
    const at = u * (lines - 1);
    const low = Math.floor(at) % columns;
    const high = isRing ? (low + 1) % columns : Math.min(columns - 1, low + 1);
    return Math.max(mix(hems[low], hems[high], at - Math.floor(at)), top + 0.02);
  };
  /** `[u, v]` of a point, or null above the loose part. */
  const coordinatesOf = (point) => {
    const [turn, t] = frame.locate(point);
    if (t < top) return null;
    let u = turn;
    if (isOpen) {
      const [start, end] = edgeAt(Math.min(1, t));
      const width = end - start;
      const from = (((turn - start) % 1) + 1) % 1;
      // Past an edge it belongs to the nearest one.
      u = from <= width ? from / width : from - width < (1 - width) / 2 ? 1 : 0;
    }
    return [u, Math.min(1, (t - top) / (hemAt(u) - top))];
  };
  const gapUnder = (point) => {
    const at = coordinatesOf(point);
    if (!at) return 0;
    const column = Math.round(at[0] * (lines - 1)) % columns;
    return gaps[Math.round(at[1] * (rows - 1)) * columns + column];
  };
  /** How far up from the hem a point is. */
  const aboveHem = (point) => {
    const at = coordinatesOf(point);
    return at ? (hemAt(at[0]) - top) * (1 - at[1]) * frame.length : Infinity;
  };
  const coordinates = vertices.map(coordinatesOf);
  const start = top * frame.length;
  return { isOpen, columns, rows, places, gaps, coordinates, gapUnder, aboveHem, top: start };
}
