/**
 * Speed breakers: a hump right across the street in yellow and black, on side streets, and before every school and hospital. The street
 * builder paints them (cityStreets.ts) and wheels ride over them (vehicleModels.tsx, Vehicles.tsx); both ask here where they are.
 */
import { CIVIC, civicGate } from "./civicSites";

type P2 = [number, number];
export interface HumpRoad { id: number; cls: string; w: number; bridge?: boolean; name?: string; pts: P2[] }
export interface Hump { x: number; z: number; /** Along the street. */ tx: number; tz: number; w: number }
/** Half length along the street and height (m). */
export const HUMP = { half: 0.8, high: 0.085 } as const;
const chance = (a: number, b: number) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const lengthOf = (p: P2[]) => { let l = 0; for (let i = 0; i + 1 < p.length; i++) l += Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]); return l; };
const at = (p: P2[], s: number) => { let d = 0; for (let i = 0; i + 1 < p.length; i++) { const dx = p[i + 1][0] - p[i][0], dz = p[i + 1][1] - p[i][1], l = Math.hypot(dx, dz) || 1; if (d + l >= s || i + 2 === p.length) { const t = (s - d) / l; return { x: p[i][0] + dx * t, z: p[i][1] + dz * t, tx: dx / l, tz: dz / l }; } d += l; } return { x: p[0][0], z: p[0][1], tx: 1, tz: 0 }; };
/** Every hump in the city: none within 13 m of a junction, none on the main roads except where children or the sick cross. */
export function humpsOf(roads: HumpRoad[]): Hump[] {
  const meet = new Map<string, number>(), key = (p: P2) => Math.round(p[0] * 5) + "," + Math.round(p[1] * 5), out: Hump[] = []; for (const r of roads) for (const p of r.pts) meet.set(key(p), (meet.get(key(p)) ?? 0) + 1);
  const laid = new Map<number, Hump[]>(), sq = (v: number) => Math.floor(v / 26), beside = (p: { x: number; z: number }) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const h of laid.get((sq(p.x) + i) * 8192 + sq(p.z) + j) ?? []) if (Math.hypot(h.x - p.x, h.z - p.z) < 26) return true; return false; };
  const spots = CIVIC.filter(c => c.kind === "school" || c.kind === "college" || c.kind === "hospital").map(c => civicGate(c, 4).p);
  for (const r of roads) {
    if (r.bridge || r.w < 4.8 || r.w > 13.5 || r.pts.length < 2 || r.cls === "service" || r.cls === "pedestrian") continue; const L = lengthOf(r.pts); if (L < 34) continue; const side = r.w <= 8 && /residential|unclassified|living|tertiary/.test(r.cls), stops: number[] = []; let s = 0; r.pts.forEach((p, i) => { if (i) s += Math.hypot(p[0] - r.pts[i - 1][0], p[1] - r.pts[i - 1][1]); if ((meet.get(key(p)) ?? 0) > 1) stops.push(s); });
    const put = (d: number) => { if (d < 9 || d > L - 9 || stops.some(q => Math.abs(q - d) < 13)) return; const p = at(r.pts, d); if (beside(p)) return; const h = { ...p, w: r.w }, k = sq(h.x) * 8192 + sq(h.z), l = laid.get(k); out.push(h); if (l) l.push(h); else laid.set(k, [h]); };
    if (side) for (let d = 30 + 50 * chance(r.id, 1), n = 2; d < L; d += 100 + 110 * chance(r.id, n++)) put(d);
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const p of r.pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
    for (const c of spots) { if (c[0] < x0 - 14 || c[0] > x1 + 14 || c[1] < z0 - 14 || c[1] > z1 + 14) continue; let best = 1e9, where = 0, run = 0; for (let i = 0; i + 1 < r.pts.length; i++) { const [a, b] = [r.pts[i], r.pts[i + 1]], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, t = Math.max(0, Math.min(1, ((c[0] - a[0]) * dx + (c[1] - a[1]) * dz) / (l * l))), q = Math.hypot(c[0] - a[0] - dx * t, c[1] - a[1] - dz * t); if (q < best) { best = q; where = run + l * t; } run += l; } if (best < 14) { put(where - 20); put(where + 20); } }
  }
  return out;
}
const CELL = 24; let grid = new Map<string, Hump[]>();
/** The page keeps them filed by square, for the wheels. */
export function layHumps(roads: HumpRoad[]) { grid = new Map(); for (const h of humpsOf(roads)) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = Math.floor(h.x / CELL) + i + "," + (Math.floor(h.z / CELL) + j), l = grid.get(k); if (l) l.push(h); else grid.set(k, [h]); } }
/** Height of the road above its level at a spot. */
export function bumpAt(x: number, z: number): number {
  const l = grid.get(Math.floor(x / CELL) + "," + Math.floor(z / CELL)); if (!l) return 0; for (const h of l) { const dx = x - h.x, dz = z - h.z, u = Math.abs(dx * h.tx + dz * h.tz); if (u > HUMP.half || Math.abs(dx * -h.tz + dz * h.tx) > h.w / 2) continue; return HUMP.high * 0.5 * (1 + Math.cos((u / HUMP.half) * Math.PI)); } return 0;
}
