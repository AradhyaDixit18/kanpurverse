/**
 * Turns mapped building outlines into Kanpur's streets. An outline often covers a whole row of properties, so it is cut into plots
 * along the street it faces; each plot gets its own height, paint, windows, shops, balconies and roof clutter from a repeatable seed.
 * Pure geometry: no React, no GPU. The work is a generator so the game can spread one tile over several frames.
 */
import { wallGap } from "./kerb";
import * as THREE from "three";
import { OPENING, WALL } from "./facadeMaterial";
import { signCell } from "./signAtlas";

export type P2 = [number, number];
export interface Outline { id: number; pts: P2[]; name?: string; kind?: string; levels: number; traced?: boolean }
export interface BlockRoad { w: number; pw?: number; cls: string; name?: string; pts: P2[] }
export interface ClearSpot { x: number; z: number; r: number }

/** Bazaars where even the lanes are lined with shops (centre and radius in metres). */
export const MARKETS: [number, number, number][] = [[-155, -453, 270], [1246, 650, 430], [299, 1348, 330], [640, 640, 420], [-3110, 210, 270], [520, -290, 230], [-990, -784, 200], [-500, 60, 380], [-5230, 640, 220], [900, 1150, 300]];
const MAIN = new Set(["trunk", "primary", "secondary", "tertiary"]);
const ROOF_TINTS = [0x9c958a, 0x8d867b, 0xa79f92, 0xb8aa94, 0x9a6f5c, 0xc4c0b6];
/** Distemper and exterior paint seen across the city; repeated entries are commoner. */
export const PAINTS = [0xe3d5b4, 0xe3d5b4, 0xdccba2, 0xe9e4d6, 0xe9e4d6, 0xe6dfcf, 0xd9d2c3, 0xc9c4b8, 0xd8b98f, 0xe2c26f, 0xd9a86a, 0xdaa79a, 0xe3bdb0, 0xc9877a, 0xb7cbb4, 0x9fbfa6, 0xb3c8d4, 0x8fb0c4, 0xc3b7d0, 0xcf9a5b, 0xb5b0a4, 0xe8dcc8];
const FRAMES = [0x5a3c26, 0x6b4a30, 0xe8e2d4, 0x2f5d50, 0x2c4f74, 0x4a4f54, 0x7a3b2e, 0xb9b4a8], SHUTTERS = [0x5c7f9a, 0x6e7478, 0x4f7a68, 0x8a8f92, 0x9a4a3a, 0x3f5f8a, 0xa39a84], DOORS = [0x6a4428, 0x4d3220, 0x2f5a52, 0x7d7f80, 0x35506e, 0x7b3a2a], AWNINGS = [0xb23a2e, 0x2f6e9c, 0x2e8b57, 0xd9a326, 0x7a4a86, 0xcfc7b4, 0x3f4a55];

/** Repeatable 0..1 value from up to three numbers. */
export function rnd(a: number, b = 0, c = 0) { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 982451653)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
const pick = <T,>(list: readonly T[], r: number) => list[Math.min(list.length - 1, Math.floor(r * list.length))];

/** Growable vertex store for walls, openings, roofs and signs. */
export class Soup {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; face: number[] = []; tint: number[] = []; idx: number[] = [];
  /** Upright rectangle from a (left) to b (right), seen from outside. */
  quad(ax: number, az: number, bx: number, bz: number, y0: number, y1: number, uv: [number, number, number, number], f0: number, f1: number, f2: number, f3: number, col: THREE.Color, out = 0) {
    const l = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / l, nz = (bx - ax) / l, n = this.pos.length / 3, ox = nx * out, oz = nz * out;
    this.pos.push(ax + ox, y0, az + oz, bx + ox, y0, bz + oz, ax + ox, y1, az + oz, bx + ox, y1, bz + oz);
    for (let k = 0; k < 4; k++) { this.nor.push(nx, 0, nz); this.face.push(f0, f1, f2, f3); this.tint.push(col.r, col.g, col.b); }
    this.uv.push(uv[0], uv[1], uv[2], uv[1], uv[0], uv[3], uv[2], uv[3]); this.idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
  }
  /** Flat polygon facing up. */
  cap(pts: { x: number; z: number }[], y: number, col: THREE.Color, seed: number) {
    const n = this.pos.length / 3, faces = THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p.x, -p.z)), []);
    for (const p of pts) { this.pos.push(p.x, y, p.z); this.nor.push(0, 1, 0); this.uv.push(p.x, p.z); this.face.push(0, seed, 0, 0); this.tint.push(col.r, col.g, col.b); }
    for (const [a, b, c] of faces) { const cross = (pts[b].x - pts[a].x) * (pts[c].z - pts[a].z) - (pts[b].z - pts[a].z) * (pts[c].x - pts[a].x); if (cross > 0) this.idx.push(n + a, n + c, n + b); else this.idx.push(n + a, n + b, n + c); }
  }
  geometry() {
    if (!this.idx.length) return null; const g = new THREE.BufferGeometry(), at = (name: string, a: number[], n: number) => g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(a), n));
    at("position", this.pos, 3); at("normal", this.nor, 3); at("uv", this.uv, 2); at("aFace", this.face, 4); at("aTint", this.tint, 3); g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.idx), 1)); g.computeBoundingSphere(); return g;
  }
}
/** Instances of one small part: 16 matrix numbers and a colour each. */
export class Parts {
  m: number[] = []; c: number[] = [];
  /** Centre, along-wall unit vector (tx, tz), size (along, up, out) and forward tilt in radians. */
  add(x: number, y: number, z: number, tx: number, tz: number, sx: number, sy: number, sz: number, col: THREE.Color, tilt = 0) {
    const nx = -tz, nz = tx, ct = Math.cos(tilt), st = Math.sin(tilt);
    this.m.push(tx * sx, 0, tz * sx, 0, nx * st * sy, ct * sy, nz * st * sy, 0, nx * ct * sz, -st * sz, nz * ct * sz, 0, x, y, z, 1); this.c.push(col.r, col.g, col.b);
  }
  get count() { return this.m.length / 16; }
}
export interface TileBlocks { walls: Soup; openings: Soup; roofs: Soup; signs: Soup; boxes: Parts; rails: Parts; tanks: Parts; hull: number[]; plots: number; /** The ground lines of the shopfronts: `ax, az, bx, bz`, a to b running left to right seen from the street. */ fronts: number[]; /** Every shop that is open: `x, z` at the middle of its counter, which way it looks (`nx, nz`), its width, and how far its step comes out. */ units: number[] }

interface V { x: number; z: number; cut: boolean } // cut: the edge leaving this corner is a party wall made by slicing
function clip(poly: V[], nx: number, nz: number, d: number): V[] {
  const out: V[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], da = nx * a.x + nz * a.z - d, db = nx * b.x + nz * b.z - d, t = da / (da - db || 1);
    if (da <= 0) { out.push(a); if (db > 0) out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, cut: true }); } else if (db <= 0) out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, cut: a.cut });
  }
  return out.filter((p, i) => { const q = out[(i + 1) % out.length]; return Math.hypot(p.x - q.x, p.z - q.z) > 0.04; });
}
export function signedArea(p: { x: number; z: number }[]) { let a = 0; for (let i = 0; i < p.length; i++) { const u = p[i], v = p[(i + 1) % p.length]; a += u.x * v.z - v.x * u.z; } return a / 2; }
const inPark = (x: number, z: number, p: readonly P2[]) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
function inside(x: number, z: number, p: { x: number; z: number }[]) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i].z > z) !== (p[j].z > z) && x < ((p[j].x - p[i].x) * (z - p[i].z)) / (p[j].z - p[i].z) + p[i].x) c = !c; return c; }
/** Is a point less than r from an outline, or in it? Most are nowhere near, and the outline's box says so at once. */
function within(x: number, z: number, p: { x: number; z: number }[], r: number) { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const q of p) { if (q.x < x0) x0 = q.x; if (q.x > x1) x1 = q.x; if (q.z < z0) z0 = q.z; if (q.z > z1) z1 = q.z; } return x > x0 - r && x < x1 + r && z > z0 - r && z < z1 + r && reach(x, z, p) < r; }
function reach(x: number, z: number, p: { x: number; z: number }[]) { if (inside(x, z, p)) return 0; let d = Infinity; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1))); d = Math.min(d, Math.hypot(x - a.x - dx * t, z - a.z - dz * t)); } return d; }

/** Road pieces filed by 40 m squares, for "which street does this wall face?". */
export class StreetIndex {
  private grid = new Map<string, { a: P2; b: P2; w: number; main: boolean; cls: string }[]>();
  constructor(roads: BlockRoad[]) {
    for (const r of roads) { if (r.cls === "footway" || r.cls === "steps") continue; for (let i = 0; i + 1 < r.pts.length; i++) { const s = { a: r.pts[i], b: r.pts[i + 1], w: r.w, main: MAIN.has(r.cls), cls: r.cls };
      for (let x = Math.floor((Math.min(s.a[0], s.b[0]) - 25) / 40); x <= Math.floor((Math.max(s.a[0], s.b[0]) + 25) / 40); x++) for (let z = Math.floor((Math.min(s.a[1], s.b[1]) - 25) / 40); z <= Math.floor((Math.max(s.a[1], s.b[1]) + 25) / 40); z++) { const k = x + "," + z, l = this.grid.get(k); if (l) l.push(s); else this.grid.set(k, [s]); } } }
  }
  /** Nearest street to a point, optionally only those in front of a wall with outward normal (nx, nz). */
  nearest(x: number, z: number, nx = 0, nz = 0) {
    let best: { d: number; tx: number; tz: number; main: boolean; cls: string } | null = null;
    for (const s of this.grid.get(Math.floor(x / 40) + "," + Math.floor(z / 40)) ?? []) {
      const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], l = Math.hypot(dx, dz) || 1, t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / (l * l))), ox = s.a[0] + dx * t - x, oz = s.a[1] + dz * t - z, gap = Math.hypot(ox, oz), d = Math.max(0, gap - s.w / 2);
      if ((nx || nz) && gap > 0.5 && (ox * nx + oz * nz) / gap < 0.45) continue; if (!best || d < best.d) best = { d, tx: dx / l, tz: dz / l, main: s.main, cls: s.cls };
    }
    return best;
  }
}

const C = { trim: new THREE.Color(0xd9d0bd), slab: new THREE.Color(0xa9a294), steel: new THREE.Color(0x3a4146), ac: new THREE.Color(0xdcdcd6), cooler: new THREE.Color(0x9fb6bd), pipe: new THREE.Color(0x7d766b), wire: new THREE.Color(0x17181a), rust: new THREE.Color(0x6b4632), black: new THREE.Color(0x15161a), blue: new THREE.Color(0x2f62a8), white: new THREE.Color(0xe7e5df), clay: new THREE.Color(0x9b5a3c), stone: new THREE.Color(0x8d867a) };

/** Everything one wall needs to know about the plot it belongs to. */
interface Plot { id: number; floors: number; ground: number; storey: number; top: number; paint: THREE.Color; accent: THREE.Color; frame: THREE.Color; wall: number; side: number; style: "house" | "shops" | "office" | "mill" | "plain"; balcony: number; window: number }

/** Windows, doors, shops, balconies and fittings on one outside wall. (tx, tz) runs left to right seen from the street. */
function dress(o: TileBlocks, p: Plot, ax: number, az: number, tx: number, tz: number, len: number, street: boolean, edge: number, room = 9) {
  const deep = Math.max(0.24, Math.min(0.84, room - 0.95)); // how far a step may come out: people have to get past on the footpath
  const nx = -tz, nz = tx, at = (u: number, out: number): P2 => [ax + tx * u + nx * out, az + tz * u + nz * out], R = (k: number, j = 0) => rnd(p.id, edge * 131 + j, k);
  const open = (u: number, y: number, w: number, h: number, kind: number, col: THREE.Color, stock = 0) => { const a = at(u, 0), b = at(u + w, 0); o.openings.quad(a[0], a[1], b[0], b[1], y, y + h, [0, 0, w, h], kind, stock + 0.02 + 0.95 * rnd(p.id * 7 + Math.round(u * 53), Math.round(y * 91), edge), w, h, col, 0.012); };
  const box = (u: number, y: number, out: number, sx: number, sy: number, sz: number, col: THREE.Color, tilt = 0) => { const c = at(u, out); o.boxes.add(c[0], y, c[1], tx, tz, sx, sy, sz, col, tilt); };
  const rail = (u: number, y: number, out: number, w: number, h: number, col: THREE.Color) => { const k = Math.max(1, Math.round(w / 1.05)); for (let q = 0; q < k; q++) { const c = at(u - w / 2 + ((q + 0.5) * w) / k, out); o.rails.add(c[0], y, c[1], tx, tz, w / k, h, 1, col); } };
  if (p.style === "mill") { const n = Math.max(1, Math.round(len / 4.2)), bay = len / n; for (let f = 0; f < p.floors; f++) for (let j = 0; j < n; j++) { const y = (f ? p.ground + (f - 1) * p.storey : 0) + 1.05; open(j * bay + bay * 0.26, y, bay * 0.48, Math.min(2.5, p.storey - 1.3), f === p.floors - 1 ? OPENING.arch : OPENING.mill, p.frame); box(j * bay + bay / 2, y - 0.08, 0.07, bay * 0.56, 0.14, 0.2, C.trim); if (j) box(j * bay, p.top / 2, 0.09, 0.5, p.top, 0.2, C.clay); } return; }
  const n = Math.max(1, Math.round(len / (p.style === "office" ? 3.6 : 2.9 + 0.9 * rnd(p.id, 5)))), bay = len / n;
  if (street && p.style === "shops") { // -------------------------------------------------- ground floor: a run of shops with one stair door between them
    const units = Math.max(1, Math.round(len / 3.2)), uw = len / units, stairs = units > 1 && len > 6 ? Math.floor(R(3) * units) : -1;
    box(len / 2, 0.11, deep / 2, len - 0.1, 0.22, deep, C.stone);
    for (let j = 0; j < units; j++) { const u = j * uw, r = R(11, j);
      if (j === stairs) { open(u + uw * 0.18, 0.2, 1.05, 2.15, OPENING.door, new THREE.Color(pick(DOORS, r))); if (uw > 2.9) open(u + uw * 0.18 + 1.35, 1.0, uw - 1.35 - uw * 0.3, 1.1, OPENING.casement, p.frame); continue; }
      const stock = Math.floor(R(12, j) * 6), w = uw - 0.34, h = Math.min(2.62, p.ground - 0.78), closed = r > 0.8; open(u + 0.17, 0.2, w, h, closed ? OPENING.shutter : OPENING.shop, new THREE.Color(pick(SHUTTERS, R(13, j))), stock); if (!closed) { const c = at(u + uw / 2, 0); o.units.push(c[0], c[1], nx, nz, uw, deep); }
      const sh = 0.62 + 0.24 * R(14, j), sy = 0.2 + h + 0.1, head = Math.min(sy + sh, p.ground + (p.balcony > 0.28 ? -0.08 : 0.35)), cell = signCell(stock, R(15, j)), a = at(u + 0.08, 0), b = at(u + uw - 0.08, 0);
      o.signs.quad(a[0], a[1], b[0], b[1], sy, head, cell, 0, 0, 0, 0, C.white, 0.2); box(u + uw / 2, (sy + head) / 2, 0.095, uw - 0.16, head - sy + 0.05, 0.19, C.steel);
      if (R(16, j) < 0.42) { const col = new THREE.Color(pick(AWNINGS, R(17, j))), d = 1.1 + 0.7 * R(18, j); box(u + uw / 2, sy - 0.14 - d * 0.1, 0.2 + d / 2, uw - 0.1, 0.035, d, col, 0.24); }
      if (!closed && R(19, j) < 0.5) { const m = 2 + Math.floor(R(20, j) * 3); for (let q = 0; q < m; q++) { const s = 0.28 + 0.2 * R(21, j * 9 + q); box(u + 0.4 + q * 0.55, 0.22 + s / 2, Math.max(0.21, deep - 0.24), 0.45, s, 0.4, new THREE.Color(pick(AWNINGS, R(22, j * 9 + q))).multiplyScalar(0.8)); } } // crates and sacks out front
    }
  } else if (street) { // ------------------------------------------------------------------ ground floor of a home: gate or door, then barred windows
    const gate = len > 6.5 && R(4) < 0.4, dw = gate ? 2.5 : 1.1, du = R(5) < 0.5 ? 0.5 : Math.max(0.4, len - dw - 0.5); if (len > 1.8) { open(du, 0.32, Math.min(dw, len - 0.6), 2.1, gate ? OPENING.gate : OPENING.door, new THREE.Color(pick(DOORS, R(6)))); box(du + dw / 2, 0.1, deep * 0.48, dw + 0.7, 0.2, deep * 0.96, C.stone); box(du + dw / 2, 0.24, deep * 0.26, dw + 0.3, 0.16, deep * 0.52, C.stone); box(du + dw / 2, 2.62, 0.38, dw + 0.7, 0.09, 0.8, C.slab); }
    for (let j = 0; j < n; j++) { const w = Math.min(1.35, bay * 0.5), u = j * bay + (bay - w) / 2; if (u + w > du - 0.35 && u < du + dw + 0.35) continue; if (R(7, j) < 0.82) { open(u, 1.0, w, 1.25, p.window, p.frame); box(u + w / 2, 2.4, 0.24, w + 0.35, 0.07, 0.48, C.slab); box(u + w / 2, 0.95, 0.05, w + 0.2, 0.07, 0.16, C.trim); } }
  } else if (p.style !== "plain") for (let j = 0; j < n; j++) if (R(8, j) < 0.35) { const w = Math.min(1, bay * 0.42), u = j * bay + (bay - w) / 2; open(u, 1.1, w, 1.05, p.window, p.frame); }
  const gallery = street && p.balcony > 0.55 && len > 3.4, deck = 0.95 + 0.35 * rnd(p.id, 31);
  for (let f = 1; f < p.floors; f++) { // ------------------------------------------------------ upper floors
    const y0 = p.ground + (f - 1) * p.storey; box(len / 2, y0, 0.05, len, 0.16, 0.1, street ? p.accent : C.slab);
    if (gallery) { box(len / 2, y0, deck / 2, len - 0.04, 0.13, deck, C.slab); if (p.balcony > 0.8) box(len / 2, y0 + 0.5, deck - 0.06, len - 0.04, 0.88, 0.11, p.paint); else rail(len / 2, y0 + 0.07, deck - 0.05, len - 0.06, 0.95, p.balcony > 0.68 ? C.steel : p.frame);
      for (const e of [0.04, len - 0.04]) box(e, y0 + 0.5, deck / 2, 0.09, 0.88, deck, p.paint); }
    if (p.style === "office") { for (let j = 0; j < n; j++) open(j * bay + 0.28, y0 + 0.75, bay - 0.56, p.storey - 1.25, OPENING.glazing, p.frame); box(len / 2, y0 + 0.62, 0.16, len, 0.1, 0.32, p.accent); continue; }
    for (let j = 0; j < n; j++) { const r = R(40 + f, j); if (!street && r > 0.42) continue; const single = street && !gallery && p.balcony > 0.28 && (j + f) % 2 === 0 && bay > 2.3, u0 = j * bay;
      if (gallery || single) { const dw = 0.95; open(u0 + bay * 0.5 - dw - 0.08, y0 + 0.09, dw, 2.1, OPENING.door, p.accent); if (bay > 2.3) open(u0 + bay * 0.5 + 0.1, y0 + 0.9, Math.min(1.1, bay * 0.36), 1.25, p.window, p.frame);
        if (single) { const bw = Math.min(bay - 0.3, 2.6), uc = u0 + bay / 2; box(uc, y0, 0.45, bw, 0.12, 0.9, C.slab); rail(uc, y0 + 0.06, 0.86, bw, 0.95, C.steel); for (const e of [-1, 1]) box(uc + e * (bw / 2 - 0.03), y0 + 0.98, 0.45, 0.05, 0.05, 0.86, C.steel); }
        if (r < 0.2) box(u0 + bay * 0.5, y0 + 0.62, (gallery ? deck : 0.9) - 0.01, 0.8 + r, 0.75, 0.04, new THREE.Color(pick(AWNINGS, r * 5))); // washing over the rail
      } else { const w = p.window === OPENING.sliding ? Math.min(1.9, bay * 0.62) : Math.min(1.35, bay * 0.5), u = u0 + (bay - w) / 2; if (r > 0.93) open(u0 + bay / 2 - 0.28, y0 + 1.75, 0.56, 0.5, OPENING.ventilator, p.frame); else { open(u, y0 + 0.88, w, 1.3, p.window, p.frame); box(u + w / 2, y0 + 0.83, 0.05, w + 0.22, 0.08, 0.17, C.trim); } }
      box(u0 + bay / 2, y0 + 2.36, gallery ? 0.2 : 0.27, Math.min(bay - 0.12, 2.1), 0.07, gallery ? 0.4 : 0.54, C.slab); // chhajja: the sunshade slab over every opening
      const k = R(70 + f, j); if (street && k < 0.13) { box(u0 + bay * 0.5, y0 + 0.42, 0.24, 0.8, 0.55, 0.3, C.ac); for (const [fw, fh] of [[0.42, 0.18], [0.34, 0.34], [0.18, 0.42]]) box(u0 + bay * 0.5 - 0.13, y0 + 0.42, 0.392, fw, fh, 0.012, C.steel); } else if (street && !gallery && k < 0.27) { box(u0 + bay * 0.5, y0 + 1.25, 0.36, 0.72, 0.8, 0.62, C.cooler); box(u0 + bay * 0.5, y0 + 0.82, 0.36, 0.8, 0.05, 0.7, C.rust); }
    }
  }
  if (street) { const u = R(90) < 0.5 ? 0.16 : len - 0.16; box(u, p.top / 2, 0.09, 0.1, p.top, 0.1, C.pipe); for (let f = 1; f < p.floors; f++) box(u, p.ground + (f - 1) * p.storey + 0.3, 0.09, 0.15, 0.12, 0.14, C.pipe); if (R(91) < 0.6) box(len - u * 0.9, 2.2, 0.08, 0.4, 0.5, 0.14, C.steel); }
}

/** Tanks, stair heads, washing lines, dishes and unfinished columns on a terrace. */
function furnish(o: TileBlocks, p: Plot, cell: V[], area: number) {
  let cx = 0, cz = 0; for (const v of cell) { cx += v.x / cell.length; cz += v.z / cell.length; } if (!inside(cx, cz, cell) || area < 26) return; const r = (k: number) => rnd(p.id, 301, k), spread = Math.sqrt(area) * 0.3, yaw = r(1) * 6.28, tx = Math.cos(yaw), tz = Math.sin(yaw);
  const put = (k: number) => { for (let t = 0; t < 5; t++) { const x = cx + (r(k + t * 7) - 0.5) * 2 * spread, z = cz + (r(k + 3 + t * 7) - 0.5) * 2 * spread; if (inside(x, z, cell) && reachEdge(x, z, cell) > 1.1) return [x, z] as P2; } return null; };
  const tank = put(10); if (tank && r(2) < 0.86) { const s = 0.62 + 0.24 * r(3), col = r(4) < 0.72 ? C.black : r(4) < 0.86 ? C.blue : C.white; o.boxes.add(tank[0], p.top + 0.35, tank[1], tx, tz, s * 1.9, 0.7, s * 1.9, C.slab); o.tanks.add(tank[0], p.top + 0.7, tank[1], 1, 0, s, 1.25 + 0.4 * r(5), s, col); if (r(6) < 0.35) o.tanks.add(tank[0] + s * 2.1 * tx, p.top + 0.05, tank[1] + s * 2.1 * tz, 1, 0, s * 0.9, 1.2, s * 0.9, col); }
  const room = area > 45 && r(7) < 0.7 ? put(50) : null; if (room) { const w = cell[0], l = Math.hypot(cell[1].x - w.x, cell[1].z - w.z) || 1, ax = (cell[1].x - w.x) / l, az = (cell[1].z - w.z) / l; o.boxes.add(room[0], p.top + 1.2, room[1], ax, az, 2.5, 2.4, 2.3, p.paint); o.boxes.add(room[0], p.top + 2.45, room[1], ax, az, 2.9, 0.12, 2.7, C.slab); o.boxes.add(room[0] - az * 1.16, p.top + 0.98, room[1] + ax * 1.16, ax, az, 0.8, 1.9, 0.05, C.rust); }
  if (r(8) < 0.3) { const a = put(80), b = put(110); if (a && b) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > 2) { const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l; for (const e of [a, b]) o.boxes.add(e[0], p.top + 0.95, e[1], 1, 0, 0.05, 1.9, 0.05, C.steel); o.boxes.add((a[0] + b[0]) / 2, p.top + 1.85, (a[1] + b[1]) / 2, ux, uz, l, 0.012, 0.012, C.wire); for (let q = 0.5; q < l - 0.4; q += 0.75) if (r(q * 40 + 130) < 0.75) o.boxes.add(a[0] + ux * q, p.top + 1.42, a[1] + uz * q, ux, uz, 0.6, 0.85, 0.02, new THREE.Color(pick(AWNINGS, r(q * 31 + 170)))); } } }
  if (r(9) < 0.2) for (const v of cell.slice(0, 6)) { const dx = cx - v.x, dz = cz - v.z, l = Math.hypot(dx, dz) || 1; for (const e of [0.35, 0.5]) o.boxes.add(v.x + (dx / l) * e, p.top + 1.5, v.z + (dz / l) * e, 1, 0, 0.03, 1.5, 0.03, C.rust); } // rods left for the next storey
}
function reachEdge(x: number, z: number, p: V[]) { let d = Infinity; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1))); d = Math.min(d, Math.hypot(x - a.x - dx * t, z - a.z - dz * t)); } return d; }

/** Top of a wall 0.13 m or so thick, from outer face (a to b) inwards. */
function coping(o: TileBlocks, ax: number, az: number, bx: number, bz: number, ix: number, iz: number, y: number, col: THREE.Color) {
  const n = o.roofs.pos.length / 3; o.roofs.pos.push(ax, y, az, bx, y, bz, ax + ix, y, az + iz, bx + ix, y, bz + iz); for (let q = 0; q < 4; q++) { o.roofs.nor.push(0, 1, 0); o.roofs.uv.push(0, 0); o.roofs.face.push(0, 0, 0, 0); o.roofs.tint.push(col.r * 0.8, col.g * 0.8, col.b * 0.8); } o.roofs.idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
}
/** Is this spot by the street within `reach` metres of a shopfront that looks out over it? */
export function shopBehind(fronts: number[], reach = 13) {
  const cells = new Map<string, number[]>(), side = 14; for (let i = 0; i < fronts.length; i += 4) { const [ax, az, bx, bz] = fronts.slice(i, i + 4); for (let x = Math.floor((Math.min(ax, bx) - reach) / side); x <= Math.floor((Math.max(ax, bx) + reach) / side); x++) for (let z = Math.floor((Math.min(az, bz) - reach) / side); z <= Math.floor((Math.max(az, bz) + reach) / side); z++) { const k = x + "," + z, l = cells.get(k); if (l) l.push(i); else cells.set(k, [i]); } }
  return (x: number, z: number) => (cells.get(Math.floor(x / side) + "," + Math.floor(z / side)) ?? []).some(i => { const ax = fronts[i], az = fronts[i + 1], l = Math.hypot(fronts[i + 2] - ax, fronts[i + 3] - az) || 1, tx = (fronts[i + 2] - ax) / l, tz = (fronts[i + 3] - az) / l, u = (x - ax) * tx + (z - az) * tz, out = -(x - ax) * tz + (z - az) * tx; return u > -2.2 && u < l + 2.2 && out > -0.2 && out < reach; });
}
/**
 * Compound walls. Much of Kanpur is not street-front buildings but yards, schools, bungalows and offices behind a wall, so wherever a
 * street has open land beside its footpath this puts up a wall with pillars, a coping and a gate. `free` says whether a wall may
 * stand on a spot. Nobody walls off a row of shops, so there is none where a shopfront looks on to the street.
 */
export function* enclose(o: TileBlocks, roads: BlockRoad[], x0: number, z0: number, size: number, free: (x: number, z: number, road: BlockRoad) => boolean): Generator<void, void> {
  const STEP = 3;
  for (const r of roads) {
    if (r.cls === "service" || r.cls === "pedestrian" || r.pts.length < 2) continue; const off = r.w / 2 + wallGap(r);
    for (const side of [1, -1]) {
      const run: { x: number; z: number; tx: number; tz: number }[] = [];
      const flush = () => {
        const n = run.length; if (n < 3) { run.length = 0; return; } const id = Math.round(run[0].x * 7 + run[0].z * 13), q = (k: number) => rnd(id, r.w | 0, k), kind = q(1), h = kind < 0.24 ? 1.05 : 1.75 + 0.7 * q(2), mat = kind < 0.24 ? WALL.painted : q(3) < 0.3 ? WALL.brick : q(3) < 0.52 ? WALL.cement : WALL.painted, col = new THREE.Color(pick(PAINTS, q(4))), gate = n > 6 ? 1 + Math.floor(q(5) * (n - 3)) : -1, seed = q(6);
        for (let i = 0; i + 1 < n; i++) { let a = run[i], b = run[i + 1]; if (side > 0) [a, b] = [b, a]; const l = Math.hypot(b.x - a.x, b.z - a.z), tx = (b.x - a.x) / l, tz = (b.z - a.z) / l, ix = tz * 0.23, iz = -tx * 0.23; // the wall faces the street
          for (const j of i === 0 ? [0, 1] : [i + 1]) { const g0 = gate < 0 ? -9 : gate % 12, tall = j % 12 === g0 || j % 12 === (g0 + 1) % 12; if (j % 2 && !tall) continue; const e = run[j], up = tall ? h + 0.45 : h + 0.16; o.boxes.add(e.x + ix / 2, up / 2, e.z + iz / 2, tx, tz, 0.4, up, 0.4, col); o.boxes.add(e.x + ix / 2, up + 0.05, e.z + iz / 2, tx, tz, 0.5, 0.1, 0.5, C.slab); }
          if (i % 12 === gate % 12 && gate >= 0) { const gh = Math.max(1.7, h) - 0.06, gc = new THREE.Color(pick(DOORS, q(8))), w = l / 2 - 0.1; for (const [px, pz, s] of [[a.x, a.z, 1], [b.x, b.z, -1]] as const) { const ex = px + tx * s * w * 0.35 + tz * w * 0.94, ez = pz + tz * s * w * 0.35 - tx * w * 0.94; o.openings.quad(px, pz, ex, ez, 0.06, 0.06 + gh, [0, 0, w, gh], OPENING.gate, 0.1 + 0.8 * seed, w, gh, gc, 0.03); o.openings.quad(ex, ez, px, pz, 0.06, 0.06 + gh, [0, 0, w, gh], OPENING.gate, 0.1 + 0.8 * seed, w, gh, gc, 0.03); } continue; }
          o.walls.quad(a.x, a.z, b.x, b.z, 0, h, [(i % 8) * STEP, 0, (i % 8) * STEP + l, h], mat, seed, h, 3.2, col); o.walls.quad(b.x + ix, b.z + iz, a.x + ix, a.z + iz, 0, h, [(i % 8) * STEP, 0, (i % 8) * STEP + l, h], mat === WALL.painted ? WALL.cement : mat, seed + 0.3, h, 3.2, col); coping(o, a.x, a.z, b.x, b.z, ix, iz, h, col); o.hull.push(a.x, 0, a.z, b.x, 0, b.z, a.x, h, a.z, b.x, 0, b.z, b.x, h, b.z, a.x, h, a.z);
          if (kind < 0.24) for (let k = 0; k < 3; k++) o.rails.add(a.x + tx * ((k + 0.5) * l) / 3 + ix / 2, h, a.z + tz * ((k + 0.5) * l) / 3 + iz / 2, tx, tz, l / 3, 1.05, 1, C.steel); }
        run.length = 0;
      };
      for (let i = 0, d = 0; i + 1 < r.pts.length; i++) { const a = r.pts[i], b = r.pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l; for (; d < l; d += STEP) { const x = a[0] + tx * d - tz * off * side, z = a[1] + tz * d + tx * off * side; if (x >= x0 && x < x0 + size && z >= z0 && z < z0 + size && free(x, z, r)) { const p = run[run.length - 1]; if (p && Math.hypot(p.x - x, p.z - z) > STEP * 1.7) flush(); if (!p || Math.hypot(p.x - x, p.z - z) > 1) run.push({ x, z, tx, tz }); } else flush(); } d -= l; }
      flush();
    }
    yield;
  }
}

const SOLID = /temple|church|mall|train_station|stadium/;
/** Build every outline of a tile. Yields after each one; the return value is the finished tile. With `only`, no more than where the shopfronts are. */
export function* buildBlocks(outlines: Outline[], streets: StreetIndex, clear: ClearSpot[], only = false, /** Parks: what stands in one is a gardener's room or a pavilion, not a block of flats. */ parks: readonly P2[][] = []): Generator<void, TileBlocks> {
  const o: TileBlocks = { walls: new Soup(), openings: new Soup(), roofs: new Soup(), signs: new Soup(), boxes: new Parts(), rails: new Parts(), tanks: new Parts(), hull: [], plots: 0, fronts: [], units: [] };
  for (const b of outlines) {
    let ring: V[] = b.pts.map(p => ({ x: p[0], z: p[1], cut: false })); const e = ring[ring.length - 1]; if (ring.length > 3 && Math.hypot(e.x - ring[0].x, e.z - ring[0].z) < 0.05) ring.pop(); if (ring.length < 3) continue; if (signedArea(ring) > 0) ring = ring.reverse();
    const area = -signedArea(ring); if (area < 8) continue; let cx = 0, cz = 0; for (const v of ring) { cx += v.x / ring.length; cz += v.z / ring.length; }
    // the street this property faces, or its own longest side where none is near
    let dir: { tx: number; tz: number; main: boolean; d: number } | null = null; for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length], s = streets.nearest((p.x + q.x) / 2, (p.z + q.z) / 2); if (s && (!dir || s.d + (s.main ? -4 : 0) < dir.d)) dir = { ...s, d: s.d + (s.main ? -4 : 0) }; }
    let long = 0, lx = 1, lz = 0; for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length], l = Math.hypot(q.x - p.x, q.z - p.z); if (l > long) { long = l; lx = (q.x - p.x) / l; lz = (q.z - p.z) / l; } }
    if (!dir || dir.d > 22) dir = { tx: lx, tz: lz, main: false, d: 99 }; else if (Math.abs(dir.tx * lx + dir.tz * lz) > 0.9 || Math.abs(dir.tx * -lz + dir.tz * lx) > 0.9) { const along = Math.abs(dir.tx * lx + dir.tz * lz) > 0.7; dir = { ...dir, tx: along ? lx : -lz, tz: along ? lz : lx }; } // square plots to the building when it nearly follows the street
    const hut = !b.name && !b.levels && area < 420 && parks.some(p => inPark(cx, cz, p)), market = MARKETS.some(m => Math.hypot(cx - m[0], cz - m[1]) < m[2]), whole = !!b.kind && (SOLID.test(b.kind) || /school|hospital|university|industrial|apartments|commercial/.test(b.kind)) || !!b.name || area < 95, mill = /industrial/.test(b.kind ?? "") || /Mill|Lal Imli/.test(b.name ?? "");
    let t0 = Infinity, t1 = -Infinity, n0 = Infinity, n1 = -Infinity; for (const v of ring) { const t = v.x * dir.tx + v.z * dir.tz, n = v.x * -dir.tz + v.z * dir.tx; t0 = Math.min(t0, t); t1 = Math.max(t1, t); n0 = Math.min(n0, n); n1 = Math.max(n1, n); }
    const big = area > 2600 && !market, front = (big ? 15 : dir.main || market ? 7.2 : 6.6) + 3.6 * rnd(b.id, 1), nt = whole ? 1 : Math.max(1, Math.round((t1 - t0) / front)), nd = whole ? 1 : Math.max(1, Math.round((n1 - n0) / (big ? 24 : 14)));
    for (let i = 0; i < nt; i++) { const cutAt = (k: number, n: number, a: number, z: number, s: number) => k <= 0 ? -Infinity : k >= n ? Infinity : a + ((z - a) * (k + (rnd(b.id, s, k) - 0.5) * 0.3)) / n; let strip = ring; const a = cutAt(i, nt, t0, t1, 17), z = cutAt(i + 1, nt, t0, t1, 17); if (a > -Infinity) strip = clip(strip, -dir.tx, -dir.tz, -a); if (z < Infinity) strip = clip(strip, dir.tx, dir.tz, z);
      for (let j = 0; j < nd && strip.length > 2; j++) { let cell = strip; const c0 = cutAt(j, nd, n0, n1, 19), c1 = cutAt(j + 1, nd, n0, n1, 19); if (c0 > -Infinity) cell = clip(cell, dir.tz, -dir.tx, -c0); if (c1 < Infinity) cell = clip(cell, -dir.tz, dir.tx, c1); if (cell.length < 3) continue; const ca = -signedArea(cell); if (ca < 7) continue; if (clear.some(s => within(s.x, s.z, cell, s.r))) continue;
        const id = (b.id * 31 + i * 7 + j * 101) | 0, r = (k: number) => rnd(id, 7, k), edges = cell.map((v, k) => { const q = cell[(k + 1) % cell.length], l = Math.hypot(q.x - v.x, q.z - v.z), tx = (q.x - v.x) / (l || 1), tz = (q.z - v.z) / (l || 1); const s = v.cut || l < 1.5 ? null : streets.nearest((v.x + q.x) / 2 - tz, (v.z + q.z) / 2 + tx, -tz, tx); return { v, q, l, tx, tz, s: s && s.d < 13 ? s : null }; });
        const face = edges.reduce<(typeof edges)[number] | null>((m, x) => x.s && (!m || (x.s.main ? 100 : 0) + x.l > (m.s!.main ? 100 : 0) + m.l) ? x : m, null), onMain = !!face?.s?.main, shops = !!face && !mill && !(b.kind && /school|hospital|university|apartments/.test(b.kind)) && r(1) < (market ? 0.86 : onMain ? 0.7 : 0.13);
        const office = !mill && ca > 260 && r(2) < (onMain ? 0.3 : 0.08), tall = r(3); if (shops && !office) for (const g of edges) if (g.s) o.fronts.push(g.v.x, g.v.z, g.q.x, g.q.z); if (only) continue; let floors = b.levels > 0 ? b.levels : mill ? 2 : ca < 24 ? 1 : 1 + Math.floor((onMain || market ? 1.5 : 0.75) + tall * 2.3); if (!b.levels && /apartments/.test(b.kind ?? "")) floors = 4 + Math.floor(tall * 3); if (!b.levels && ca > 130 && tall > 0.955) floors += 2; if (hut) floors = 1;
        const ground = shops ? 3.55 : mill ? 4.6 : 3.15, storey = mill ? 4.4 : 3.05 + 0.25 * r(4), top = ground + (floors - 1) * storey, paint = new THREE.Color(pick(PAINTS, r(5))), rough = r(6), p: Plot = { id, floors, ground, storey, top, paint, accent: new THREE.Color(pick(PAINTS, r(7))).lerp(paint, 0.35), frame: new THREE.Color(pick(FRAMES, r(8))), wall: mill ? WALL.redbrick : rough < 0.1 ? WALL.brick : rough < 0.2 ? WALL.cement : WALL.painted, side: mill ? WALL.redbrick : r(9) < 0.38 ? WALL.brick : r(9) < 0.68 ? WALL.cement : WALL.painted, style: mill ? "mill" : office ? "office" : shops ? "shops" : ca < 24 ? "plain" : "house", balcony: r(10), window: r(11) < 0.42 ? OPENING.casement : r(11) < 0.72 ? OPENING.sliding : OPENING.louvred };
        o.plots++; const par = top < 5 && r(12) < 0.4 ? 0.35 : 0.85 + 0.25 * r(13), seed = r(14);
        edges.forEach((g, k) => { if (g.l < 0.08) return; const mat = g.v.cut ? (p.side === WALL.painted ? WALL.cement : p.side) : g.s ? p.wall : p.side; o.walls.quad(g.v.x, g.v.z, g.q.x, g.q.z, 0, top + par, [0, 0, g.l, top + par], mat, seed + k * 0.07, top + par, p.storey, paint);
          if (g.l > 0.5) { const ix = g.tz * 0.13, iz = -g.tx * 0.13; coping(o, g.v.x, g.v.z, g.q.x, g.q.z, ix, iz, top + par, paint); o.walls.quad(g.q.x + ix, g.q.z + iz, g.v.x + ix, g.v.z + iz, top, top + par, [0, 6, g.l, 6 + par], WALL.cement, seed, 6 + par, p.storey, paint); }
          if (!g.v.cut && g.l > 1.5) dress(o, p, g.v.x, g.v.z, g.tx, g.tz, g.l, !!g.s, k, g.s?.d); });
        o.roofs.cap(cell, top, new THREE.Color(pick(ROOF_TINTS, r(15))), seed); furnish(o, p, cell, ca);
        for (const g of edges) if (!g.v.cut && g.l > 0.3) o.hull.push(g.v.x, 0, g.v.z, g.q.x, 0, g.q.z, g.v.x, top + par, g.v.z, g.q.x, 0, g.q.z, g.q.x, top + par, g.q.z, g.v.x, top + par, g.v.z);
      }
    }
    yield;
  }
  return o;
}
