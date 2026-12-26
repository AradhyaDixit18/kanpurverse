/**
 * What stands in the gardens of gardens.ts: the marble fountain, lamps, benches, flower beds, gate and railings of the JK Temple, and the
 * memorial in Nana Rao Park, where the ring of the old well is still to be seen, with Tatya Tope in bronze above it.
 */
import { Mesher } from "./mesher";
import { chhatri, column, cornice, GOLD, STONE } from "./shapes";
import { BANYAN, COMPOUND, COURT, GATES, WELL } from "./gardens";

type P2 = [number, number];
const MARBLE = 0xf1ece0, BRONZE = 0x5d4a2c, SAND = 0xb4694a;
const lamp = (k: Mesher, x: number, z: number, h = 3.3) => { k.paint(0x23302b, 0.45, 0.5); k.lathe(x, 0, z, [[0.2, 0], [0.2, 0.1], [0.11, 0.18], [0.07, 0.6], [0.055, h - 0.3], [0.1, h - 0.22], [0.1, h - 0.16], [0, h - 0.16]], 12); k.paint(0xfff0cf, 0.35, 0, 3); k.ball(x, h + 0.04, z, 0.19, 0.2, 0.19, 14); };
const bench = (k: Mesher, x: number, z: number, turn: number) => k.at([x, 0, z], () => { k.paint(MARBLE, 0.6); k.box(0, 0.44, 0, 1.9, 0.08, 0.46, 0.02); for (const q of [-0.72, 0.72]) k.box(q, 0.2, 0, 0.16, 0.4, 0.4, 0.02); k.box(0, 0.74, -0.21, 1.9, 0.42, 0.06, 0.02); }, [0, turn, 0]);
/** A curved bed: dark earth edged in brick, and marigolds, roses and petunias in bands. */
function bed(k: Mesher, x: number, z: number, r0: number, r1: number, a0: number, a1: number) {
  const n = Math.max(4, Math.round(((a1 - a0) * r1) / 1.1)), at = (r: number, a: number): P2 => [Math.cos(a) * r, -Math.sin(a) * r], rim: P2[] = [...Array.from({ length: n + 1 }, (_, i) => at(r1, a0 + ((a1 - a0) * i) / n)), ...Array.from({ length: n + 1 }, (_, i) => at(r0, a1 - ((a1 - a0) * i) / n))];
  k.paint(0x4a3524, 0.98); k.at([x, 0.005, z], () => k.slab(rim, 0.1), [-Math.PI / 2, 0, 0]); k.paint(0xa8583a, 0.9); for (const r of [r0, r1]) for (let i = 0; i < n; i++) { const a = a0 + ((a1 - a0) * (i + 0.5)) / n; k.at([x + Math.cos(a) * r, 0.09, z + Math.sin(a) * r], () => k.box(0, 0, 0, ((a1 - a0) * r) / n - 0.04, 0.18, 0.11), [0, Math.PI / 2 - a, 0]); }
  const rows = Math.max(1, Math.floor((r1 - r0 - 0.3) / 0.42)); for (let q = 0; q < rows; q++) { const r = r0 + 0.32 + q * 0.42, m = Math.floor(((a1 - a0) * r) / 0.56); for (let i = 0; i < m; i++) { const a = a0 + ((a1 - a0) * (i + 0.5)) / m, u = Math.sin(i * 12.9 + q * 7.7) * 0.5 + 0.5, w = Math.sin(i * 5.3 + q * 3.1) * 0.5 + 0.5, px = x + Math.cos(a) * r + (u - 0.5) * 0.14, pz = z + Math.sin(a) * r + (w - 0.5) * 0.14, g = 0.8 + 0.45 * w; k.paint([0x3f6d2c, 0x4c7a30, 0x345f28][(i + q) % 3], 0.95); k.lathe(px, 0.06, pz, [[0.22 * g, 0], [0.18 * g, 0.12 * g], [0, 0.2 * g]], 6); k.paint([0xf2a51a, 0xd9283a, 0xf6e7ef, 0xf0c81e, 0xc23a8a][(q * 2 + Math.floor(i / 9)) % 5], 0.8); for (const [ox, oz, s] of [[0.05, 0.04, 1], [-0.07, -0.03, 0.82]]) k.lathe(px + ox * g, 0.16 + 0.08 * g + u * 0.03, pz + oz * g, [[0.09 * s, 0], [0.075 * s, 0.05], [0, 0.085]], 6); } }
}
/** Low wall with iron palings between stone posts, along x. */
function fence(k: Mesher, x0: number, x1: number, z = 0) { const l = x1 - x0, n = Math.max(1, Math.round(l / 5)); k.paint(0xd9cfb8, 0.88); k.box((x0 + x1) / 2, 0.3, z, l, 0.6, 0.26); for (let i = 0; i <= n; i++) { const x = x0 + (l * i) / n; k.paint(0xe4dbc6, 0.85); k.box(x, 0.95, z, 0.42, 1.9, 0.42, 0.03); k.ball(x, 2, z, 0.16, 0.16, 0.16, 8); } k.paint(0x1e2a26, 0.5, 0.5); for (const y of [0.78, 1.62]) k.box((x0 + x1) / 2, y, z, l, 0.05, 0.05); const b = Math.round(l / 0.34); for (let i = 1; i < b; i++) k.box(x0 + (l * i) / b, 1.2, z, 0.028, 1.16, 0.028); }

/** The temple's garden in its own frame: the middle of the court is the origin, x runs east and z south. */
export function jkGarden(k: Mesher) {
  // the fountain: a lotus-edged basin and two bowls
  k.paint(MARBLE, 0.4); k.lathe(0, 0, 0, [[5.4, 0], [5.4, 0.14], [5.1, 0.18], [5.05, 0.5], [5.25, 0.62], [5.0, 0.68], [4.7, 0.62], [4.62, 0.3], [4.62, 0.1], [0, 0.1]], 48); for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; k.at([Math.cos(a) * 5.16, 0.34, Math.sin(a) * 5.16], () => k.ball(0, 0, 0, 0.36, 0.2, 0.09, 8), [0, Math.PI / 2 - a, 0]); }
  k.paint(0x1f4a52, 0.06, 0.15); k.cyl(0, 0.44, 0, 4.64, 0.02, 48); k.paint(MARBLE, 0.4); k.lathe(0, 0.1, 0, [[0.9, 0], [0.9, 0.3], [0.45, 0.42], [0.3, 0.8], [0.42, 1.1], [1.5, 1.42], [1.62, 1.5], [1.5, 1.52], [0.4, 1.3], [0.24, 1.7], [0.3, 1.95], [0.78, 2.16], [0.84, 2.22], [0.7, 2.22], [0.14, 2.1], [0.1, 2.5], [0.02, 2.62]], 28);
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2; lamp(k, Math.cos(a) * 14.7, Math.sin(a) * 14.7); } for (const a of [0.78, 2.36, 3.93, 5.5]) { bench(k, Math.cos(a) * 12.4, Math.sin(a) * 12.4, -a - Math.PI / 2); for (const d of [-0.34, 0.34]) bed(k, 0, 0, 12.3, 13.9, a + d - 0.17, a + d + 0.17); }
  // along the pond, and up the approach to the steps
  for (const x of [-72, -58, -44, -30, -18]) for (const z of [-24, 28]) lamp(k, x, z + 1.4 * Math.sign(z)); for (const x of [-65, -51, -37, -24]) { bench(k, x, -24.4, 0); bench(k, x, 27.6, Math.PI); }
  // walls, and the gate they lead up to
  const W = COMPOUND.w - COURT.x, E = COMPOUND.e - COURT.x, N = COMPOUND.n - COURT.z, S = COMPOUND.s - COURT.z, gz = GATES.west.z - COURT.z, gx = GATES.south.x - COURT.x, h = GATES.west.w / 2 + 0.9, v = GATES.south.w / 2; fence(k, W, E, N); fence(k, W, gx - v, S); fence(k, gx + v, E, S); k.at([W, 0, 0], () => { fence(k, -gz + h, -N); fence(k, -S, -gz - h); }, [0, Math.PI / 2, 0]); k.at([E, 0, 0], () => fence(k, -S, -N), [0, Math.PI / 2, 0]);
  k.at([W, 0, gz], () => { for (const q of [-1, 1]) { k.paint(MARBLE, 0.6); k.box(q * (h - 0.55), 2.9, 0, 1.5, 5.8, 1.7, 0.04); cornice(k, q * (h - 0.55), 5.7, 0, 1.5, 1.7, MARBLE, 0.8); chhatri(k, q * (h - 0.55), 6.2, 0, 1.7, 1.7, MARBLE); column(k, q * (h - 1.75), 0, 0.75, 4.6, 0.17, MARBLE); } const a = h - 1.9, H = h - 1.2, top: P2[] = [[-H, 6.9], [-H, 3.4], ...Array.from({ length: 17 }, (_, i): P2 => { const u = -1 + i / 8; return [u * a, 3.4 + 2.5 * Math.sqrt(Math.max(0, 1 - u * u))]; }), [H, 3.4], [H, 6.9]]; k.paint(MARBLE, 0.6); k.slab(top, 0.9, [], -0.45); cornice(k, 0, 6.8, 0, h * 2 - 2.4, 0.9, MARBLE, 0.9); k.paint(GOLD, 0.3, 0.85); k.lathe(0, 7.3, 0, [[0.3, 0], [0.42, 0.2], [0.34, 0.42], [0.12, 0.52], [0.18, 0.7], [0.02, 1.1]], 14); }, [0, -Math.PI / 2, 0]);
}

/** A man of 1857 in bronze: turban, long coat and sash, a sword held up and a shield on the arm. About 1.8 m tall before scaling; faces +z. */
function hero(k: Mesher) {
  k.paint(BRONZE, 0.42, 0.75); for (const q of [-1, 1]) { k.lathe(q * 0.12, 0, q * 0.05, [[0.075, 0], [0.09, 0.04], [0.07, 0.12], [0.085, 0.34], [0.075, 0.46], [0.1, 0.72], [0.1, 0.82]], 12); k.box(q * 0.12, 0.04, q * 0.05 + 0.07, 0.11, 0.08, 0.28, 0.03); }
  k.lathe(0, 0.5, 0, [[0.31, 0], [0.3, 0.03], [0.25, 0.2], [0.185, 0.46], [0.18, 0.5]], 20); k.lathe(0, 0.94, 0, [[0.185, 0], [0.2, 0.06], [0.19, 0.12]], 18); k.at([0, 0, 0], () => { k.ball(0, 1.24, 0, 0.225, 0.27, 0.15, 18); k.ball(0, 1.41, 0, 0.24, 0.1, 0.12, 16); }, [0, 0, 0]); k.tube([[-0.2, 1.42, 0.02], [0, 1.2, 0.17], [0.17, 1.0, 0.12]], 0.025, 6);
  k.cyl(0, 1.46, 0, 0.055, 0.1, 10); k.ball(0, 1.62, 0.01, 0.088, 0.115, 0.1, 16); k.box(0, 1.585, 0.105, 0.11, 0.018, 0.03, 0.008); k.ball(0, 1.62, 0.112, 0.014, 0.026, 0.02, 6); for (let i = 0; i < 4; i++) k.at([0, 1.685 + i * 0.028, 0], () => k.lathe(0, 0, 0, [[0.07, -0.02], [0.118 - i * 0.008, -0.012], [0.128 - i * 0.01, 0.006], [0.11 - i * 0.01, 0.024], [0.05, 0.03]], 16), [0.08 * (i % 2 ? 1 : -1), 0, 0.12 * (i % 2 ? -1 : 1)]); k.ball(0, 1.79, 0, 0.07, 0.05, 0.07, 10); k.tube([[0.03, 1.78, 0.09], [0.05, 1.9, 0.1], [0.02, 1.97, 0.05]], 0.012, 5);
  k.tube([[-0.23, 1.42, 0], [-0.4, 1.56, 0.06], [-0.44, 1.84, 0.1]], 0.05, 8); k.ball(-0.44, 1.87, 0.1, 0.05, 0.055, 0.05, 8); k.box(-0.44, 1.92, 0.1, 0.05, 0.02, 0.17, 0.008); k.tube([[-0.44, 1.92, 0.1], [-0.42, 2.2, 0.14], [-0.33, 2.52, 0.22], [-0.24, 2.68, 0.28]], 0.016, 5); k.tube([[0.23, 1.42, 0], [0.38, 1.2, 0.03], [0.3, 1.04, 0.18]], 0.05, 8); k.at([0.34, 1.1, 0.24], () => { k.lathe(0, 0, 0, [[0, 0.06], [0.1, 0.05], [0.19, 0.02], [0.21, 0]], 18); k.ball(0, 0.06, 0, 0.03, 0.02, 0.03, 8); }, [Math.PI / 2 - 0.1, 0.35, 0]);
  k.tube([[0.12, 1.0, -0.12], [0.24, 0.72, -0.24], [0.3, 0.45, -0.34]], 0.022, 6);
}
const bust = (k: Mesher, a: number, r: number) => k.at([Math.cos(a) * r, 0.48, Math.sin(a) * r], () => { k.paint(0x6b2f28, 0.35); k.box(0, 0.12, 0, 1, 0.24, 1, 0.03); k.box(0, 0.86, 0, 0.72, 1.3, 0.72, 0.03); k.box(0, 1.54, 0, 0.86, 0.1, 0.86, 0.02); k.paint(MARBLE, 0.5); k.box(0, 0.92, 0.37, 0.56, 0.5, 0.02); k.paint(BRONZE, 0.42, 0.75); k.ball(0, 1.74, 0, 0.27, 0.19, 0.17, 16); k.cyl(0, 1.84, 0, 0.065, 0.12, 10); k.ball(0, 2.06, 0.01, 0.105, 0.14, 0.12, 16); k.ball(0, 2.12, -0.03, 0.125, 0.12, 0.13, 14); }, [0, Math.PI / 2 - a, 0]);
/** Which way the memorial faces: to the gate on the park road. */
export const MEMORIAL_YAW = 0.58;
/** Where the busts stand round it, as angles. */
export const BUSTS = [2.35, 3.95, 5.55];
/** The circle in Nana Rao Park, its middle the origin: three steps, the ring of the well, flowers inside it, and the bronze on its pedestal. */
export function wellCircle(k: Mesher) {
  for (let i = 0; i < 3; i++) { k.paint(i % 2 ? 0xa65c40 : SAND, 0.85); k.cyl(0, i * 0.16, 0, 9.2 - i * 0.55, 0.16, 56); } k.paint(MARBLE, 0.5); k.lathe(0, 0.48, 0, [[5.7, 0], [5.7, 0.5], [5.85, 0.58], [5.85, 0.7], [5.05, 0.7], [5.05, 0.58], [5.2, 0.5], [5.2, 0]], 56); k.paint(0x3f7a30, 0.95); k.cyl(0, 0.48, 0, 5.2, 0.14, 48);
  bed(k, 0, 0, 3.6, 4.8, 0, Math.PI * 2 - 0.01); k.at([0, 0, 0], () => { k.paint(0x6b2f28, 0.35); k.box(0, 0.8, 0, 3.1, 0.7, 3.1, 0.05); k.box(0, 1.35, 0, 2.5, 0.5, 2.5, 0.05); k.box(0, 2.75, 0, 1.75, 2.5, 1.75, 0.04); k.box(0, 4.08, 0, 2.05, 0.2, 2.05, 0.04); k.paint(MARBLE, 0.45); k.box(0, 2.75, 0.885, 1.35, 1.5, 0.03); k.paint(GOLD, 0.35, 0.8); for (const y of [2.06, 3.44]) k.box(0, y, 0.9, 1.35, 0.03, 0.02); k.at([0, 4.18, 0], () => hero(k), [0, 0, 0], 1.62); }, [0, MEMORIAL_YAW, 0]);
  for (const a of BUSTS) bust(k, a, 7.3); for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2 + 0.4; lamp(k, Math.cos(a) * 29.5, Math.sin(a) * 29.5, 3.6); bench(k, Math.cos(a + 0.2) * 29.2, Math.sin(a + 0.2) * 29.2, -a - 0.2 - Math.PI / 2); } for (const c of [1.335, 2.905, 4.475, 6.045]) for (const [r0, r1] of [[13, 15.2], [21, 22.6]] as P2[]) bed(k, 0, 0, r0, r1, c - 0.5, c + 0.5);
  // the old banyan's platform and its stone
  const bx = BANYAN.x - WELL.x, bz = BANYAN.z - WELL.z; k.paint(STONE, 0.9); k.lathe(bx, 0, bz, [[3.7, 0], [3.7, 0.42], [3.85, 0.46], [3.85, 0.55], [0, 0.55]], 28); k.paint(MARBLE, 0.5); k.at([bx - 3.2, 0.55, bz + 2.6], () => { k.box(0, 0.5, 0, 1.3, 1, 0.12, 0.02); k.paint(0x2b2b2b, 0.7); for (let i = 0; i < 4; i++) k.box(0, 0.42 - i * 0.09, 0.065, 1.0 - (i % 2) * 0.2, 0.03, 0.01); }, [0, -0.89, 0]);
}
