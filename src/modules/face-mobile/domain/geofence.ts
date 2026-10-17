import type { Coordinate, Geometry } from "./contracts";

const EARTH_M = 6371008.8;
const rad = (n: number) => n * Math.PI / 180;
export function distanceM(a: Coordinate, b: Coordinate) {
  const h = Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))));
}
// Local metric projection; perimeter limits below keep this a building-scale calculation.
function project(p: Coordinate, origin: Coordinate) {
  let dl = p.longitude - origin.longitude;
  if (dl > 180) dl -= 360;
  if (dl < -180) dl += 360;
  return [rad(dl) * EARTH_M * Math.cos(rad(origin.latitude)), rad(p.latitude - origin.latitude) * EARTH_M];
}
function segmentDistance(a: number[], b: number[]) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, -(a[0] * dx + a[1] * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(a[0] + t * dx, a[1] + t * dy);
}
export function validateGeometry(g: Geometry) {
  if (g.type === "circle") return;
  const vs = g.vertices.map(p => project(p, g.vertices[0]));
  if (vs.some(v => Math.hypot(...v) > 20000)) throw new Error("Polígono excede 20 km");
  const area = vs.reduce((sum, a, i) => { const b = vs[(i + 1) % vs.length]; return sum + a[0] * b[1] - b[0] * a[1]; }, 0);
  if (Math.abs(area) < 2) throw new Error("Polígono degenerado");
  const orient = (a: number[], b: number[], c: number[]) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let i = 0; i < vs.length; i++) {
    const a = vs[i], b = vs[(i + 1) % vs.length];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.1) throw new Error("Vértices repetidos");
    for (let j = i + 2; j < vs.length; j++) {
      if (i === 0 && j === vs.length - 1) continue;
      const c = vs[j], d = vs[(j + 1) % vs.length];
      if (orient(a, b, c) * orient(a, b, d) <= 0 && orient(c, d, a) * orient(c, d, b) <= 0 &&
        Math.max(Math.min(a[0], b[0]), Math.min(c[0], d[0])) <= Math.min(Math.max(a[0], b[0]), Math.max(c[0], d[0])) &&
        Math.max(Math.min(a[1], b[1]), Math.min(c[1], d[1])) <= Math.min(Math.max(a[1], b[1]), Math.max(c[1], d[1]))) throw new Error("Polígono com interseção");
    }
  }
}
export function evaluateLocation(args: {
  geometry: Geometry; location: Coordinate & { accuracyM: number; mocked: boolean; measuredAt: string };
  now: Date; maxAccuracyM: number; maxAgeMs?: number;
}): "INSIDE" | "OUTSIDE" | "INCONCLUSIVE" | "TAMPERED" {
  const { geometry: g, location: p } = args;
  if (p.mocked) return "TAMPERED";
  const age = args.now.getTime() - Date.parse(p.measuredAt);
  if (!Number.isFinite(age) || age < -5000 || age > (args.maxAgeMs ?? 30000) ||
    !Number.isFinite(p.accuracyM) || p.accuracyM <= 0 || p.accuracyM > args.maxAccuracyM) return "INCONCLUSIVE";
  if (g.type === "circle") {
    const d = distanceM(g.center, p);
    return d + p.accuracyM < g.radiusM ? "INSIDE" : d - p.accuracyM > g.radiusM ? "OUTSIDE" : "INCONCLUSIVE";
  }
  validateGeometry(g);
  const vs = g.vertices.map(v => project(v, p));
  let inside = false, edgeDistance = Infinity;
  vs.forEach((a, i) => {
    const b = vs[(i + 1) % vs.length];
    if ((a[1] > 0) !== (b[1] > 0) && 0 < (b[0] - a[0]) * -a[1] / (b[1] - a[1]) + a[0]) inside = !inside;
    edgeDistance = Math.min(edgeDistance, segmentDistance(a, b));
  });
  return edgeDistance <= p.accuracyM ? "INCONCLUSIVE" : inside ? "INSIDE" : "OUTSIDE";
}
