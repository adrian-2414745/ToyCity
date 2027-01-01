import { areaD, reversePathD } from 'clipper2-ts';
import type { PathD, PathsD, PointD } from 'clipper2-ts';
import { bottom, left, MeshBuilder, right, top } from './geometry';
import type { Line, Tags } from './osm';
import { project } from './project';

const LAYER_HEIGHT = 6;
const SLOPE = 0.06;
const THICKNESS = 1;
const SPACING = 5;
const CUT_WALL = 2;

export const isElevated = (tags: Tags): boolean =>
  Number(tags.layer ?? 0) > 0 || (tags.bridge !== undefined && tags.bridge !== 'no');

interface Station {
  p: PointD;
  h: number;
}

interface Deck {
  line: Line;
  half: number;
  road: boolean;
  vertices: number[];
}

function clipSegment(a: PointD, b: PointD): [number, number] | undefined {
  let t0 = 0, t1 = 1;
  const dx = b.x - a.x, dy = b.y - a.y;
  for (const [p, q] of [[-dx, a.x - left], [dx, right - a.x], [-dy, a.y - bottom], [dy, top - a.y]] as const) {
    if (p === 0) {
      if (q < 0) return undefined;
      continue;
    }
    const r = q / p;
    if (p < 0) t0 = Math.max(t0, r);
    else t1 = Math.min(t1, r);
  }
  return t1 - t0 > 1e-9 ? [t0, t1] : undefined;
}

function intersect(a: PointD, b: PointD, c: PointD, d: PointD): [number, number] | undefined {
  const rx = b.x - a.x, ry = b.y - a.y, sx = d.x - c.x, sy = d.y - c.y;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-12) return undefined;
  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / den;
  const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [t, u] : undefined;
}

const onBoundary = (p: PointD): boolean =>
  [p.x - left, right - p.x, p.y - bottom, top - p.y].some((v) => Math.abs(v) < 1e-6);

function face(m: MeshBuilder, [a = [], b = [], c = [], d = []]: number[][], want: number[]): void {
  const ux = (b[0] ?? 0) - (a[0] ?? 0), uy = (b[1] ?? 0) - (a[1] ?? 0), uz = (b[2] ?? 0) - (a[2] ?? 0);
  const vx = (c[0] ?? 0) - (a[0] ?? 0), vy = (c[1] ?? 0) - (a[1] ?? 0), vz = (c[2] ?? 0) - (a[2] ?? 0);
  const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  const dot = (n[0] ?? 0) * (want[0] ?? 0) + (n[1] ?? 0) * (want[1] ?? 0) + (n[2] ?? 0) * (want[2] ?? 0);
  if (dot >= 0) {
    m.triangle(a, b, c);
    m.triangle(a, c, d);
  } else {
    m.triangle(a, c, b);
    m.triangle(a, d, c);
  }
}

export function buildBridges(lines: Line[], halfWidth: (tags: Tags) => number | undefined, isRoad: (tags: Tags) => boolean,
  roadY: number, asphalt: MeshBuilder, concrete: MeshBuilder) {
  const sides = new MeshBuilder();
  const blocking = new MeshBuilder();
  const low: PathsD = [];
  const footprint: PathsD = [];
  const points: PointD[] = [];
  const target: number[] = [];
  const grade: boolean[] = [];
  const links: [number, number][][] = [];
  const keys = new Map<string, number>();
  const gradeRoad = new Set<number>();
  const gradeAny = new Set<number>();
  for (const line of lines) {
    if (isElevated(line.tags) || Number(line.tags.layer ?? 0) < 0 || halfWidth(line.tags) === undefined) continue;
    for (const id of line.nodes) {
      gradeAny.add(id);
      if (isRoad(line.tags)) gradeRoad.add(id);
    }
  }
  const vertex = (key: string, p: PointD, h: number, atGrade: boolean): number => {
    const found = keys.get(key);
    if (found !== undefined) {
      target[found] = Math.min(target[found] ?? h, h);
      grade[found] = (grade[found] ?? false) || atGrade;
      return found;
    }
    const index = points.length;
    keys.set(key, index);
    points.push(p);
    target.push(h);
    grade.push(atGrade);
    links.push([]);
    return index;
  };
  const decks: Deck[] = [];
  for (const line of lines) {
    const half = halfWidth(line.tags);
    if (!isElevated(line.tags) || half === undefined) continue;
    const road = isRoad(line.tags);
    const height = LAYER_HEIGHT * Math.max(1, Number(line.tags.layer ?? 1));
    const gradeSet = road ? gradeRoad : gradeAny;
    const path = line.points.map(({ lat, lon }) => project(lat, lon));
    const vertices: number[] = [];
    for (const [i, p] of path.entries()) {
      const id = line.nodes[i] ?? -1;
      const index = vertex(`n${String(id)}`, p, height, gradeSet.has(id));
      const previous = vertices.at(-1);
      const from = previous === undefined ? undefined : points[previous];
      if (previous !== undefined && from) {
        const length = Math.hypot(p.x - from.x, p.y - from.y);
        if (length < 1e-3) continue;
        const count = Math.ceil(length / SPACING);
        let last = previous;
        for (let k = 1; k <= count; k++) {
          const next = k === count ? index :
            vertex(`${line.id}:${String(i)}:${String(k)}`, { x: from.x + (p.x - from.x) * k / count, y: from.y + (p.y - from.y) * k / count }, height, false);
          links[last]?.push([next, length / count]);
          links[next]?.push([last, length / count]);
          vertices.push(next);
          last = next;
        }
      } else vertices.push(index);
    }
    decks.push({ line, half, road, vertices });
  }

  const h = target.map((t, i) => (grade[i] ? 0 : t));
  let changed = true;
  while (changed) {
    changed = false;
    for (const [i, list] of links.entries()) {
      for (const [j, d] of list) {
        const limit = (h[j] ?? 0) + SLOPE * d;
        if (limit < (h[i] ?? 0) - 1e-9) {
          h[i] = limit;
          changed = true;
        }
      }
    }
  }

  const stats = { ways: decks.length, maxHeight: 0, minUnderside: Infinity, minDeckGap: Infinity };
  const gradeLines = lines.filter((line) => !isElevated(line.tags) && Number(line.tags.layer ?? 0) >= 0 && halfWidth(line.tags) !== undefined)
    .map((line) => ({ nodes: new Set(line.nodes), path: line.points.map(({ lat, lon }) => project(lat, lon)) }));
  const segments: { a: Station; b: Station; deck: Deck }[] = [];
  for (const deck of decks) {
    const stations = deck.vertices.map((i) => ({ p: points[i] ?? { x: 0, y: 0 }, h: h[i] ?? 0 }));
    const pieces: Station[][] = [];
    let piece: Station[] = [];
    for (let k = 0; k + 1 < stations.length; k++) {
      const a = stations[k], b = stations[k + 1];
      if (!a || !b) continue;
      const t = clipSegment(a.p, b.p);
      if (!t) {
        if (piece.length > 1) pieces.push(piece);
        piece = [];
        continue;
      }
      const at = (u: number): Station => ({ p: { x: a.p.x + (b.p.x - a.p.x) * u, y: a.p.y + (b.p.y - a.p.y) * u }, h: a.h + (b.h - a.h) * u });
      if (t[0] > 0 || piece.length === 0) {
        if (piece.length > 1) pieces.push(piece);
        piece = [at(t[0])];
      }
      piece.push(at(t[1]));
      if (t[1] < 1) {
        pieces.push(piece);
        piece = [];
      }
    }
    if (piece.length > 1) pieces.push(piece);

    const surface = deck.road ? asphalt : concrete;
    for (const list of pieces) {
      const normal = (i: number): PointD => {
        const a = list[i]?.p, b = list[i + 1]?.p;
        if (!a || !b) return { x: 0, y: 0 };
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        return { x: -(b.y - a.y) / length, y: (b.x - a.x) / length };
      };
      const edges = list.map((s, i) => {
        const n0 = i > 0 ? normal(i - 1) : normal(i);
        const n1 = i + 1 < list.length ? normal(i) : normal(i - 1);
        const sum = { x: n0.x + n1.x, y: n0.y + n1.y };
        const length = Math.hypot(sum.x, sum.y) || 1;
        const n = { x: sum.x / length, y: sum.y / length };
        const scale = deck.half / Math.max(0.5, n.x * n1.x + n.y * n1.y);
        const y = roadY + s.h;
        stats.maxHeight = Math.max(stats.maxHeight, s.h);
        return { l: { x: s.p.x + n.x * scale, y: s.p.y + n.y * scale }, r: { x: s.p.x - n.x * scale, y: s.p.y - n.y * scale }, y,
          base: Math.max(roadY, y - THICKNESS) };
      });
      const v = (p: PointD, y: number): number[] => [p.x, y, -p.y];
      for (let i = 0; i + 1 < edges.length; i++) {
        const e0 = edges[i], e1 = edges[i + 1], s0 = list[i], s1 = list[i + 1];
        if (!e0 || !e1 || !s0 || !s1) continue;
        segments.push({ a: s0, b: s1, deck });
        const n = normal(i);
        face(surface, [v(e0.l, e0.y), v(e1.l, e1.y), v(e1.r, e1.y), v(e0.r, e0.y)], [0, 1, 0]);
        face(sides, [v(e0.l, e0.base), v(e1.l, e1.base), v(e1.r, e1.base), v(e0.r, e0.base)], [0, -1, 0]);
        for (const [p0, p1, sign] of [[e0.l, e1.l, 1], [e0.r, e1.r, -1]] as const) {
          const quad = [v(p0, e0.base), v(p1, e1.base), v(p1, e1.y), v(p0, e0.y)];
          face(sides, quad, [n.x * sign, 0, -n.y * sign]);
          face(blocking, quad, [n.x * sign, 0, -n.y * sign]);
        }
        const quad: PathD = [e0.l, e1.l, e1.r, e0.r];
        const ring = areaD(quad) > 0 ? quad : reversePathD(quad);
        footprint.push(ring);
        if (Math.min(s0.h, s1.h) < 2) low.push(ring);
      }
      for (const [i, j] of [[0, 1], [edges.length - 1, edges.length - 2]] as const) {
        const e = edges[i], s = list[i], o = list[j];
        if (!e || !s || !o || !onBoundary(s.p)) continue;
        const quad = [v(e.l, e.y), v(e.r, e.y), v(e.r, e.y + CUT_WALL), v(e.l, e.y + CUT_WALL)];
        face(blocking, quad, [o.p.x - s.p.x, 0, -(o.p.y - s.p.y)]);
      }
    }
  }

  const underside = (s: { a: Station; b: Station }, t: number): number => Math.max(0, s.a.h + (s.b.h - s.a.h) * t - THICKNESS);
  for (const s of segments) {
    for (const g of gradeLines) {
      if (s.deck.line.nodes.some((id) => g.nodes.has(id)) && Math.min(s.a.h, s.b.h) === 0) continue;
      for (let k = 0; k + 1 < g.path.length; k++) {
        const c = g.path[k], d = g.path[k + 1];
        if (!c || !d) continue;
        const hit = intersect(s.a.p, s.b.p, c, d);
        if (hit) stats.minUnderside = Math.min(stats.minUnderside, underside(s, hit[0]));
      }
    }
    for (const o of segments) {
      if (o.deck === s.deck || s.deck.line.nodes.some((id) => o.deck.line.nodes.includes(id))) continue;
      const hit = intersect(s.a.p, s.b.p, o.a.p, o.b.p);
      if (!hit) continue;
      const hs = s.a.h + (s.b.h - s.a.h) * hit[0], ho = o.a.h + (o.b.h - o.a.h) * hit[1];
      stats.minDeckGap = Math.min(stats.minDeckGap, Math.abs(hs - ho) - THICKNESS);
    }
  }
  return { sides, blocking, low, footprint, stats };
}
