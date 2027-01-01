import type { PathD, PointD } from 'clipper2-ts';
import { bottom, left, MeshBuilder, right, top } from './geometry';
import type { Shape } from './geometry';

const HEIGHT = 1;
const POST = 0.03;
const RAIL = 0.02;
const RAILS = [0.5, HEIGHT - RAIL];
const SPACING = 3;
const THICKNESS = 0.05;

const onSide = (p: PointD, q: PointD): boolean =>
  [[p.x, q.x, left], [p.x, q.x, right], [p.y, q.y, bottom], [p.y, q.y, top]].some(([a = 0, b = 0, v = 0]) =>
    Math.abs(a - v) < 1e-6 && Math.abs(b - v) < 1e-6);

function prism(m: MeshBuilder, a: PointD, b: PointD, half: number, y0: number, y1: number): void {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const d = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
  const o = { x: d.y * half, y: -d.x * half };
  const ring = [
    { x: a.x + o.x, y: a.y + o.y }, { x: b.x + o.x, y: b.y + o.y }, { x: b.x - o.x, y: b.y - o.y }, { x: a.x - o.x, y: a.y - o.y },
  ];
  for (let i = 0; i < 4; i++) {
    const p = ring[i], q = ring[(i + 1) % 4];
    if (!p || !q) continue;
    m.triangle([p.x, y0, -p.y], [q.x, y0, -q.y], [q.x, y1, -q.y]);
    m.triangle([p.x, y0, -p.y], [q.x, y1, -q.y], [p.x, y1, -p.y]);
  }
}

export function buildFence(water: Shape[], crossings: { path: PathD; half: number }[]) {
  const mesh = new MeshBuilder();
  const collision = new MeshBuilder();
  const stats = { length: 0, posts: 0, gaps: 0 };
  for (const shape of water) {
    for (const ring of [shape.outer, ...shape.holes]) {
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length];
        if (!a || !b || onSide(a, b)) continue;
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        if (length < 1e-3) continue;
        const d = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
        const cuts: [number, number][] = [];
        for (const { path, half } of crossings) {
          for (let k = 0; k + 1 < path.length; k++) {
            const c = path[k], e = path[k + 1];
            if (!c || !e) continue;
            const sx = e.x - c.x, sy = e.y - c.y;
            const den = d.x * sy - d.y * sx;
            if (Math.abs(den) < 1e-12) continue;
            const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / den;
            const u = ((c.x - a.x) * d.y - (c.y - a.y) * d.x) / den;
            if (t < 0 || t > length || u < 0 || u > 1) continue;
            const sine = Math.abs(den) / Math.hypot(sx, sy);
            const reach = Math.min(20, (half + 0.5) / Math.max(sine, 0.05));
            cuts.push([t - reach, t + reach]);
            stats.gaps++;
          }
        }
        cuts.sort((x, y) => x[0] - y[0]);
        const kept: [number, number][] = [];
        let from = 0;
        for (const [c0, c1] of cuts) {
          if (c0 > from) kept.push([from, Math.min(c0, length)]);
          from = Math.max(from, c1);
        }
        if (from < length) kept.push([from, length]);
        for (const [s0, s1] of kept) {
          if (s1 - s0 < 0.3) continue;
          const p = { x: a.x + d.x * s0, y: a.y + d.y * s0 }, q = { x: a.x + d.x * s1, y: a.y + d.y * s1 };
          stats.length += s1 - s0;
          for (const y of RAILS) prism(mesh, p, q, RAIL, y, y + RAIL);
          const count = Math.max(1, Math.ceil((s1 - s0) / SPACING));
          for (let k = 0; k <= count; k++) {
            const s = s0 + (s1 - s0) * k / count;
            const c = { x: a.x + d.x * s, y: a.y + d.y * s };
            prism(mesh, { x: c.x - d.x * POST, y: c.y - d.y * POST }, { x: c.x + d.x * POST, y: c.y + d.y * POST }, POST, 0, HEIGHT);
            stats.posts++;
          }
          prism(collision, p, q, THICKNESS, 0, HEIGHT);
        }
      }
    }
  }
  return { mesh, collision, stats };
}
