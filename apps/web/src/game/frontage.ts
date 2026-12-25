/**
 * What stands in front of the shops: somebody at the counter, and scooters and motorbikes parked nose in, wherever there is room between
 * the shop's step and the line people walk on. Worked out with the map tile, so it is the same every time she comes by, and clear of
 * stalls, poles, trees, hoardings and the next street.
 */
import { rnd } from "./cityBlocks";
import { footLine } from "./kerb";
import { bitAt, boardAt, clearOfParkedVehicles, clearOfReserved, clearOfStandingPeople, distToRoad, polesAlong, stallAt } from "./propPlacement";
import { insideBuilding, roadsNear } from "./roads";

/** Numbers to a unit in cityBlocks, and to a place here: `x, z, yaw, seed`. */
const UNIT = 6;
export const PLACE = 4;
export interface Frontage { bikes: number[]; buyers: number[] }
interface Thing { x: number; z: number; r: number }
/** A two-wheeler: half its length and half its width, handlebar included. */
export const BIKE = { long: 1, wide: 0.4 };

/** Everything the street furniture rules put on the footpaths around a square of the map. */
function furniture(x: number, z: number, reach: number): (x: number, z: number, r: number) => boolean {
  const cells = new Map<string, Thing[]>(), put = (p: [number, number] | null | undefined, r: number) => { if (!p) return; const k = Math.floor(p[0] / 8) + "," + Math.floor(p[1] / 8), l = cells.get(k), t = { x: p[0], z: p[1], r }; if (l) l.push(t); else cells.set(k, [t]); };
  const segs = roadsNear(x, z, reach).filter(s => s.len > 18 && s.cls !== "service"); for (const r of segs) { for (let d = 22; d < r.len; d += 44) put(stallAt(r, d)?.p, 1.45); for (let d = 31; d < r.len; d += 83) put(bitAt(r, d)?.p, 0.6); if (r.w >= 10) for (let d = 60; d < r.len; d += 170) for (const side of [1, -1]) put(boardAt(r, d, side), 2.6); }
  for (const p of polesAlong(segs, Infinity)) put(p.p, 0.25);
  return (px, pz, r) => { const a = Math.floor(px / 8), b = Math.floor(pz / 8); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const t of cells.get(a + i + "," + (b + j)) ?? []) if (Math.hypot(t.x - px, t.z - pz) < t.r + r) return false; return true; };
}

export function frontage(units: number[], square: { x: number; z: number; size: number }, others: Thing[]): Frontage {
  const out: Frontage = { bikes: [], buyers: [] }; if (!units.length) return out; const open = furniture(square.x + square.size / 2, square.z + square.size / 2, square.size * 0.72), put: Thing[] = [];
  /** Clear of everything, and `behind` metres or more on the shop's side of every line people walk on. */
  const free = (x: number, z: number, r: number, behind: number) => {
    if (insideBuilding(x, z, r * 0.8) || !open(x, z, r) || put.some(t => Math.abs(t.x - x) < 2 && Math.hypot(t.x - x, t.z - z) < t.r + r) || others.some(t => Math.abs(t.x - x) < t.r + r && Math.hypot(t.x - x, t.z - z) < t.r + r)) return false;
    for (const s of roadsNear(x, z, 22)) if (s.cls !== "service" && distToRoad(x, z, s) - s.w / 2 < footLine(s) + behind) return false;
    return clearOfReserved(x, z, r) && clearOfParkedVehicles(x, z, r) && clearOfStandingPeople(x, z, r);
  };
  for (let i = 0; i < units.length; i += UNIT) {
    const [x, z, nx, nz, w, deep] = units.slice(i, i + UNIT), id = Math.round(x * 13) * 31 + Math.round(z * 13), r = (n: number, m = 0) => rnd(id, n, m), at = (u: number, v: number): [number, number] => [x + nz * u + nx * v, z - nx * u + nz * v], face = Math.atan2(-nx, -nz);
    // somebody buying, now and then two of them
    for (let k = 0; k < (r(1) < 0.09 ? 2 : r(1) < 0.36 ? 1 : 0); k++) { const u = (k ? 0.62 : 0) + (r(2) - 0.5) * (w - 1.4) * (k ? 0.2 : 0.7), p = at(u, deep + 0.3 + 0.12 * r(3, k)); if (!free(p[0], p[1], 0.3, 0.5)) continue; put.push({ x: p[0], z: p[1], r: 0.3 }); out.buyers.push(p[0], p[1], face + (r(4, k) - 0.5) * 0.7, r(5, k)); }
    // and what they came on
    if (r(6) > 0.5) continue; const many = 1 + Math.floor(r(7) * 3.2), out0 = r(8) < 0.22 ? Math.PI : 0; let u = -w / 2 + 0.45 + r(9) * 0.5, stood = 0;
    for (let k = 0; k < many && u < w / 2 - 0.3; k++, u += 0.78 + 0.16 * r(10, k)) { const v = deep + 0.28 + BIKE.long + 0.12 * r(11, k), yaw = face + out0 + (r(12, k) - 0.5) * 0.34, ends = [-0.72, 0, 0.72].map(e => at(u, v + e)); if (!ends.every(p => free(p[0], p[1], 0.33, 0.62))) continue; const p = ends[1]; for (const e of ends) put.push({ x: e[0], z: e[1], r: 0.26 }); out.bikes.push(p[0], p[1], yaw, r(13, k)); stood++; }
    // no room to stand nose in: one along the front
    if (!stood && w > 2.6) { const v = deep + 0.18 + BIKE.wide, ends = [-0.72, 0, 0.72].map(e => at(e + (r(14) - 0.5) * (w - 2.3), v)); if (ends.every(p => free(p[0], p[1], 0.33, 0.45))) { for (const e of ends) put.push({ x: e[0], z: e[1], r: 0.26 }); out.bikes.push(ends[1][0], ends[1][1], face + (r(15) < 0.5 ? 1 : -1) * Math.PI / 2 + (r(16) - 0.5) * 0.12, r(17)); } }
  }
  return out;
}
