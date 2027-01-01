import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { bbox } from './project';
import type { OverpassResponse } from './osm';

const out = fileURLToPath(new URL('../../data/osm.json', import.meta.url));
const b = `${String(bbox.south)},${String(bbox.west)},${String(bbox.north)},${String(bbox.east)}`;
const filters = [
  '["building"]',
  '["building:part"]',
  '["highway"]',
  '["natural"="water"]',
  '["water"]',
  '["landuse"]',
  '["amenity"="parking"]',
  '["leisure"~"^(park|pitch|playground|garden)$"]',
  '["natural"~"^(tree|tree_row|wood|scrub|grassland)$"]',
  '["barrier"]',
  '["public_transport"="platform"]',
  '[~"^parking:"~"."]',
];
const wayFilters = ['["man_made"~"^(water_tower|chimney|storage_tank)$"]'];
const nodeFilters = [
  '["highway"~"^(crossing|street_lamp|traffic_signals|stop|give_way|bus_stop)$"]', '["kerb"]', '["barrier"]', '["entrance"]',
  '["amenity"~"^(bench|waste_basket|parking)$"]', '["man_made"="street_lamp"]', '["traffic_sign"]', '["traffic_calming"]',
  '["public_transport"="platform"]', '["natural"~"^(tree|scrub|grassland)$"]',
];
const query = `[out:json][timeout:120];(${filters.map((f) => `way${f}(${b});relation${f}(${b});`).join('')}${wayFilters.map((f) => `way${f}(${b});`).join('')}${nodeFilters.map((f) => `node${f}(${b});`).join('')});out geom;`;

const res = await fetch(process.env.OVERPASS_URL ?? 'https://overpass-api.de/api/interpreter', {
  method: 'POST',
  headers: { 'User-Agent': 'ToyCity-pipeline/0.1', 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ data: query }).toString(),
});
if (!res.ok) throw new Error(`Overpass ${String(res.status)}: ${await res.text()}`);
const text = await res.text();
const data = JSON.parse(text) as OverpassResponse;
await mkdir(fileURLToPath(new URL('../../data/', import.meta.url)), { recursive: true });
await writeFile(out, text);

const counts = new Map<string, number>();
const add = (k: string): void => {
  counts.set(k, (counts.get(k) ?? 0) + 1);
};
for (const e of data.elements) {
  const t = e.tags ?? {};
  add(e.type);
  for (const key of ['building', 'building:part', 'highway', 'water', 'landuse', 'leisure', 'kerb', 'barrier', 'entrance', 'man_made',
    'natural', 'amenity', 'public_transport', 'traffic_sign', 'traffic_calming']) {
    const v = t[key];
    if (v !== undefined) {
      add(key);
      add(`${key}=${v}`);
    }
  }
  if (Object.keys(t).some((k) => k.startsWith('parking:'))) add('parking:*');
}
console.log(`elements: ${String(data.elements.length)} -> ${out}`);
for (const [k, n] of [...counts].sort((a, c) => a[0].localeCompare(c[0]))) console.log(`${k}: ${String(n)}`);
if ((counts.get('building:part') ?? 0) > 0) console.log('WARNING: building:part present');
