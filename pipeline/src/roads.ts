import { ClipType, EndType, JoinType, inflatePathsD, rectClipLinesD } from 'clipper2-ts';
import type { PathD, PathsD, PointD } from 'clipper2-ts';
import { clipToRect, MeshBuilder, op, rect, rectPath, shapePaths } from './geometry';
import type { Shape } from './geometry';
import type { Line, OverpassNode, Tags } from './osm';
import { project } from './project';
import { buildBridges, isElevated } from './bridges';

const widths: Record<string, number> = {
  primary: 7, secondary: 7, tertiary: 7, residential: 6, unclassified: 6, living_street: 6, service: 4,
};
const walk = new Set(['footway', 'path', 'pedestrian', 'steps']);
const sidewalkTypes = new Set(['primary', 'secondary', 'tertiary', 'residential']);
const wideSidewalk = new Set(['primary', 'secondary', 'tertiary']);
export const roadY = 0.02;
export const roadType = (tags: Tags): string => (tags.highway ?? '').replace(/_link$/, '');
export const isRoad = (tags: Tags): boolean => widths[roadType(tags)] !== undefined;

export function halfWidth(tags: Tags): number | undefined {
  const standard = widths[roadType(tags)];
  if (standard === undefined) return walk.has(tags.highway ?? '') || tags.highway === 'cycleway' ? 1 : undefined;
  const lanes = Number(tags.lanes);
  return (lanes === 1 ? 4 : lanes > 1 ? lanes * 3 : standard) / 2;
}
export const buffer = (path: PathD, width: number): PathsD =>
  inflatePathsD([path], width, JoinType.Round, EndType.Round);
const difference = (subject: PathsD, clip: PathsD): Shape[] => op(ClipType.Difference, subject, clip);
export const pathOf = (line: Line): PathD => line.points.map(({ lat, lon }) => project(lat, lon));

export function axis(a: PointD, b: PointD): PointD {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  return { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
}

export function rectangle(p: PointD, d: PointD, from: number, to: number, halfWidth: number): PathD {
  const corners: [number, number][] = [[from, -halfWidth], [to, -halfWidth], [to, halfWidth], [from, halfWidth]];
  return corners.map(([u, v]) =>
    ({ x: p.x + d.x * u - d.y * v, y: p.y + d.y * u + d.x * v }));
}

function firstSidewalk(paths: PathsD, point: PointD, direction: PointD, distance: number): [number, number] | undefined {
  const edges: number[] = [];
  for (const ring of paths) {
    for (const [i, a] of ring.entries()) {
      const b = ring[(i + 1) % ring.length];
      if (!b) continue;
      const ax = a.x - point.x, ay = a.y - point.y;
      const bx = b.x - point.x, by = b.y - point.y;
      const sideA = direction.x * ay - direction.y * ax;
      const sideB = direction.x * by - direction.y * bx;
      if ((sideA > 0) === (sideB > 0)) continue;
      const fraction = sideA / (sideA - sideB);
      const x = ax + fraction * (bx - ax), y = ay + fraction * (by - ay);
      edges.push(x * direction.x + y * direction.y);
    }
  }
  edges.sort((a, b) => a - b);
  for (let i = 0; i + 1 < edges.length; i += 2) {
    const from = edges[i], to = edges[i + 1];
    if (from !== undefined && to !== undefined && from >= distance - 1 && from <= distance + 2 && to - from > 0.02) {
      return [from, to];
    }
  }
  return undefined;
}

interface Opening {
  point: PointD;
  direction: PointD;
  distance: number;
  lip: number;
}

export function buildRoads(lines: Line[], nodes: OverpassNode[], parking: PathsD, obstacles: PathsD) {
  const asphalt = new MeshBuilder();
  const concrete = new MeshBuilder();
  const faces = new MeshBuilder();
  const ground = new MeshBuilder();
  const geometry: { name: string; shapes: Shape[] }[] = [];
  const centre: PathsD = [];
  const roadPaths: PathsD = [];
  const bands = new Map<number, PathsD>();
  const openings: Opening[] = [];
  const crossingWays = lines.filter((line) => line.tags.footway === 'crossing');
  const crossingNodes = new Map(nodes.filter((node) => node.tags?.highway === 'crossing').map((node) => [node.id, node]));
  const mappedWalks = lines.filter((line) => line.tags.footway === 'sidewalk').flatMap((line) => buffer(pathOf(line), 1));
  const mappedCoverage = lines.filter((line) => line.tags.footway === 'sidewalk').flatMap((line) => buffer(pathOf(line), 2));
  const bridges = buildBridges(lines, halfWidth, isRoad, roadY, asphalt, concrete);
  for (const line of lines) {
    const tags = line.tags;
    const type = roadType(tags);
    const half = halfWidth(tags);
    if (!isRoad(tags) || half === undefined || Number(tags.layer ?? 0) < 0 || isElevated(tags)) continue;
    const path = pathOf(line);
    roadPaths.push(...buffer(path, half));
    centre.push(...rectClipLinesD(rect, path));
    if (tags.service === 'parking_aisle') parking.push(...buffer(path, half + 2.5));
    const sidewalkWidth = wideSidewalk.has(type) ? 2 : 1.5;
    const taggedHeight = Number(tags['kerb:height']);
    const height = taggedHeight > 0 ? taggedHeight : sidewalkWidth === 2 ? 0.15 : 0.12;
    const existing = bands.get(height) ?? [];
    for (const side of ['left', 'right']) {
      const explicit = tags[`sidewalk:${side}`] ?? tags['sidewalk:both'] ?? tags.sidewalk;
      const enabled = explicit === undefined ? sidewalkTypes.has(type) :
        explicit === 'both' || explicit === 'yes' || explicit === side;
      if (!enabled) continue;
      const sign = side === 'left' ? 1 : -1;
      const wide = buffer(path, half + sidewalkWidth);
      const sideRegion = path.slice(1).flatMap((b, i) => {
        const a = path[i];
        if (!a || (a.x === b.x && a.y === b.y)) return [];
        const d = axis(a, b);
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        return [rectangle(a, { x: -d.y * sign, y: d.x * sign }, -0.02, half + sidewalkWidth + 0.1, length / 2 + half + sidewalkWidth)
          .map((p) => ({ x: p.x + d.x * length / 2, y: p.y + d.y * length / 2 }))];
      });
      existing.push(...shapePaths(op(ClipType.Intersection, wide, sideRegion)));
      for (const [i, id] of line.nodes.entries()) {
        const point = path[i];
        const a = path[Math.max(0, i - 1)];
        const b = path[Math.min(path.length - 1, i + 1)];
        if (!point || !a || !b || a === b) continue;
        const node = crossingNodes.get(id);
        const crossing = crossingWays.find((way) => way.nodes.includes(id));
        if (!node && !crossing) continue;
        const kerb = node?.tags?.kerb;
        if (kerb === 'raised') continue;
        const d = axis(a, b);
        let direction = { x: -d.y * sign, y: d.x * sign };
        let distance = half;
        if (crossing) {
          const crossingPath = pathOf(crossing);
          const first = crossingPath[0], last = crossingPath.at(-1);
          if (!first || !last || first === last) continue;
          const along = axis(first, last);
          const dot = direction.x * along.x + direction.y * along.y;
          if (Math.abs(dot) > 0.3) {
            direction = { x: along.x * Math.sign(dot), y: along.y * Math.sign(dot) };
            distance /= Math.abs(dot);
          }
        }
        const opening = { point, direction, distance, lip: kerb === 'flush' || kerb === 'no' ? 0 : 0.02 };
        if (node) openings.unshift(opening);
        else openings.push(opening);
      }
    }
    bands.set(height, existing);
  }

  const tunnel = lines.find((line) => line.id === 'w1083024658');
  const approaches = new Set<string>();
  const cuts: PathsD = [];
  const tunnelPath = tunnel ? pathOf(tunnel) : [];
  const a = tunnelPath[0], b = tunnelPath.at(-1);
  if (tunnel && a && b) {
    const d = axis(a, b);
    const span = rectangle(a, d, 0, Math.hypot(b.x - a.x, b.y - a.y), 1);
    concrete.flat({ outer: span, holes: [] }, -2.5);
    const ceiling = span.map(({ x, y }) => [x, -0.15, -y]);
    const [c0, c1, c2, c3] = ceiling;
    if (c0 && c1 && c2 && c3) {
      faces.triangle(c0, c2, c1);
      faces.triangle(c0, c3, c2);
    }
    const segments: { ring: PathD; floor: (x: number, y: number) => number }[] = [{ ring: span, floor: () => -2.5 }];
    for (const [i, portal] of [a, b].entries()) {
      const id = i === 0 ? tunnel.nodes[0] : tunnel.nodes[tunnel.nodes.length - 1];
      if (id === undefined) continue;
      const approach = lines.find((line) => line !== tunnel && line.nodes.includes(id) && line.tags.highway === 'footway');
      if (!approach) continue;
      approaches.add(approach.id);
      const route = pathOf(approach);
      const endpoint = approach.nodes[0] === id ? route.at(-1) : route[0];
      if (!endpoint) continue;
      const out = axis(portal, endpoint);
      const length = Math.hypot(endpoint.x - portal.x, endpoint.y - portal.y);
      const ring = rectangle(portal, out, 0, length, 1);
      const floor = (x: number, y: number): number =>
        -2.5 + 2.5 * ((x - portal.x) * out.x + (y - portal.y) * out.y) / length;
      cuts.push(ring);
      concrete.flat({ outer: ring, holes: [] }, floor);
      segments.push({ ring, floor });
    }
    for (const { ring, floor } of segments) {
      for (const [i, j] of [[0, 1], [2, 3]] as const) {
        const p = ring[i], q = ring[j];
        if (!p || !q) continue;
        const a0 = [p.x, floor(p.x, p.y), -p.y], b0 = [q.x, floor(q.x, q.y), -q.y];
        const a1 = [p.x, 0, -p.y], b1 = [q.x, 0, -q.y];
        faces.triangle(a0, b1, b0);
        faces.triangle(a0, a1, b1);
      }
    }
    geometry.push({ name: 'underpass', shapes: clipToRect(segments.map(({ ring }) => ring)) });
  }

  const asphaltRoad = difference(shapePaths(clipToRect(roadPaths)), cuts);
  const road = shapePaths(asphaltRoad);
  let covered: PathsD = [];
  const sidewalks: Shape[] = [];
  const crossingRamps: Shape[] = [];
  bands.set(0.12, [...(bands.get(0.12) ?? []), ...mappedWalks]);
  for (const [height, paths] of [...bands].sort(([a], [b]) => b - a)) {
    const mapped = height === 0.12 ? mappedWalks : [];
    const band = difference(shapePaths(clipToRect([...shapePaths(difference(paths, mappedCoverage)), ...mapped])),
      [...road, ...obstacles, ...covered, ...cuts, ...bridges.low]);
    const original = shapePaths(band);
    covered = [...covered, ...original];
    sidewalks.push(...band);
    let remaining = band;
    for (const { point, direction, distance, lip } of openings) {
      const interval = firstSidewalk(original, point, direction, distance);
      if (!interval) continue;
      const [from, to] = interval;
      const margin = 0.65;
      const start = from - margin;
      const end = to + margin;
      const corridor = rectangle(point, direction, start, end, 1);
      const ramps = op(ClipType.Intersection, shapePaths(remaining), [corridor]);
      if (ramps.length === 0) continue;
      remaining = difference(shapePaths(remaining), [corridor]);
      crossingRamps.push(...ramps);
      const bevel = Math.min(lip > 0 ? 0.1 : 0, (to - from) / 4);
      const innerLip = from + bevel;
      const outerLip = to - bevel;
      const rampLength = Math.min(1, (outerLip - innerLip) / 2);
      const crest = lip + (height - lip) * rampLength;
      const slope = (begin: number, stop: number, low: number, high: number): void => {
        if (stop - begin < 0.001) return;
        const cut = rectangle(point, direction, begin, stop, 1);
        const rise = (x: number, y: number): number => {
          const along = (x - point.x) * direction.x + (y - point.y) * direction.y;
          const progress = Math.max(0, Math.min(1, (along - begin) / (stop - begin)));
          return roadY + low + (high - low) * progress;
        };
        for (const shape of op(ClipType.Intersection, shapePaths(ramps), [cut])) {
          concrete.flat(shape, rise);
          faces.walls(shape, rise, roadY);
        }
      };
      slope(start, from, 0, 0);
      slope(from, innerLip, 0, lip);
      slope(innerLip, innerLip + rampLength, lip, crest);
      slope(innerLip + rampLength, outerLip - rampLength, crest, crest);
      slope(outerLip - rampLength, outerLip, crest, lip);
      slope(outerLip, to, lip, 0);
      slope(to, end, 0, 0);
    }
    for (const shape of remaining) {
      concrete.flat(shape, roadY + height);
      faces.walls(shape, roadY + height, 0);
    }
  }

  const aprons = difference(shapePaths(clipToRect(parking)), [...obstacles, ...covered, ...cuts]);
  const cyclePaths = lines.filter((line) => line.tags.highway === 'cycleway' && !isElevated(line.tags)).flatMap((line) => buffer(pathOf(line), 1));
  const cycles = difference(shapePaths(clipToRect(cyclePaths)), [...road, ...covered, ...cuts, ...shapePaths(aprons)]);
  const paved = clipToRect([...road, ...shapePaths(aprons), ...shapePaths(cycles)]);
  for (const shape of paved) asphalt.flat(shape, roadY);
  const paths = lines.filter((line) => walk.has(line.tags.highway ?? '') && line !== tunnel && !isElevated(line.tags) &&
    !approaches.has(line.id) && line.tags.footway !== 'sidewalk').flatMap((line) => buffer(pathOf(line), 1));
  const footways = difference(shapePaths(clipToRect(paths)), [...shapePaths(paved), ...covered, ...cuts, ...obstacles]);
  for (const shape of footways) concrete.flat(shape, 0.03);
  for (const shape of difference([rectPath], cuts)) ground.flat(shape, 0);
  geometry.push(
    { name: 'roads', shapes: asphaltRoad }, { name: 'parking', shapes: aprons },
    { name: 'cycleways', shapes: cycles }, { name: 'sidewalks', shapes: sidewalks }, { name: 'footways', shapes: footways },
    { name: 'crossing-ramps', shapes: crossingRamps }, { name: 'bridges', shapes: clipToRect(bridges.footprint) },
    { name: 'crossing-ways', shapes: clipToRect(crossingWays.flatMap((line) => buffer(pathOf(line), 1))) },
  );
  const widthPaths = lines.filter((line) => halfWidth(line.tags) !== undefined)
    .map((line) => ({ path: pathOf(line), half: halfWidth(line.tags) ?? 0 }));
  return { asphalt, concrete, faces, ground, geometry, centre, bridges, widthPaths, cuts };
}
