import type { Shape } from './geometry';
import { bottom, left, right, top } from './geometry';

const CELL = 0.5;
const CLEAR = 0.75;
const MOVE = 3;
const MIN_SPACING = 2.5;
const STREET = 6;
const BLOC = 20;

export const BLOCKED = 1;
export const HARD = 2;
export const ASPHALT = 4;
export const APARTMENT = 8;
const DROP = 16;

export const species = ['linden', 'locust', 'heaven', 'poplar'] as const;
type Species = (typeof species)[number];
const heights: Record<Species, [number, number, number]> = {
  linden: [1.3, 8, 18], locust: [1.3, 7, 16], heaven: [1.3, 6, 14], poplar: [1.5, 12, 24],
};
const weights: Record<'street' | 'bloc' | 'open', Record<Species, number>> = {
  street: { poplar: 0.45, linden: 0.3, locust: 0.15, heaven: 0.1 },
  bloc: { linden: 0.4, locust: 0.3, heaven: 0.2, poplar: 0.1 },
  open: { locust: 0.35, heaven: 0.25, linden: 0.2, poplar: 0.2 },
};

class Raster {
  readonly width = Math.ceil((right - left) / CELL);
  readonly height = Math.ceil((top - bottom) / CELL);
  readonly bits = new Uint8Array(this.width * this.height);

  fill(shapes: Shape[], bit: number): void {
    for (const { outer, holes } of shapes) {
      const rings = [outer, ...holes];
      let minY = Infinity, maxY = -Infinity;
      for (const p of outer) {
        minY = Math.min(minY, p.y);
        maxY = Math.max(maxY, p.y);
      }
      const j0 = Math.max(0, Math.floor((minY - bottom) / CELL));
      const j1 = Math.min(this.height - 1, Math.floor((maxY - bottom) / CELL));
      for (let j = j0; j <= j1; j++) {
        const y = bottom + (j + 0.5) * CELL;
        const xs: number[] = [];
        for (const ring of rings) {
          for (let k = 0; k < ring.length; k++) {
            const a = ring[k], b = ring[(k + 1) % ring.length];
            if (!a || !b || (a.y > y) === (b.y > y)) continue;
            xs.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x));
          }
        }
        xs.sort((p, q) => p - q);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const i0 = Math.max(0, Math.ceil(((xs[k] ?? 0) - left) / CELL - 0.5));
          const i1 = Math.min(this.width - 1, Math.floor(((xs[k + 1] ?? 0) - left) / CELL - 0.5));
          for (let i = i0; i <= i1; i++) this.bits[j * this.width + i] = (this.bits[j * this.width + i] ?? 0) | bit;
        }
      }
    }
  }

  at(x: number, y: number): number {
    const i = Math.floor((x - left) / CELL), j = Math.floor((y - bottom) / CELL);
    if (i < 0 || j < 0 || i >= this.width || j >= this.height) return BLOCKED;
    return this.bits[j * this.width + i] ?? BLOCKED;
  }

  near(x: number, y: number, radius: number, mask: number): boolean {
    for (let dy = -radius; dy <= radius; dy += CELL) {
      for (let dx = -radius; dx <= radius; dx += CELL) {
        if (dx * dx + dy * dy <= radius * radius && (this.at(x + dx, y + dy) & mask) !== 0) return true;
      }
    }
    return false;
  }
}

function hash(x: number, y: number, salt: number): number {
  let h = Math.imul(Math.round(x * 10), 0x27d4eb2d) ^ Math.imul(Math.round(y * 10), 0x165667b1) ^ Math.imul(salt, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function pick(table: Record<Species, number>, r: number): Species {
  let sum = 0;
  for (const s of species) {
    sum += table[s];
    if (r < sum) return s;
  }
  return 'linden';
}

export interface TreeLayers {
  drop: Shape[];
  hard: Shape[];
  asphalt: Shape[];
  apartments: Shape[];
}

export function placeTrees(peaks: number[][], layers: TreeLayers) {
  const raster = new Raster();
  raster.fill(layers.drop, DROP | BLOCKED);
  raster.fill(layers.hard, HARD);
  raster.fill(layers.asphalt, ASPHALT | HARD);
  raster.fill(layers.apartments, APARTMENT | BLOCKED);
  const stats = { peaks: peaks.length, dropped: 0, onPavement: 0, pavementKept: 0, moved: 0, tooClose: 0, kept: 0 };
  const counts = Object.fromEntries(species.map((s) => [s, 0])) as Record<Species, number>;
  const free = (x: number, y: number): boolean => !raster.near(x, y, CLEAR, BLOCKED | HARD);
  const kept: { x: number; y: number }[] = [];
  const grid = new Map<string, { x: number; y: number }[]>();
  const key = (x: number, y: number): string => `${String(Math.floor(x / MIN_SPACING))},${String(Math.floor(y / MIN_SPACING))}`;
  const trees: number[] = [];
  for (const [px = 0, pz = 0, peakHeight = 0, crown = 0] of peaks) {
    const py = -pz;
    const bits = raster.at(px, py);
    if ((bits & DROP) !== 0 || (bits & BLOCKED) !== 0) {
      stats.dropped++;
      continue;
    }
    const pavement = (bits & HARD) !== 0;
    if (pavement) stats.onPavement++;
    let spot: { x: number; y: number } | undefined = free(px, py) ? { x: px, y: py } : undefined;
    for (let r = CELL; !spot && r <= MOVE; r += CELL) {
      const steps = Math.ceil((2 * Math.PI * r) / CELL);
      for (let k = 0; k < steps; k++) {
        const a = (k / steps) * 2 * Math.PI;
        const x = px + Math.cos(a) * r, y = py + Math.sin(a) * r;
        if (free(x, y)) {
          spot = { x, y };
          break;
        }
      }
    }
    if (!spot) {
      stats.dropped++;
      continue;
    }
    const { x, y } = spot;
    const ci = Math.floor(x / MIN_SPACING), cj = Math.floor(y / MIN_SPACING);
    let close = false;
    for (let di = -1; di <= 1 && !close; di++) {
      for (let dj = -1; dj <= 1 && !close; dj++) {
        close = (grid.get(`${String(ci + di)},${String(cj + dj)}`) ?? []).some((q) => Math.hypot(q.x - x, q.y - y) < MIN_SPACING);
      }
    }
    if (close) {
      stats.tooClose++;
      continue;
    }
    const k = key(x, y);
    grid.set(k, [...(grid.get(k) ?? []), spot]);
    kept.push(spot);
    if (x !== px || y !== py) stats.moved++;
    if (pavement) stats.pavementKept++;
    const zone = raster.near(x, y, STREET, ASPHALT) ? 'street' : raster.near(x, y, BLOC, APARTMENT) ? 'bloc' : 'open';
    const kind = pick(weights[zone], hash(x, y, 1));
    const variant = hash(x, y, 2) < 0.5 ? 0 : 1;
    const [factor, low, high] = heights[kind];
    const height = Math.min(high, Math.max(low, peakHeight * factor * (0.9 + 0.2 * hash(x, y, 3))));
    const round = (v: number, d = 10): number => Math.round(v * d) / d;
    trees.push(round(x), round(-y), species.indexOf(kind) * 2 + variant, round(height), round(crown * 1.15), round(hash(x, y, 4) * Math.PI * 2, 100));
    counts[kind]++;
  }
  stats.kept = kept.length;
  return { trees, stats, counts };
}
