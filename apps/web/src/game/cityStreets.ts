/**
 * Everything painted on or raised above the carriageway: lane lines, zebra crossings and stop lines that respect junctions, black and
 * white kerb stones, railway track and the flyovers. Works on the whole street network once, then hands each tile its share.
 */
import * as THREE from "three";
import { TILE } from "./cityGround";

type P2 = [number, number];
export interface StreetRoad { id: number; cls: string; w: number; pw?: number; oneway?: boolean; bridge?: boolean; name?: string; pts: P2[] }
export interface StreetRail { id: number; pts: P2[]; tracks: number }
export const tileOf = (x: number, z: number) => Math.floor(x / TILE) + "," + Math.floor(z / TILE);
const lengthOf = (p: P2[]) => { let l = 0; for (let i = 0; i + 1 < p.length; i++) l += Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]); return l; };
/** Point and direction at a distance along a polyline. */
export function along(p: P2[], s: number) { let i = 0, d = 0, l = 0; for (; i + 1 < p.length; i++) { l = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]); if (d + l >= s || i + 2 === p.length) break; d += l; } const a = p[i], b = p[i + 1], t = l ? (s - d) / l : 0, tx = (b[0] - a[0]) / (l || 1), tz = (b[1] - a[1]) / (l || 1); return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, tx, tz }; }

/** Flat paint and small upright strips, with a colour per corner. */
export class Paint {
  pos: number[] = []; nor: number[] = []; col: number[] = []; idx: number[] = [];
  private corner(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: number) { this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.col.push(c, c, c * 0.95); }
  /** Rectangle on the road centred at (x, z), `l` along (tx, tz) and `w` across. */
  flat(x: number, z: number, tx: number, tz: number, l: number, w: number, y = 0.012, c = 0.82) { const n = this.pos.length / 3, a = (tx * l) / 2, b = (tz * l) / 2, e = (-tz * w) / 2, f = (tx * w) / 2; this.corner(x - a - e, y, z - b - f, 0, 1, 0, c); this.corner(x + a - e, y, z + b - f, 0, 1, 0, c); this.corner(x - a + e, y, z - b + f, 0, 1, 0, c); this.corner(x + a + e, y, z + b + f, 0, 1, 0, c); this.idx.push(n, n + 2, n + 1, n + 1, n + 2, n + 3); }
  /** Raised block, five faces, for kerbs and sleepers. */
  block(x: number, z: number, tx: number, tz: number, l: number, w: number, y0: number, y1: number, c: number) {
    this.flat(x, z, tx, tz, l, w, y1, c); const nx = -tz, nz = tx;
    for (const s of [1, -1]) { const n = this.pos.length / 3, ox = (nx * w * s) / 2, oz = (nz * w * s) / 2, a = (tx * l * s) / 2, b = (tz * l * s) / 2; this.corner(x + ox - a, y0, z + oz - b, nx * s, 0, nz * s, c * 0.9); this.corner(x + ox + a, y0, z + oz + b, nx * s, 0, nz * s, c * 0.9); this.corner(x + ox - a, y1, z + oz - b, nx * s, 0, nz * s, c); this.corner(x + ox + a, y1, z + oz + b, nx * s, 0, nz * s, c); this.idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
    for (const s of [1, -1]) { const n = this.pos.length / 3, ox = (tx * l * s) / 2, oz = (tz * l * s) / 2, a = (-nx * w * s) / 2, b = (-nz * w * s) / 2; this.corner(x + ox - a, y0, z + oz - b, tx * s, 0, tz * s, c * 0.9); this.corner(x + ox + a, y0, z + oz + b, tx * s, 0, tz * s, c * 0.9); this.corner(x + ox - a, y1, z + oz - b, tx * s, 0, tz * s, c); this.corner(x + ox + a, y1, z + oz + b, tx * s, 0, tz * s, c); this.idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
  }
  geometry() { if (!this.idx.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.idx), 1)); g.computeBoundingSphere(); return g; }
}
export interface StreetTile { marks: Paint; kerbs: Paint; ballast: Paint; steel: Paint; sleepers: Paint }
const newTile = (): StreetTile => ({ marks: new Paint(), kerbs: new Paint(), ballast: new Paint(), steel: new Paint(), sleepers: new Paint() });

/** `left` and `right` say which side of the road the other street joins from. */
interface Hole { s: number; r: number; big: boolean; left: boolean; right: boolean }
export class StreetNetwork {
  private nodes = new Map<string, { road: StreetRoad; i: number }[]>(); private tiles = new Map<string, StreetTile>(); private touching = new Map<string, (StreetRoad | StreetRail)[]>(); private done = new Set<StreetRoad | StreetRail>();
  constructor(roads: StreetRoad[], rails: StreetRail[]) {
    const key = (p: P2) => Math.round(p[0] * 5) + "," + Math.round(p[1] * 5);
    for (const r of roads) r.pts.forEach((p, i) => { const k = key(p), l = this.nodes.get(k); if (l) l.push({ road: r, i }); else this.nodes.set(k, [{ road: r, i }]); });
    const file = (w: StreetRoad | StreetRail) => { const seen = new Set<string>(); for (let i = 0; i + 1 < w.pts.length; i++) { const a = w.pts[i], b = w.pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 40)); for (let k = 0; k <= n; k++) seen.add(tileOf(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n)); } for (const k of seen) { const l = this.touching.get(k); if (l) l.push(w); else this.touching.set(k, [w]); } };
    for (const r of roads) file(r); for (const r of rails) file(r); this.key = key;
  }
  private key: (p: P2) => string;
  /** Junctions along a road: distance from its start and how much of it the crossing street takes up. */
  junctions(r: StreetRoad): Hole[] {
    const out: Hole[] = []; let s = 0;
    r.pts.forEach((p, i) => { if (i) s += Math.hypot(p[0] - r.pts[i - 1][0], p[1] - r.pts[i - 1][1]); const here = this.nodes.get(this.key(p)) ?? []; let arms = 0, half = 0, big = 0, left = false, right = false; const q0 = r.pts[Math.max(0, i - 1)], q1 = r.pts[Math.min(r.pts.length - 1, i + 1)], hx = q1[0] - q0[0], hz = q1[1] - q0[1]; for (const h of here) { const ends = (h.i > 0 ? 1 : 0) + (h.i < h.road.pts.length - 1 ? 1 : 0); arms += ends; if (h.road !== r) { half = Math.max(half, h.road.w / 2); if (h.road.w >= 9) big += ends; for (const j of [h.i - 1, h.i + 1]) { const v = h.road.pts[j]; if (!v) continue; const side = hx * (v[1] - p[1]) - hz * (v[0] - p[0]); if (side > 0) right = true; else left = true; } } } if (arms >= 3 && half > 0) out.push({ s, r: half + 1.2, big: big > 0 && r.w >= 9, left, right }); });
    return out;
  }
  /** Stretches of open road between junctions. */
  stretches(r: StreetRoad): { a: number; b: number; stopA: boolean; stopB: boolean }[] {
    const L = lengthOf(r.pts), out: { a: number; b: number; stopA: boolean; stopB: boolean }[] = []; let from = 0, stop = false;
    for (const h of this.junctions(r)) { const e = h.s - h.r; if (e - from > 3) out.push({ a: from, b: e, stopA: stop, stopB: h.big }); if (h.s + h.r > from) { from = h.s + h.r; stop = h.big; } } if (L - from > 3) out.push({ a: from, b: L, stopA: stop, stopB: false }); return out;
  }
  private put(x: number, z: number) { const k = tileOf(x, z); let t = this.tiles.get(k); if (!t) this.tiles.set(k, (t = newTile())); return t; }
  private paintRoad(r: StreetRoad) {
    if (r.cls === "service" || r.cls === "living_street" || r.cls === "pedestrian" || r.w < 6.4) return;
    const line = (a: number, b: number, off: number, w: number, dash: number, gap: number) => { for (let s = a; s < b - 0.4; s += dash + gap) { const l = Math.min(dash, b - s), p = along(r.pts, s + l / 2); this.put(p.x, p.z).marks.flat(p.x - p.tz * off, p.z + p.tx * off, p.tx, p.tz, l + (gap ? 0 : 0.05), w); } };
    const half = r.w / 2, wide = r.w >= 9;
    for (const t of this.stretches(r)) {
      const a = t.a + (t.stopA ? 6.2 : 0.6), b = t.b - (t.stopB ? 6.2 : 0.6);
      if (b - a > 4 && wide) { const lanes = Math.max(1, Math.round(r.w / 3.4)); if (r.oneway) for (let k = 1; k < lanes; k++) line(a, b, -half + (k * r.w) / lanes, 0.12, 3, 5); else { line(a, b, 0, 0.14, r.w >= 12.5 ? 6 : 3, r.w >= 12.5 ? 2 : 4.5); if (r.w >= 12.5) for (const s of [-1, 1]) line(a, b, (s * r.w) / 4, 0.12, 3, 6); } for (const s of [-1, 1]) line(a, b, s * (half - 0.45), 0.12, 4, 0); }
      for (const [at, on] of [[t.a, t.stopA], [t.b, t.stopB]] as const) if (on && t.b - t.a > 14) { // zebra crossing and stop line at a real junction
        const inward = at === t.a ? 1 : -1, z = along(r.pts, at + inward * 2.2), q = this.put(z.x, z.z).marks; for (let o = -half + 0.6; o < half - 0.3; o += 0.95) q.flat(z.x - z.tz * o, z.z + z.tx * o, z.tx, z.tz, 3, 0.5); const st = along(r.pts, at + inward * 5), side = r.oneway ? 0 : (inward > 0 ? -1 : 1) * (half / 2); if (!r.oneway || inward < 0) this.put(st.x, st.z).marks.flat(st.x - st.tz * -side, st.z + st.tx * -side, st.tx, st.tz, 0.35, r.oneway ? r.w - 0.8 : half - 0.6); }
    }
    if (wide && (r.pw ?? 2.2) > 1) { // kerb stones, open only on the side a street joins from
      const L = lengthOf(r.pts), holes = this.junctions(r);
      for (const s of [-1, 1]) for (let d = 0; d < L - 1; d += 1) { if (holes.some(h => (s > 0 ? h.right : h.left) && Math.abs(d + 0.5 - h.s) < h.r + 1.4) || holes.some(h => (h.s < 1 || h.s > L - 1) && Math.abs(d + 0.5 - h.s) < h.r)) continue; const p = along(r.pts, d + 0.5), o = s * (half + 0.09); this.put(p.x, p.z).kerbs.block(p.x - p.tz * o, p.z + p.tx * o, p.tx, p.tz, 0.985, 0.18, 0, 0.16, d % 2 ? 0.72 : 0.045); }
    }
  }
  private layRail(r: StreetRail) {
    const L = lengthOf(r.pts); for (let s = 0; s < L; s += 6) { const l = Math.min(6, L - s), p = along(r.pts, s + l / 2), t = this.put(p.x, p.z);
      t.ballast.block(p.x, p.z, p.tx, p.tz, l + 0.25, 3.5, 0, 0.2, 0.3); t.ballast.block(p.x, p.z, p.tx, p.tz, l + 0.4, 4.6, 0, 0.09, 0.26);
      for (const g of [-0.873, 0.873]) { t.steel.block(p.x - p.tz * g, p.z + p.tx * g, p.tx, p.tz, l + 0.06, 0.13, 0.3, 0.33, 0.24); t.steel.block(p.x - p.tz * g, p.z + p.tx * g, p.tx, p.tz, l + 0.06, 0.07, 0.33, 0.455, 0.62); }
      for (let k = 0.3; k < l; k += 0.65) { const q = along(r.pts, s + k); t.sleepers.block(q.x, q.z, q.tx, q.tz, 0.25, 2.7, 0.12, 0.3, 0.42 + 0.12 * ((k * 7.3) % 1)); } }
  }
  /** Finished paint, kerbs and track for a tile. */
  tile(k: string) { for (const w of this.touching.get(k) ?? []) { if (this.done.has(w)) continue; this.done.add(w); if ("cls" in w) { if (!isDeck(w)) this.paintRoad(w); } else this.layRail(w); } return this.tiles.get(k) ?? null; }
  roadsIn(k: string) { return (this.touching.get(k) ?? []).filter((w): w is StreetRoad => "cls" in w); }
}

// ------------------------------------------------------------------------------------------------------------- flyovers and the barrage
export const isDeck = (r: StreetRoad) => !!r.bridge && /flyover|barrage/i.test(r.name ?? "");
export interface Deck { name: string; w: number; pts: P2[]; length: number; top: number; ramp: number; barrage: boolean }
/** Joins the mapped pieces of each flyover end to end and gives it a height profile that meets the street at both ends. */
export function flyovers(roads: StreetRoad[]): Deck[] {
  const left = roads.filter(isDeck).map(r => ({ name: r.name!, w: r.w, pts: r.pts.slice() })), out: Deck[] = [], same = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1.5;
  while (left.length) { const c = left.pop()!; for (let hit = true; hit; ) { hit = false; for (let i = 0; i < left.length; i++) { const o = left[i]; if (o.name !== c.name) continue; const s = c.pts[0], e = c.pts[c.pts.length - 1], a = o.pts[0], b = o.pts[o.pts.length - 1]; if (same(e, a)) c.pts = [...c.pts, ...o.pts.slice(1)]; else if (same(s, b)) c.pts = [...o.pts, ...c.pts.slice(1)]; else if (same(e, b)) c.pts = [...c.pts, ...o.pts.slice(0, -1).reverse()]; else if (same(s, a)) c.pts = [...o.pts.slice(1).reverse(), ...c.pts]; else continue; left.splice(i, 1); hit = true; break; } }
    const length = lengthOf(c.pts), barrage = /barrage/i.test(c.name); if (length < 60) continue; out.push({ name: c.name, w: Math.min(c.w, 11), pts: c.pts, length, ramp: Math.min(length * 0.4, barrage ? 60 : 130), top: Math.min(barrage ? 4.5 : 7.2, length * 0.05), barrage }); }
  return out;
}
export function deckHeight(d: Deck, s: number) { const t = Math.max(0, Math.min(1, Math.min(s, d.length - s) / d.ramp)); return d.top * t * t * (3 - 2 * t); }
/** Height of the road surface at a point: 0 on the street, the deck height on a flyover. */
export function surfaceHeight(decks: Deck[], x: number, z: number) {
  let best = 0; for (const d of decks) { let s = 0; for (let i = 0; i + 1 < d.pts.length; i++) { const a = d.pts[i], b = d.pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (l * l))); if (Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < d.w / 2 + 0.4) best = Math.max(best, deckHeight(d, s + l * t)); s += l; } } return best;
}
/** Deck, parapets, retaining walls and piers. `solid` is the part people and vehicles can stand on or hit. */
export function buildDeck(d: Deck) {
  const body = new Paint(), road = new Paint(), marks = new Paint(), solid: number[] = [], step = 5, n = Math.max(2, Math.ceil(d.length / step)), hw = d.w / 2, rows = Array.from({ length: n + 1 }, (_, i) => { const s = (d.length * i) / n; return { ...along(d.pts, s), y: deckHeight(d, s) + 0.02, s }; });
  const wall = (p: Paint, q: number[][], c: number, solidToo = true) => { const k = p.pos.length / 3, u = [q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]], v = [q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2]], m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(m[0], m[1], m[2]) || 1; for (const c0 of q) { p.pos.push(c0[0], c0[1], c0[2]); p.nor.push(m[0] / l, m[1] / l, m[2] / l); p.col.push(c, c, c * 0.97); } p.idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); if (solidToo) solid.push(...q[0], ...q[1], ...q[2], ...q[1], ...q[3], ...q[2]); };
  for (let i = 0; i < n; i++) { const a = rows[i], b = rows[i + 1], P = (r: typeof a, o: number, y: number) => [r.x - r.tz * o, y, r.z + r.tx * o];
    wall(road, [P(a, hw, a.y), P(b, hw, b.y), P(a, -hw, a.y), P(b, -hw, b.y)], 0.16);
    for (const s of [1, -1]) { const e = hw * s, out = (hw + 0.28) * s, up = 0.95, A = s > 0 ? a : b, B = s > 0 ? b : a; wall(body, [P(B, e, B.y), P(A, e, A.y), P(B, e, B.y + up), P(A, e, A.y + up)], 0.62); wall(body, [P(B, e, B.y + up), P(A, e, A.y + up), P(B, out, B.y + up), P(A, out, A.y + up)], 0.7, false); const low = (r: typeof a) => (r.y < 3 ? 0 : r.y - 1.35); wall(body, [P(A, out, low(A)), P(B, out, low(B)), P(A, out, A.y + up), P(B, out, B.y + up)], 0.55); }
    if (a.y >= 3 || b.y >= 3) wall(body, [P(a, -hw, Math.max(0, a.y - 1.35)), P(b, -hw, Math.max(0, b.y - 1.35)), P(a, hw, Math.max(0, a.y - 1.35)), P(b, hw, Math.max(0, b.y - 1.35))], 0.3, false);
    const m = along(d.pts, (a.s + b.s) / 2), y = (a.y + b.y) / 2 + 0.02; if (i % 2 === 0) marks.flat(m.x, m.z, m.tx, m.tz, 3, 0.14, y); if (i % (d.barrage ? 3 : 5) === 2 && y > 3.2) { const t = d.barrage ? 1.6 : 1.1; body.block(m.x, m.z, m.tx, m.tz, t, d.barrage ? d.w : 2.4, 0, y - 1.3, 0.5); body.block(m.x, m.z, m.tx, m.tz, t + 0.5, d.w * 0.86, y - 2.1, y - 1.3, 0.56); const c = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([u, v]) => [m.x + (m.tx * t * u) / 2 - m.tz * 1.2 * v, m.z + (m.tz * t * u) / 2 + m.tx * 1.2 * v]); c.forEach((p, k) => { const q = c[(k + 1) % 4]; solid.push(p[0], 0, p[1], q[0], 0, q[1], p[0], y - 2, p[1], q[0], 0, q[1], q[0], y - 2, q[1], p[0], y - 2, p[1]); }); }
  }
  return { body: body.geometry()!, road: road.geometry()!, marks: marks.geometry(), solid };
}
