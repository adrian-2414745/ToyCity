import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream } from 'node:stream/web';
import { fileURLToPath } from 'node:url';
import { fromFile } from 'geotiff';
import { bbox, project, unproject } from './project';
import { bottom, left, right, top } from './geometry';

const TILE = 'https://dataforgood-fb-data.s3.amazonaws.com/forests/v1/alsgedi_global_v6_float/chm/120322103.tif';
const MIN_HEIGHT = 4;
const WINDOW = 3;
const SPACING = 3;
const R = 6378137;

const root = (p: string): string => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const cacheFile = root('pipeline/cache/120322103.tif');
const mercX = (lon: number): number => (R * lon * Math.PI) / 180;
const mercY = (lat: number): number => R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const inverseLon = (x: number): number => (x / R) * (180 / Math.PI);
const inverseLat = (y: number): number => (2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) * (180 / Math.PI);

const started = performance.now();
if (!existsSync(cacheFile)) {
  const response = await fetch(TILE);
  if (!response.ok || !response.body) throw new Error(`${TILE}: HTTP ${String(response.status)}`);
  await mkdir(root('pipeline/cache'), { recursive: true });
  await pipeline(Readable.fromWeb(response.body as ReadableStream<Uint8Array>), createWriteStream(`${cacheFile}.part`));
  for (let attempt = 0; ; attempt++) {
    try {
      await rename(`${cacheFile}.part`, cacheFile);
      break;
    } catch (error) {
      if (attempt >= 20) throw error;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  console.log(`downloaded ${TILE} in ${((performance.now() - started) / 1000).toFixed(1)} s`);
}
const tiff = await fromFile(cacheFile);
const image = await tiff.getImage();
const [originX = 0, originY = 0] = image.getOrigin();
const [resX = 1, resY = -1] = image.getResolution();
const margin = 20;
const x0 = Math.floor((mercX(bbox.west) - originX) / resX) - margin;
const x1 = Math.ceil((mercX(bbox.east) - originX) / resX) + margin;
const y0 = Math.floor((mercY(bbox.north) - originY) / resY) - margin;
const y1 = Math.ceil((mercY(bbox.south) - originY) / resY) + margin;
const width = x1 - x0;
const height = y1 - y0;

const rasters = await image.readRasters({ window: [x0, y0, x1, y1], samples: [0], interleave: true });
const pixels = Uint8Array.from(rasters as ArrayLike<number>);

const at = (i: number, j: number): number => (i < 0 || j < 0 || i >= width || j >= height ? 0 : pixels[j * width + i] ?? 0);
const ground = (i: number, j: number): { x: number; y: number } =>
  project(inverseLat(originY + (y0 + j + 0.5) * resY), inverseLon(originX + (x0 + i + 0.5) * resX));
const g0 = ground(0, 0), g1 = ground(1, 0);
const pixelMetres = Math.hypot(g1.x - g0.x, g1.y - g0.y);

const candidates: { x: number; y: number; h: number; r: number }[] = [];
for (let j = 0; j < height; j++) {
  for (let i = 0; i < width; i++) {
    const h = at(i, j);
    if (h < MIN_HEIGHT) continue;
    let peak = true;
    for (let dj = -WINDOW; dj <= WINDOW && peak; dj++) {
      for (let di = -WINDOW; di <= WINDOW; di++) {
        const v = at(i + di, j + dj);
        if (v > h) {
          peak = false;
          break;
        }
      }
    }
    if (!peak) continue;
    const p = ground(i, j);
    if (p.x < left || p.x > right || p.y < bottom || p.y > top) continue;
    let radius = 1;
    for (let ring = 1; ring <= 10; ring++) {
      let count = 0, high = 0;
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        count++;
        if (at(Math.round(i + Math.cos(a) * ring), Math.round(j + Math.sin(a) * ring)) >= h / 2) high++;
      }
      if (high / count < 0.5) break;
      radius = ring * pixelMetres;
    }
    candidates.push({ x: p.x, y: p.y, h, r: radius });
  }
}

candidates.sort((a, b) => b.h - a.h);
const cell = new Map<string, { x: number; y: number }[]>();
const key = (x: number, y: number): string => `${String(Math.floor(x / SPACING))},${String(Math.floor(y / SPACING))}`;
const peaks: number[][] = [];
for (const c of candidates) {
  const ci = Math.floor(c.x / SPACING), cj = Math.floor(c.y / SPACING);
  let close = false;
  for (let di = -1; di <= 1 && !close; di++) {
    for (let dj = -1; dj <= 1 && !close; dj++) {
      close = (cell.get(`${String(ci + di)},${String(cj + dj)}`) ?? []).some((q) => Math.hypot(q.x - c.x, q.y - c.y) < SPACING);
    }
  }
  if (close) continue;
  const k = key(c.x, c.y);
  cell.set(k, [...(cell.get(k) ?? []), c]);
  const round = (v: number): number => Math.round(v * 10) / 10;
  peaks.push([round(c.x), round(-c.y), c.h, round(c.r)]);
}

const [lon0 = 0, lat0 = 0] = unproject(0, 0);
await writeFile(root('data/tree-peaks.json'), JSON.stringify({
  source: 'Meta/WRI High Resolution Canopy Height Maps, tile chm/120322103.tif (imagery 2019-02-19)',
  licence: 'CC BY 4.0',
  origin: [lat0, lon0],
  fields: ['x (m east)', 'z (m south)', 'height (m)', 'crown radius (m)'],
  minHeight: MIN_HEIGHT, window: (WINDOW * 2 + 1) * pixelMetres, spacing: SPACING,
  peaks,
}));
console.log(`pixel ${pixelMetres.toFixed(3)} m, ${String(candidates.length)} local maxima >= ${String(MIN_HEIGHT)} m, ${String(peaks.length)} peaks after ${String(SPACING)} m spacing`);
console.log(`canopy: ${((performance.now() - started) / 1000).toFixed(1)} s`);
