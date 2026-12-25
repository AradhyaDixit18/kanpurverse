/** Boats of the Ganga and Moti Jheel, and the stone ghat at Parmat, built from parts. */
import { Mesher, archOutline } from "./mesher";
import { balustrade, chhatri, GOLD, IRON, shikhara, STONE } from "./shapes";

type V3 = [number, number, number];
export interface HullShape { length: number; beam: number; depth: number; sheer: number; fine: number; transom?: number }
/** Half-width, keel height and gunwale height at a station t (-1 stern, 1 bow). Shared by the hull, its lining and the seats. */
export function hullAt(h: HullShape, t: number) { const a = Math.abs(t), full = t < 0 && h.transom ? 1 - (1 - h.transom) * Math.pow(a, 2.2) : Math.pow(Math.max(0, 1 - Math.pow(a, h.fine)), 0.72); return { half: Math.max(0.02, (h.beam / 2) * full), keel: -h.depth + (t < 0 && h.transom ? 0.12 : h.depth * 1.15) * Math.pow(a, 3.4), rim: h.sheer * (0.55 + 0.45 * a * a) }; }
/** Planked hull with an inside, a rubbing strake and floor boards. y = 0 is the waterline. */
export function hull(k: Mesher, h: HullShape, out: number, inside: number, strake: number) {
  const N = 26, M = 14, row = (t: number, inset: number): V3[] => { const s = hullAt(h, t); return Array.from({ length: M + 1 }, (_, j) => { const u = (j / M) * 2 - 1, a = Math.abs(u); return [Math.sign(u) * Math.max(0.01, s.half - inset) * Math.pow(a, 0.62), s.keel + inset * 0.8 + (s.rim - s.keel - inset * 0.8) * Math.pow(a, 2.6), (t * h.length) / 2]; }); }, ts = Array.from({ length: N + 1 }, (_, i) => (i / N) * 2 - 1);
  k.paint(out, 0.55); k.skin(ts.map(t => row(t, 0)), false, true); k.paint(inside, 0.8); k.skin(ts.map(t => row(t * 0.985, 0.05)));
  for (const s of [-1, 1]) { k.paint(strake, 0.5); k.tube(ts.map((t): V3 => { const q = hullAt(h, t); return [s * q.half, q.rim, (t * h.length) / 2]; }), 0.045, 6); } if (h.transom) { const q = hullAt(h, -1); k.paint(out, 0.55); k.box(0, (q.keel + q.rim) / 2, -h.length / 2, q.half * 2, q.rim - q.keel, 0.06); }
  k.paint(0x7b5c3c, 0.85); for (let i = 0; i < 7; i++) { const z = (-0.62 + i * 0.2) * (h.length / 2); const q = hullAt(h, (z * 2) / h.length); k.box(0, q.keel + 0.16, z, q.half * 1.25, 0.035, h.length * 0.092); }
}
const thwart = (k: Mesher, h: HullShape, z: number, y: number, d = 0.26) => { const q = hullAt(h, (z * 2) / h.length); k.paint(0x8a6440, 0.75); k.box(0, y, z, q.half * 1.86, 0.045, d, 0.01); };

/** Wooden rowing boat with two oars, as worked from the ghats. */
export const ROW_HULL: HullShape = { length: 6.2, beam: 1.7, depth: 0.28, sheer: 0.62, fine: 2.6 };
export function rowBoat(k: Mesher, paint: number, stripe: number, oars = true) {
  hull(k, ROW_HULL, paint, 0x6f5234, stripe); thwart(k, ROW_HULL, -1.7, 0.2); thwart(k, ROW_HULL, 0, 0.2); thwart(k, ROW_HULL, 1.6, 0.24); k.paint(stripe, 0.5); for (const s of [-1, 1]) k.tube(Array.from({ length: 15 }, (_, i): V3 => { const t = -0.86 + (i / 14) * 1.72, q = hullAt(ROW_HULL, t); return [s * q.half * 0.985, q.rim - 0.12, t * 3.1]; }), 0.028, 5);
  if (oars) for (const s of [-1, 1]) k.at([s * 0.82, 0.56, 0.5], () => { k.paint(0x9b7648, 0.7); k.box(s * 0.72, -0.12, 0, 2.9, 0.045, 0.045, 0.015); k.box(s * 2.2, -0.36, 0, 0.62, 0.02, 0.17, 0.008); k.paint(IRON, 0.5, 0.6); k.cyl(0, -0.12, 0, 0.03, 0.18, 8); }, [0, s * 0.18, -s * 0.16]);
}
/** Long passenger boat with a bright cloth awning on bamboo hoops. */
export const BAJRA_HULL: HullShape = { length: 10.5, beam: 2.3, depth: 0.42, sheer: 0.95, fine: 2.2 };
export function bajra(k: Mesher, paint: number, cloth: number[]) {
  hull(k, BAJRA_HULL, paint, 0x5c432b, 0xc9962e); for (const z of [-3.2, -2, -0.8, 0.4, 1.6, 2.8]) for (const s of [-1, 1]) { const q = hullAt(BAJRA_HULL, z / 5.25); k.paint(0x8a6440, 0.75); k.box(s * q.half * 0.62, 0.28, z, q.half * 0.62, 0.05, 0.9); }
  const n = 14; for (let i = 0; i < n; i++) { const z0 = -3.6 + (i * 7) / n, z1 = z0 + 7 / n, arc = (z: number): V3[] => { const q = hullAt(BAJRA_HULL, z / 5.25); return Array.from({ length: 13 }, (_, j) => { const a = Math.PI * (j / 12), w = q.half * 1.04; return [Math.cos(a) * w, q.rim * 0.8 + 0.5 + Math.pow(Math.sin(a), 0.7) * 1.35, z]; }); }; k.paint(cloth[i % cloth.length], 0.85); k.skin([arc(z0), arc(z1)]); k.skin([arc(z0), arc(z1)], false, true); }
  k.paint(0xb08a4c, 0.7); for (const z of [-3.6, -1.3, 1.1, 3.4]) { const q = hullAt(BAJRA_HULL, z / 5.25); for (const s of [-1, 1]) k.cyl(s * q.half * 1.02, q.rim * 0.6, z, 0.028, 0.9, 6); }
  k.paint(0x9b7648, 0.7); k.at([0.9, 0.9, -4.6], () => k.box(0, -0.3, -1.2, 0.05, 0.05, 3.6), [0.34, 0.2, 0]);
}
/** Fibreglass launch with a windscreen and an outboard motor. */
export const LAUNCH_HULL: HullShape = { length: 5.2, beam: 2, depth: 0.34, sheer: 0.78, fine: 2.4, transom: 0.86 };
export function launch(k: Mesher, paint: number) {
  hull(k, LAUNCH_HULL, paint, 0xe8e4da, 0xf5f3ec); k.paint(0xf5f3ec, 0.35); k.skin(Array.from({ length: 9 }, (_, i) => { const t = 0.34 + (i / 8) * 0.64, q = hullAt(LAUNCH_HULL, t); return Array.from({ length: 9 }, (_, j): V3 => { const u = (j / 8) * 2 - 1; return [u * q.half * 0.97, q.rim + 0.02 + 0.09 * (1 - u * u), t * 2.6]; }); }));
  k.paint(0x9fb6c0, 0.06, 0.1); k.at([0, 0.92, 0.94], () => k.skin([0, 1].map(r => Array.from({ length: 9 }, (_, j): V3 => { const a = (j / 8 - 0.5) * 2.1; return [Math.sin(a) * (0.86 - r * 0.1), r * 0.4, Math.cos(a) * 0.34 - r * 0.24]; }))), [0, 0, 0]);
  k.paint(0x24303a, 0.6); k.box(-0.45, 0.66, 0.72, 0.7, 0.42, 0.24, 0.05); k.ring(-0.45, 0.86, 0.5, 0.17, 0.02, "z", 20); for (const [x, z] of [[-0.45, 0.1], [0.45, 0.1]]) { k.paint(0xb23a2e, 0.6); k.box(x, 0.32, z, 0.58, 0.14, 0.52, 0.05); k.box(x, 0.66, z - 0.3, 0.58, 0.6, 0.12, 0.05); } k.paint(0xb23a2e, 0.6); k.box(0, 0.32, -1.5, 1.5, 0.14, 0.52, 0.05); k.box(0, 0.62, -1.8, 1.5, 0.52, 0.12, 0.05);
  k.paint(0x16181b, 0.35, 0.2); k.box(0, 0.86, -2.82, 0.42, 0.52, 0.56, 0.12); k.paint(0xd7dadb, 0.4, 0.4); k.box(0, 0.3, -2.8, 0.16, 0.9, 0.2, 0.04); k.box(0, -0.36, -2.8, 0.09, 0.5, 0.34, 0.03); k.cyl(0, -0.48, -2.98, 0.2, 0.05, 12, 0.2, "z"); k.paint(0xf5f3ec, 0.4, 0.3); k.tube([[-0.8, 0.86, 1.3], [-0.42, 1.06, 2.05], [0, 1.1, 2.3], [0.42, 1.06, 2.05], [0.8, 0.86, 1.3]], 0.02, 6);
}
/** Pedal boat shaped like a swan, from Moti Jheel's boat club. */
export function swanBoat(k: Mesher, body = 0xf4f1e8) {
  const H: HullShape = { length: 3.4, beam: 1.9, depth: 0.3, sheer: 0.72, fine: 2.1 }; hull(k, H, body, 0x3f7fb0, 0xe9e4d6); k.paint(body, 0.4); for (const s of [-1, 1]) k.at([s * 0.86, 0.72, -0.25], () => k.ball(0, 0, 0, 0.2, 0.42, 1.15, 18), [0.12, s * 0.1, -s * 0.16]); k.at([0, 0.7, -1.5], () => k.ball(0, 0, 0, 0.42, 0.34, 0.6, 16), [-0.6, 0, 0]);
  k.tube([[0, 0.3, 1.25], [0, 0.95, 1.62], [0, 1.55, 1.42], [0, 2.05, 1.2], [0, 2.4, 1.36], [0, 2.46, 1.66]], 0.17, 12); k.ball(0, 2.45, 1.72, 0.2, 0.2, 0.27, 16); k.paint(0xd9762a, 0.5); k.at([0, 2.4, 1.98], () => k.cyl(0, 0, 0.12, 0.09, 0.34, 10, 0.02, "z"), [0.2, 0, 0]); k.paint(0x15120f, 0.3); for (const s of [-1, 1]) k.ball(s * 0.17, 2.5, 1.82, 0.035);
  k.paint(0x2f62a8, 0.55); for (const x of [-0.4, 0.4]) { k.box(x, 0.34, -0.35, 0.56, 0.1, 0.5, 0.04); k.box(x, 0.62, -0.62, 0.56, 0.5, 0.08, 0.03); } k.paint(IRON, 0.5, 0.6); for (const x of [-0.75, 0.75]) for (const z of [-0.8, 0.55]) k.cyl(x, 0.5, z, 0.018, 1.25, 6); k.paint(0xd8b32a, 0.7); k.box(0, 1.78, -0.12, 1.75, 0.05, 1.6, 0.02);
}

/** Parmat Ghat: a stone promenade with steps to the Ganga, red octagonal kiosks at the water, a shrine and lamps. z = 0 is the waterline. */
export function parmatGhat(k: Mesher, W: number) {
  const top = 1.6, red = 0xa04a34, cream = 0xeadfc6; k.paint(STONE, 0.9); k.box(0, top / 2 - 0.4, -11, W, top + 0.8, 10); for (let i = 0; i < W / 2.5; i++) for (let j = 0; j < 4; j++) { k.paint((i + j) % 2 ? 0xb99a78 : 0xc9b08c, 0.82); k.box(-W / 2 + 1.25 + i * 2.5, top + 0.004, -14.75 + j * 2.5, 2.46, 0.02, 2.46); }
  for (let i = 0; i < 14; i++) { const y = top - ((i + 1) * (top - 0.22)) / 8, z = -6 + i * 0.75 + 0.375; k.paint(i % 2 ? 0xb79a78 : 0xc2a785, 0.88); k.box(0, y - 0.9, z, W, 1.8, 0.75); k.paint(i % 2 ? cream : red, 0.85); k.box(0, y - 0.035, z + 0.36, W, 0.075, 0.07); }
  for (let i = 0; i < 6; i++) { k.paint(i % 2 ? 0xb79a78 : 0xc2a785, 0.88); k.box(0, ((i + 1) * top) / 14, -19 + i * 0.5, W, ((i + 1) * top) / 7, 0.5); }
  for (const x of [-46, -16, 16, 40]) { k.paint(red, 0.8); k.cyl(x, -1.4, -0.8, 3, top + 1.4, 8); k.paint(cream, 0.75); k.cyl(x, top - 0.22, -0.8, 3.12, 0.26, 8); chhatri(k, x, top + 0.04, -0.8, 4.4, 2.7, red, red, 8); for (let i = 0; i < 8; i++) k.at([x, 0, -0.8], () => { if (i !== 4) balustrade(k, -0.85, 0.85, top, 2.4, 0.7, cream); }, [0, (i * Math.PI) / 4, 0]); }
  k.at([49, top, -11], () => { k.paint(0xe9e0cc, 0.6); k.box(0, 0.2, 0, 6, 0.4, 6); k.box(0, 1.9, 0, 3.8, 3, 3.8); k.paint(0x2a1c12, 0.8); k.slab(archOutline(0, 0.4, 1.3, 2.2, 0.3), 0.05, [], 1.91); k.paint(red, 0.7); k.box(0, 3.5, 0, 4.4, 0.3, 4.4, 0.04); shikhara(k, 0, 3.6, 0, 3.4, 6.4, 0xf0e8d6, 0xe8571e, 14); });
  for (let i = 0; i < 12; i++) { const x = -W / 2 + 4 + (i * (W - 8)) / 11; k.paint(IRON, 0.5, 0.5); k.lathe(x, top, -15.6, [[0.16, 0], [0.1, 0.3], [0.05, 0.6], [0.045, 3.3]], 10); k.box(x, top + 3.3, -15.6, 0.9, 0.05, 0.05); k.paint(0xffe2b0, 0.4, 0, 3.4); for (const s of [-0.42, 0.42]) k.ball(x + s, top + 3.18, -15.6, 0.15, 0.18, 0.15, 12); }
  for (const x of [-34, -21, -7, 7, 21, 34]) k.at([x, top, -7.2], () => { k.paint(0x7b2d22, 0.7); k.box(0, 0.22, 0, 1.8, 0.44, 1.4, 0.03); k.paint(GOLD, 0.3, 0.85); k.lathe(0.5, 0.44, 0, [[0.17, 0], [0.05, 0.08], [0.04, 0.5], [0.28, 0.54], [0.04, 0.58], [0.035, 0.8], [0.2, 0.84], [0.03, 0.88], [0.03, 1.02], [0.12, 1.06]], 16); k.paint(0xffb24a, 0.5, 0, -2.4); for (let j = 0; j < 7; j++) { const a = (j / 7) * 6.283; k.ball(0.5 + Math.cos(a) * 0.22, 1.05, Math.sin(a) * 0.22, 0.025, 0.05, 0.025, 6); } k.ball(0.5, 1.54, 0, 0.04, 0.09, 0.04, 8); });
  for (const [x, z, c] of [[-38, -9.5, 0xd8762a], [-27, -9, 0xb23a2e], [-11, -9.6, 0xd8b32a], [27, -9.2, 0xd8762a], [36, -9.8, 0x2f8a57]] as V3[]) k.at([x, top, z], () => { k.paint(0x8a6440, 0.8); k.box(0, 0.36, 0, 2, 0.07, 1.7); for (const a of [-0.9, 0.9]) for (const b of [-0.75, 0.75]) k.box(a, 0.17, b, 0.08, 0.34, 0.08); k.paint(0xc7a261, 0.7); k.at([0.3, 0.36, 0], () => { k.cyl(0, 0, 0, 0.03, 2.3, 6); k.paint(c, 0.85); k.lathe(0, 1.85, 0, [[1.75, 0], [1.3, 0.24], [0.7, 0.42], [0, 0.52]], 14); k.lathe(0, 1.84, 0, [[0, 0.5], [0.7, 0.4], [1.3, 0.22], [1.74, 0]], 14); }, [0.1, 0, 0.12]); }); // priests' platforms under palm umbrellas
  k.at([8, top, -8.2], () => { k.paint(0x6d4b30, 0.8); k.box(0, 0.45, 0, 2.5, 0.9, 1, 0.02); k.paint(0xe07b1a, 0.85); for (let i = 0; i < 26; i++) k.ball(-1.05 + (i % 13) * 0.175, 0.95, -0.25 + Math.floor(i / 13) * 0.24, 0.075, 0.06, 0.075, 8); k.paint(0x9a5a34, 0.9); for (let i = 0; i < 9; i++) k.cyl(-1 + i * 0.25, 0.9, 0.34, 0.07, 0.06, 8); k.paint(0xffb24a, 0.5, 0, -1.6); for (let i = 0; i < 9; i++) k.ball(-1 + i * 0.25, 0.98, 0.34, 0.022, 0.04, 0.022, 6); k.paint(IRON, 0.6, 0.4); for (const x of [-1.25, 1.25]) for (const z of [-0.5, 0.5]) k.cyl(x, 0, z, 0.025, 2.1, 6); k.paint(0xc2572b, 0.85); k.at([0, 2.12, 0.1], () => k.box(0, 0, 0, 3, 0.05, 1.9), [0.14, 0, 0]); for (let i = 0; i < 16; i++) { k.paint(i % 2 ? 0xe8941a : 0xd9661a, 0.85); k.ball(-1.2 + i * 0.16, 1.92 - 0.08 * Math.sin((i / 15) * 9.4) ** 2, 0.98, 0.06, 0.06, 0.06, 6); } });
  k.at([0, 0, -17.6], () => { k.paint(red, 0.8); for (const s of [-1, 1]) { k.box(s * 4.6, 3, 0, 1.3, 6, 1.3); k.paint(cream, 0.75); k.box(s * 4.6, 6.1, 0, 1.7, 0.3, 1.7, 0.04); chhatri(k, s * 4.6, 6.25, 0, 1.5, 1.3, cream, red); k.paint(red, 0.8); } k.box(0, 5.4, 0, 8, 1.3, 0.8); k.paint(cream, 0.75); k.box(0, 6.1, 0, 8.2, 0.14, 1); k.box(0, 4.7, 0, 8.2, 0.12, 1); });
}
