import {
  HalfFloatType,
  MeshBasicNodeMaterial,
  OrthographicCamera,
  QuadMesh,
  RenderTarget,
  type Scene,
  type Vector3,
  type WebGPURenderer,
} from 'three/webgpu';
import { toLatLon } from './geo';

const SIZE = 160;
const RANGE = 50;
const INTERVAL = 0.1;
const CELL = 50;
const MAX_RING = 10;

interface Building {
  id: string;
  type?: string;
  levels: number;
  rings: number[][];
}

interface BuildingIndex {
  origin: [number, number];
  buildings: Building[];
}

function inside(rings: number[][], x: number, y: number): boolean {
  let result = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const xi = ring[i] ?? 0, yi = ring[i + 1] ?? 0, xj = ring[j] ?? 0, yj = ring[j + 1] ?? 0;
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) result = !result;
    }
  }
  return result;
}

function outlineDistance(rings: number[][], x: number, y: number): number {
  let best = Infinity;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const ax = ring[j] ?? 0, ay = ring[j + 1] ?? 0;
      const dx = (ring[i] ?? 0) - ax, dy = (ring[i + 1] ?? 0) - ay;
      const l2 = dx * dx + dy * dy;
      const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
      best = Math.min(best, Math.hypot(ax + t * dx - x, ay + t * dy - y));
    }
  }
  return best;
}

const cellKey = (i: number, j: number): string => `${String(i)},${String(j)}`;

export class Minimap {
  private readonly target = new RenderTarget(SIZE * window.devicePixelRatio, SIZE * window.devicePixelRatio,
    { type: HalfFloatType, samples: 4 });
  private readonly camera = new OrthographicCamera(-RANGE, RANGE, RANGE, -RANGE, 1, 500);
  private readonly quad: QuadMesh;
  private readonly grid = new Map<string, Building[]>();
  private readonly map = document.createElement('div');
  private readonly arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  private readonly text = document.createElement('div');
  private elapsed = INTERVAL;
  private left = 0;
  private top = 0;

  private constructor(private readonly index: BuildingIndex) {
    const material = new MeshBasicNodeMaterial({ map: this.target.texture, depthTest: false, depthWrite: false });
    this.quad = new QuadMesh(material);
    this.camera.up.set(0, 0, -1);
    for (const b of index.buildings) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const ring of b.rings) {
        for (let i = 0; i < ring.length; i += 2) {
          const x = ring[i] ?? 0, y = ring[i + 1] ?? 0;
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
        }
      }
      for (let i = Math.floor(minX / CELL); i <= Math.floor(maxX / CELL); i++) {
        for (let j = Math.floor(minY / CELL); j <= Math.floor(maxY / CELL); j++) {
          const key = cellKey(i, j);
          const list = this.grid.get(key);
          if (list) list.push(b);
          else this.grid.set(key, [b]);
        }
      }
    }

    const box = document.createElement('div');
    box.style.cssText =
      `position:fixed;right:8px;bottom:8px;width:${String(SIZE)}px;z-index:5;font:11px monospace;color:#fff`;
    this.map.style.cssText = `position:relative;width:${String(SIZE)}px;height:${String(SIZE)}px;outline:1px solid rgba(0,0,0,0.6)`;
    this.arrow.setAttribute('viewBox', '-8 -8 16 16');
    this.arrow.style.cssText = 'position:absolute;left:72px;top:72px;width:16px;height:16px';
    this.arrow.innerHTML = '<path d="M0,-7 L5,6 L0,3 L-5,6 Z" fill="#ff3b30" stroke="#fff" stroke-width="1.2"/>';
    this.text.style.cssText = 'padding:4px 6px;background:rgba(0,0,0,0.6);white-space:pre;user-select:text';
    this.map.appendChild(this.arrow);
    box.append(this.map, this.text);
    document.body.appendChild(box);
  }

  static async load(url: string): Promise<Minimap> {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: HTTP ${String(response.status)}`);
    return new Minimap((await response.json()) as BuildingIndex);
  }

  update(renderer: WebGPURenderer, scene: Scene, position: Vector3, yaw: number, dt: number): void {
    this.elapsed += dt;
    if (this.elapsed < INTERVAL) return;
    this.elapsed %= INTERVAL;
    this.camera.position.set(position.x, position.y + 150, position.z);
    this.camera.lookAt(position.x, position.y, position.z);
    renderer.shadowMap.enabled = false;
    renderer.setRenderTarget(this.target);
    renderer.render(scene, this.camera);
    renderer.setRenderTarget(null);
    renderer.shadowMap.enabled = true;

    this.arrow.style.transform = `rotate(${String(Math.PI / 2 - yaw)}rad)`;
    const east = position.x, north = -position.z;
    const [lat, lon] = toLatLon(this.index.origin, east, north);
    const near = this.nearest(east, north);
    const building = near ? `${near.id} ${near.type ?? '?'} ${String(near.levels)}L` : 'none';
    this.text.textContent = `E ${east.toFixed(1)}  N ${north.toFixed(1)}\n${lat.toFixed(5)}, ${lon.toFixed(5)}\n${building}`;
    const rect = this.map.getBoundingClientRect();
    this.left = rect.left;
    this.top = rect.top;
  }

  draw(renderer: WebGPURenderer): void {
    renderer.autoClear = false;
    renderer.setViewport(this.left, this.top, SIZE, SIZE);
    this.quad.render(renderer);
    renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
    renderer.autoClear = true;
  }

  private nearest(x: number, y: number): Building | undefined {
    const ci = Math.floor(x / CELL), cj = Math.floor(y / CELL);
    const seen = new Set<Building>();
    let best: Building | undefined;
    let bestDistance = Infinity;
    for (let r = 0; r <= MAX_RING; r++) {
      for (let i = ci - r; i <= ci + r; i++) {
        for (let j = cj - r; j <= cj + r; j++) {
          if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r) continue;
          for (const b of this.grid.get(cellKey(i, j)) ?? []) {
            if (seen.has(b)) continue;
            seen.add(b);
            const d = inside(b.rings, x, y) ? 0 : outlineDistance(b.rings, x, y);
            if (d < bestDistance) {
              bestDistance = d;
              best = b;
            }
          }
        }
      }
      if (bestDistance <= r * CELL) break;
    }
    return best;
  }
}
