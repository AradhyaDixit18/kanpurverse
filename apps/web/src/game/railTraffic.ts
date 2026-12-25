/**
 * Where the trains are. Mapped rails are joined into through lines that never double back at a switch; a timetable then drives a train
 * along each, slowing for its stops, with every vehicle standing on its own two bogies round the bends. Pure, tested in tests/rail.test.ts.
 */
export type P2 = [number, number];
/** Length of one metro car, coupler to coupler (m). */
export const METRO_CAR = 21.8;
export interface RailWay { id: number; pts: P2[]; tracks?: number }
export interface Line { pts: P2[]; cum: number[]; length: number; ids: number[] }
export function lineOf(pts: P2[], ids: number[] = []): Line { const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, cum, length: cum[cum.length - 1] ?? 0, ids }; }
const near = (a: P2, b: P2) => Math.abs(a[0] - b[0]) < 1.5 && Math.abs(a[1] - b[1]) < 1.5, dir = (a: P2, b: P2): P2 => { const x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
/** Longest through lines first; a line only carries on where the next rail runs the same way (within about 25 degrees). Each rail is used once. */
export function throughLines(ways: RailWay[], count: number): Line[] {
  const pool = ways.filter(w => w.pts.length > 1), used = new Set<number>(), out: Line[] = [];
  const grow = (seed: RailWay, taken: Set<number>) => { let pts = seed.pts.slice(); const ids = [seed.id]; taken.add(seed.id);
    for (let end = 0; end < 2; end++) { for (let guard = 0; guard < 300; guard++) { const tip = pts[pts.length - 1], way = dir(pts[pts.length - 2], tip); let best: { w: RailWay; pts: P2[]; c: number } | null = null; for (const w of pool) { if (taken.has(w.id) || used.has(w.id)) continue; const p = near(w.pts[0], tip) ? w.pts : near(w.pts[w.pts.length - 1], tip) ? w.pts.slice().reverse() : null; if (!p) continue; const d = dir(p[0], p[1]), c = d[0] * way[0] + d[1] * way[1]; if (c > 0.9 && (!best || c > best.c)) best = { w, pts: p, c }; } if (!best) break; taken.add(best.w.id); ids.push(best.w.id); pts = pts.concat(best.pts.slice(1)); } pts = pts.slice().reverse(); } return lineOf(pts, ids); };
  for (let n = 0; n < count; n++) { let best: Line | null = null; for (const seed of pool.filter(w => !used.has(w.id)).sort((a, b) => lineOf(b.pts).length - lineOf(a.pts).length).slice(0, 14)) { const l = grow(seed, new Set()); if (!best || l.length > best.length) best = l; } if (!best) break; best.ids.forEach(i => used.add(i)); out.push(best); }
  return out;
}
/** Position and heading at a distance along a line. */
export function along(l: Line, s: number) { const t = Math.max(0, Math.min(l.length, s)); let lo = 1, hi = l.cum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (l.cum[m] < t) lo = m + 1; else hi = m; } const a = l.pts[lo - 1], b = l.pts[lo], d = l.cum[lo] - l.cum[lo - 1] || 1, u = (t - l.cum[lo - 1]) / d; return { x: a[0] + (b[0] - a[0]) * u, z: a[1] + (b[1] - a[1]) * u, tx: (b[0] - a[0]) / d, tz: (b[1] - a[1]) / d }; }
/** Distance along a line nearest to a point, and how far off it is. */
export function nearestOn(l: Line, x: number, z: number) { let best = { s: 0, d: Infinity }; for (let i = 1; i < l.pts.length; i++) { const [ax, az] = l.pts[i - 1], dx = l.pts[i][0] - ax, dz = l.pts[i][1] - az, q = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / q)), d = Math.hypot(x - ax - dx * u, z - az - dz * u); if (d < best.d) best = { s: l.cum[i - 1] + Math.sqrt(q) * u, d }; } return best; }

export interface Service { line: Line; back: boolean; stops: number[]; speed: number; halt: number; /** Seconds of quiet between one train leaving the map and the next arriving. */ gap: number; lengths: number[]; start: number }
const ACC = 0.55;
/** Seconds to cover a distance from rest to rest, and how far along it one is after t. */
const legTime = (d: number, v: number) => (d < (v * v) / ACC ? 2 * Math.sqrt(d / ACC) : d / v + v / ACC);
function legAt(d: number, v: number, t: number) { const T = legTime(d, v), short = d < (v * v) / ACC, top = short ? Math.sqrt(d * ACC) : v, ta = top / ACC; if (t <= ta) return { s: 0.5 * ACC * t * t, v: ACC * t }; if (t >= T - ta) { const q = Math.max(0, T - t); return { s: d - 0.5 * ACC * q * q, v: ACC * q }; } return { s: 0.5 * ACC * ta * ta + top * (t - ta), v: top }; }
/** Front-to-back middle of the train at a moment, or null while there is none on the map. */
export function trainAt(sv: Service, seconds: number): { s: number; v: number; halted: boolean } | null {
  const half = sv.lengths.reduce((a, b) => a + b, 0) / 2, L = sv.line.length, marks = [half, ...sv.stops.map(s => (sv.back ? L - s : s)).filter(s => s > half + 60 && s < L - half - 60).sort((a, b) => a - b), L - half]; if (marks[marks.length - 1] <= marks[0]) return null;
  let period = sv.gap; for (let i = 1; i < marks.length; i++) period += legTime(marks[i] - marks[i - 1], sv.speed) + (i < marks.length - 1 ? sv.halt : 0); let t = (((seconds + sv.start) % period) + period) % period;
  for (let i = 1; i < marks.length; i++) { const d = marks[i] - marks[i - 1], T = legTime(d, sv.speed); if (t < T) { const q = legAt(d, sv.speed, t); return { s: marks[i - 1] + q.s, v: q.v, halted: false }; } t -= T; if (i < marks.length - 1) { if (t < sv.halt) return { s: marks[i], v: 0, halted: true }; t -= sv.halt; } } return null;
}
/** Every vehicle's middle and heading (local +z forwards), leading one first. */
export function consist(sv: Service, s: number): { x: number; z: number; yaw: number }[] { const total = sv.lengths.reduce((a, b) => a + b, 0), L = sv.line.length; let at = s + total / 2; return sv.lengths.map(len => { const c = at - len / 2; at -= len; const f = along(sv.line, sv.back ? L - c - len * 0.32 : c + len * 0.32), r = along(sv.line, sv.back ? L - c + len * 0.32 : c - len * 0.32); return { x: (f.x + r.x) / 2, z: (f.z + r.z) / 2, yaw: Math.atan2(f.x - r.x, f.z - r.z) }; }); }
/** True when a train is on, or about to reach, a point of its line. */
export function approaching(sv: Service, s: number, seconds: number, warning = 13) { const q = trainAt(sv, seconds); if (!q) return false; const here = sv.back ? sv.line.length - s : s, half = sv.lengths.reduce((a, b) => a + b, 0) / 2, ahead = here - q.s; return ahead > -half - 12 && ahead < half + 40 + Math.max(q.v, 4) * warning; }
