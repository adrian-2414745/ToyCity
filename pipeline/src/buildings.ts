import { ClipType, EndType, JoinType, PointInPolygonResult, areaD, areaPathsD, inflatePathsD, pointInPolygonD, reversePathD } from 'clipper2-ts';
import type { PathD, PathsD, PointD } from 'clipper2-ts';
import { bottom, clipToRect, left, MeshBuilder, op, polygonPaths, right, shapePaths, top } from './geometry';
import type { Shape } from './geometry';
import type { OverpassNode, Polygon, Tags } from './osm';
import { project } from './project';

const hex = ['#E8DCC0', '#E6D59A', '#E5B999', '#E0B8B4', '#C9C7C2', '#B9C2C8', '#A8A49C'];
const linear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const palette = hex.map((h) => [1, 3, 5].map((i) => linear(parseInt(h.slice(i, i + 2), 16) / 255)));
const white = [1, 1, 1];
const degree = Math.PI / 180;

const num = (v: string | undefined): number | undefined => {
  const n = v === undefined ? NaN : parseFloat(v);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

function hash(...values: number[]): number {
  let h = 2166136261;
  for (const v of values) {
    h = Math.imul(h ^ (v | 0), 16777619);
    h ^= h >>> 13;
    h = Math.imul(h, 0x5bd1e995);
    h ^= h >>> 15;
  }
  return (h >>> 0) / 4294967296;
}

interface Edge {
  p: PointD;
  d: PointD;
  o: PointD;
  length: number;
  bays: number;
  cut: boolean;
  party: boolean;
  outer: boolean;
  shape: Shape;
  entrances: Set<number>;
}

function simplify(ring: PathD): PathD {
  const points = [...ring];
  let changed = true;
  while (changed && points.length > 3) {
    changed = false;
    for (let i = 0; i < points.length; i++) {
      const a = points[(i + points.length - 1) % points.length];
      const b = points[i];
      const c = points[(i + 1) % points.length];
      if (!a || !b || !c) continue;
      const ux = b.x - a.x, uy = b.y - a.y, vx = c.x - b.x, vy = c.y - b.y;
      const turn = Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy));
      if (Math.hypot(ux, uy) < 0.05 || Math.hypot(vx, vy) < 0.05 || turn < 2 * degree) {
        points.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  return points;
}

function closest(p: PointD, a: PointD, b: PointD): PointD {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return { x: a.x + t * dx, y: a.y + t * dy };
}

function nearestOn(p: PointD, path: PathD): PointD | undefined {
  let best: PointD | undefined;
  let distance = Infinity;
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i], b = path[i + 1];
    if (!a || !b) continue;
    const c = closest(p, a, b);
    const d = Math.hypot(c.x - p.x, c.y - p.y);
    if (d < distance) {
      distance = d;
      best = c;
    }
  }
  return best;
}

const onSide = (p: PointD, q: PointD): boolean =>
  [[p.x, q.x, left], [p.x, q.x, right], [p.y, q.y, bottom], [p.y, q.y, top]].some(([a = 0, b = 0, v = 0]) =>
    Math.abs(a - v) < 1e-6 && Math.abs(b - v) < 1e-6);

const at = (e: Edge, s: number, out: number, y: number): number[] =>
  [e.p.x + e.d.x * s + e.o.x * out, y, -(e.p.y + e.d.y * s + e.o.y * out)];

const cell = (col: number, t: number, v0: number, v1: number): number[] => [col / 8, v0, (col + t) / 8, v1];
const metric = (col: number, width: number, height: number): number[] =>
  cell(col, Math.min(1, width / 3), 1, 1 - Math.min(1, height / 3));

type Face = 'front' | 'back' | 'start' | 'end' | 'top' | 'bottom';
type Extent = [number, number, number, number, number, number];

function box(m: MeshBuilder, e: Edge, [a, b, c, d, e0, e1]: Extent, col: number, faces: Face[]): void {
  const w = b - a, depth = d - c, h = e1 - e0;
  const corners: Record<Face, [number[][], number[]]> = {
    front: [[at(e, a, d, e0), at(e, b, d, e0), at(e, b, d, e1), at(e, a, d, e1)], metric(col, w, h)],
    back: [[at(e, b, c, e0), at(e, a, c, e0), at(e, a, c, e1), at(e, b, c, e1)], metric(col, w, h)],
    end: [[at(e, b, d, e0), at(e, b, c, e0), at(e, b, c, e1), at(e, b, d, e1)], metric(col, depth, h)],
    start: [[at(e, a, c, e0), at(e, a, d, e0), at(e, a, d, e1), at(e, a, c, e1)], metric(col, depth, h)],
    top: [[at(e, a, c, e1), at(e, a, d, e1), at(e, b, d, e1), at(e, b, c, e1)], metric(col, depth, w)],
    bottom: [[at(e, a, c, e0), at(e, b, c, e0), at(e, b, d, e0), at(e, a, d, e0)], metric(col, w, depth)],
  };
  for (const f of faces) m.quad(...corners[f]);
}

function ringWalls(m: MeshBuilder, lower: PathD, upper: PathD, y0: number, y1: number, col: number): void {
  for (let i = 0; i < lower.length; i++) {
    const a = lower[i], b = lower[(i + 1) % lower.length], c = upper[(i + 1) % upper.length], d = upper[i];
    if (!a || !b || !c || !d) continue;
    m.quad([[a.x, y0, -a.y], [b.x, y0, -b.y], [c.x, y1, -c.y], [d.x, y1, -d.y]], cell(col, 1, 1 - y0 / 3, 1 - y1 / 3));
  }
}

function centroid(path: PathD): PointD {
  let area = 0, x = 0, y = 0;
  for (let i = 0; i < path.length; i++) {
    const a = path[i], b = path[(i + 1) % path.length];
    if (!a || !b) continue;
    const cross = a.x * b.y - b.x * a.y;
    area += cross;
    x += (a.x + b.x) * cross;
    y += (a.y + b.y) * cross;
  }
  return { x: x / (3 * area), y: y / (3 * area) };
}

const scaled = (path: PathD, k: number, c: PointD): PathD =>
  path.map((p) => ({ x: c.x + (p.x - c.x) * k, y: c.y + (p.y - c.y) * k }));

function heights(tags: Tags): { height: number; levels: number; plinth: number } {
  const apartments = tags.building === 'apartments';
  const tagged = num(tags['building:levels']);
  const plinth = tags['building:levels:underground'] === undefined ? 0.3 : 0.9;
  const levels = tagged ?? (apartments ? 5 : undefined);
  const height = num(tags.height) ?? (levels === undefined ? (tags.building === 'industrial' ? 6 : 3) : levels * 3);
  return { height, levels: Math.max(1, Math.round(levels ?? (height - plinth) / 3)), plinth };
}

function otherColumn(tags: Tags, bay: number, floor: number): number {
  const b = tags.building;
  if (b === 'industrial') return bay % 3 === 1 ? 1 : 0;
  if (b === 'retail' || b === 'commercial') return floor === 0 ? 2 : 3;
  if (b === 'school' || (b === 'yes' && tags['building:levels'] !== undefined)) return 3;
  return 6;
}

export function buildBuildings(polygons: Polygon[], nodes: OverpassNode[], roadCentres: PathsD, asphalt: PathsD) {
  const bloc = new MeshBuilder();
  const other = new MeshBuilder();
  const roofs = new MeshBuilder();
  const collision = new MeshBuilder();
  const features: { tags: Tags; id: string; height: number; levels: number; tint: string; shapes: Shape[] }[] = [];
  const stats = { buildings: 0, osmEntrances: 0, ruleEntrances: 0, ruleBlocs: 0, skippedEntrances: 0, balconies: 0,
    glazed: 0, towers: 0, skippedTowers: 0, steps: 0, skippedSteps: 0, partyEdges: 0 };
  const entranceNodes = new Map(nodes.filter((n) => n.tags?.entrance !== undefined).map((n) => [n.id, n]));
  const sources = polygons.filter((p) => p.tags.building !== undefined || p.tags.man_made === 'water_tower');
  const footprints = sources.map((p) => ({ id: p.id, paths: polygonPaths(p).filter((path) => areaD(path) > 0) }));

  for (const p of sources) {
    const tags = p.tags;
    const shapes = clipToRect(polygonPaths(p)).map((s) => ({ outer: simplify(s.outer), holes: s.holes.map(simplify) }));
    if (shapes.length === 0) continue;
    const wayId = Number(p.id.slice(1));
    const landmark = tags.man_made;
    if (landmark === 'chimney' || landmark === 'water_tower' || landmark === 'storage_tank') {
      const ring = shapes[0]?.outer ?? [];
      const c = centroid(ring);
      other.color = white;
      roofs.color = white;
      let base = ring;
      if (landmark === 'chimney') {
        const tip = scaled(ring, 0.6, c);
        ringWalls(other, ring, tip, 0, 60, 5);
        roofs.flat({ outer: tip, holes: [] }, 60);
        features.push({ tags, id: p.id, height: 60, levels: 0, tint: '#ffffff', shapes });
      } else if (landmark === 'water_tower') {
        base = scaled(ring, 0.35, c);
        ringWalls(other, base, base, 0, 20, 5);
        ringWalls(other, base, ring, 20, 24, 5);
        ringWalls(other, ring, ring, 24, 32, 5);
        roofs.flat({ outer: ring, holes: [] }, 32);
        features.push({ tags, id: p.id, height: 32, levels: 0, tint: '#ffffff', shapes });
      } else {
        ringWalls(other, ring, ring, 0, 8, 5);
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i], b = ring[(i + 1) % ring.length];
          if (a && b) roofs.triangle([a.x, 8, -a.y], [b.x, 8, -b.y], [c.x, 9, -c.y]);
        }
        features.push({ tags, id: p.id, height: 9, levels: 0, tint: '#ffffff', shapes });
      }
      collision.walls({ outer: base, holes: [] }, 3);
      continue;
    }

    stats.buildings++;
    const apartments = tags.building === 'apartments';
    const { height, levels, plinth } = heights(tags);
    const floorHeight = (height - plinth) / levels;
    const parapet = apartments ? 0.9 : 0.5;
    const paletteIndex = Math.floor(hash(wayId) * 7);
    const tint = tags.building === 'industrial' ? white : palette[paletteIndex] ?? white;
    const mesh = apartments ? bloc : other;
    const blank = apartments ? 4 : 6;
    const others = footprints.filter((f) => f.id !== p.id);

    const edges: Edge[] = [];
    for (const shape of shapes) {
      for (const [r, ring] of [shape.outer, ...shape.holes].entries()) {
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i], b = ring[(i + 1) % ring.length];
          if (!a || !b) continue;
          const length = Math.hypot(b.x - a.x, b.y - a.y);
          const d = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
          const o = { x: d.y, y: -d.x };
          const probe = { x: (a.x + b.x) / 2 + o.x * 0.5, y: (a.y + b.y) / 2 + o.y * 0.5 };
          const party = others.some((f) => f.paths.some((path) => pointInPolygonD(probe, path) === PointInPolygonResult.IsInside));
          if (party) stats.partyEdges++;
          edges.push({ p: a, d, o, length, bays: Math.round(length / 3), cut: onSide(a, b), party, outer: r === 0, shape,
            entrances: new Set() });
        }
      }
    }

    const bay = (e: Edge, s: number): number => Math.max(0, Math.min(e.bays - 1, Math.floor(s / (e.length / e.bays))));
    let matched = 0;
    for (const id of new Set(p.nodes)) {
      const node = entranceNodes.get(id);
      if (!node) continue;
      const point = project(node.lat, node.lon);
      let best: { e: Edge; s: number; distance: number } | undefined;
      for (const e of edges) {
        if (e.bays === 0 || e.cut) continue;
        const q = { x: e.p.x + e.d.x * e.length, y: e.p.y + e.d.y * e.length };
        const c = closest(point, e.p, q);
        const distance = Math.hypot(c.x - point.x, c.y - point.y);
        if (distance <= 0.5 && (!best || distance < best.distance)) {
          best = { e, s: (c.x - e.p.x) * e.d.x + (c.y - e.p.y) * e.d.y, distance };
        }
      }
      if (!best) {
        stats.skippedEntrances++;
        continue;
      }
      best.e.entrances.add(bay(best.e, best.s));
      matched++;
    }
    stats.osmEntrances += matched;

    if (apartments && matched === 0) {
      const candidates = edges.filter((e) => e.outer && e.bays >= 1 && !e.cut && !e.party);
      const mid = (e: Edge): PointD => ({ x: e.p.x + e.d.x * e.length / 2, y: e.p.y + e.d.y * e.length / 2 });
      let road: PathD | undefined;
      let nearest = Infinity;
      for (const path of roadCentres) {
        for (const e of candidates) {
          const m = mid(e);
          const q = nearestOn(m, path);
          const distance = q ? Math.hypot(q.x - m.x, q.y - m.y) : Infinity;
          if (distance < nearest) {
            nearest = distance;
            road = path;
          }
        }
      }
      const longest = (list: Edge[]): Edge | undefined =>
        list.reduce<Edge | undefined>((a, e) => (!a || e.length > a.length ? e : a), undefined);
      const facing = candidates.filter((e) => {
        const m = mid(e);
        const q = road ? nearestOn(m, road) : undefined;
        return q !== undefined && (q.x - m.x) * e.o.x + (q.y - m.y) * e.o.y > 0;
      });
      const chosen = longest(facing) ?? longest(candidates);
      if (chosen) {
        const count = Math.max(1, Math.floor(chosen.length / 20));
        for (let i = 0; i < count; i++) chosen.entrances.add(bay(chosen, (i + 0.5) * chosen.length / count));
        stats.ruleEntrances += chosen.entrances.size;
        stats.ruleBlocs++;
      }
    }

    for (const [k, e] of edges.entries()) {
      const top = height + parapet;
      if (e.bays === 0) {
        mesh.color = tint;
        box(mesh, e, [0, e.length, -1, 0, 0, top], blank, ['front']);
        continue;
      }
      const width = e.length / e.bays;
      const plain = e.cut || e.party || (apartments && e.bays <= 2);
      for (let i = 0; i < e.bays; i++) {
        const s0 = i * width, s1 = s0 + width;
        const entrance = e.entrances.has(i);
        const quad = (y0: number, y1: number, uv: number[]): void => {
          mesh.quad([at(e, s0, 0, y0), at(e, s1, 0, y0), at(e, s1, 0, y1), at(e, s0, 0, y1)], uv);
        };
        mesh.color = white;
        quad(0, plinth, metric(5, 3, plinth));
        mesh.color = tint;
        for (let f = 0; f < levels; f++) {
          const y0 = plinth + f * floorHeight;
          let col: number;
          if (entrance && apartments) col = f === 0 ? 3 : 2;
          else if (entrance && f === 0) col = 4;
          else if (plain) col = blank;
          else if (apartments) col = hash(wayId, k, i, f) < 0.6 ? 0 : 1;
          else col = otherColumn(tags, i, f);
          quad(y0, y0 + floorHeight, cell(col, 1, 1, 0));
        }
        quad(height, top, metric(blank, 3, parapet));

        if (apartments && !plain && !entrance && e.bays >= 4 && i % 2 === 0) {
          const a0 = s0 + 0.15, a1 = s1 - 0.15, b0 = a0 + 0.1, b1 = a1 - 0.1, g = -0.05;
          const cap = (y: number, points: number[][], uv: number[]): void => {
            mesh.quad(points.map(([s = 0, out = 0]) => at(e, s, out, y)), uv);
          };
          for (let f = 1; f < levels; f++) {
            const y = plinth + f * floorHeight;
            mesh.color = white;
            box(mesh, e, [a0 + 0.05, a1 - 0.05, g, 1.05, y, y + 0.15], 5, ['top']);
            box(mesh, e, [a0, a1, g, 1.1, y, y + 0.15], 5, ['bottom']);
            mesh.color = tint;
            box(mesh, e, [a0, a1, 1, 1.1, y, y + 1], 6, ['front']);
            box(mesh, e, [b0, b1, 1, 1.1, y, y + 1], 6, ['back']);
            box(mesh, e, [a0, b0, g, 1.1, y, y + 1], 6, ['start']);
            box(mesh, e, [a0, b0, g, 1, y, y + 1], 6, ['end']);
            box(mesh, e, [b1, a1, g, 1, y, y + 1], 6, ['start']);
            box(mesh, e, [b1, a1, g, 1.1, y, y + 1], 6, ['end']);
            cap(y + 1, [[a0, g], [a0, 1.1], [b0, 1], [b0, g]], metric(6, 1.15, 0.1));
            cap(y + 1, [[b0, 1], [a0, 1.1], [a1, 1.1], [b1, 1]], metric(6, 0.1, a1 - a0));
            cap(y + 1, [[b1, g], [b1, 1], [a1, 1.1], [a1, g]], metric(6, 1.15, 0.1));
            stats.balconies++;
            if (hash(wayId, k, i, f, 7) < 0.5) {
              mesh.color = white;
              const last = f === levels - 1;
              box(mesh, e, [a0, a1, g, 1.1, y + 1, last ? height : y + floorHeight], 7,
                last ? ['front', 'start', 'end', 'top'] : ['front', 'start', 'end']);
              stats.glazed++;
            }
          }
        }

        if (!entrance) continue;
        const target = apartments ? bloc : other;
        target.color = white;
        const canopy = plinth + 2.7;
        box(target, e, [s0 + 0.2, s1 - 0.2, 0, 1.2, canopy - 0.12, canopy], 5, ['front', 'start', 'end', 'top', 'bottom']);
        const steps = plinth >= 0.9 ? 3 : 1;
        const footprint = [at(e, s0 + 0.2, 0, 0), at(e, s1 - 0.2, 0, 0), at(e, s1 - 0.2, steps * 0.3, 0), at(e, s0 + 0.2, steps * 0.3, 0)]
          .map(([x = 0, , z = 0]) => ({ x, y: -z }));
        if (areaPathsD(shapePaths(op(ClipType.Intersection, [footprint], asphalt))) > 0.01) stats.skippedSteps++;
        else {
          for (let j = 0; j < steps; j++) {
            const extent: Extent = [s0 + 0.2, s1 - 0.2, 0, (steps - j) * 0.3, j * 0.15, (j + 1) * 0.15];
            box(target, e, extent, 5, ['front', 'start', 'end', 'top']);
          }
          box(collision, e, [s0 + 0.2, s1 - 0.2, 0, steps * 0.3, 0, 0.3], 5, ['front', 'start', 'end', 'top']);
          stats.steps++;
        }
        if (!apartments || levels < 9) continue;
        const centre = (s0 + s1) / 2;
        const tower = [at(e, centre - 1.5, -0.5, 0), at(e, centre + 1.5, -0.5, 0), at(e, centre + 1.5, -4.5, 0), at(e, centre - 1.5, -4.5, 0)]
          .map(([x = 0, , z = 0]) => ({ x, y: -z }));
        if (areaPathsD(shapePaths(op(ClipType.Difference, [tower], shapePaths([e.shape])))) > 0.01) {
          stats.skippedTowers++;
          continue;
        }
        bloc.color = tint;
        box(bloc, e, [centre - 1.5, centre + 1.5, -4.5, -0.5, height, height + 3], 4, ['front', 'back', 'start', 'end']);
        roofs.color = white;
        roofs.flat({ outer: tower, holes: [] }, height + 3);
        stats.towers++;
      }
    }

    roofs.color = white;
    for (const shape of shapes) {
      roofs.flat(shape, height);
      const inset = inflatePathsD(shapePaths([shape]), -0.25, JoinType.Miter, EndType.Polygon);
      for (const ring of inset) roofs.walls({ outer: reversePathD(ring), holes: [] }, height + parapet, height);
      for (const cap of op(ClipType.Difference, shapePaths([shape]), inset)) roofs.flat(cap, height + parapet);
      collision.walls(shape, 3);
    }
    const [r = 1, g = 1, b = 1] = tint;
    const srgb = (c: number): string =>
      Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0');
    features.push({ tags, id: p.id, height, levels, tint: `#${srgb(r)}${srgb(g)}${srgb(b)}`, shapes });
  }
  return { bloc, other, roofs, collision, features, stats };
}
