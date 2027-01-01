import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import earcut from 'earcut';
import { Document, NodeIO } from '@gltf-transform/core';
import {
  ClipType,
  EndType,
  FillRule,
  JoinType,
  PolyTreeD,
  areaD,
  booleanOpDWithPolyTree,
  inflatePathsD,
  rectClipLinesD,
  reversePathD,
} from 'clipper2-ts';
import type { PathD, PathsD, PolyPathD, RectD } from 'clipper2-ts';
import { convert } from './osm';
import type { LatLon, OverpassResponse, Polygon, Tags } from './osm';
import { bbox, centre, project } from './project';

const root = (p: string): string => fileURLToPath(new URL(`../../${p}`, import.meta.url));

const left = project(centre.lat, bbox.west).x;
const right = project(centre.lat, bbox.east).x;
const bottom = project(bbox.south, centre.lon).y;
const top = project(bbox.north, centre.lon).y;
const rect: RectD = { left, right, top: bottom, bottom: top };
const rectPath: PathD = [
  { x: left, y: bottom },
  { x: right, y: bottom },
  { x: right, y: top },
  { x: left, y: top },
];

const toPath = (ring: LatLon[]): PathD => {
  const path = ring.map((p) => project(p.lat, p.lon));
  const first = path[0];
  const last = path[path.length - 1];
  if (first && last && first.x === last.x && first.y === last.y) path.pop();
  return path;
};

const oriented = (path: PathD, positive: boolean): PathD => ((areaD(path) > 0) === positive ? path : reversePathD(path));

const polygonPaths = (p: Polygon): PathsD => [
  ...p.outer.map((r) => oriented(toPath(r), true)),
  ...p.inner.map((r) => oriented(toPath(r), false)),
];

interface Shape {
  outer: PathD;
  holes: PathD[];
}

function shapes(tree: PolyPathD, out: Shape[] = []): Shape[] {
  for (let i = 0; i < tree.count; i++) {
    const node = tree.child(i);
    const poly = node.poly;
    if (!poly) continue;
    const holes: PathD[] = [];
    for (let j = 0; j < node.count; j++) {
      const h = node.child(j);
      if (h.poly) holes.push(oriented(h.poly, false));
      shapes(h, out);
    }
    out.push({ outer: oriented(poly, true), holes });
  }
  return out;
}

function op(type: ClipType, subject: PathsD, clip: PathsD): Shape[] {
  const tree = new PolyTreeD();
  booleanOpDWithPolyTree(type, subject, clip, tree, FillRule.NonZero);
  return shapes(tree);
}

const clipToRect = (paths: PathsD): Shape[] => op(ClipType.Intersection, paths, [rectPath]);
const shapePaths = (s: Shape[]): PathsD => s.flatMap((x) => [x.outer, ...x.holes]);

class MeshBuilder {
  positions: number[] = [];
  normals: number[] = [];

  triangle(a: number[], b: number[], c: number[]): void {
    const [ax = 0, ay = 0, az = 0] = a;
    const [bx = 0, by = 0, bz = 0] = b;
    const [cx = 0, cy = 0, cz = 0] = c;
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-9) return;
    this.positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    for (let i = 0; i < 3; i++) this.normals.push(nx / len, ny / len, nz / len);
  }

  flat(shape: Shape, y: number): void {
    const rings = [shape.outer, ...shape.holes];
    const coords: number[] = [];
    const holeIndices: number[] = [];
    for (const [i, r] of rings.entries()) {
      if (i > 0) holeIndices.push(coords.length / 2);
      for (const p of r) coords.push(p.x, p.y);
    }
    const tris = earcut(coords, holeIndices);
    const v = (i: number): number[] => [coords[i * 2] ?? 0, y, -(coords[i * 2 + 1] ?? 0)];
    for (let t = 0; t < tris.length; t += 3) {
      const a = v(tris[t] ?? 0), b = v(tris[t + 1] ?? 0), c = v(tris[t + 2] ?? 0);
      const cross = ((b[0] ?? 0) - (a[0] ?? 0)) * ((c[2] ?? 0) - (a[2] ?? 0)) - ((b[2] ?? 0) - (a[2] ?? 0)) * ((c[0] ?? 0) - (a[0] ?? 0));
      if (cross < 0) this.triangle(a, b, c);
      else this.triangle(a, c, b);
    }
  }

  walls(shape: Shape, h: number): void {
    for (const ring of [shape.outer, ...shape.holes]) {
      for (let i = 0; i < ring.length; i++) {
        const p = ring[i];
        const q = ring[(i + 1) % ring.length];
        if (!p || !q) continue;
        const p0 = [p.x, 0, -p.y], q0 = [q.x, 0, -q.y], q1 = [q.x, h, -q.y], p1 = [p.x, h, -p.y];
        this.triangle(p0, q0, q1);
        this.triangle(p0, q1, p1);
      }
    }
  }
}

const num = (v: string | undefined): number | undefined => {
  const n = v === undefined ? NaN : parseFloat(v);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

const heightStats = { height: 0, levels: 0, default: 0 };
function buildingHeight(tags: Tags): number {
  const h = num(tags.height);
  if (h !== undefined) {
    heightStats.height++;
    return h;
  }
  const l = num(tags['building:levels']);
  if (l !== undefined) {
    heightStats.levels++;
    return l * 3;
  }
  heightStats.default++;
  return 3;
}

const roadWidths: Record<string, number> = {
  primary: 7,
  secondary: 7,
  tertiary: 7,
  residential: 6,
  unclassified: 6,
  living_street: 6,
  service: 4,
};
const footWidths: Record<string, number> = { footway: 2, path: 2, pedestrian: 2, cycleway: 2, steps: 2 };

const data = JSON.parse(await readFile(root('data/osm.json'), 'utf8')) as OverpassResponse;
const { polygons, lines } = convert(data);

const buildings = new MeshBuilder();
for (const p of polygons) {
  if (p.tags.building === undefined) continue;
  const clipped = clipToRect(polygonPaths(p));
  if (clipped.length === 0) continue;
  const h = buildingHeight(p.tags);
  for (const s of clipped) {
    buildings.walls(s, h);
    buildings.flat(s, h);
  }
}

const areaOf = (pred: (t: Tags) => boolean): PathsD =>
  polygons.filter((p) => p.tags.building === undefined && pred(p.tags)).flatMap(polygonPaths);
const waterShapes = clipToRect(areaOf((t) => t.natural === 'water' || t.water !== undefined));
const pitchShapes = clipToRect(areaOf((t) => t.leisure === 'pitch' || t.leisure === 'playground'));
const parkRaw = clipToRect(areaOf((t) => t.leisure === 'park' || t.leisure === 'garden' || t.landuse === 'grass'));
const parkShapes = op(ClipType.Difference, shapePaths(parkRaw), [...shapePaths(pitchShapes), ...shapePaths(waterShapes)]);

const strips = (widths: Record<string, number>): { shapes: Shape[]; centre: PathsD } => {
  const byWidth = new Map<number, PathsD>();
  const centreLines: PathsD = [];
  for (const l of lines) {
    const hw = (l.tags.highway ?? '').replace(/_link$/, '');
    const base = widths[hw];
    if (base === undefined) continue;
    const lanes = num(l.tags.lanes);
    const w = lanes !== undefined ? lanes * 3 : base;
    const clipped = rectClipLinesD(rect, l.points.map((p) => project(p.lat, p.lon)));
    centreLines.push(...clipped);
    byWidth.set(w, [...(byWidth.get(w) ?? []), ...clipped]);
  }
  const inflated: PathsD = [];
  for (const [w, paths] of byWidth) inflated.push(...inflatePathsD(paths, w / 2, JoinType.Round, EndType.Round));
  return { shapes: clipToRect(inflated), centre: centreLines };
};
const roads = strips(roadWidths);
const footways = strips(footWidths);

const flatMesh = (list: Shape[], y: number): MeshBuilder => {
  const m = new MeshBuilder();
  for (const s of list) m.flat(s, y);
  return m;
};

const ground = new MeshBuilder();
ground.flat({ outer: rectPath, holes: [] }, 0);

let start = [0, 0];
let best = Infinity;
for (const path of roads.centre) {
  for (const p of path) {
    const d = p.x * p.x + p.y * p.y;
    if (d < best) {
      best = d;
      start = [Math.round(p.x * 100) / 100, Math.round(-p.y * 100) / 100];
    }
  }
}

const categories: [string, MeshBuilder, [number, number, number]][] = [
  ['ground', ground, [0.55, 0.55, 0.5]],
  ['buildings', buildings, [0.85, 0.82, 0.78]],
  ['roads', flatMesh(roads.shapes, 0.02), [0.25, 0.25, 0.27]],
  ['footways', flatMesh(footways.shapes, 0.03), [0.7, 0.65, 0.55]],
  ['water', flatMesh(waterShapes, 0.01), [0.25, 0.45, 0.7]],
  ['parks', flatMesh(parkShapes, 0.01), [0.35, 0.6, 0.3]],
  ['pitches', flatMesh(pitchShapes, 0.01), [0.45, 0.7, 0.4]],
];

const doc = new Document();
const buffer = doc.createBuffer();
const scene = doc.createScene('world').setExtras({ start });
for (const [name, m, color] of categories) {
  const position = doc.createAccessor().setType('VEC3').setArray(new Float32Array(m.positions)).setBuffer(buffer);
  const normal = doc.createAccessor().setType('VEC3').setArray(new Float32Array(m.normals)).setBuffer(buffer);
  const material = doc.createMaterial(name).setBaseColorFactor([...color, 1]).setRoughnessFactor(1).setMetallicFactor(0);
  const prim = doc.createPrimitive().setAttribute('POSITION', position).setAttribute('NORMAL', normal).setMaterial(material);
  const mesh = doc.createMesh(name).addPrimitive(prim);
  scene.addChild(doc.createNode(name).setMesh(mesh));
  console.log(`${name}: ${String(m.positions.length / 9)} triangles`);
}
doc.getRoot().setDefaultScene(scene);

await mkdir(fileURLToPath(new URL('../out/', import.meta.url)), { recursive: true });
const out = fileURLToPath(new URL('../out/world.raw.glb', import.meta.url));
await new NodeIO().write(out, doc);
console.log(`ground: ${(right - left).toFixed(1)} x ${(top - bottom).toFixed(1)} m`);
console.log(`start: [${String(start[0])}, ${String(start[1])}]`);
console.log(`buildings height=${String(heightStats.height)} levels=${String(heightStats.levels)} default=${String(heightStats.default)}`);
console.log(`wrote ${out}`);
