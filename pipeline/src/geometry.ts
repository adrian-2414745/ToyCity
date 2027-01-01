import earcut from 'earcut';
import { ClipType, FillRule, PolyTreeD, areaD, booleanOpDWithPolyTree, reversePathD } from 'clipper2-ts';
import type { PathD, PathsD, PolyPathD, RectD } from 'clipper2-ts';
import type { LatLon, Polygon } from './osm';
import { bbox, centre, project } from './project';

export const left = project(centre.lat, bbox.west).x;
export const right = project(centre.lat, bbox.east).x;
export const bottom = project(bbox.south, centre.lon).y;
export const top = project(bbox.north, centre.lon).y;
export const rect: RectD = { left, right, top: bottom, bottom: top };
export const rectPath: PathD = [
  { x: left, y: bottom },
  { x: right, y: bottom },
  { x: right, y: top },
  { x: left, y: top },
];

export const toPath = (ring: LatLon[]): PathD => {
  const path = ring.map((p) => project(p.lat, p.lon));
  const first = path[0];
  const last = path[path.length - 1];
  if (first && last && first.x === last.x && first.y === last.y) path.pop();
  return path;
};

const oriented = (path: PathD, positive: boolean): PathD => ((areaD(path) > 0) === positive ? path : reversePathD(path));

export const polygonPaths = (p: Polygon): PathsD => [
  ...p.outer.map((r) => oriented(toPath(r), true)),
  ...p.inner.map((r) => oriented(toPath(r), false)),
];

export interface Shape {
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

export function op(type: ClipType, subject: PathsD, clip: PathsD): Shape[] {
  const tree = new PolyTreeD();
  booleanOpDWithPolyTree(type, subject, clip, tree, FillRule.NonZero);
  return shapes(tree);
}

export const clipToRect = (paths: PathsD): Shape[] => op(ClipType.Intersection, paths, [rectPath]);
export const shapePaths = (s: Shape[]): PathsD => s.flatMap((x) => [x.outer, ...x.holes]);

export class MeshBuilder {
  positions: number[] = [];
  normals: number[] = [];
  uv: number[] = [];
  colors: number[] = [];
  color: number[] = [1, 1, 1];

  triangle(a: number[], b: number[], c: number[], uv?: number[][]): void {
    const [ax = 0, ay = 0, az = 0] = a;
    const [bx = 0, by = 0, bz = 0] = b;
    const [cx = 0, cy = 0, cz = 0] = c;
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-9) return;
    this.positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    for (let i = 0; i < 3; i++) {
      this.normals.push(nx / len, ny / len, nz / len);
      this.colors.push(...this.color);
    }
    if (uv) {
      for (const [u = 0, v = 0] of uv) this.uv.push(u, v);
      return;
    }
    const horizontal = Math.hypot(nx, nz);
    for (const [x = 0, y = 0, z = 0] of [a, b, c]) {
      if (Math.abs(ny) > 1e-8) this.uv.push(x, -z);
      else this.uv.push((nz * x - nx * z) / horizontal, y);
    }
  }

  quad([a = [], b = [], c = [], d = []]: number[][], [u0 = 0, v0 = 0, u1 = 0, v1 = 0]: number[]): void {
    this.triangle(a, b, c, [[u0, v0], [u1, v0], [u1, v1]]);
    this.triangle(a, c, d, [[u0, v0], [u1, v1], [u0, v1]]);
  }

  flat(shape: Shape, y: number | ((x: number, north: number) => number)): void {
    const rings = [shape.outer, ...shape.holes];
    const coords: number[] = [];
    const holeIndices: number[] = [];
    for (const [i, r] of rings.entries()) {
      if (i > 0) holeIndices.push(coords.length / 2);
      for (const p of r) coords.push(p.x, p.y);
    }
    const tris = earcut(coords, holeIndices);
    const v = (i: number): number[] => {
      const x = coords[i * 2] ?? 0, north = coords[i * 2 + 1] ?? 0;
      return [x, typeof y === 'number' ? y : y(x, north), -north];
    };
    for (let t = 0; t < tris.length; t += 3) {
      const a = v(tris[t] ?? 0), b = v(tris[t + 1] ?? 0), c = v(tris[t + 2] ?? 0);
      const cross = ((b[0] ?? 0) - (a[0] ?? 0)) * ((c[2] ?? 0) - (a[2] ?? 0)) - ((b[2] ?? 0) - (a[2] ?? 0)) * ((c[0] ?? 0) - (a[0] ?? 0));
      if (cross < 0) this.triangle(a, b, c);
      else this.triangle(a, c, b);
    }
  }

  walls(shape: Shape, h: number | ((x: number, y: number) => number), base: number | ((x: number, y: number) => number) = 0): void {
    for (const ring of [shape.outer, ...shape.holes]) {
      for (let i = 0; i < ring.length; i++) {
        const p = ring[i];
        const q = ring[(i + 1) % ring.length];
        if (!p || !q) continue;
        const height = (value: typeof h, point: typeof p): number =>
          typeof value === 'number' ? value : value(point.x, point.y);
        const p0 = [p.x, height(base, p), -p.y], q0 = [q.x, height(base, q), -q.y];
        const q1 = [q.x, height(h, q), -q.y], p1 = [p.x, height(h, p), -p.y];
        this.triangle(p0, q0, q1);
        this.triangle(p0, q1, p1);
      }
    }
  }
}

