const A = 6378137;
const F = 1 / 298.257223563;
const E2 = F * (2 - F);
const DEG = Math.PI / 180;

export function toLatLon(origin: [number, number], east: number, north: number): [number, number] {
  const lat0 = origin[0] * DEG;
  const meridian = (lat: number): number => (A * (1 - E2)) / (1 - E2 * Math.sin(lat) ** 2) ** 1.5;
  const guess = lat0 + north / meridian(lat0);
  const lat = lat0 + north / meridian((lat0 + guess) / 2);
  const normal = A / Math.sqrt(1 - E2 * Math.sin(lat) ** 2);
  const lon = origin[1] * DEG + east / (normal * Math.cos(lat));
  return [lat / DEG, lon / DEG];
}
