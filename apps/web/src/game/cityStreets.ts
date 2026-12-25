/**
 * Everything painted on or raised above the carriageway: lane lines, zebra crossings and stop lines that respect junctions, black and
 * white kerb stones, railway track and the flyovers. Works on the whole street network once, then hands each tile its share.
 */
import { wallGap } from "./kerb";
import { HUMP, humpsOf, type Hump } from "./humps";
import * as THREE from "three";
import { TILE } from "./groundMask";
import { dividers, lanesIn, STRIP, type Share } from "./dividers";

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
  /** Hue multiplied into the grey value given to each part. */
  tone: [number, number, number] = [1, 1, 0.95]; /** Lightness chosen for the next stone. */ shade = 1;
  private corner(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: number) { this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.col.push(c * this.tone[0], c * this.tone[1], c * this.tone[2]); }
  /** Level polygon facing up. */
  sheet(pts: P2[], y: number, c: number) { const n = this.pos.length / 3; for (const p of pts) this.corner(p[0], y, p[1], 0, 1, 0, c); for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[0], -p[1])), [])) { const k = (pts[b][0] - pts[a][0]) * (pts[d][1] - pts[a][1]) - (pts[b][1] - pts[a][1]) * (pts[d][0] - pts[a][0]); if (k > 0) this.idx.push(n + a, n + d, n + b); else this.idx.push(n + a, n + b, n + d); } }
  /** Rectangle on the road centred at (x, z), `l` along (tx, tz) and `w` across. */
  flat(x: number, z: number, tx: number, tz: number, l: number, w: number, y = 0.012, c = 0.82) { const n = this.pos.length / 3, a = (tx * l) / 2, b = (tz * l) / 2, e = (-tz * w) / 2, f = (tx * w) / 2; this.corner(x - a - e, y, z - b - f, 0, 1, 0, c); this.corner(x + a - e, y, z + b - f, 0, 1, 0, c); this.corner(x - a + e, y, z - b + f, 0, 1, 0, c); this.corner(x + a + e, y, z + b + f, 0, 1, 0, c); this.idx.push(n, n + 2, n + 1, n + 1, n + 2, n + 3); }
  /** Upright or sloping face: `a` to `b` along its foot, `c` and `d` above them. `lo` and `hi` are how light it is there. */
  face(a: number[], b: number[], c: number[], d: number[], lo: number, hi: number) { const n = this.pos.length / 3, e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], x = e[1] * f[2] - e[2] * f[1], y = e[2] * f[0] - e[0] * f[2], z = e[0] * f[1] - e[1] * f[0], l = Math.hypot(x, y, z) || 1; for (const [p, q] of [[a, lo], [b, lo], [c, hi], [d, hi]] as [number[], number][]) this.corner(p[0], p[1], p[2], x / l, y / l, z / l, q); this.idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
  /** Raised block, five faces, for kerbs and sleepers. */
  block(x: number, z: number, tx: number, tz: number, l: number, w: number, y0: number, y1: number, c: number) {
    this.flat(x, z, tx, tz, l, w, y1, c); const nx = -tz, nz = tx;
    for (const s of [1, -1]) { const n = this.pos.length / 3, ox = (nx * w * s) / 2, oz = (nz * w * s) / 2, a = (tx * l * s) / 2, b = (tz * l * s) / 2; this.corner(x + ox - a, y0, z + oz - b, nx * s, 0, nz * s, c * 0.9); this.corner(x + ox + a, y0, z + oz + b, nx * s, 0, nz * s, c * 0.9); this.corner(x + ox - a, y1, z + oz - b, nx * s, 0, nz * s, c); this.corner(x + ox + a, y1, z + oz + b, nx * s, 0, nz * s, c); this.idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
    for (const s of [1, -1]) { const n = this.pos.length / 3, ox = (tx * l * s) / 2, oz = (tz * l * s) / 2, a = (-nx * w * s) / 2, b = (-nz * w * s) / 2; this.corner(x + ox - a, y0, z + oz - b, tx * s, 0, tz * s, c * 0.9); this.corner(x + ox + a, y0, z + oz + b, tx * s, 0, tz * s, c * 0.9); this.corner(x + ox - a, y1, z + oz - b, tx * s, 0, tz * s, c); this.corner(x + ox + a, y1, z + oz + b, tx * s, 0, tz * s, c); this.idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
  }
  geometry() { if (!this.idx.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.idx), 1)); g.computeBoundingSphere(); return g; }
}
/** Yellow or black, as kerbs and barriers are painted all over the city, a little different from stone to stone. */
function stripe(k: Paint, yellow: boolean, d: number) { const worn = 0.86 + 0.14 * Math.abs(Math.sin(d * 12.9)); k.tone = yellow ? [1, 0.5, 0.035] : [1, 1, 0.95]; k.shade = yellow ? 0.72 * worn : 0.04; }
export interface StreetTile { marks: Paint; kerbs: Paint; ballast: Paint; steel: Paint; sleepers: Paint; /** Triangles nothing drives or walks through: the dividers. */ solid: number[] }
const newTile = (): StreetTile => ({ marks: new Paint(), kerbs: new Paint(), ballast: new Paint(), steel: new Paint(), sleepers: new Paint(), solid: [] });

interface Hole { s: number; r: number; big: boolean }
export class StreetNetwork {
  private nodes = new Map<string, { road: StreetRoad; i: number }[]>(); private tiles = new Map<string, StreetTile>(); private touching = new Map<string, (StreetRoad | StreetRail)[]>(); private done = new Set<StreetRoad | StreetRail>();
  constructor(roads: StreetRoad[], rails: StreetRail[]) {
    const key = (p: P2) => Math.round(p[0] * 5) + "," + Math.round(p[1] * 5);
    for (const r of roads) r.pts.forEach((p, i) => { const k = key(p), l = this.nodes.get(k); if (l) l.push({ road: r, i }); else this.nodes.set(k, [{ road: r, i }]); });
    const file = (w: StreetRoad | StreetRail) => { const seen = new Set<string>(); for (let i = 0; i + 1 < w.pts.length; i++) { const a = w.pts[i], b = w.pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 40)); for (let k = 0; k <= n; k++) seen.add(tileOf(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n)); } for (const k of seen) { const l = this.touching.get(k); if (l) l.push(w); else this.touching.set(k, [w]); } };
    for (const r of roads) { file(r); if (!isDeck(r)) this.fileLanes(r); } for (const r of rails) file(r); this.key = key; this.share = dividers(roads); for (const h of humpsOf(roads.filter(r => !isDeck(r)))) { const k = tileOf(h.x, h.z), l = this.humps.get(k); if (l) l.push(h); else this.humps.set(k, [h]); }
  }
  private humps = new Map<string, Hump[]>();
  /** A hump from kerb to kerb, striped, its paint worn along the wheel tracks. */
  private raise(h: Hump) {
    const k = this.put(h.x, h.z).kerbs, nx = -h.tz, nz = h.tx, N = 8, M = Math.max(4, Math.round(h.w / 0.6)), at = (i: number, o: number) => { const u = (i / N) * 2 - 1; return [h.x + h.tx * u * HUMP.half + nx * o, 0.006 + HUMP.high * 0.5 * (1 + Math.cos(u * Math.PI)), h.z + h.tz * u * HUMP.half + nz * o]; };
    for (let m = 0; m < M; m++) { const o0 = -h.w / 2 + (m * h.w) / M, o1 = o0 + h.w / M, mid = Math.abs((o0 + o1) / 2), worn = Math.abs(mid - h.w / 4) < 0.8 ? 0.62 : 1; stripe(k, m % 2 === 0, m + h.x); const c = k.shade * (m % 2 ? 1.2 : worn); for (let i = 0; i < N; i++) k.face(at(i, o1), at(i + 1, o1), at(i, o0), at(i + 1, o0), c, c); }
  }
  private key: (p: P2) => string;
  /** Junctions along a road: distance from its start and how much of it the crossing street takes up. The place where the two halves of a
   *  divided road part is not one: every arm there runs the same way. */
  junctions(r: StreetRoad): Hole[] {
    const out: Hole[] = []; let s = 0; const way = (q: P2[], i: number): P2 => { const a = q[Math.max(0, i - 1)], b = q[Math.min(q.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
    r.pts.forEach((p, i) => { if (i) s += Math.hypot(p[0] - r.pts[i - 1][0], p[1] - r.pts[i - 1][1]); const here = this.nodes.get(this.key(p)) ?? []; if (here.length < 2) return; let arms = 0, half = 0, big = 0, turn = false; const t = way(r.pts, i); for (const h of here) { const ends = (h.i > 0 ? 1 : 0) + (h.i < h.road.pts.length - 1 ? 1 : 0); arms += ends; if (h.road !== r) { const u = way(h.road.pts, h.i); if (Math.abs(u[0] * t[0] + u[1] * t[1]) < 0.82) turn = true; else if (ends < 2) continue; half = Math.max(half, h.road.w / 2); if (h.road.w >= 9) big += ends; } } if (arms >= 3 && half > 0 && turn) out.push({ s, r: half + 1.2, big: big > 0 && r.w >= 9 }); });
    return out;
  }
  /** Stretches of open road between junctions. */
  stretches(r: StreetRoad): { a: number; b: number; stopA: boolean; stopB: boolean }[] {
    const L = lengthOf(r.pts), out: { a: number; b: number; stopA: boolean; stopB: boolean }[] = []; let from = 0, stop = false;
    for (const h of this.junctions(r)) { const e = h.s - h.r; if (e - from > 3) out.push({ a: from, b: e, stopA: stop, stopB: h.big }); if (h.s + h.r > from) { from = h.s + h.r; stop = h.big; } } if (L - from > 3) out.push({ a: from, b: L, stopA: stop, stopB: false }); return out;
  }
  private put(x: number, z: number) { const k = tileOf(x, z); let t = this.tiles.get(k); if (!t) this.tiles.set(k, (t = newTile())); return t; }
  private lanes = new Map<string, { a: P2; b: P2; tx: number; tz: number; road: StreetRoad }[]>(); private zebras: P2[] = []; private share = new Map<number, Share>();
  private fileLanes(r: StreetRoad) { for (let i = 0; i + 1 < r.pts.length; i++) { const a = r.pts[i], b = r.pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, e = { a, b, tx: (b[0] - a[0]) / l, tz: (b[1] - a[1]) / l, road: r }; for (let x = Math.floor((Math.min(a[0], b[0]) - 27) / 30); x <= Math.floor((Math.max(a[0], b[0]) + 27) / 30); x++) for (let z = Math.floor((Math.min(a[1], b[1]) - 27) / 30); z <= Math.floor((Math.max(a[1], b[1]) + 27) / 30); z++) { const k = x + "," + z, q = this.lanes.get(k); if (q) q.push(e); else this.lanes.set(k, [e]); } } }
  /** Is this spot on another street's tarmac? With a direction given, streets running the same way do not count. */
  crossed(x: number, z: number, self: StreetRoad, margin: number, tx = 0, tz = 0) {
    for (const s of this.lanes.get(Math.floor(x / 30) + "," + Math.floor(z / 30)) ?? []) { if (s.road === self || ((tx || tz) && Math.abs(tx * s.tx + tz * s.tz) > 0.85)) continue; const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t) < s.road.w / 2 + margin) return true; } return false;
  }
  /** Is this spot on another street's tarmac or footpath, where no wall may stand? */
  footed(x: number, z: number, self: StreetRoad) {
    for (const s of this.lanes.get(Math.floor(x / 30) + "," + Math.floor(z / 30)) ?? []) { if (s.road === self) continue; const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t) < s.road.w / 2 + wallGap(s.road) - 0.25) return true; } return false;
  }
  /** Is this spot on a street that runs alongside, and nearer the middle of it than of this one (`own` metres away)? Paint belongs to one of the two. */
  private shared(x: number, z: number, self: StreetRoad, own: number, tx: number, tz: number) {
    for (const s of this.lanes.get(Math.floor(x / 30) + "," + Math.floor(z / 30)) ?? []) { if (s.road === self || Math.abs(tx * s.tx + tz * s.tz) <= 0.85) continue; const px = x - s.a[0], pz = z - s.a[1], l = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]), t = px * s.tx + pz * s.tz; if (t < 0 || t > l) continue; const d = Math.abs(px * s.tz - pz * s.tx); if (d < s.road.w / 2 - 0.25 && d < own) return true; } return false;
  }
  /** The opposite carriageway of a divided road: how far away it is on the driver's right, and how wide. */
  private twin(x: number, z: number, tx: number, tz: number, self: StreetRoad) {
    let best: { d: number; road: StreetRoad } | null = null; for (const s of this.lanes.get(Math.floor(x / 30) + "," + Math.floor(z / 30)) ?? []) { if (!s.road.oneway || s.road === self || s.road.w < 7 || tx * s.tx + tz * s.tz > -0.85) continue; const px = x - s.a[0], pz = z - s.a[1], l = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]), t = px * s.tx + pz * s.tz; if (t < -1 || t > l + 1) continue; const d = -(px - s.tx * t) * -tz - (pz - s.tz * t) * tx; if (d > 3 && d < 27 && (!best || d < best.d)) best = { d, road: s.road }; } return best;
  }
  private paintRoad(r: StreetRoad) {
    if (r.cls === "service" || r.cls === "living_street" || r.cls === "pedestrian" || r.w < 6.4) return;
    const half = r.w / 2, wide = r.w >= 9, L = lengthOf(r.pts), own = r.oneway ? this.share.get(r.id) : undefined, right = own?.right ?? half;
    const line = (a: number, b: number, off: number, w: number, dash: number, gap: number) => { for (let s = a; s < b - 0.4; s += dash + gap) { const l = Math.min(dash, b - s), p = along(r.pts, s + l / 2), x = p.x - p.tz * off, z = p.z + p.tx * off; if (this.crossed(x, z, r, 0.4, p.tx, p.tz) || this.shared(x, z, r, gap ? Math.abs(off) : 99, p.tx, p.tz)) continue; this.put(x, z).marks.flat(x, z, p.tx, p.tz, l + (gap ? 0 : 0.05), w); } };
    if (wide) { if (r.oneway) { const lanes = lanesIn(r.w, right); for (let k = 1; k < lanes; k++) line(0.6, L, -half + (k * (half + right)) / lanes, 0.12, 3, 5); } else { line(0.6, L, 0, 0.14, r.w >= 12.5 ? 6 : 3, r.w >= 12.5 ? 2 : 4.5); if (r.w >= 12.5) for (const s of [-1, 1]) line(0.6, L, (s * r.w) / 4, 0.12, 3, 6); } for (const off of [-(half - 0.45), right - (own ? 0.32 : 0.45)]) line(0, L, off, 0.12, 2, 0); }
    for (const { at, inward, k } of this.openings(r)) { const z = along(r.pts, at + inward * k); if (this.zebras.some(q => Math.hypot(q[0] - z.x, q[1] - z.z) < 13)) continue; this.zebras.push([z.x, z.z]);
      const q = this.put(z.x, z.z).marks; for (let o = -half + 0.6; o < right - 0.3; o += 0.95) q.flat(z.x - z.tz * o, z.z + z.tx * o, z.tx, z.tz, 3, 0.5);
      const st = along(r.pts, at + inward * (k + 2.8)), side = r.oneway ? (right - half) / 2 : (inward > 0 ? 1 : -1) * (half / 2); if (!r.oneway || inward < 0) this.put(st.x, st.z).marks.flat(st.x - st.tz * side, st.z + st.tx * side, st.tx, st.tz, 0.35, r.oneway ? half + right - 0.7 : half - 0.6); }
    if (!wide) return;
    if ((r.pw ?? 2.2) > 1) for (let d = 0; d < L - 0.5; d += 1) { // kerb stones, a yellow one and a black one
      const p = along(r.pts, d + 0.5), nx = -p.tz, nz = p.tx, tw = r.oneway ? this.twin(p.x, p.z, p.tx, p.tz, r) : null, shut = !!tw && tw.d - half - tw.road.w / 2 < 2.6; for (const s of [-1, 1]) { if (s > 0 && shut) continue; const x = p.x + nx * s * (half + 0.09), z = p.z + nz * s * (half + 0.09); if (!this.crossed(x, z, r, 0.12)) { const k = this.put(x, z).kerbs; stripe(k, d % 2 === 0, d); k.block(x, z, p.tx, p.tz, 0.985, 0.18, 0, 0.16, k.shade); } }
    }
    for (const run of this.divider(r)) run.forEach((m, i) => {
      const { x, z, tx, tz, d } = m, nx = -tz, nz = tx, tile = this.put(x, z), k = tile.kerbs, at = (l: number, o: number, y: number) => [x + tx * l + nx * o, y, z + tz * l + nz * o], wide2 = own?.planted ? 0.92 : 0.21, H = own?.planted ? 0.84 : 1.05;
      for (const s of [1, -1]) { const a = at(-0.51 * s, wide2 * s, 0), b = at(0.51 * s, wide2 * s, 0), c = at(-0.51 * s, wide2 * s, H), e = at(0.51 * s, wide2 * s, H); tile.solid.push(...a, ...b, ...c, ...b, ...e, ...c); } tile.solid.push(...at(-0.51, -wide2, H), ...at(0.51, -wide2, H), ...at(-0.51, wide2, H), ...at(0.51, -wide2, H), ...at(0.51, wide2, H), ...at(-0.51, wide2, H));
      if (own?.planted) { // sloping barriers in half-metre stripes with earth between them
        for (const h of [0, 1]) { stripe(k, h === 0, d + h * 0.5); const l0 = h * 0.5 - 0.5, l1 = l0 + 0.5; for (const s of [1, -1]) { const [u, v] = s > 0 ? [l0, l1] : [l1, l0]; k.face(at(u, STRIP * s, 0), at(v, STRIP * s, 0), at(u, 0.7 * s, 0.82), at(v, 0.7 * s, 0.82), k.shade * 0.62, k.shade); k.face(at(u, 0.7 * s, 0.82), at(v, 0.7 * s, 0.82), at(u, 0.5 * s, 0.82), at(v, 0.5 * s, 0.82), k.shade * 0.9, k.shade * 0.9); } }
        k.tone = [1, 0.74, 0.5]; k.flat(x, z, tx, tz, 1.02, 1.06, 0.62, 0.11 + 0.03 * ((d * 7) % 3)); if (i === 0 || i === run.length - 1) { stripe(k, true, d); const e = i === 0 ? -0.5 : 0.5; k.block(x + tx * e, z + tz * e, tx, tz, 0.24, STRIP * 2, 0, 0.84, k.shade); } k.tone = [1, 1, 0.95]; return;
      }
      stripe(k, d % 2 === 0, d); k.block(x, z, tx, tz, 1, 0.42, 0, 0.42, k.shade); k.tone = [1, 1, 0.95]; for (const y of [0.72, 1]) k.block(x, z, tx, tz, 1.01, 0.045, y, y + 0.045, 0.13); if (d % 2 === 0) k.block(x, z, tx, tz, 0.06, 0.06, 0.42, 1.06, 0.13);
    });
  }
  /** Zebra crossings of a street: `k` metres in from each end of the stretches between real junctions. */
  private openings(r: StreetRoad) {
    const out: { at: number; inward: number; k: number }[] = []; for (const t of this.stretches(r)) for (const [at, on] of [[t.a, t.stopA], [t.b, t.stopB]] as const) { if (!on || t.b - t.a <= 26) continue; const inward = at === t.a ? 1 : -1; let k = 2.2, z = along(r.pts, at + inward * k); while (k < 12 && this.crossed(z.x, z.z, r, 1.8, z.tx, z.tz)) z = along(r.pts, at + inward * ++k); if (k < 12) out.push({ at, inward, k }); } return out;
  }
  /** The divider beside this street, metre by metre in unbroken runs. Only the half with the lower number answers for it. */
  private divider(r: StreetRoad) {
    const runs: { x: number; z: number; tx: number; tz: number; d: number }[][] = []; if (!r.oneway || r.w < 9) return runs; const half = r.w / 2, L = lengthOf(r.pts), cuts = this.openings(r).map(o => o.at + o.inward * o.k); let run: (typeof runs)[number] = [];
    for (let d = 0; d < L - 0.5; d += 1) { const p = along(r.pts, d + 0.5), tw = this.twin(p.x, p.z, p.tx, p.tz, r), gap = tw ? tw.d - half - tw.road.w / 2 : 99, o = half + gap / 2, x = p.x - p.tz * o, z = p.z + p.tx * o; if (tw && gap < 2.6 && r.id < tw.road.id && !this.crossed(x, z, r, 1.2, p.tx, p.tz) && !cuts.some(c => Math.abs(c - d - 0.5) < 2.4)) run.push({ x, z, tx: p.tx, tz: p.tz, d }); else if (run.length) { if (run.length > 2) runs.push(run); run = []; } } if (run.length > 2) runs.push(run); return runs;
  }
  /** What grows and stands in the planted dividers: shrubs a pace apart, and a lamp post every twenty-eight metres. */
  planting(roads: readonly StreetRoad[]) {
    const shrubs: { x: number; z: number; seed: number }[] = [], posts: { x: number; z: number; yaw: number }[] = []; for (const r of roads) { if (!this.share.get(r.id)?.planted || isDeck(r)) continue; for (const run of this.divider(r)) run.forEach((m, i) => { if (run.length > 12 && i % 28 === 9) { posts.push({ x: m.x, z: m.z, yaw: Math.atan2(m.tx, m.tz) }); return; } if (i < 1 || i > run.length - 2) return; const seed = Math.abs(Math.round(m.x * 173 + m.z * 91)), a = ((seed % 97) / 97 - 0.5) * 0.5, b = ((seed % 53) / 53 - 0.5) * 0.4; shrubs.push({ x: m.x + m.tx * b - m.tz * a, z: m.z + m.tz * b + m.tx * a, seed }); }); } return { shrubs, posts };
  }
  private layRail(r: StreetRail) {
    const L = lengthOf(r.pts); for (let s = 0; s < L; s += 6) { const l = Math.min(6, L - s), p = along(r.pts, s + l / 2), t = this.put(p.x, p.z);
      t.ballast.block(p.x, p.z, p.tx, p.tz, l + 0.25, 3.5, 0, 0.2, 0.3); t.ballast.block(p.x, p.z, p.tx, p.tz, l + 0.4, 4.6, 0, 0.09, 0.26);
      for (const g of [-0.873, 0.873]) { t.steel.block(p.x - p.tz * g, p.z + p.tx * g, p.tx, p.tz, l + 0.06, 0.13, 0.3, 0.33, 0.24); t.steel.block(p.x - p.tz * g, p.z + p.tx * g, p.tx, p.tz, l + 0.06, 0.07, 0.33, 0.455, 0.62); }
      for (let k = 0.3; k < l; k += 0.65) { const q = along(r.pts, s + k); t.sleepers.block(q.x, q.z, q.tx, q.tz, 0.25, 2.7, 0.12, 0.3, 0.42 + 0.12 * ((k * 7.3) % 1)); } }
  }
  /** Finished paint, kerbs and track for a tile. */
  tile(k: string) { for (const h of this.humps.get(k) ?? []) this.raise(h); this.humps.delete(k); for (const w of this.touching.get(k) ?? []) { if (this.done.has(w)) continue; this.done.add(w); if ("cls" in w) { if (!isDeck(w)) this.paintRoad(w); } else this.layRail(w); } return this.tiles.get(k) ?? null; }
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

// ------------------------------------------------------------------------------------------------------- platforms and lake banks
const area2 = (p: P2[]) => { let a = 0; for (let i = 0; i < p.length; i++) { const u = p[i], v = p[(i + 1) % p.length]; a += u[0] * v[1] - v[0] * u[1]; } return a; };
const ringOf = (p: P2[]) => { const r = p.length > 3 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 0.05 ? p.slice(0, -1) : p.slice(); return area2(r) < 0 ? r : r.reverse(); };
/** Railway platform from its mapped outline: paved top, kerb faces, a yellow safety line, and what people can stand on. */
export function buildPlatform(outline: P2[], h = 0.4) {
  const r = ringOf(outline), p = new Paint(), solid: number[] = []; p.sheet(r, h, 0.52);
  for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.2) continue; const tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l, x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2; // outside is to the right of travel
    p.tone = [1, 1, 0.95]; p.block(x + tz * 0.16, z - tx * 0.16, tx, tz, l, 0.34, 0, h + 0.02, 0.62); p.tone = [1, 0.74, 0.12]; if (l > 4) p.flat(x + tz * 0.95, z - tx * 0.95, tx, tz, l - 1, 0.16, h + 0.012, 0.8); solid.push(a[0], 0, a[1], b[0], 0, b[1], a[0], h, a[1], b[0], 0, b[1], b[0], h, b[1], a[0], h, a[1]); }
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(r.map(q => new THREE.Vector2(q[0], -q[1])), [])) for (const k of [a, b, c]) solid.push(r[k][0], h, r[k][1]); return { paint: p, solid };
}
/** Stone embankment and rail round a lake, facing the water. `skip` leaves gaps for piers. */
export function buildBank(outline: P2[], depth: number, skip: (x: number, z: number) => boolean) {
  const r = ringOf(outline), p = new Paint(), solid: number[] = [];
  for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.3) continue; const tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L, n = Math.max(1, Math.round(L / 3)); // water on the left of travel, land on the right
    for (let k = 0; k < n; k++) { const l = L / n, x = a[0] + tx * l * (k + 0.5), z = a[1] + tz * l * (k + 0.5), ox = -tz, oz = tx; p.tone = [1, 0.93, 0.82]; p.block(x + ox * 0.2, z + oz * 0.2, tx, tz, l + 0.02, 0.42, -depth, 0.2, 0.4); p.block(x + ox * 0.2, z + oz * 0.2, tx, tz, l + 0.02, 0.56, 0.2, 0.3, 0.55); if (skip(x, z)) continue;
      p.tone = [0.9, 0.95, 1]; for (const y of [0.62, 0.95]) p.block(x + ox * 0.2, z + oz * 0.2, tx, tz, l, 0.05, y, y + 0.05, 0.16); p.block(x + ox * 0.2 - (tx * l) / 2, z + oz * 0.2 - (tz * l) / 2, tx, tz, 0.09, 0.09, 0.3, 1.06, 0.16); const u = [x - (tx * l) / 2, z - (tz * l) / 2], v = [x + (tx * l) / 2, z + (tz * l) / 2]; solid.push(u[0], 0, u[1], v[0], 0, v[1], u[0], 1.6, u[1], v[0], 0, v[1], v[0], 1.6, v[1], u[0], 1.6, u[1]); } }
  return { paint: p, solid };
}
