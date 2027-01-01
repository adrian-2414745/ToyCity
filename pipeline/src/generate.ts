import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import type { Material, Mesh } from '@gltf-transform/core';
import { ClipType, areaD, reversePathD } from 'clipper2-ts';
import type { PathD, PathsD } from 'clipper2-ts';
import { convert } from './osm';
import type { OverpassResponse, Tags } from './osm';
import { buildBuildings } from './buildings';
import { bottom, clipToRect, left, MeshBuilder, op, polygonPaths, rectPath, right, shapePaths, top } from './geometry';
import type { Shape } from './geometry';
import { buildRoads } from './roads';
import { buildFence } from './fence';
import { buildMarkings } from './markings';
import { placeTrees, species } from './trees';
import { centre, unproject } from './project';

const root = (p: string): string => fileURLToPath(new URL(`../../${p}`, import.meta.url));

const data = JSON.parse(await readFile(root('data/osm.json'), 'utf8')) as OverpassResponse;
const { polygons, lines, points } = convert(data);

const areaOf = (pred: (t: Tags) => boolean): PathsD =>
  polygons.filter((p) => p.tags.building === undefined && pred(p.tags)).flatMap(polygonPaths);
const waterShapes = clipToRect(areaOf((t) => t.natural === 'water' || t.water !== undefined));
const pitchShapes = clipToRect(areaOf((t) => t.leisure === 'pitch' || t.leisure === 'playground'));
const bareLanduse = new Set(['industrial', 'commercial', 'retail', 'railway']);
const bareShapes = op(ClipType.Difference, areaOf((t) => bareLanduse.has(t.landuse ?? '')),
  areaOf((t) => t.leisure === 'park' || t.leisure === 'garden' || t.landuse === 'grass' || t.landuse === 'meadow'));
const obstaclePaths = polygons.filter((p) => p.tags.building !== undefined || p.tags.man_made === 'water_tower')
  .flatMap(polygonPaths);

const roads = buildRoads(lines, points, polygons.filter((p) => p.tags.amenity === 'parking').flatMap(polygonPaths),
  [...shapePaths(waterShapes), ...obstaclePaths]);
const asphaltShapes = roads.geometry.filter(({ name }) => name === 'roads' || name === 'parking' || name === 'cycleways')
  .flatMap(({ shapes }) => shapePaths(shapes));
const markings = buildMarkings(lines, points,
  shapePaths(roads.geometry.find(({ name }) => name === 'roads')?.shapes ?? []), roads.bridges.low);
const buildings = buildBuildings(polygons, points, roads.centre, asphaltShapes);
const fence = buildFence(waterShapes, roads.widthPaths);

const flatMesh = (list: Shape[], y: number): MeshBuilder => {
  const m = new MeshBuilder();
  for (const s of list) m.flat(s, y);
  return m;
};

const positive = (ring: PathD): PathD => (areaD(ring) > 0 ? ring : reversePathD(ring));
const hardSurfaces = new Set(['roads', 'parking', 'cycleways', 'sidewalks', 'footways', 'crossing-ramps', 'underpass']);
const grassShapes = op(ClipType.Difference, [rectPath], [
  ...roads.geometry.filter(({ name }) => hardSurfaces.has(name)).flatMap(({ shapes }) => shapePaths(shapes)),
  ...buildings.features.flatMap(({ shapes }) => shapePaths(shapes)), ...obstaclePaths,
  ...shapePaths(waterShapes), ...shapePaths(pitchShapes), ...shapePaths(bareShapes),
  ...roads.bridges.low.map(positive),
]);
const grass = flatMesh(grassShapes, 0);
grass.uv = grass.uv.map((v) => v / 4);
roads.asphalt.uv = roads.asphalt.uv.map((v) => v / 2);
const groundRender = flatMesh(op(ClipType.Difference, [rectPath], [...roads.cuts.map(positive), ...shapePaths(grassShapes)]), 0);
const grassArea = grassShapes.reduce((sum, { outer, holes }) => sum + areaD(outer) + holes.reduce((h, ring) => h + areaD(ring), 0), 0);
const ground = roads.ground;

const surface = (...names: string[]): Shape[] => roads.geometry.filter(({ name }) => names.includes(name)).flatMap(({ shapes }) => shapes);
const canopy = JSON.parse(await readFile(root('data/tree-peaks.json'), 'utf8')) as { peaks: number[][] };
const trees = placeTrees(canopy.peaks, {
  drop: [...buildings.features.flatMap(({ shapes }) => shapes), ...waterShapes, ...pitchShapes, ...surface('bridges')],
  hard: surface('sidewalks', 'footways', 'crossing-ramps', 'underpass', 'crossing-ways'),
  asphalt: surface('roads', 'parking', 'cycleways'),
  apartments: buildings.features.filter(({ tags }) => tags.building === 'apartments').flatMap(({ shapes }) => shapes),
});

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

const categories: [string, MeshBuilder, [number, number, number], string?][] = [
  ['ground', groundRender, [0.55, 0.55, 0.5]],
  ['ground', grass, [1, 1, 1], 'grass'],
  ['facade_bloc', buildings.bloc, [1, 1, 1]],
  ['facade_other', buildings.other, [1, 1, 1]],
  ['roofs', buildings.roofs, [1, 1, 1]],
  ['roads', roads.asphalt, [0.25, 0.25, 0.27]],
  ['road_markings', markings.mesh, [0.85, 0.85, 0.82]],
  ['footways', roads.concrete, [0.7, 0.65, 0.55]],
  ['curbs', roads.faces, [0.55, 0.54, 0.51]],
  ['bridges', roads.bridges.sides, [0.55, 0.54, 0.51], 'curbs'],
  ['fence', fence.mesh, [0.1, 0.16, 0.12]],
  ['water', flatMesh(waterShapes, 0.01), [0.25, 0.45, 0.7]],
  ['pitches', flatMesh(pitchShapes, 0.01), [0.45, 0.7, 0.4]],
];

const building = ['facade_bloc', 'facade_other', 'roofs'];
const doc = new Document();
const buffer = doc.createBuffer();
const scene = doc.createScene('world').setExtras({ start });
const materials = new Map<string, Material>();
const meshes = new Map<string, Mesh>();
for (const [name, m, color, materialName = name] of categories) {
  if (m.positions.length === 0) continue;
  const position = doc.createAccessor().setType('VEC3').setArray(new Float32Array(m.positions)).setBuffer(buffer);
  const normal = doc.createAccessor().setType('VEC3').setArray(new Float32Array(m.normals)).setBuffer(buffer);
  const material = materials.get(materialName) ??
    doc.createMaterial(materialName).setBaseColorFactor([...color, 1]).setRoughnessFactor(1).setMetallicFactor(0);
  materials.set(materialName, material);
  const prim = doc.createPrimitive().setAttribute('POSITION', position).setAttribute('NORMAL', normal).setMaterial(material);
  if (['roads', 'road_markings', 'footways', 'curbs', 'grass', ...building].includes(materialName)) {
    prim.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(new Float32Array(m.uv)).setBuffer(buffer));
  }
  if (building.includes(name)) {
    prim.setAttribute('COLOR_0', doc.createAccessor().setType('VEC3').setArray(new Float32Array(m.colors)).setBuffer(buffer));
  }
  const existing = meshes.get(name);
  if (existing) existing.addPrimitive(prim);
  else {
    const mesh = doc.createMesh(name).addPrimitive(prim);
    meshes.set(name, mesh);
    scene.addChild(doc.createNode(name).setMesh(mesh));
  }
  console.log(`${materialName}: ${String(m.positions.length / 9)} triangles`);
}
doc.getRoot().setDefaultScene(scene);

await mkdir(fileURLToPath(new URL('../out/', import.meta.url)), { recursive: true });
const out = fileURLToPath(new URL('../out/world.raw.glb', import.meta.url));
await new NodeIO().write(out, doc);
const blocking = { positions: [...roads.faces.positions, ...roads.bridges.blocking.positions, ...buildings.collision.positions,
  ...fence.collision.positions] };
const collision = [ground, roads.asphalt, roads.concrete, blocking].map(({ positions }) => {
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
await writeFile(root('pipeline/out/trees.json'), JSON.stringify({
  variants: species.flatMap((s) => [`${s}_a`, `${s}_b`]),
  fields: ['x', 'z', 'variant', 'height', 'crown radius', 'yaw'],
  trees: trees.trees,
}));

const multiPolygon = (shapes: Shape[]) => ({
  type: 'MultiPolygon',
  coordinates: shapes.map(({ outer, holes }) => [outer, ...holes].map((ring) =>
    [...ring, ...ring.slice(0, 1)].map((p) => unproject(p.x, p.y)),
  )),
});
const features = [
  ...[...roads.geometry, { name: 'road-markings', shapes: markings.shapes }].map(({ name, shapes }) => ({ type: 'Feature', properties: { surface: name }, geometry: multiPolygon(shapes) })),
  ...buildings.features.map(({ tags, id, height, levels, tint, shapes }) => ({
    type: 'Feature',
    properties: { osm: id, building: tags.building, man_made: tags.man_made, height, levels, tint },
    geometry: multiPolygon(shapes),
  })),
];
await writeFile(root('pipeline/out/world.geometry.geojson'), JSON.stringify({
  type: 'FeatureCollection', attribution: '\u00a9 OpenStreetMap contributors', license: 'https://www.openstreetmap.org/copyright', features,
}));
const round = (v: number): number => Math.round(v * 10) / 10;
await writeFile(root('pipeline/out/buildings.json'), JSON.stringify({
  origin: [centre.lat, centre.lon],
  buildings: buildings.features.map(({ tags, id, levels, shapes }) => ({
    id, type: tags.building ?? tags.man_made, levels,
    rings: shapes.flatMap(({ outer, holes }) => [outer, ...holes].map((ring) => ring.flatMap((p) => [round(p.x), round(p.y)]))),
  })),
}));
console.log(`ground: ${(right - left).toFixed(1)} x ${(top - bottom).toFixed(1)} m, grass ${grassArea.toFixed(0)} m²`);
console.log(`start: [${String(start[0])}, ${String(start[1])}]`);
console.log(`buildings ${JSON.stringify(buildings.stats)}`);
console.log(`bridges ${JSON.stringify(roads.bridges.stats)}`);
console.log(`fence ${JSON.stringify(fence.stats)}`);
console.log(`markings ${JSON.stringify(markings.stats)}`);
console.log(`trees ${JSON.stringify(trees.stats)} ${JSON.stringify(trees.counts)}`);
console.log(`collision triangles ${JSON.stringify([ground, roads.asphalt, roads.concrete, blocking].map(({ positions }) => positions.length / 9))}`);
console.log(`wrote ${out}`);
