import proj4 from 'proj4';

export const bbox = { south: 44.445989, west: 26.025531, north: 44.463973, east: 26.050681 };
export const centre = { lat: 44.454981, lon: 26.038106 };

const tmerc = `+proj=tmerc +lat_0=${String(centre.lat)} +lon_0=${String(centre.lon)} +k=1 +x_0=0 +y_0=0 +ellps=WGS84 +units=m +no_defs`;
const converter = proj4('WGS84', tmerc);

export function project(lat: number, lon: number): { x: number; y: number } {
  const [x, y] = converter.forward([lon, lat]);
  return { x, y };
}

export function unproject(x: number, y: number): number[] {
  return converter.inverse([x, y]);
}
