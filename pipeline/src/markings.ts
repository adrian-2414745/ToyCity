import { ClipType, areaD, reversePathD } from 'clipper2-ts';
import type { PathD, PathsD, PointD } from 'clipper2-ts';
import { MeshBuilder, op, shapePaths } from './geometry';
import type { Shape } from './geometry';
import type { Line, OverpassNode, Tags } from './osm';
import { axis, buffer, halfWidth, isRoad, pathOf, rectangle, roadType, roadY } from './roads';
import { isElevated } from './bridges';

const LINE_WIDTH = 0.15;
const DASH = 3;
const GAP = 6;
const STRIPE = 0.5;
const STRIPE_GAP = 0.5;
const STRIPE_LENGTH = 4;
const STRIPE_MARGIN = 0.25;
const JUNCTION_MARGIN = 1;
const HEIGHT = 0.02;

const positive = (path: PathD): PathD => (areaD(path) > 0 ? path : reversePathD(path));
const count = (value: string | undefined): number | undefined => {
  const n = Number(value);
  return value !== undefined && Number.isInteger(n) && n > 0 ? n : undefined;
};

function clean(path: PathD): PathD {
  return path.filter((p, i) => {
    const previous = path[i - 1];
    return !previous || Math.hypot(p.x - previous.x, p.y - previous.y) > 1e-3;
  });
}

function offset(path: PathD, s: number): PathD {
  const normal = (i: number): PointD => {
    const a = path[i], b = path[i + 1];
    if (!a || !b) return { x: 0, y: 0 };
    const d = axis(a, b);
    return { x: -d.y, y: d.x };
  };
  return path.map((p, i) => {
    const n0 = i > 0 ? normal(i - 1) : normal(i);
    const n1 = i + 1 < path.length ? normal(i) : normal(i - 1);
    const sum = { x: n0.x + n1.x, y: n0.y + n1.y };
    const length = Math.hypot(sum.x, sum.y) || 1;
    const n = { x: sum.x / length, y: sum.y / length };
    const scale = s / Math.max(0.5, n.x * n1.x + n.y * n1.y);
    return { x: p.x + n.x * scale, y: p.y + n.y * scale };
  });
}

function ribbons(path: PathD, dashed: boolean): PathsD {
  const out: PathsD = [];
  let start = 0;
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i], b = path[i + 1];
    if (!a || !b) continue;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length < 1e-3) continue;
    const d = axis(a, b);
    const spans: [number, number][] = [];
    if (!dashed) spans.push([0, length]);
    else {
      for (let k = Math.floor(start / (DASH + GAP)); k * (DASH + GAP) < start + length; k++) {
        const from = Math.max(start, k * (DASH + GAP)) - start;
        const to = Math.min(start + length, k * (DASH + GAP) + DASH) - start;
        if (to - from > 0.05) spans.push([from, to]);
      }
    }
    for (const [from, to] of spans) out.push(positive(rectangle(a, d, from, to + (dashed ? 0 : LINE_WIDTH / 2), LINE_WIDTH / 2)));
    start += length;
  }
  return out;
}

const oneway = (tags: Tags): number =>
  tags.oneway === '-1' ? -1 : tags.oneway === 'yes' || tags.oneway === '1' || tags.oneway === 'true' || tags.junction === 'roundabout' ? 1 : 0;

const area = (shapes: Shape[]): number =>
  shapes.reduce((sum, { outer, holes }) => sum + areaD(outer) + holes.reduce((h, ring) => h + areaD(ring), 0), 0);

export function buildMarkings(lines: Line[], nodes: OverpassNode[], asphalt: PathsD, low: PathsD) {
  const roads = lines.filter((line) => isRoad(line.tags) && Number(line.tags.layer ?? 0) >= 0 && !isElevated(line.tags));
  const marked = roads.filter((line) => roadType(line.tags) !== 'service');
  const degree = new Map<number, number>();
  for (const line of marked) {
    for (const [i, id] of line.nodes.entries()) {
      degree.set(id, (degree.get(id) ?? 0) + (i > 0 ? 1 : 0) + (i + 1 < line.nodes.length ? 1 : 0));
    }
  }
  const ends = (line: Line): number[] => [line.nodes[0] ?? -1, line.nodes.at(-1) ?? -1];
  const continues = (a: Line, b: Line): boolean =>
    ends(a).some((id) => ends(b).includes(id) && degree.get(id) === 2);
  const footprints = marked.map((line) => {
    const paths = buffer(pathOf(line), (halfWidth(line.tags) ?? 0) + JUNCTION_MARGIN);
    const xs = paths.flat().map((p) => p.x), ys = paths.flat().map((p) => p.y);
    return { line, paths, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
  });
  const overlaps = (p: number[], q: number[]): boolean =>
    (p[0] ?? 0) <= (q[2] ?? 0) && (q[0] ?? 0) <= (p[2] ?? 0) && (p[1] ?? 0) <= (q[3] ?? 0) && (q[1] ?? 0) <= (p[3] ?? 0);

  const site = (node: OverpassNode): { p: PointD; d: PointD; half: number } | undefined => {
    const line = roads.find((l) => l.nodes.includes(node.id));
    if (!line) return undefined;
    const path = pathOf(line);
    const i = line.nodes.indexOf(node.id);
    const p = path[i], a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
    const half = halfWidth(line.tags);
    return p && a && b && a !== b && half !== undefined ? { p, d: axis(a, b), half } : undefined;
  };

  const stripes: PathsD = [];
  const zebraCuts: PathsD = [];
  const stats = { crossings: 0, zebras: 0, skippedCrossings: [] as number[], ways: 0, skippedNoMarkings: 0 };
  for (const node of nodes) {
    if (node.tags?.highway !== 'crossing') continue;
    stats.crossings++;
    const found = site(node);
    if (!found) {
      stats.skippedCrossings.push(node.id);
      continue;
    }
    const { p, d, half } = found;
    const across = { x: -d.y, y: d.x };
    const n = Math.floor((2 * half - 2 * STRIPE_MARGIN + STRIPE_GAP) / (STRIPE + STRIPE_GAP));
    const total = n * (STRIPE + STRIPE_GAP) - STRIPE_GAP;
    for (let k = 0; k < n; k++) {
      const v = -total / 2 + k * (STRIPE + STRIPE_GAP) + STRIPE / 2;
      const c = { x: p.x + across.x * v, y: p.y + across.y * v };
      stripes.push(positive(rectangle(c, d, -STRIPE_LENGTH / 2, STRIPE_LENGTH / 2, STRIPE / 2)));
    }
    zebraCuts.push(positive(rectangle(p, d, -STRIPE_LENGTH / 2 - 1, STRIPE_LENGTH / 2 + 1, half + 1)));
    stats.zebras++;
  }

  const centreSolid: PathsD = [];
  const centreDashed: PathsD = [];
  const laneLines: PathsD = [];
  const nominal = { centreSolid: 0, centreDashed: 0, lane: 0 };
  for (const { line, box } of footprints) {
    const tags = line.tags;
    if (tags.lane_markings === 'no') {
      stats.skippedNoMarkings++;
      continue;
    }
    const half = halfWidth(tags);
    const direction = oneway(tags);
    const n = count(tags.lanes) ?? (direction === 0 ? 2 : 1);
    if (half === undefined || n < 2) continue;
    const path = clean(pathOf(line));
    if (path.length < 2) continue;
    stats.ways++;
    const backwardTag = count(tags['lanes:backward']);
    const forwardTag = count(tags['lanes:forward']);
    const forward = direction !== 0 ? n : forwardTag ?? (backwardTag !== undefined ? n - backwardTag : n - Math.floor(n / 2));
    const lane = 2 * half / n;
    const pathLength = path.slice(1).reduce((sum, q, i) => {
      const r = path[i];
      return r ? sum + Math.hypot(q.x - r.x, q.y - r.y) : sum;
    }, 0);
    const cuts = footprints.filter((f) => f.line !== line && overlaps(f.box, box) && !continues(line, f.line)).flatMap((f) => f.paths);
    for (let k = 1; k < n; k++) {
      const s = -half + k * lane;
      const centreLine = direction === 0 && k === forward;
      const solid = centreLine && roadType(tags) === 'primary';
      const target = centreLine ? (solid ? centreSolid : centreDashed) : laneLines;
      target.push(...shapePaths(op(ClipType.Difference, ribbons(offset(path, s), !solid), cuts)));
      if (centreLine) nominal[solid ? 'centreSolid' : 'centreDashed'] += pathLength;
      else nominal.lane += pathLength;
    }
  }

  const lineRegion = shapePaths(op(ClipType.Difference, asphalt, [...zebraCuts, ...low]));
  const zebraRegion = shapePaths(op(ClipType.Difference, asphalt, low));
  const parts = {
    centreSolid: op(ClipType.Intersection, centreSolid, lineRegion),
    centreDashed: op(ClipType.Intersection, centreDashed, lineRegion),
    lane: op(ClipType.Intersection, laneLines, lineRegion),
    zebra: op(ClipType.Intersection, stripes, zebraRegion),
  };
  const mesh = new MeshBuilder();
  const shapes = Object.values(parts).flat();
  for (const shape of shapes) mesh.flat(shape, roadY + HEIGHT);
  const painted = {
    centreSolid: Math.round(area(parts.centreSolid) / LINE_WIDTH),
    centreDashed: Math.round(area(parts.centreDashed) / LINE_WIDTH),
    lane: Math.round(area(parts.lane) / LINE_WIDTH),
    zebraArea: Math.round(area(parts.zebra)),
    stripes: stripes.length,
  };
  const rounded = Object.fromEntries(Object.entries(nominal).map(([k, v]) => [k, Math.round(v)]));
  return { mesh, shapes, stats: { ...stats, nominal: rounded, painted } };
}
