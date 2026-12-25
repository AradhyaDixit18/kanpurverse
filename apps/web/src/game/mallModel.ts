/**
 * Z Square as it stands at Bada Chauraha: a drum of stone-coloured panels that leans back from the crossing, the great round window in its
 * bronze ring, a wave of steel roof held up by a forked column over the way in, and a long wing down The Mall. Measured against the
 * mapped outline and the view from across the road. Drawn in world metres.
 */
import * as THREE from "three";
import type { Mesher } from "./mesher";

type V3 = [number, number, number]; type P2 = [number, number];
const STONE = 0xb4a996, JOINT = 0x4b453c, STEEL = 0x8f8779, RIB = 0x6d6558, GLASS = 0x1d2c30;
const ease = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

/** The front from the back of the drum round to the way in: distance along it, the wall's foot there and the way it faces. */
const PLAN: P2[] = [[499.6, -381], [503.4, -356], [508.6, -343.6], [516.4, -335.2], [527, -330.6], [538, -326.8]];
const SOUTH = { x: 515.3, z: -334.6, tx: 0.9453, tz: 0.3262, length: 96.6 };
interface Foot { x: number; z: number; nx: number; nz: number }
let round: { L: number; pts: Foot[] } | null = null;
function drumLine() {
  if (round) return round; const c = new THREE.CatmullRomCurve3(PLAN.map(p => new THREE.Vector3(p[0], 0, p[1])), false, "centripetal"), n = 200, L = c.getLength(), pts: Foot[] = [];
  for (let i = 0; i <= n; i++) { const p = c.getPointAt(i / n), t = c.getTangentAt(i / n); pts.push({ x: p.x, z: p.z, nx: -t.z, nz: t.x }); } return (round = { L, pts });
}
/** Where the drum's wall stands `l` metres along; past its end it runs straight on. */
function foot(l: number): Foot {
  const { L, pts } = drumLine(), n = pts.length - 1, u = Math.max(0, Math.min(1, l / L)) * n, i = Math.min(n - 1, Math.floor(u)), t = u - i, a = pts[i], b = pts[i + 1], q = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, nx: a.nx + (b.nx - a.nx) * t, nz: a.nz + (b.nz - a.nz) * t }; const m = Math.hypot(q.nx, q.nz); q.nx /= m; q.nz /= m;
  if (l > L) { q.x += q.nz * (l - L); q.z -= q.nx * (l - L); } return q;
}
const DRUM = { end: 73.4, base: 4.7, top: (l: number) => 16.6 + 6.6 * ease(26, 74, l) };
/** The drum's skin: tucked in at the foot, fullest at a man's height above the shops, leaning back to the top, most of all towards the crossing. */
export function drumSkin(l: number, y: number, out = 0): V3 {
  const f = foot(l), w = 1 - ease(46, 72, l), T = DRUM.top(l), b = 0.3 + (y < 9.5 ? -(1.3 * w + 0.25) * ((9.5 - y) / 4.8) ** 2 : -(3.3 * w + 0.35) * ((y - 9.5) / (T - 9.5)) ** 1.5) + out; return [f.x + f.nx * b, y, f.z + f.nz * b];
}
export const drumTop = (l: number) => DRUM.top(l);
export const drumFacing = (l: number) => { const f = foot(l); return Math.atan2(f.nx, f.nz); };
/** `s` metres along the straight front from the corner, `out` metres in front of it. */
export const south = (s: number, y: number, out = 0): V3 => [SOUTH.x + SOUTH.tx * s - SOUTH.tz * out, y, SOUTH.z + SOUTH.tz * s + SOUTH.tx * out];
export const SOUTH_FACING = Math.atan2(-SOUTH.tz, SOUTH.tx);

export type Skin = (u: number, y: number, out: number) => V3;
export interface Cladding { from: number; to: number; base: number; top: (u: number) => number; w: number; h: number; colour?: number; gap?: number; /** Slanted ends: the wall starts and stops here at each height. */ lo?: (y: number) => number; hi?: (y: number) => number; rough?: number; metal?: number; glow?: number; vary?: number; out?: number }
/** Panels with open joints. `u` must run with the building on its left when seen from above, so that faces look outwards. */
export function clad(k: Mesher, skin: Skin, c: Cladding) {
  const cols = Math.max(1, Math.round((c.to - c.from) / c.w)), cw = (c.to - c.from) / cols, g = c.gap ?? 0.035, tint = new THREE.Color(), base = new THREE.Color(c.colour ?? STONE); let peak = 0; for (let i = 0; i <= cols; i++) peak = Math.max(peak, c.top(c.from + i * cw));
  for (let i = 0; i < cols; i++) for (let r = 0; c.base + r * c.h < peak - 0.1; r++) {
    const u0 = c.from + i * cw, u1 = u0 + cw, y0 = c.base + r * c.h, y1 = y0 + c.h, at = (u: number, y: number, su: number, sy: number): [number, number] => { const yy = Math.min(c.top(u), y) + sy * g, a = c.lo ? c.lo(yy) : -1e9, b = c.hi ? c.hi(yy) : 1e9; return [Math.max(a, Math.min(b, u)) + su * g, yy]; };
    const q = [at(u0, y0, 1, 1), at(u1, y0, -1, 1), at(u0, y1, 1, -1), at(u1, y1, -1, -1)]; if (Math.max(q[1][0] - q[0][0], q[3][0] - q[2][0]) < 0.2 || Math.max(q[2][1] - q[0][1], q[3][1] - q[1][1]) < 0.12) continue; const p = q.map(v => skin(v[0], v[1], c.out ?? 0)), e = p[1].map((v, n) => v - p[0][n] + (p[3][n] - p[2][n])), f = p[2].map((v, n) => v - p[0][n] + (p[3][n] - p[1][n])), nx = e[1] * f[2] - e[2] * f[1], ny = e[2] * f[0] - e[0] * f[2], nz = e[0] * f[1] - e[1] * f[0], l = Math.hypot(nx, ny, nz) || 1, j = hash(i + c.from, r) - 0.5, v = c.vary ?? 1;
    k.paint(tint.copy(base).multiplyScalar(1 + j * 0.13 * v), (c.rough ?? 0.5) + j * 0.1 * v, c.metal ?? 0.12, (c.glow ?? 0) * (0.25 + 1.3 * hash(r + 3, i) ** 1.6)); const N = [nx / l, ny / l, nz / l]; k.mesh(p.flat(), [...N, ...N, ...N, ...N], [0, 1, 2, 1, 3, 2]);
  }
}
const flatTop = (y: number) => () => y;
/** A quad facing the way its corners turn. */
function quad(k: Mesher, a: V3, b: V3, c: V3, d: V3) { const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(n[0], n[1], n[2]) || 1, N = [n[0] / l, n[1] / l, n[2] / l]; k.mesh([...a, ...b, ...c, ...d], [...N, ...N, ...N, ...N], [0, 1, 2, 1, 3, 2]); }

/** Straight four-sided bar. */
function bar(k: Mesher, a: V3, b: V3, r: number) { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), s = new THREE.Vector3(Math.abs(d.y) > 0.95 ? 1 : 0, Math.abs(d.y) > 0.95 ? 0 : 1, 0).cross(d).normalize(), u = new THREE.Vector3().crossVectors(d, s), c = (p: V3, i: number): V3 => { const x = [1, -1, -1, 1][i % 4] * r, y = [1, 1, -1, -1][i % 4] * r; return [p[0] + s.x * x + u.x * y, p[1] + s.y * x + u.y * y, p[2] + s.z * x + u.z * y]; }; for (let i = 0; i < 4; i++) quad(k, c(a, i + 1), c(a, i), c(b, i + 1), c(b, i)); }

/** What stops people and cars: the shop windows under the overhang, not the overhang itself, and the glass at the back of the way in. */
export function mallHull(ring: P2[]): P2[] {
  const out: P2[] = [], put = (p: V3) => { out.push([p[0], p[2]]); }; for (let l = 0; l < DRUM.end; l += 4) { const f = foot(l); out.push([f.x - f.nx * 1.8, f.z - f.nz * 1.8]); }
  put(south(WAY.from, 0, -1.8)); put(south(WAY.from - 0.8, 0, 0.6 - WAY.deep)); put(south(WAY.to + 1.6, 0, 0.6 - WAY.deep)); put(south(WAY.to + 0.4, 0, -1.4)); put(south(SOUTH.length, 0, -1.5)); return [...out, ...plainSides(ring)];
}
/** Corners of the outline from the wing's far end round to the back of the drum, the way a walker would with the wall on the left. */
function plainSides(ring: P2[]) { let area = 0; ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; area += p[0] * q[1] - q[0] * p[1]; }); const r = area < 0 ? ring : [...ring].reverse(), at = r.findIndex(p => Math.hypot(p[0] - 606.6, p[1] + 303.1) < 4), turned = at > 0 ? [...r.slice(at), ...r.slice(0, at)] : r; return turned.filter(p => !(p[0] < 517 && p[1] > -382)); }
/** Round pillars: where they stand and how thick they are. */
export const mallPillars = (): [number, number, number][] => { const out: [number, number, number][] = []; for (let l = 3; l < DRUM.end; l += 7) { const f = foot(l); out.push([f.x - f.nx * 0.55, f.z - f.nz * 0.55, 0.36]); } for (let s = 44; s < SOUTH.length; s += 7) { const p = south(s, 0, -0.45); out.push([p[0], p[2], 0.36]); } const F = south(28.4, 0, -0.6); out.push([F[0], F[2], 0.8]); return out; };

const H = 24.4, WAY = { from: 24.2, to: 40, deep: 10 };
/** Left edge of the wing: it leans over the way in. */
const lean = (y: number) => WAY.to + 8.2 * Math.max(0, (y - 4.7) / (H - 4.7));
/** Lower edge of the roof along the front, by distance from its western tip (44 m along the drum). */
const WAVE: P2[] = [[-3, 19.6], [6, 22.4], [14, 25.2], [24, 27], [34, 27.8], [46, 27], [58, 26.2], [72, 26.1], [86, 27]];
const waveAt = (q: number) => { let i = 0; while (i + 2 < WAVE.length && WAVE[i + 1][0] < q) i++; const [a, b] = [WAVE[i], WAVE[i + 1]], p = WAVE[Math.max(0, i - 1)], n = WAVE[Math.min(WAVE.length - 1, i + 2)], t = (q - a[0]) / (b[0] - a[0]), m0 = ((b[1] - p[1]) / (b[0] - p[0])) * (b[0] - a[0]), m1 = ((n[1] - a[1]) / (n[0] - a[0])) * (b[0] - a[0]); return (2 * t ** 3 - 3 * t * t + 1) * a[1] + (t ** 3 - 2 * t * t + t) * m0 + (-2 * t ** 3 + 3 * t * t) * b[1] + (t ** 3 - t * t) * m1; };
const roofAt = (q: number, out: number, y: number): V3 => { const f = foot(44 + q); return [f.x + f.nx * out, y, f.z + f.nz * out]; };

export function zSquareMall(k: Mesher, ring: P2[]) {
  // the drum
  const hi = (y: number) => DRUM.end + (y < 10.7 ? 3.9 * ((y - 4.7) / 6) : 2.4 - 1.5 * ((y - 10.7) / 12)); const drum: Cladding = { from: 0, to: DRUM.end + 4.4, base: DRUM.base, top: DRUM.top, w: 2.35, h: 1.2, hi };
  clad(k, drumSkin, drum); clad(k, drumSkin, { ...drum, colour: JOINT, gap: 0, h: 2.4, out: -0.12, vary: 0, rough: 0.9, metal: 0 });
  k.paint(0x9d9382, 0.7); for (let l = 0; l < DRUM.end + 1; l += 2.35) { const T0 = DRUM.top(l), T1 = DRUM.top(l + 2.35); quad(k, drumSkin(l, T0), drumSkin(l + 2.35, T1), drumSkin(l, T0, -1.4), drumSkin(l + 2.35, T1, -1.4)); quad(k, drumSkin(l + 2.35, 4.7), drumSkin(l, 4.7), drumSkin(l + 2.35, 4.7, -2.6), drumSkin(l, 4.7, -2.6)); }
  // behind and above it, a dark glazed storey up to the roof, and the shops at its foot
  const set = (d: number): Skin => (u, y, out) => { const f = foot(u); return [f.x + f.nx * (out - d), y, f.z + f.nz * (out - d)]; };
  clad(k, set(5.2), { from: 0, to: DRUM.end + 2, base: 14, top: flatTop(H), w: 3, h: 2.1, colour: 0x39403f, rough: 0.12, metal: 0.4, gap: 0.05, glow: 0.12 }); clad(k, set(5.35), { from: 0, to: DRUM.end + 2, base: 14, top: flatTop(H), w: 6, h: 10.4, colour: 0x23211d, gap: 0, vary: 0 });
  clad(k, set(1.9), { from: 0, to: DRUM.end + 1, base: 0.35, top: flatTop(4.7), w: 2.35, h: 2.2, colour: 0x665b46, rough: 0.07, metal: 0.3, gap: 0.05, glow: 1.25 }); clad(k, set(2.05), { from: 0, to: DRUM.end + 1, base: 0, top: flatTop(4.7), w: 4.7, h: 4.7, colour: 0x2b2824, gap: 0, vary: 0 });
  k.paint(0xa79d8b, 0.6); for (let l = 3; l < DRUM.end; l += 7) { const f = foot(l); k.cyl(f.x - f.nx * 0.55, 0, f.z - f.nz * 0.55, 0.36, 4.7, 16); }

  // the round window
  const eye = drumSkin(46.2, 11.5, -0.1), turn = drumFacing(46.2) - 0.06; k.at(eye, () => {
    k.paint(0x55585a, 0.4, 0.5); k.lathe2(0, 0, 0, [[4.82, -2.4], [4.82, 1.05], [4.3, 1.05], [4.3, 0.5]], 56); k.paint(0x9a7a4c, 0.38, 0.45); k.ring(0, 0, 1.02, 4.5, 0.42, "z", 56); k.paint(0x17393f, 0.06, 0.45, 0.32); k.cyl(0, 0, 0.6, 4.3, 0.12, 56, 4.3, "z");
    k.paint(0x3c4a4c, 0.35, 0.6); for (let i = -5; i <= 5; i++) { const x = i * 0.76, h = 2 * Math.sqrt(4.28 ** 2 - x * x); k.box(x, 0, 0.72, 0.07, h, 0.12); } for (const y of [-2.7, -0.9, 0.9, 2.7]) k.box(0, y, 0.7, 2 * Math.sqrt(4.28 ** 2 - y * y), 0.055, 0.09);
  }, [-0.12, turn, 0], 0.86);

  // names of the shops inside: a sheet of white tiles, and the big boards
  const tag = (l: number, y: number, f: () => void, out = 0.09) => { const a = drumSkin(l, y - 0.5), b = drumSkin(l, y + 0.5); k.at(drumSkin(l, y, out), f, [-Math.atan(Math.hypot(b[0] - a[0], b[2] - a[2])), drumFacing(l), 0]); };
  for (let c = 0; c < 8; c++) for (let r = 0; r < 8; r++) { const l = 43.6 + c * 2.0, y = 20.4 - r * 1.16, high = DRUM.top(l) - 0.75; if (y > high || y < 12.4 || (c < 4 && y < high - 2.6 + c * 0.15) || (c >= 4 && hash(c, r) < 0.07)) continue; tag(l, y, () => { k.paint(0xe6e3da, 0.42, 0, 0.1); k.box(0, 0, 0, 1.84, 1.02, 0.06, 0.015); k.paint([0x2a2c30, 0x7a2430, 0x2a4470, 0x3c5a40][Math.floor(hash(r, c + 9) * 4)], 0.5); const w = 0.7 + hash(c + 2, r) * 0.8; k.box(0, 0.08, 0.035, w, 0.2 + 0.1 * hash(r, c), 0.012); k.box(0, -0.24, 0.035, w * 0.66, 0.07, 0.012); }); }
  const board = (l: number, y: number, w: number, h: number, colour: number, edge: number) => tag(l, y, () => { k.paint(edge, 0.4, 0.4); k.box(0, 0, -0.05, w + 0.22, h + 0.22, 0.34, 0.03); k.paint(colour, 0.4, 0, 0.4); k.box(0, 0, 0.12, w, h, 0.08, 0.02); }, 0.35); board(64, 16.4, 4.7, 2.2, 0x2f4a41, 0x9a9d9a); board(71, 16.9, 4.5, 2.1, 0x5b3524, 0xb49a78); board(64, 11.2, 4.9, 2.7, 0xb9231c, 0x7a1410);

  // the way in: set back, dark, glazed to the top, with a forked column in front
  const back: Skin = (u, y, out) => south(u, y, out - WAY.deep); clad(k, back, { from: WAY.from - 1, to: 50, base: 0.45, top: flatTop(27.4), w: 2.3, h: 2.5, colour: 0x474031, rough: 0.08, metal: 0.4, gap: 0.06, glow: 1.0 }); clad(k, back, { from: WAY.from - 1, to: 50, base: 0, top: flatTop(27.6), w: 8.5, h: 9, colour: 0x2b2722, gap: 0, out: -0.15, vary: 0 });
  k.paint(0x7f7768, 0.75); for (const y of [5.4, 10.6, 15.8, 21]) quad(k, south(WAY.from - 1, y, 0.5 - WAY.deep), south(50, y, 0.5 - WAY.deep), south(WAY.from - 1, y + 0.5, 0.5 - WAY.deep), south(50, y + 0.5, 0.5 - WAY.deep));
  k.paint(0x857b6a, 0.7); { const y1 = DRUM.top(DRUM.end); quad(k, south(WAY.from + 0.4, 0, 0.3), south(WAY.from - 1, 0, -WAY.deep), south(WAY.from + 0.4, y1, 0.1), south(WAY.from - 1, H + 1, -WAY.deep)); const a = south(WAY.to, 4.7, 0), b = south(lean(H), H, 0); quad(k, south(WAY.to + 2, 4.7, -WAY.deep), a, south(50, H, -WAY.deep), b); quad(k, south(WAY.to + 2, 0, -WAY.deep), south(WAY.to + 0.6, 0, -1), south(WAY.to + 2, 4.7, -WAY.deep), south(WAY.to + 0.6, 4.7, -1)); }
  k.paint(0xb9b2a4, 0.8); for (let i = 0; i < 3; i++) quad(k, south(WAY.from, 0.15 * (i + 1), 2.6 - i * 0.7), south(WAY.to, 0.15 * (i + 1), 2.6 - i * 0.7), south(WAY.from, 0.15 * (i + 1), -WAY.deep), south(WAY.to, 0.15 * (i + 1), -WAY.deep)); k.paint(0x9a9384, 0.85); for (let i = 0; i < 3; i++) quad(k, south(WAY.from, 0.15 * i, 2.6 - i * 0.7), south(WAY.to, 0.15 * i, 2.6 - i * 0.7), south(WAY.from, 0.15 * (i + 1), 2.6 - i * 0.7), south(WAY.to, 0.15 * (i + 1), 2.6 - i * 0.7));
  k.paint(0xf6ead0, 0.4, 0, 1.6); for (let s = 27; s < 39; s += 2.4) quad(k, south(s, 4.55, 0.7 - WAY.deep), south(s + 1.6, 4.55, 0.7 - WAY.deep), south(s, 4.95, 0.7 - WAY.deep), south(s + 1.6, 4.95, 0.7 - WAY.deep));
  k.paint(0x9ea3a4, 0.38, 0.65); const F = south(28.4, 0, -0.6), top = (s: number, out: number): V3 => { const p = south(s, 0, out); return [p[0], waveAt(6.2 + s) - 0.35, p[2]]; }; k.cyl(F[0], 0, F[2], 0.52, 13.8, 22, 0.46); const fork: V3 = [F[0], 13.7, F[2]]; for (const t of [top(25, 0.2), top(32.4, 1.6), top(29.4, -6)]) k.tube([fork, t], 0.27, 12); k.ball(F[0], 13.7, F[2], 0.52, 0.52, 0.52, 14); k.tube([south(WAY.from, 14, 0), top(24, 2)], 0.13, 8); k.paint(0x7d7566, 0.8); k.cyl(F[0], 0, F[2], 0.85, 0.7, 22, 0.75);

  // the wing down The Mall
  const wall: Skin = (u, y, out) => south(u, y, out); const wing: Cladding = { from: WAY.to, to: SOUTH.length, base: 4.7, top: u => H + 0.9 * ease(50, 96, u), w: 2.35, h: 1.2, lo: lean }; clad(k, wall, wing); clad(k, wall, { ...wing, colour: JOINT, gap: 0, h: 2.4, out: -0.12, vary: 0, rough: 0.9, metal: 0 });
  clad(k, wall, { from: WAY.to + 1, to: SOUTH.length, base: 0.35, top: flatTop(4.7), w: 2.35, h: 2.2, colour: 0x665b46, rough: 0.07, metal: 0.3, gap: 0.05, glow: 1.25, out: -1.6 }); clad(k, wall, { from: WAY.to + 1, to: SOUTH.length, base: 0, top: flatTop(4.7), w: 4.7, h: 4.7, colour: 0x2b2824, gap: 0, out: -1.75, vary: 0 }); k.paint(0x9d9382, 0.7); quad(k, south(SOUTH.length, 4.7, 0), south(WAY.to, 4.7, 0), south(SOUTH.length, 4.7, -1.7), south(WAY.to, 4.7, -1.7)); k.paint(0xa79d8b, 0.6); for (let s = 44; s < SOUTH.length; s += 7) { const p = south(s, 0, -0.45); k.cyl(p[0], 0, p[2], 0.36, 4.7, 16); }
  // the lit glass corner that hangs over the way in
  { const c = (s: number, y: number, o: number) => south(s, y, o), y0 = 10, y1 = 16.8; k.paint(0x8a8a62, 0.06, 0.2, 0.7); quad(k, c(41, y0, 0.9), c(47.4, y0, 0.9), c(42.6, y1, 0.9), c(47.4, y1, 0.9)); quad(k, c(43.6, y0, -5), c(41, y0, 0.9), c(46, y1, -5), c(42.6, y1, 0.9)); k.paint(0xd9c84a, 0.3, 0, 0.7); quad(k, c(42.6, 11.2, 0.93), c(44.2, 11.2, 0.93), c(43.1, 14.6, 0.93), c(44.2, 14.6, 0.93)); k.paint(0x4a5254, 0.4, 0.5); for (const s of [43.4, 45.4, 47.4]) bar(k, c(s, y0, 0.95), c(s, y1, 0.95), 0.05); bar(k, c(41, y0, 0.95), c(47.4, y0, 0.95), 0.09); bar(k, c(42.6, y1, 0.95), c(47.4, y1, 0.95), 0.09); bar(k, c(41, y0, 0.95), c(42.6, y1, 0.95), 0.08); }
  for (let c = 0; c < 3; c++) for (let r = 0; r < 2; r++) k.at(south(80 + c * 4.5, 21.2 - r * 2.6, 0.14), () => { k.paint(0x8d9192, 0.4, 0.4); k.box(0, 0, 0, 3.9, 2.05, 0.14, 0.02); k.paint([0x23614a, 0xe7e4da, 0x7d3324, 0xe7e4da, 0xb9231c, 0x24457e][c + r * 3], 0.45, 0, 0.3); k.box(0, 0, 0.09, 3.7, 1.85, 0.04); k.paint([0xf0ead8, 0x2a2c30, 0xf0ead8, 0x2a2c30, 0xf6d774, 0xf0ead8][c + r * 3], 0.5, 0, 0.5); k.box(0, 0.12, 0.12, 2.2 + 0.7 * hash(c, r), 0.5, 0.03); k.box(0, -0.42, 0.12, 1.5, 0.14, 0.03); }, [0, SOUTH_FACING, 0]);

  // the wave of roof: skin above and below, a deep edge, trusses and purlins
  const n = 44, q0 = 1, q1 = 86, depth = 11.5, lift = (q: number, d: number) => waveAt(q) + 0.9 * Math.sin((Math.PI * d) / depth) + 0.35 * (d / depth), at = (i: number, d: number, dy = 0): V3 => { const q = q0 + ((q1 - q0) * i) / n; return roofAt(q, 2.8 - d, lift(q, d) + dy); }, ds = [0, 2.3, 4.6, 6.9, 9.2, depth];
  k.paint(STEEL, 0.55, 0.35); k.skin(ds.map(d => Array.from({ length: n + 1 }, (_, i) => at(i, d, 0.62))), false, true); k.paint(0x5f574b, 0.8, 0.1); k.skin(ds.map(d => Array.from({ length: n + 1 }, (_, i) => at(i, d, 0.42))));
  k.paint(0x9a917f, 0.5, 0.35); for (let i = 0; i < n; i++) quad(k, at(i, 0, -0.05), at(i + 1, 0, -0.05), at(i, 0, 0.62), at(i + 1, 0, 0.62)); for (const [i, s] of [[0, 1], [n, -1]] as const) for (let j = 0; j + 1 < ds.length; j++) { const a = at(i, ds[j], -0.05), b = at(i, ds[j + 1], -0.05), c = at(i, ds[j], 0.62), d = at(i, ds[j + 1], 0.62); if (s > 0) quad(k, b, a, d, c); else quad(k, a, b, c, d); }
  k.paint(RIB, 0.7, 0.3); for (let i = 1; i < n; i += 2) { const p = ds.map(d => at(i, d, 0.42)), low = ds.map((d, j) => at(i, d, 0.42 - [0.3, 0.95, 1.35, 1.35, 1, 0.5][j])); for (let j = 0; j + 1 < ds.length; j++) { bar(k, low[j], low[j + 1], 0.085); bar(k, p[j], low[j + (j % 2 ? 0 : 1)], 0.05); if (j % 2) bar(k, low[j], p[j + 1], 0.05); } } for (const j of [1, 2, 3, 4]) for (let i = 0; i < n; i += 2) bar(k, at(i, ds[j], 0.34), at(i + 2, ds[j], 0.34), 0.07);
  for (let q = 4; q < 86; q += 9) if (q < 24 || q > 52) { const p = roofAt(q, -4.6, 0); k.paint(0x7b7365, 0.6, 0.3); k.cyl(p[0], H - 0.2, p[2], 0.16, Math.max(0.6, lift(q, 7.4) + 0.4 - H), 10); }

  // the plain sides and the roof with its skylights
  const sides = plainSides(ring), back0 = foot(0), r: P2[] = [...sides, [back0.x, back0.z]];
  for (let i = 0; i + 1 < r.length; i++) { const a = r[i], b = r[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1) continue; const tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l, side: Skin = (u, y, out) => [a[0] + tx * u - tz * out, y, a[1] + tz * u + tx * out]; clad(k, side, { from: 0, to: l, base: 0, top: flatTop(H), w: 3.6, h: 2.44, gap: 0.045 }); clad(k, side, { from: 0, to: l, base: 0, top: flatTop(H), w: 12, h: 25, colour: JOINT, gap: 0, out: -0.12, vary: 0 }); }
  const inner: P2[] = []; for (let l = 0; l <= DRUM.end; l += 6) { const f = foot(l); inner.push([f.x - f.nx * 5.3, f.z - f.nz * 5.3]); } const flat = (s: number, out: number): P2 => { const p = south(s, 0, out); return [p[0], p[2]]; }, lid: P2[] = [...inner, flat(WAY.from, -WAY.deep), flat(50, -WAY.deep), flat(lean(H), 0), ...sides];
  k.at([0, H, 0], () => { k.paint(0x9c9585, 0.95); k.slab(lid.map(p => [p[0], -p[1]] as P2), 0.25); }, [-Math.PI / 2, 0, 0]);
  for (const [x, z, a, b, t] of [[540, -362, 5.4, 7.6, 0.3], [566, -352, 5, 6.4, 0.2], [592, -337, 5, 7, 0.5], [562, -386, 6, 7.4, 0.2], [591, -380, 5.6, 7, 0.4], [612, -392, 4.6, 5.6, 0.3], [575, -409, 5, 6, 0.2], [543, -412, 5, 6.6, 0.4]]) k.at([x, H + 0.2, z], () => { k.paint(0xa39b8a, 0.8); k.lathe(0, 0, 0, [[1.06, 0], [1.06, 0.9], [0.98, 0.95]], 32); k.paint(GLASS, 0.1, 0.4, 0.3); k.dome(0, 0.6, 0, 1, 1.1, 28); }, [0, t, 0], [a, 1, b]);
}
