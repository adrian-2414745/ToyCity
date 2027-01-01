export interface LatLon {
  lat: number;
  lon: number;
}

export type Tags = Record<string, string | undefined>;

export interface OverpassWay {
  type: 'way';
  id: number;
  tags?: Tags;
  geometry?: LatLon[];
  nodes?: number[];
}

export interface OverpassMember {
  type: 'node' | 'way' | 'relation';
  ref: number;
  role: string;
  geometry?: LatLon[];
}

export interface OverpassRelation {
  type: 'relation';
  id: number;
  tags?: Tags;
  members: OverpassMember[];
}

export interface OverpassNode extends LatLon {
  type: 'node';
  id: number;
  tags?: Tags;
}

export type OverpassElement = OverpassWay | OverpassRelation | OverpassNode;

export interface OverpassResponse {
  elements: OverpassElement[];
}

export interface Polygon {
  id: string;
  tags: Tags;
  outer: LatLon[][];
  inner: LatLon[][];
  nodes: number[];
}

export interface Line {
  id: string;
  tags: Tags;
  points: LatLon[];
  nodes: number[];
}

const same = (a: LatLon, b: LatLon): boolean => a.lat === b.lat && a.lon === b.lon;

function isClosed(g: LatLon[]): boolean {
  const first = g[0];
  const last = g[g.length - 1];
  return g.length >= 4 && first !== undefined && last !== undefined && same(first, last);
}

function joinRings(parts: LatLon[][]): LatLon[][] {
  const rings: LatLon[][] = [];
  const open = parts.filter((p) => p.length >= 2).map((p) => [...p]);
  while (open.length > 0) {
    let ring = open.shift() ?? [];
    let changed = true;
    while (!isClosed(ring) && changed) {
      changed = false;
      const end = ring[ring.length - 1];
      if (end === undefined) break;
      for (let i = 0; i < open.length; i++) {
        const p = open[i] ?? [];
        const pFirst = p[0];
        const pLast = p[p.length - 1];
        if (pFirst !== undefined && same(pFirst, end)) ring = ring.concat(p.slice(1));
        else if (pLast !== undefined && same(pLast, end)) ring = ring.concat([...p].reverse().slice(1));
        else continue;
        open.splice(i, 1);
        changed = true;
        break;
      }
    }
    if (isClosed(ring)) rings.push(ring);
  }
  return rings;
}

const areaKeys = ['building', 'landuse', 'leisure', 'water', 'area', 'man_made'];

function isAreaWay(tags: Tags): boolean {
  if (tags.area === 'no') return false;
  if (tags.highway !== undefined) return tags.area === 'yes';
  return areaKeys.some((k) => tags[k] !== undefined) || tags.natural === 'water' || tags.amenity === 'parking';
}

export function convert(data: OverpassResponse): { polygons: Polygon[]; lines: Line[]; points: OverpassNode[] } {
  const polygons: Polygon[] = [];
  const lines: Line[] = [];
  const points: OverpassNode[] = [];
  for (const e of data.elements) {
    const tags = e.tags ?? {};
    if (e.type === 'way') {
      const g = e.geometry ?? [];
      if (g.length < 2) continue;
      if (isClosed(g) && isAreaWay(tags)) polygons.push({ id: `w${String(e.id)}`, tags, outer: [g], inner: [], nodes: e.nodes ?? [] });
      else if (tags.highway !== undefined) lines.push({ id: `w${String(e.id)}`, tags, points: g, nodes: e.nodes ?? [] });
    } else if (e.type === 'node') {
      points.push(e);
    } else if (tags.type === 'multipolygon' || tags.type === 'building') {
      const ways = e.members.filter((m) => m.type === 'way');
      const outer = joinRings(ways.filter((m) => m.role !== 'inner').map((m) => m.geometry ?? []));
      const inner = joinRings(ways.filter((m) => m.role === 'inner').map((m) => m.geometry ?? []));
      if (outer.length > 0) polygons.push({ id: `r${String(e.id)}`, tags, outer, inner, nodes: [] });
    }
  }
  return { polygons, lines, points };
}
