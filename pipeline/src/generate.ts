import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { ClipType } from 'clipper2-ts';
import type { PathsD } from 'clipper2-ts';
import { convert } from './osm';
import type { OverpassResponse, Tags } from './osm';
import { bottom, clipToRect, left, MeshBuilder, op, polygonPaths, right, shapePaths, top } from './geometry';
import type { Shape } from './geometry';
import { buildRoads } from './roads';
import { unproject } from './project';

const root = (p: string): string => fileURLToPath(new URL(`../../${p}`, import.meta.url));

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

const data = JSON.parse(await readFile(root('data/osm.json'), 'utf8')) as OverpassResponse;
const { polygons, lines, points } = convert(data);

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

const roads = buildRoads(lines, points, polygons.filter((p) => p.tags.amenity === 'parking').flatMap(polygonPaths),
  [...shapePaths(waterShapes), ...polygons.filter((p) => p.tags.building !== undefined).flatMap(polygonPaths)]);

const flatMesh = (list: Shape[], y: number): MeshBuilder => {
  const m = new MeshBuilder();
  for (const s of list) m.flat(s, y);
  return m;
};

const ground = roads.ground;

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
  ['roads', roads.asphalt, [0.25, 0.25, 0.27]],
  ['footways', roads.concrete, [0.7, 0.65, 0.55]],
  ['curbs', roads.faces, [0.55, 0.54, 0.51]],
  ['water', flatMesh(waterShapes, 0.01), [0.25, 0.45, 0.7]],
  ['parks', flatMesh(parkShapes, 0.01), [0.35, 0.6, 0.3]],
  ['pitches', flatMesh(pitchShapes, 0.01), [0.45, 0.7, 0.4]],
];

const doc = new Document();
const buffer = doc.createBuffer();
const scene = doc.createScene('world').setExtras({ start });
for (const [name, m, color] of categories) {
  if (m.positions.length === 0) continue;
  const position = doc.createAccessor().setType('VEC3').setArray(new Float32Array(m.positions)).setBuffer(buffer);
  const normal = doc.createAccessor().setType('VEC3').setArray(new Float32Array(m.normals)).setBuffer(buffer);
  const material = doc.createMaterial(name).setBaseColorFactor([...color, 1]).setRoughnessFactor(1).setMetallicFactor(0);
  const prim = doc.createPrimitive().setAttribute('POSITION', position).setAttribute('NORMAL', normal).setMaterial(material);
  if (name === 'roads' || name === 'footways' || name === 'curbs') {
    prim.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(new Float32Array(m.uv)).setBuffer(buffer));
  }
  const mesh = doc.createMesh(name).addPrimitive(prim);
  scene.addChild(doc.createNode(name).setMesh(mesh));
  console.log(`${name}: ${String(m.positions.length / 9)} triangles`);
}
doc.getRoot().setDefaultScene(scene);

await mkdir(fileURLToPath(new URL('../out/', import.meta.url)), { recursive: true });
const out = fileURLToPath(new URL('../out/world.raw.glb', import.meta.url));
await new NodeIO().write(out, doc);
const collision = [ground, roads.asphalt, roads.concrete, roads.faces].map(({ positions }) => {
  const vertices: number[] = [];
  const indices: number[] = [];
  const lookup = new Map<string, number>();
  for (let i = 0; i < positions.length; i += 3) {
    const point = positions.slice(i, i + 3);
    const key = point.join(',');
    let index = lookup.get(key);
    if (index === undefined) {
      index = vertices.length / 3;
      lookup.set(key, index);
      vertices.push(...point);
    }
    indices.push(index);
  }
  const header = Buffer.alloc(8);
  header.writeUInt32LE(vertices.length);
  header.writeUInt32LE(indices.length, 4);
  return Buffer.concat([header, Buffer.from(Float32Array.from(vertices).buffer), Buffer.from(Uint32Array.from(indices).buffer)]);
});
await writeFile(root('pipeline/out/collision.bin'), Buffer.concat(collision));

const features = roads.geometry.map(({ name, shapes }) => ({
  type: 'Feature',
  properties: { surface: name },
  geometry: {
    type: 'MultiPolygon',
    coordinates: shapes.map(({ outer, holes }) => [outer, ...holes].map((ring) =>
      [...ring, ...ring.slice(0, 1)].map((p) => unproject(p.x, p.y)),
    )),
  },
}));
await writeFile(root('pipeline/out/world.geometry.geojson'), JSON.stringify({
  type: 'FeatureCollection', attribution: '\u00a9 OpenStreetMap contributors', license: 'https://www.openstreetmap.org/copyright', features,
}));
console.log(`ground: ${(right - left).toFixed(1)} x ${(top - bottom).toFixed(1)} m`);
console.log(`start: [${String(start[0])}, ${String(start[1])}]`);
console.log(`buildings height=${String(heightStats.height)} levels=${String(heightStats.levels)} default=${String(heightStats.default)}`);
console.log(`wrote ${out}`);
