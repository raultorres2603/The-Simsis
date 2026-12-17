import * as THREE from 'three';
import {
  jointOf,
  limbCoordinate,
  limbPath,
  torsoCoordinate,
  type BodyRig,
  type PartSource,
  type RigBone,
  type Side,
} from './bodyRig';
import {
  FABRICS,
  type BottomSpec,
  type GarmentSpec,
  type ShoeSpec,
  type TopSpec,
} from './garmentCatalog';
import {
  MeshBuilder,
  SLOT,
  WeightDonor,
  emitBox,
  emitDisc,
  emitLoft,
  fitRings,
  ringFrame,
  ringPoint,
  type FittedRing,
  type LoftRing,
  type Slot,
} from './garmentGeometry';
import type { WardrobeQuality } from './wardrobeQuality';

/**
 * TASK-059 garment builder.
 *
 * A garment is one new SkinnedMesh on the character's own skeleton, built from:
 * 1. the original garment surface (kept where the new garment covers it, pushed
 *    out by the fabric thickness for outer layers),
 * 2. skin fill: the original surface pulled in and shaded as skin where the new
 *    garment is shorter (short sleeves on a long-sleeve body, shorts, skirts),
 * 3. lofted extensions fitted to the measured body (longer sleeves and legs,
 *    boot shafts) with seams, elbow and knee folds and hem turn-backs,
 * 4. construction details: ribbed cuffs, hems and collars, hoods, zips,
 *    buttons, snaps, belts with buckles, cargo pockets and soles.
 * Skin weights come from the nearest body or garment vertices, so it deforms
 * with every existing clip. Results are cached per model, item and tier.
 */

export interface PendantSpec {
  readonly bone: RigBone;
  /** Attachment point in bind space. */
  readonly origin: THREE.Vector3;
  readonly length: number;
  readonly radius: number;
}

export interface SkirtRest {
  readonly columns: number;
  readonly rows: number;
  /** Rest particles in bind space, row-major from the waist down. */
  readonly rest: Float32Array;
  /** Thigh capsule radius in metres. */
  readonly legRadius: number;
}

export interface GarmentBuild {
  readonly geometry: THREE.BufferGeometry;
  /** Metres covered by one unit of the original UVs (for the base fabric repeat). */
  readonly baseMetresPerUv: number;
  readonly pendants: readonly PendantSpec[];
  readonly skirt: SkirtRest | null;
  readonly triangles: number;
}

const EASE_METRES = 0.006;
const SKIN_INSET_METRES = 0.0025;

const cache = new Map<string, GarmentBuild>();

export function garmentCacheKey(rig: BodyRig, specKey: string, quality: WardrobeQuality): string {
  return `${rig.key}|${specKey}|${quality.garmentSegments}|${quality.garmentRingsPerMetre}|${quality.clothColumns}x${quality.clothRows}`;
}

/** Builds (or reuses) the geometry of one garment slot. */
export function buildGarment(
  rig: BodyRig,
  spec: GarmentSpec,
  specKey: string,
  quality: WardrobeQuality,
): GarmentBuild | null {
  const key = garmentCacheKey(rig, specKey, quality);
  const cached = cache.get(key);
  if (cached) return cached;
  const build = new GarmentWorkshop(rig, quality).build(spec);
  if (build) cache.set(key, build);
  return build;
}

/** Drops every cached garment build (tests). */
export function clearGarmentCache(): void {
  for (const build of cache.values()) build.geometry.dispose();
  cache.clear();
}

export function garmentCacheSize(): number {
  return cache.size;
}

interface Region {
  readonly chain: 'arm' | 'leg' | 'torso';
  readonly side: Side | null;
  readonly coord: number;
}

class GarmentWorkshop {
  private readonly upm: number;
  private readonly builder = new MeshBuilder();
  private readonly donor: WeightDonor;
  private readonly paths: Record<'arm' | 'leg', Record<Side, THREE.Vector3[]>>;
  private readonly pendants: PendantSpec[] = [];
  private skirt: SkirtRest | null = null;
  private baseMetresPerUv = 0.5;

  constructor(
    private readonly rig: BodyRig,
    private readonly quality: WardrobeQuality,
  ) {
    this.upm = rig.unitsPerMetre;
    const sources = [...rig.parts.values()]
      .filter((source) => source.part !== 'hair' && source.part !== 'eyes')
      .map((source) => ({ geometry: source.geometry }));
    this.donor = new WeightDonor(sources, 0.03 * this.upm);
    this.paths = {
      arm: { Left: limbPath(rig, 'arm', 'Left'), Right: limbPath(rig, 'arm', 'Right') },
      leg: { Left: limbPath(rig, 'leg', 'Left'), Right: limbPath(rig, 'leg', 'Right') },
    };
  }

  build(spec: GarmentSpec): GarmentBuild | null {
    const ok =
      spec.kind === 'top'
        ? this.buildTop(spec)
        : spec.kind === 'bottom'
          ? this.buildBottom(spec)
          : this.buildShoes(spec);
    if (!ok || this.builder.triangleCount() === 0) return null;
    const geometry = this.builder.build();
    return {
      geometry,
      baseMetresPerUv: this.baseMetresPerUv,
      pendants: this.pendants,
      skirt: this.skirt,
      triangles: this.builder.triangleCount(),
    };
  }

  // -------------------------------------------------------------------------
  // Regions
  // -------------------------------------------------------------------------

  private regionOf(point: THREE.Vector3, bone: number): Region {
    const chain = this.rig.chainOf[bone] ?? 0;
    const sideCode = this.rig.sideOf[bone] ?? 0;
    const side: Side | null = sideCode === 1 ? 'Left' : sideCode === 2 ? 'Right' : null;
    if (chain === 1 && side) {
      return { chain: 'arm', side, coord: limbCoordinate(this.paths.arm[side], point) };
    }
    if (chain === 2 && side) {
      return { chain: 'leg', side, coord: limbCoordinate(this.paths.leg[side], point) };
    }
    return { chain: 'torso', side: null, coord: torsoCoordinate(this.rig, point) };
  }

  /** Per-vertex regions of a source part (cached on the instance). */
  private regions(source: PartSource): Region[] {
    const position = source.geometry.getAttribute('position');
    const point = new THREE.Vector3();
    const out: Region[] = [];
    for (let i = 0; i < position.count; i += 1) {
      point.fromBufferAttribute(position, i);
      out.push(this.regionOf(point, source.dominant[i]!));
    }
    return out;
  }

  /** Bind-space sample points of the given parts that match `accept`. */
  private samples(
    parts: readonly PartSource[],
    accept: (region: Region, point: THREE.Vector3) => boolean,
  ): Float32Array {
    const out: number[] = [];
    const point = new THREE.Vector3();
    for (const source of parts) {
      const position = source.geometry.getAttribute('position');
      const regions = this.regions(source);
      for (let i = 0; i < position.count; i += 1) {
        point.fromBufferAttribute(position, i);
        if (accept(regions[i]!, point)) out.push(point.x, point.y, point.z);
      }
    }
    return new Float32Array(out);
  }

  private part(name: 'skin' | 'top' | 'bottom' | 'shoes'): PartSource | null {
    return this.rig.parts.get(name) ?? null;
  }

  // -------------------------------------------------------------------------
  // Original surface: keep, push out, pull in as skin, or drop
  // -------------------------------------------------------------------------

  private copyRegion(
    source: PartSource,
    classify: (region: Region, centroid: THREE.Vector3) => { slot: Slot; offset: number } | null,
  ): void {
    const geometry = source.geometry;
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const uv = geometry.getAttribute('uv');
    const skinIndex = geometry.getAttribute('skinIndex');
    const skinWeight = geometry.getAttribute('skinWeight');
    const index = geometry.getIndex();
    const regions = this.regions(source);
    const triangles = index ? index.count / 3 : position.count / 3;
    const remap = new Map<string, number>();
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const p = new THREE.Vector3();
    const n = new THREE.Vector3();
    const centroid = new THREE.Vector3();
    let uvRatioSum = 0;
    let uvRatioCount = 0;

    const vertexFor = (i: number, slot: Slot, offset: number): number => {
      const key = `${i}:${slot}`;
      const existing = remap.get(key);
      if (existing !== undefined) return existing;
      p.fromBufferAttribute(position, i);
      n.fromBufferAttribute(normal, i).normalize();
      p.addScaledVector(n, offset * this.upm);
      const created = this.builder.addVertex(p, n, uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0, 1, {
        index: [
          skinIndex.getComponent(i, 0),
          skinIndex.getComponent(i, 1),
          skinIndex.getComponent(i, 2),
          skinIndex.getComponent(i, 3),
        ],
        weight: [
          skinWeight.getComponent(i, 0),
          skinWeight.getComponent(i, 1),
          skinWeight.getComponent(i, 2),
          skinWeight.getComponent(i, 3),
        ],
      });
      remap.set(key, created);
      return created;
    };

    for (let t = 0; t < triangles; t += 1) {
      const ia = index ? index.getX(t * 3) : t * 3;
      const ib = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const ic = index ? index.getX(t * 3 + 2) : t * 3 + 2;
      a.fromBufferAttribute(position, ia);
      b.fromBufferAttribute(position, ib);
      c.fromBufferAttribute(position, ic);
      centroid.copy(a).add(b).add(c).divideScalar(3);
      // The triangle belongs to the region of its most common dominant chain.
      const region = [regions[ia]!, regions[ib]!, regions[ic]!].sort(
        (x, y) => chainRank(x) - chainRank(y),
      )[1]!;
      const centroidRegion: Region =
        region.chain === 'torso'
          ? { ...region, coord: torsoCoordinate(this.rig, centroid) }
          : {
              ...region,
              coord: limbCoordinate(this.paths[region.chain][region.side!], centroid),
            };
      const decision = classify(centroidRegion, centroid);
      if (!decision) continue;
      this.builder.triangle(
        decision.slot,
        vertexFor(ia, decision.slot, decision.offset),
        vertexFor(ib, decision.slot, decision.offset),
        vertexFor(ic, decision.slot, decision.offset),
      );
      if (uv && decision.slot === SLOT.base) {
        const edge = a.distanceTo(b) / this.upm;
        const uvEdge = Math.hypot(uv.getX(ia) - uv.getX(ib), uv.getY(ia) - uv.getY(ib));
        if (uvEdge > 1e-5 && edge > 1e-5) {
          uvRatioSum += edge / uvEdge;
          uvRatioCount += 1;
        }
      }
    }
    if (uvRatioCount > 0) this.baseMetresPerUv = uvRatioSum / uvRatioCount;
  }

  private maxCoord(source: PartSource, chain: 'arm' | 'leg' | 'torso'): number {
    let max = -Infinity;
    for (const region of this.regions(source)) {
      if (region.chain === chain) max = Math.max(max, region.coord);
    }
    return max;
  }

  private minCoord(source: PartSource, chain: 'arm' | 'leg' | 'torso'): number {
    let min = Infinity;
    for (const region of this.regions(source)) {
      if (region.chain === chain) min = Math.min(min, region.coord);
    }
    return min;
  }

  // -------------------------------------------------------------------------
  // Lofts
  // -------------------------------------------------------------------------

  /** Stations along a limb between two coordinates. */
  private limbStations(chain: 'arm' | 'leg', side: Side, from: number, to: number) {
    const path = this.paths[chain][side];
    const at = (coord: number) => {
      const segment = Math.min(path.length - 2, Math.max(0, Math.floor(coord)));
      const t = coord - segment;
      return path[segment]!.clone().lerp(path[segment + 1]!, t);
    };
    const start = at(from);
    const end = at(to);
    const lengthMetres = this.coordLength(chain, side, from, to);
    const rings = Math.max(3, Math.ceil(lengthMetres * this.quality.garmentRingsPerMetre) + 1);
    const stations: { point: THREE.Vector3; tangent: THREE.Vector3; arc: number; coord: number }[] =
      [];
    let arc = 0;
    let previous = start;
    for (let r = 0; r < rings; r += 1) {
      const coord = from + ((to - from) * r) / (rings - 1);
      const point = at(coord);
      const ahead = at(Math.min(path.length - 1 - 1e-3, coord + 0.08 * Math.sign(to - from)));
      const behind = at(Math.max(0, coord - 0.08 * Math.sign(to - from)));
      const tangent = ahead.sub(behind).normalize();
      arc += point.distanceTo(previous);
      previous = point;
      stations.push({ point, tangent, arc, coord });
    }
    void end;
    return stations;
  }

  private coordLength(chain: 'arm' | 'leg', side: Side, from: number, to: number): number {
    const path = this.paths[chain][side];
    let length = 0;
    const steps = 12;
    let previous: THREE.Vector3 | null = null;
    for (let i = 0; i <= steps; i += 1) {
      const coord = from + ((to - from) * i) / steps;
      const segment = Math.min(path.length - 2, Math.max(0, Math.floor(coord)));
      const point = path[segment]!.clone().lerp(path[segment + 1]!, coord - segment);
      if (previous) length += point.distanceTo(previous);
      previous = point;
    }
    return length / this.upm;
  }

  /**
   * A sleeve, trouser leg or boot shaft: rings fitted to `parts` around the limb
   * between `from` and `to`, pushed out by `ease` metres, with folds and a hem
   * turn-back at the open end.
   */
  private limbLoft(options: {
    chain: 'arm' | 'leg';
    side: Side;
    from: number;
    to: number;
    parts: readonly PartSource[];
    ease: number;
    slot: Slot;
    shade?: number;
    folds?: boolean;
    seams?: readonly number[];
    hemAtEnd?: boolean;
    flare?: number;
    /**
     * Ease at `from`, ramping to `ease` over 0.12 of the limb, so a loft that
     * continues a copied sleeve or leg starts flush with it (no ledge).
     */
    easeStart?: number;
  }): FittedRing[] {
    const { chain, side, from, to } = options;
    const stations = this.limbStations(chain, side, from, to);
    const lo = Math.min(from, to) - 0.12;
    const hi = Math.max(from, to) + 0.12;
    const samples = this.samples(
      options.parts,
      (region) =>
        region.chain === chain && region.side === side && region.coord >= lo && region.coord <= hi,
    );
    const fallback = (chain === 'arm' ? 0.045 : 0.07) * this.upm;
    const fitted = fitRings(
      stations,
      samples,
      this.quality.garmentSegments,
      Math.max(0.018 * this.upm, (0.75 * this.upm) / this.quality.garmentRingsPerMetre),
      fallback,
    );
    const rings: LoftRing[] = fitted.map((ring, i) => {
      const coord = stations[i]!.coord;
      const radii = Float32Array.from(ring.radii);
      let scale = 1;
      if (options.folds) {
        // Compression folds at the elbow or knee and stacking above the wrist or ankle.
        const joint = Math.exp(-(((coord - 1) / 0.14) ** 2));
        const stack = coord > 1.7 ? Math.min(1, (coord - 1.7) / 0.2) : 0;
        const wave = Math.sin((ring.arc / this.upm) * ((Math.PI * 2) / 0.04));
        scale += 0.045 * joint * wave + 0.03 * stack * wave;
      }
      const flare = options.flare ? options.flare * ((coord - from) / (to - from || 1)) : 0;
      const ease =
        options.easeStart === undefined
          ? options.ease
          : options.easeStart +
            (options.ease - options.easeStart) * Math.min(1, Math.abs(coord - from) / 0.12);
      for (let s = 0; s < radii.length; s += 1) {
        radii[s] = (radii[s]! + ease * this.upm) * scale * (1 + flare);
      }
      return { frame: ring.frame, radii, v: ring.arc / this.upm, shade: options.shade ?? 1 };
    });
    if (options.hemAtEnd !== false) appendHemTurn(rings, 0.004 * this.upm, 0.012 * this.upm);
    emitLoft(this.builder, rings, this.donor, {
      slot: options.slot,
      unitsPerMetre: this.upm,
      seams: options.seams,
      seamDepth: 0.0015 * this.upm,
    });
    return fitted;
  }

  /** A band around the torso between two torso coordinates (hem, collar, waistband, belt). */
  private torsoBand(options: {
    from: number;
    to: number;
    parts: readonly PartSource[];
    ease: number;
    slot: Slot;
    shade: number;
    flareTop?: number;
    ribs?: boolean;
  }): FittedRing[] {
    const hips = jointOf(this.rig, 'Hips');
    const neck = jointOf(this.rig, 'Neck');
    const yAt = (coord: number) => hips.y + (neck.y - hips.y) * coord;
    const rings = Math.max(
      3,
      Math.ceil(Math.abs(yAt(options.to) - yAt(options.from)) / this.upm / 0.012) + 1,
    );
    const stations = Array.from({ length: rings }, (_, r) => {
      const coord = options.from + ((options.to - options.from) * r) / (rings - 1);
      return {
        point: new THREE.Vector3(0, yAt(coord), hips.z),
        tangent: new THREE.Vector3(0, Math.sign(options.to - options.from) || 1, 0),
        arc: Math.abs(yAt(coord) - yAt(options.from)),
      };
    });
    const lo = Math.min(options.from, options.to) - 0.1;
    const hi = Math.max(options.from, options.to) + 0.1;
    const samples = this.samples(
      options.parts,
      (region) => region.chain === 'torso' && region.coord >= lo && region.coord <= hi,
    );
    const fitted = fitRings(
      stations,
      samples,
      Math.max(16, this.quality.garmentSegments + 4),
      0.015 * this.upm,
      0.16 * this.upm,
    );
    const loft: LoftRing[] = fitted.map((ring, i) => {
      const radii = Float32Array.from(ring.radii);
      const t = i / (fitted.length - 1);
      for (let s = 0; s < radii.length; s += 1) {
        const rib = options.ribs ? 1 + 0.012 * Math.sin(s * Math.PI) : 1;
        radii[s] = (radii[s]! + (options.ease + (options.flareTop ?? 0) * t) * this.upm) * rib;
      }
      return { frame: ring.frame, radii, v: ring.arc / this.upm, shade: options.shade };
    });
    appendHemTurn(loft, 0.003 * this.upm, 0.008 * this.upm);
    emitLoft(this.builder, loft, this.donor, { slot: options.slot, unitsPerMetre: this.upm });
    return fitted;
  }

  /**
   * A binding along the open neckline of `source`: the boundary edges of its
   * torso triangles above `minCoord`. Each edge gets a thick lip and a band
   * `width` metres down the garment, so the edge reads as a sewn rib instead
   * of a paper-thin cut.
   */
  private necklineTrim(
    source: PartSource,
    minCoord: number,
    shell: number,
    width: number,
    slot: Slot,
    shade: number,
  ): void {
    const geometry = source.geometry;
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const skinIndex = geometry.getAttribute('skinIndex');
    const skinWeight = geometry.getAttribute('skinWeight');
    const index = geometry.getIndex();
    const regions = this.regions(source);
    const triangles = index ? index.count / 3 : position.count / 3;
    const quantum = 0.0005 * this.upm;
    const keyOf = (i: number) =>
      `${Math.round(position.getX(i) / quantum)},${Math.round(position.getY(i) / quantum)},${Math.round(position.getZ(i) / quantum)}`;
    // Boundary edges: used by exactly one triangle (welded by position across UV seams).
    const edges = new Map<string, { a: number; b: number; count: number; third: number }>();
    for (let t = 0; t < triangles; t += 1) {
      const ids = [0, 1, 2].map((k) => (index ? index.getX(t * 3 + k) : t * 3 + k));
      for (let k = 0; k < 3; k += 1) {
        const a = ids[k]!;
        const b = ids[(k + 1) % 3]!;
        const ka = keyOf(a);
        const kb = keyOf(b);
        const key = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
        const entry = edges.get(key);
        if (entry) entry.count += 1;
        else edges.set(key, { a, b, count: 1, third: ids[(k + 2) % 3]! });
      }
    }
    const pa = new THREE.Vector3();
    const pb = new THREE.Vector3();
    const pc = new THREE.Vector3();
    const na = new THREE.Vector3();
    const nb = new THREE.Vector3();
    const down = new THREE.Vector3();
    const skinOf = (i: number) => ({
      index: [0, 1, 2, 3].map((k) => skinIndex.getComponent(i, k)) as [
        number,
        number,
        number,
        number,
      ],
      weight: [0, 1, 2, 3].map((k) => skinWeight.getComponent(i, k)) as [
        number,
        number,
        number,
        number,
      ],
    });
    const oriented = (a: number, b: number, c: number, d: number, facing: THREE.Vector3) => {
      // Quad a-b-c-d; flip the winding so the face looks along `facing`.
      const p0 = this.builder.positionOf(a);
      const e1 = this.builder.positionOf(b).sub(p0);
      const e2 = this.builder.positionOf(d).sub(p0);
      const flip = e1.cross(e2).dot(facing) < 0;
      if (flip) {
        this.builder.triangle(slot, a, d, b);
        this.builder.triangle(slot, b, d, c);
      } else {
        this.builder.triangle(slot, a, b, d);
        this.builder.triangle(slot, b, c, d);
      }
    };
    const firstVertex = this.builder.vertexCount;
    for (const edge of edges.values()) {
      if (edge.count !== 1) continue;
      const ra = regions[edge.a]!;
      const rb = regions[edge.b]!;
      if (
        ra.chain !== 'torso' ||
        rb.chain !== 'torso' ||
        ra.coord < minCoord ||
        rb.coord < minCoord
      )
        continue;
      pa.fromBufferAttribute(position, edge.a);
      pb.fromBufferAttribute(position, edge.b);
      pc.fromBufferAttribute(position, edge.third);
      na.fromBufferAttribute(normal, edge.a).normalize();
      nb.fromBufferAttribute(normal, edge.b).normalize();
      // "Down the garment": from the edge toward the triangle's third corner, in the surface.
      const mid = pa.clone().add(pb).multiplyScalar(0.5);
      const along = pb.clone().sub(pa).normalize();
      down.copy(pc).sub(mid);
      down.addScaledVector(along, -down.dot(along)).normalize();
      const outer = (shell + 0.0035) * this.upm;
      const inner = -0.0015 * this.upm;
      const band = width * this.upm;
      const skinA = skinOf(edge.a);
      const skinB = skinOf(edge.b);
      const vertex = (
        p: THREE.Vector3,
        n: THREE.Vector3,
        out: number,
        drop: number,
        s: typeof skinA,
        u: number,
        v: number,
        tone: number,
      ) =>
        this.builder.addVertex(
          p.clone().addScaledVector(n, out).addScaledVector(down, drop),
          n,
          u,
          v,
          tone,
          s,
        );
      const u0 = 0;
      const u1 = pa.distanceTo(pb) / this.upm;
      const lipA = vertex(pa, na, inner, 0, skinA, u0, 0, shade * 0.7);
      const lipB = vertex(pb, nb, inner, 0, skinB, u1, 0, shade * 0.7);
      const edgeA = vertex(pa, na, outer, 0, skinA, u0, 0.004, shade);
      const edgeB = vertex(pb, nb, outer, 0, skinB, u1, 0.004, shade);
      const bandA = vertex(pa, na, outer * 0.8, band, skinA, u0, 0.004 + width, shade * 0.92);
      const bandB = vertex(pb, nb, outer * 0.8, band, skinB, u1, 0.004 + width, shade * 0.92);
      // The lip faces into the opening; the band faces away from the body.
      oriented(lipA, lipB, edgeB, edgeA, down.clone().negate());
      oriented(edgeA, edgeB, bandB, bandA, na.clone().add(nb));
    }
    this.builder.recomputeNormals(firstVertex, this.builder.vertexCount);
  }

  /** Front-centre surface points of the torso between two coordinates. */
  private frontLine(parts: readonly PartSource[], from: number, to: number, out: number) {
    const hips = jointOf(this.rig, 'Hips');
    const neck = jointOf(this.rig, 'Neck');
    const yAt = (coord: number) => hips.y + (neck.y - hips.y) * coord;
    const count = Math.max(4, Math.round((yAt(to) - yAt(from)) / this.upm / 0.025));
    const stations = Array.from({ length: count }, (_, i) => {
      const coord = from + ((to - from) * i) / (count - 1);
      return {
        point: new THREE.Vector3(0, yAt(coord), hips.z),
        tangent: new THREE.Vector3(0, 1, 0),
        arc: 0,
      };
    });
    const samples = this.samples(
      parts,
      (region) =>
        region.chain === 'torso' && region.coord >= from - 0.1 && region.coord <= to + 0.1,
    );
    const rings = fitRings(stations, samples, 24, 0.015 * this.upm, 0.16 * this.upm, false);
    return rings.map((ring) => {
      const radius = ring.radii[0]! + out * this.upm;
      return {
        point: ringPoint(ring.frame, 0, radius),
        normal: ring.frame.u.clone(),
      };
    });
  }

  // -------------------------------------------------------------------------
  // Tops
  // -------------------------------------------------------------------------

  private buildTop(spec: TopSpec): boolean {
    const top = this.part('top');
    const body = this.part('skin');
    if (!top || !body) return false;
    const fabric = FABRICS[spec.fabric];
    const sourceSleeve = this.maxCoord(top, 'arm');
    const sleeve = spec.sleeve < 0 ? sourceSleeve : spec.sleeve;
    const extend = sleeve > sourceSleeve + 0.05;
    const crop = sleeve < sourceSleeve - 0.05;
    const loftFrom = extend ? Math.max(0.12, Math.min(sourceSleeve - 0.12, 0.45)) : sleeve;
    const shell = spec.outer ? fabric.thickness + EASE_METRES : 0;
    const sleeveSlot = spec.sleeveFabric ? SLOT.accent : SLOT.base;
    const sleeveLoftSlot = spec.sleeveFabric ? SLOT.accent : SLOT.loft;

    this.copyRegion(top, (region) => {
      if (region.chain !== 'arm') return { slot: SLOT.base, offset: shell };
      if (crop && region.coord > sleeve) return { slot: SLOT.skin, offset: -SKIN_INSET_METRES };
      if (extend && region.coord > loftFrom + 0.06) return null; // under the new sleeve
      return { slot: sleeveSlot, offset: shell };
    });

    const sleeveParts = [top, body];
    for (const side of ['Left', 'Right'] as const) {
      if (extend) {
        this.limbLoft({
          chain: 'arm',
          side,
          from: loftFrom,
          to: sleeve,
          parts: sleeveParts,
          ease: EASE_METRES + shell,
          easeStart: shell,
          slot: sleeveLoftSlot,
          folds: true,
          seams: [Math.PI],
          hemAtEnd: spec.cuffs === 'hem' || spec.cuffs === 'none',
        });
      }
      const end = sleeve;
      if (spec.cuffs === 'rib') {
        this.limbLoft({
          chain: 'arm',
          side,
          from: end - 0.13,
          to: end,
          parts: sleeveParts,
          ease: EASE_METRES + shell + 0.002,
          slot: spec.trim ? SLOT.accent : SLOT.loft,
          shade: 0.82,
        });
      } else if (spec.cuffs === 'rolled') {
        this.limbLoft({
          chain: 'arm',
          side,
          from: end - 0.1,
          to: end,
          parts: sleeveParts,
          ease: EASE_METRES + shell + 0.006,
          slot: SLOT.loft,
          shade: 0.9,
        });
      } else if (spec.cuffs === 'hem' && !extend) {
        this.limbLoft({
          chain: 'arm',
          side,
          from: end - 0.08,
          to: end,
          parts: sleeveParts,
          ease: shell + 0.0015,
          slot: SLOT.loft,
          shade: 0.93,
        });
      }
    }

    const torsoParts = [top];
    const hem = this.minCoord(top, 'torso');
    const neck = this.maxCoord(top, 'torso');
    const trimSlot = spec.trim ? SLOT.accent : SLOT.loft;
    if (spec.hemBand) {
      this.torsoBand({
        from: hem - 0.01,
        to: hem + 0.09,
        parts: torsoParts,
        ease: shell + 0.003,
        slot: trimSlot,
        shade: 0.84,
        ribs: true,
      });
    }
    if (spec.collar === 'rib') {
      // The rib binds the source neckline itself (crew or V), not a ring at shoulder height.
      this.necklineTrim(top, (hem + neck) / 2, shell, 0.016, trimSlot, 0.85);
    } else if (spec.collar === 'shirt') {
      this.torsoBand({
        from: neck - 0.04,
        to: neck + 0.09,
        parts: [top, body],
        ease: 0.004,
        slot: SLOT.loft,
        shade: 0.96,
        flareTop: 0.016,
      });
    }

    if (spec.hood) this.buildHood(top, neck, shell);
    if (spec.closure !== 'none') this.buildClosure(spec, top, hem, neck, shell);
    return true;
  }

  private buildHood(top: PartSource, neckCoord: number, shell: number): void {
    const hips = jointOf(this.rig, 'Hips');
    const neckJoint = jointOf(this.rig, 'Neck');
    const coord = neckCoord - 0.05;
    const y = hips.y + (neckJoint.y - hips.y) * coord;
    const stations = [
      { point: new THREE.Vector3(0, y, neckJoint.z), tangent: new THREE.Vector3(0, 1, 0), arc: 0 },
    ];
    const samples = this.samples(
      [top],
      (region) => region.chain === 'torso' && Math.abs(region.coord - coord) < 0.08,
    );
    const ring = fitRings(stations, samples, 24, 0.02 * this.upm, 0.12 * this.upm)[0]!;
    // The fitted ring spans the shoulders at this height; the folded hood only
    // sits on the trapezius around the neck, so cap it to a neck-base ellipse.
    const direction = new THREE.Vector3();
    const neckRadius = (angle: number, bin: number) => {
      direction.copy(ringPoint(ring.frame, angle, 1)).sub(ring.frame.center);
      const ellipse =
        this.upm / Math.hypot(direction.x / 0.1, direction.z / 0.085, direction.y / 0.085);
      return Math.min(ring.radii[bin]!, ellipse);
    };
    const segments = Math.max(8, Math.round(this.quality.garmentSegments * 0.6));
    const steps = Math.max(10, Math.round(this.quality.garmentSegments * 0.9));
    const rings: LoftRing[] = [];
    const startAngle = 0.55;
    const endAngle = Math.PI * 2 - 0.55;
    let arc = 0;
    let previous: THREE.Vector3 | null = null;
    for (let i = 0; i <= steps; i += 1) {
      const angle = startAngle + ((endAngle - startAngle) * i) / steps;
      const bin = Math.floor((angle / (Math.PI * 2)) * ring.radii.length) % ring.radii.length;
      const back = Math.max(0, -Math.cos(angle)); // 1 at the back, 0 at the sides
      const tube = (0.014 + 0.03 * back ** 1.5) * this.upm;
      const radius = neckRadius(angle, bin) + shell * this.upm + tube * 0.75;
      const center = ringPoint(ring.frame, angle, radius);
      center.y += tube * 0.35 + back * 0.012 * this.upm;
      const tangent = ringPoint(ring.frame, angle + 0.01, radius).sub(
        ringPoint(ring.frame, angle - 0.01, radius),
      );
      if (previous) arc += center.distanceTo(previous);
      previous = center.clone();
      const taper = Math.min(1, i / 2, (steps - i) / 2) * 0.6 + 0.4;
      const radii = new Float32Array(segments).fill(tube * taper);
      rings.push({ frame: ringFrame(center, tangent), radii, v: arc / this.upm, shade: 0.95 });
    }
    emitLoft(this.builder, rings, this.donor, { slot: SLOT.loft, unitsPerMetre: this.upm });
    // Drawstrings hang from both sides of the front opening.
    for (const sign of [1, -1]) {
      const origin = ringPoint(
        ring.frame,
        sign * 0.42,
        neckRadius(sign * 0.42, sign > 0 ? 3 : ring.radii.length - 3) + (shell + 0.004) * this.upm,
      );
      this.pendants.push({ bone: 'Spine2', origin, length: 0.15, radius: 0.0032 });
    }
  }

  private buildClosure(
    spec: TopSpec,
    top: PartSource,
    hem: number,
    neck: number,
    shell: number,
  ): void {
    const line = this.frontLine([top], hem + 0.02, neck - 0.06, shell + 0.002);
    if (line.length < 2) return;
    const up = new THREE.Vector3();
    const side = new THREE.Vector3();
    if (spec.closure === 'zip') {
      for (let i = 0; i + 1 < line.length; i += 1) {
        const a = line[i]!;
        const b = line[i + 1]!;
        const center = a.point.clone().add(b.point).multiplyScalar(0.5);
        up.subVectors(b.point, a.point);
        const length = up.length();
        up.normalize();
        const z = a.normal.clone().add(b.normal).normalize();
        side.crossVectors(up, z).normalize();
        const zRefined = new THREE.Vector3().crossVectors(side, up).normalize();
        emitBox(
          this.builder,
          SLOT.hardware,
          center,
          { x: side, y: up, z: zRefined },
          { x: 0.011 * this.upm, y: length * 1.02, z: 0.003 * this.upm },
          this.donor,
        );
      }
      // Pull tab near the top.
      const tab = line[line.length - 2]!;
      emitBox(
        this.builder,
        SLOT.hardware,
        tab.point.clone().addScaledVector(tab.normal, 0.004 * this.upm),
        {
          x: new THREE.Vector3(1, 0, 0),
          y: new THREE.Vector3(0, 1, 0),
          z: new THREE.Vector3(0, 0, 1),
        },
        { x: 0.008 * this.upm, y: 0.022 * this.upm, z: 0.003 * this.upm },
        this.donor,
      );
      return;
    }
    // Buttons or snaps on a placket strip.
    for (let i = 0; i + 1 < line.length; i += 1) {
      const a = line[i]!;
      const b = line[i + 1]!;
      const center = a.point.clone().add(b.point).multiplyScalar(0.5);
      up.subVectors(b.point, a.point);
      const length = up.length();
      up.normalize();
      const z = a.normal.clone().add(b.normal).normalize();
      side.crossVectors(up, z).normalize();
      emitBox(
        this.builder,
        spec.trim ? SLOT.accent : SLOT.loft,
        center,
        { x: side, y: up, z: new THREE.Vector3().crossVectors(side, up).normalize() },
        { x: 0.026 * this.upm, y: length * 1.02, z: 0.0018 * this.upm },
        this.donor,
        0.94,
      );
    }
    const spacing = spec.closure === 'snaps' ? 0.075 : 0.085;
    let travelled = spacing * 0.5 * this.upm;
    for (let i = 0; i + 1 < line.length; i += 1) {
      const a = line[i]!;
      const b = line[i + 1]!;
      const segment = a.point.distanceTo(b.point);
      while (travelled <= segment) {
        const t = travelled / segment;
        const point = a.point.clone().lerp(b.point, t);
        const normal = a.normal.clone().lerp(b.normal, t).normalize();
        emitDisc(
          this.builder,
          SLOT.hardware,
          point.addScaledVector(normal, 0.0018 * this.upm),
          normal,
          (spec.closure === 'snaps' ? 0.0065 : 0.0055) * this.upm,
          0.0016 * this.upm,
          this.donor,
        );
        travelled += spacing * this.upm;
      }
      travelled -= segment;
    }
  }

  // -------------------------------------------------------------------------
  // Bottoms
  // -------------------------------------------------------------------------

  private buildBottom(spec: BottomSpec): boolean {
    const bottom = this.part('bottom');
    const body = this.part('skin');
    if (!bottom || !body) return false;
    const sourceLeg = this.maxCoord(bottom, 'leg');
    const leg = spec.leg < 0 ? sourceLeg : spec.leg;
    const extend = leg > sourceLeg + 0.05;
    const crop = leg < sourceLeg - 0.05;
    const loftFrom = extend ? Math.max(0.55, Math.min(sourceLeg - 0.15, 1.2)) : leg;

    this.copyRegion(bottom, (region) => {
      if (region.chain !== 'leg') return { slot: SLOT.base, offset: 0 };
      if (crop && region.coord > leg) return { slot: SLOT.skin, offset: -SKIN_INSET_METRES };
      if (extend && region.coord > loftFrom + 0.06) return null;
      return { slot: SLOT.base, offset: 0 };
    });

    const legParts = [bottom, body];
    const shoes = this.part('shoes');
    for (const side of ['Left', 'Right'] as const) {
      const outer = side === 'Left' ? -Math.PI / 2 : Math.PI / 2;
      if (extend) {
        this.limbLoft({
          chain: 'leg',
          side,
          from: loftFrom,
          to: leg,
          parts: shoes ? [...legParts, shoes] : legParts,
          ease: EASE_METRES + 0.004,
          easeStart: 0.001,
          slot: SLOT.loft,
          folds: true,
          seams: spec.crease ? [outer, -outer] : [outer, -outer],
          hemAtEnd: spec.hem !== 'cuffed',
          flare: 0.04,
        });
      }
      if (spec.hem === 'cuffed') {
        this.limbLoft({
          chain: 'leg',
          side,
          from: leg - 0.11,
          to: leg,
          parts: shoes ? [...legParts, shoes] : legParts,
          ease: EASE_METRES + 0.011,
          slot: SLOT.loft,
          shade: 0.88,
        });
      } else if (crop) {
        this.limbLoft({
          chain: 'leg',
          side,
          from: leg - 0.07,
          to: leg,
          parts: legParts,
          ease: 0.003,
          slot: SLOT.loft,
          shade: 0.92,
        });
      }
      if (spec.pockets === 'cargo') this.cargoPocket(side, legParts);
      if (spec.sideStripe) this.sideStripe(side, legParts, Math.min(leg, sourceLeg) - 0.05);
    }

    const waist = this.maxCoord(bottom, 'torso');
    if (spec.belt) this.buildBelt(bottom, waist);
    if (spec.skirt) this.buildSkirt(spec, bottom, body, waist);
    return true;
  }

  private surfaceAt(
    chain: 'leg' | 'arm',
    side: Side,
    coord: number,
    angle: number,
    parts: readonly PartSource[],
    out: number,
  ) {
    const stations = this.limbStations(chain, side, coord - 0.05, coord + 0.05);
    const middle = stations[Math.floor(stations.length / 2)]!;
    const samples = this.samples(
      parts,
      (region) =>
        region.chain === chain && region.side === side && Math.abs(region.coord - coord) < 0.2,
    );
    const ring = fitRings(
      [middle],
      samples,
      this.quality.garmentSegments,
      0.03 * this.upm,
      0.07 * this.upm,
    )[0]!;
    const bin =
      Math.floor(
        ((((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2)) *
          ring.radii.length,
      ) % ring.radii.length;
    const radius = ring.radii[bin]! + out * this.upm;
    const point = ringPoint(ring.frame, angle, radius);
    const normal = ring.frame.u
      .clone()
      .multiplyScalar(Math.cos(angle))
      .addScaledVector(ring.frame.v, Math.sin(angle))
      .normalize();
    return { point, normal, tangent: ring.frame.tangent.clone() };
  }

  private cargoPocket(side: Side, parts: readonly PartSource[]): void {
    const angle = side === 'Left' ? -Math.PI / 2 + 0.25 : Math.PI / 2 - 0.25;
    const pocket = this.surfaceAt('leg', side, 0.62, angle, parts, EASE_METRES + 0.016);
    const down = pocket.tangent.clone().normalize();
    const across = new THREE.Vector3().crossVectors(pocket.normal, down).normalize();
    emitBox(
      this.builder,
      SLOT.loft,
      pocket.point,
      { x: across, y: down, z: pocket.normal },
      { x: 0.12 * this.upm, y: 0.15 * this.upm, z: 0.022 * this.upm },
      this.donor,
      0.95,
    );
    // Flap with two snaps.
    const flapCenter = pocket.point
      .clone()
      .addScaledVector(down, -0.068 * this.upm)
      .addScaledVector(pocket.normal, 0.012 * this.upm);
    emitBox(
      this.builder,
      SLOT.loft,
      flapCenter,
      { x: across, y: down, z: pocket.normal },
      { x: 0.128 * this.upm, y: 0.04 * this.upm, z: 0.006 * this.upm },
      this.donor,
      0.86,
    );
    for (const offset of [-0.035, 0.035]) {
      emitDisc(
        this.builder,
        SLOT.hardware,
        flapCenter
          .clone()
          .addScaledVector(across, offset * this.upm)
          .addScaledVector(pocket.normal, 0.003 * this.upm),
        pocket.normal,
        0.005 * this.upm,
        0.0015 * this.upm,
        this.donor,
      );
    }
  }

  private sideStripe(side: Side, parts: readonly PartSource[], end: number): void {
    const angle = side === 'Left' ? -Math.PI / 2 : Math.PI / 2;
    const steps = 6;
    let previous: ReturnType<GarmentWorkshop['surfaceAt']> | null = null;
    for (let i = 0; i <= steps; i += 1) {
      const coord = 0.08 + ((end - 0.08) * i) / steps;
      const at = this.surfaceAt('leg', side, coord, angle, parts, 0.0012);
      if (previous) {
        const center = previous.point.clone().add(at.point).multiplyScalar(0.5);
        const along = at.point.clone().sub(previous.point);
        const length = along.length();
        along.normalize();
        const normal = previous.normal.clone().add(at.normal).normalize();
        const across = new THREE.Vector3().crossVectors(normal, along).normalize();
        emitBox(
          this.builder,
          SLOT.accent,
          center,
          { x: across, y: along, z: new THREE.Vector3().crossVectors(across, along).normalize() },
          { x: 0.014 * this.upm, y: length * 1.04, z: 0.0012 * this.upm },
          this.donor,
        );
      }
      previous = at;
    }
  }

  private buildBelt(bottom: PartSource, waist: number): void {
    const rings = this.torsoBand({
      from: waist - 0.085,
      to: waist - 0.02,
      parts: [bottom],
      ease: 0.0045,
      slot: SLOT.accent,
      shade: 1,
    });
    const ring = rings[Math.floor(rings.length / 2)]!;
    const front = ringPoint(ring.frame, 0, ring.radii[0]! + 0.009 * this.upm);
    emitBox(
      this.builder,
      SLOT.hardware,
      front,
      {
        x: new THREE.Vector3(1, 0, 0),
        y: new THREE.Vector3(0, 1, 0),
        z: new THREE.Vector3(0, 0, 1),
      },
      { x: 0.05 * this.upm, y: 0.038 * this.upm, z: 0.006 * this.upm },
      this.donor,
    );
    // Belt loops.
    for (const angle of [0.75, -0.75, 1.9, -1.9, Math.PI]) {
      const bin =
        Math.floor((((angle + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2)) * ring.radii.length) %
        ring.radii.length;
      const point = ringPoint(ring.frame, angle, ring.radii[bin]! + 0.0075 * this.upm);
      const normal = ring.frame.u
        .clone()
        .multiplyScalar(Math.cos(angle))
        .addScaledVector(ring.frame.v, Math.sin(angle));
      const across = new THREE.Vector3(0, 1, 0).cross(normal).normalize();
      emitBox(
        this.builder,
        SLOT.loft,
        point,
        { x: across, y: new THREE.Vector3(0, 1, 0), z: normal },
        { x: 0.011 * this.upm, y: 0.05 * this.upm, z: 0.003 * this.upm },
        this.donor,
        0.9,
      );
    }
  }

  private buildSkirt(spec: BottomSpec, bottom: PartSource, body: PartSource, waist: number): void {
    const skirt = spec.skirt!;
    const hips = jointOf(this.rig, 'Hips');
    const neck = jointOf(this.rig, 'Neck');
    const waistY = hips.y + (neck.y - hips.y) * (waist - 0.03);
    const columns = this.quality.clothColumns;
    const rows = this.quality.clothRows;
    const samples = this.samples([bottom, body], (region, point) => {
      return (
        point.y <= waistY + 0.02 * this.upm &&
        point.y >= waistY - (skirt.length + 0.05) * this.upm &&
        (region.chain === 'torso' || (region.chain === 'leg' && region.coord < 1.1))
      );
    });
    const stations = Array.from({ length: rows }, (_, r) => ({
      point: new THREE.Vector3(0, waistY - (skirt.length * this.upm * r) / (rows - 1), hips.z),
      tangent: new THREE.Vector3(0, -1, 0),
      arc: 0,
    }));
    const fitted = fitRings(stations, samples, columns, 0.03 * this.upm, 0.22 * this.upm, false);
    const rest = new Float32Array(columns * rows * 3);
    const running = new Float32Array(columns).fill(0);
    const point = new THREE.Vector3();
    for (let r = 0; r < rows; r += 1) {
      const t = r / (rows - 1);
      const ring = fitted[r]!;
      for (let c = 0; c < columns; c += 1) {
        // Columns run around the skirt; angle 0 is the front.
        const angle = (c / columns) * Math.PI * 2;
        const bin = c % ring.radii.length;
        const fit = ring.radii[bin]! + (EASE_METRES + 0.006) * this.upm;
        running[c] = Math.max(running[c]!, fit);
        const pleat = skirt.pleats > 0 ? 1 + 0.035 * Math.sqrt(t) * (c % 2 === 0 ? 1 : -1) : 1;
        const radius =
          running[c]! * (1 + skirt.flare * t * t * 0.6 + skirt.flare * t * 0.25) * pleat;
        ringPoint(ring.frame, angle, radius, point);
        point.toArray(rest, (r * columns + c) * 3);
      }
    }
    // Waistband over the pinned row.
    this.torsoBand({
      from: waist - 0.075,
      to: waist - 0.005,
      parts: [bottom],
      ease: 0.007,
      slot: SLOT.accent,
      shade: 0.9,
    });
    const thigh = this.surfaceAt('leg', 'Left', 0.3, 0, [bottom, body], 0);
    const legCenter = limbPath(this.rig, 'leg', 'Left')[0]!
      .clone()
      .lerp(limbPath(this.rig, 'leg', 'Left')[1]!, 0.3);
    const legRadius = Math.max(0.05, thigh.point.distanceTo(legCenter) / this.upm);
    this.skirt = { columns, rows, rest, legRadius };
  }

  // -------------------------------------------------------------------------
  // Shoes
  // -------------------------------------------------------------------------

  private buildShoes(spec: ShoeSpec): boolean {
    const shoes = this.part('shoes');
    const body = this.part('skin');
    if (!shoes || !body) return false;
    shoes.geometry.computeBoundingBox();
    const floor = shoes.geometry.boundingBox!.min.y;
    const soleTop = floor + spec.soleHeight * this.upm;
    this.copyRegion(shoes, (_region, centroid) => ({
      slot: centroid.y < soleTop ? SLOT.accent : SLOT.base,
      offset: 0,
    }));
    if (spec.shaft !== undefined) {
      for (const side of ['Left', 'Right'] as const) {
        this.limbLoft({
          chain: 'leg',
          side,
          from: 2.02,
          to: spec.shaft,
          parts: [body, shoes],
          ease: 0.007,
          slot: SLOT.loft,
          seams: [side === 'Left' ? -Math.PI / 2 : Math.PI / 2],
        });
        // Padded collar at the top of the shaft.
        this.limbLoft({
          chain: 'leg',
          side,
          from: spec.shaft + 0.06,
          to: spec.shaft - 0.005,
          parts: [body],
          ease: 0.012,
          slot: SLOT.accent,
          shade: 0.8,
        });
      }
    }
    return true;
  }
}

function chainRank(region: Region): number {
  return region.chain === 'torso' ? 0 : region.chain === 'arm' ? 1 : 2;
}

/**
 * Appends a hem turn-back at the open end: the cloth edge folds inward by its
 * thickness and runs back inside, so a sleeve or trouser end reads as a real
 * hem instead of a paper-thin tube.
 */
function appendHemTurn(rings: LoftRing[], thickness: number, depth: number): void {
  const last = rings[rings.length - 1];
  if (!last) return;
  const inner = Float32Array.from(last.radii, (r) => Math.max(r * 0.5, r - thickness));
  rings.push({ ...last, radii: inner, shade: last.shade * 0.7 });
  const backCenter = last.frame.center.clone().addScaledVector(last.frame.tangent, -depth);
  rings.push({
    frame: { ...last.frame, center: backCenter },
    radii: Float32Array.from(inner),
    v: last.v - depth,
    shade: last.shade * 0.55,
  });
}
