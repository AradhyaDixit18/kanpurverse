/** Architectural pieces shared by Kanpur's landmarks: domes, chhatris, arcades, temple towers, clocks, canopies and railings. */
import { Mesher, archOutline } from "./mesher";

type P = [number, number];
export const STONE = 0xc0a988;
export const CREAM = 0xe6dcc0;
export const WHITE = 0xf0ece2;
export const MAROON = 0x6e2c27;
export const GOLD = 0xc9962e;
export const IRON = 0x2c3136;
export const BRICK = 0x7b402e;

/** Swelling dome with vertical ribs, a lotus collar and a gilded finial. */
export function dome(k: Mesher, x: number, y: number, z: number, r: number, col: number = WHITE, ribs = 16, tall = 1.15) {
  const prof: P[] = [[0.9, 0], [0.97, 0.1], [1.03, 0.26], [1.02, 0.42], [0.93, 0.6], [0.76, 0.77], [0.53, 0.9], [0.28, 0.98], [0.1, 1.02]], seg = ribs ? ribs * 4 : 28;
  k.paint(col, 0.62); k.cyl(x, y - r * 0.3, z, r * 0.94, r * 0.34, 28); k.lathe(x, y - r * 0.02, z, [[r * 0.94, 0], [r * 1.12, r * 0.05], [r * 1.12, r * 0.1], [r * 0.95, r * 0.14]], 28);
  k.skin(prof.map(([a, b]) => Array.from({ length: seg }, (_, i) => { const t = (i / seg) * Math.PI * 2, q = ribs ? 1 - 0.035 * (1 - Math.abs(Math.cos((t * ribs) / 2))) : 1; return [x + Math.cos(t) * a * r * q, y + r * 0.1 + b * r * tall, z + Math.sin(t) * a * r * q] as [number, number, number]; })), true);
  const t = y + r * 0.1 + r * tall * 1.0; k.lathe(x, t, z, [[r * 0.3, -r * 0.04], [r * 0.34, r * 0.02], [r * 0.16, r * 0.08], [r * 0.06, r * 0.1]], 16); finial(k, x, t + r * 0.08, z, r * 0.55);
}
/** Gilded kalash and spike. */
export function finial(k: Mesher, x: number, y: number, z: number, h: number) { k.paint(GOLD, 0.3, 0.85); k.lathe(x, y, z, [[h * 0.1, 0], [h * 0.2, h * 0.1], [h * 0.22, h * 0.2], [h * 0.12, h * 0.32], [h * 0.05, h * 0.38], [h * 0.12, h * 0.48], [h * 0.04, h * 0.58], [h * 0.02, h], [0, h * 1.05]], 12); }
export function column(k: Mesher, x: number, y: number, z: number, h: number, r: number, col: number = WHITE) { k.paint(col, 0.7); k.box(x, y + r * 0.35, z, r * 3, r * 0.7, r * 3); k.lathe(x, y + r * 0.7, z, [[r * 1.35, 0], [r * 1.1, r * 0.5], [r, r * 0.9], [r * 0.86, h - r * 3.4], [r * 0.95, h - r * 3], [r * 1.4, h - r * 2.2], [r * 1.5, h - r * 1.7]], 12); k.box(x, y + h - r * 0.45, z, r * 3.3, r * 0.9, r * 3.3); }
/** Open pavilion on columns under a dome. */
export function chhatri(k: Mesher, x: number, y: number, z: number, w: number, h: number, col: number = WHITE, dcol = col, n = 4) {
  const R = w / 2 - w * 0.09, r = w * 0.045; for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI * 2, d = n === 4 ? R * Math.SQRT2 : R; column(k, x + Math.cos(a) * d, y, z + Math.sin(a) * d, h, r, col); }
  k.paint(col, 0.7); if (n === 4) { k.box(x, y + h + 0.12, z, w, 0.24, w, 0.03); k.box(x, y + h + 0.32, z, w * 1.28, 0.1, w * 1.28, 0.03); } else { k.cyl(x, y + h, z, w * 0.52, 0.24, n); k.cyl(x, y + h + 0.24, z, w * 0.66, 0.1, n); } dome(k, x, y + h + 0.36 + w * 0.12, z, w * 0.38, dcol, 12);
}
/** Wall of round or pointed arches along x, front on +z, with raised trim. */
export function arcade(k: Mesher, x0: number, y: number, z: number, n: number, bay: number, h: number, depth: number, wall: number, trim: number, o: { arch?: number; open?: number; pointed?: number; back?: number; sill?: number } = {}) {
  const aw = bay * (o.arch ?? 0.68), ah = h * (o.open ?? 0.78), sill = o.sill ?? 0, holes = Array.from({ length: n }, (_, i) => archOutline(x0 + (i + 0.5) * bay, y + sill, aw, ah - sill, o.pointed ?? 0)); k.paint(wall, 0.86);
  if (sill === 0) { // piers and spandrels in one outline, open at the ground
    const w: P[] = [[x0, y]]; for (const q of holes) { w.push(q[0]); for (let i = q.length - 1; i > 1; i--) w.push(q[i]); w.push(q[1]); } w.push([x0 + n * bay, y], [x0 + n * bay, y + h], [x0, y + h]); k.slab(w, depth, [], z - depth);
  } else k.slab([[x0, y], [x0 + n * bay, y], [x0 + n * bay, y + h], [x0, y + h]], depth, holes, z - depth);
  k.paint(trim, 0.78); for (let i = 0; i < n; i++) { const cx = x0 + (i + 0.5) * bay, out = archOutline(cx, y + sill, aw + bay * 0.11, ah - sill + bay * 0.055, o.pointed ?? 0), inn = holes[i], ring: P[] = []; for (let j = 1; j < out.length; j++) ring.push(out[j]); ring.push(out[0], inn[0]); for (let j = inn.length - 1; j >= 1; j--) ring.push(inn[j]); k.slab(ring, 0.1, [], z); k.box(cx - bay / 2, y + h * 0.5, z + 0.05, bay * 0.09, h, 0.14); if (sill) k.box(cx, y + sill - 0.08, z + 0.1, aw + bay * 0.16, 0.16, 0.24); }
  k.box(x0 + n * bay, y + h * 0.5, z + 0.05, bay * 0.09, h, 0.14); if (o.back !== undefined) { k.paint(o.back, 0.9); k.box(x0 + (n * bay) / 2, y + h / 2, z - depth - 0.05 - (sill ? 0 : 2.6), n * bay, h, 0.1); }
}
/** Stepped mouldings round the top of a block. */
export function cornice(k: Mesher, x: number, y: number, z: number, w: number, d: number, col: number, s = 1) { k.paint(col, 0.78); k.box(x, y + 0.1 * s, z, w + 0.24 * s, 0.2 * s, d + 0.24 * s); k.box(x, y + 0.31 * s, z, w + 0.66 * s, 0.22 * s, d + 0.66 * s, 0.04); k.box(x, y + 0.49 * s, z, w + 0.9 * s, 0.14 * s, d + 0.9 * s, 0.03); }
/** Turned balusters between a plinth and a rail, along x. */
export function balustrade(k: Mesher, x0: number, x1: number, y: number, z: number, h: number, col: number) { k.paint(col, 0.75); const l = x1 - x0, c = (x0 + x1) / 2; k.box(c, y + h * 0.08, z, l, h * 0.16, 0.24); k.box(c, y + h * 0.93, z, l, h * 0.14, 0.26, 0.02); const n = Math.max(2, Math.round(l / 0.42)); for (let i = 0; i < n; i++) k.box(x0 + ((i + 0.5) * l) / n, y + h * 0.5, z, 0.11, h * 0.72, 0.11, 0.03); }
/** White dial with a dark bezel, twelve marks and two hands, facing +z. */
export function clock(k: Mesher, x: number, y: number, z: number, r: number, hour = 10, min = 10) {
  k.paint(0x2a2320, 0.5, 0.3); k.cyl(x, y, z, r * 1.12, 0.16, 32, r * 1.12, "z"); k.paint(0xf6f1e0, 0.45, 0, 0.9); k.cyl(x, y, z + 0.06, r, 0.12, 32, r, "z"); k.paint(0x141210, 0.6);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; k.at([x + Math.sin(a) * r * 0.84, y + Math.cos(a) * r * 0.84, z + 0.14], () => k.box(0, 0, 0, r * 0.05, r * (i % 3 ? 0.13 : 0.2), 0.02), [0, 0, -a]); }
  for (const [a, l, w] of [[((hour % 12) + min / 60) / 12, 0.5, 0.08], [min / 60, 0.76, 0.055]]) k.at([x, y, z + 0.16], () => k.box(0, r * l * 0.42, 0, r * w, r * l, 0.02), [0, 0, -a * Math.PI * 2]);
}
/** Curved north-Indian temple tower: stepped, ribbed courses drawing in to a ribbed disc, pot and flag. */
export function shikhara(k: Mesher, x: number, y: number, z: number, w: number, h: number, col: number = WHITE, flag = 0xe8771e, courses = 22) {
  const plan = (s: number): P[] => { const a = s / 2, e: P[] = [], side: P[] = [[-1, 0.8], [-0.62, 0.8], [-0.62, 0.92], [-0.3, 0.92], [-0.3, 1], [0.3, 1], [0.3, 0.92], [0.62, 0.92], [0.62, 0.8]]; for (let q = 0; q < 4; q++) { const c = Math.cos((q * Math.PI) / 2), n = Math.sin((q * Math.PI) / 2); for (const [u, v] of side) { const px = Math.max(-0.8, Math.min(0.8, u)) * a, pz = v * a; e.push([px * c + pz * n, -px * n + pz * c]); } } return e.reverse(); };
  const at = (t: number) => 1 - 0.7 * Math.pow(t, 1.9); k.paint(col, 0.6);
  for (let i = 0; i < courses; i++) { const t = i / courses, s = w * at(t), hh = (h * 0.86) / courses; k.at([x, y + (h * 0.86 * i) / courses, z], () => { k.slab(plan(s), hh * 0.74); k.at([0, 0, hh * 0.74], () => k.slab(plan(s * 0.955), hh * 0.28)); }, [-Math.PI / 2, 0, 0]); }
  const ty = y + h * 0.86, r = (w * 0.3) / 2; k.lathe(x, ty, z, [[r * 0.8, 0], [r * 1.2, h * 0.008], [r * 1.5, h * 0.03], [r * 1.2, h * 0.052], [r * 0.6, h * 0.06]], 20); finial(k, x, ty + h * 0.055, z, h * 0.11);
  k.paint(IRON, 0.5, 0.5); k.cyl(x + r * 0.5, ty, z, 0.04, h * 0.24, 6); k.paint(flag, 0.8); k.slab([[x + r * 0.5, ty + h * 0.24], [x + r * 0.5 + h * 0.09, ty + h * 0.205], [x + r * 0.5, ty + h * 0.17]], 0.02, [], z);
}
/** Butterfly canopy on steel posts along x, as over a railway platform. */
export function canopy(k: Mesher, x0: number, x1: number, y: number, z: number, w: number, h: number, col = 0x8a9298) {
  const l = x1 - x0, n = Math.max(1, Math.round(l / 7.5)); k.paint(0x3f5563, 0.55, 0.5); for (let i = 0; i <= n; i++) { const x = x0 + (l * i) / n; k.box(x, y + h / 2, z, 0.24, h, 0.24); for (const s of [-1, 1]) k.at([x, y + h - 0.12, z], () => k.box(0, 0.28, (s * w) / 4, 0.14, 0.2, w / 2), [0, 0, 0]); }
  k.paint(col, 0.62, 0.35); for (const s of [-1, 1]) k.at([(x0 + x1) / 2, y + h + 0.32, z + (s * w) / 4], () => k.box(0, 0, 0, l + 1.2, 0.07, w / 2 + 0.1), [-s * 0.1, 0, 0]); k.paint(0xe9e6da, 0.5, 0, 1.6); for (let i = 0; i < n; i++) k.box(x0 + (l * (i + 0.5)) / n, y + h - 0.05, z + w * 0.2, 1.2, 0.06, 0.1);
}
/** Iron park railing along x between masonry posts. */
export function railing(k: Mesher, x0: number, x1: number, y: number, z: number, h = 1.05, col: number = IRON) { const l = x1 - x0, n = Math.max(1, Math.round(l / 2.4)); for (let i = 0; i <= n; i++) { k.paint(0xb9ad97, 0.85); k.box(x0 + (l * i) / n, y + h / 2 + 0.05, z, 0.22, h + 0.1, 0.22, 0.02); } k.paint(col, 0.5, 0.5); for (const f of [0.18, 0.55, 0.92]) k.box((x0 + x1) / 2, y + h * f, z, l, 0.045, 0.045); const b = Math.round(l / 0.16); for (let i = 1; i < b; i++) k.box(x0 + (l * i) / b, y + h * 0.55, z, 0.018, h * 0.74, 0.018); }
