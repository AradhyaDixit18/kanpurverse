/** What stands about in Kanpur's yards and lanes: parked two-wheelers, bricks and sand for the next floor, cots, washing, water drums. */
import * as THREE from "three";
import { VEHICLE_SPECS, type VehicleKind } from "@kanpurverse/shared";
import { Mesher } from "./mesher";
import { cart } from "./streetModels";
import { kitGeometry, wheelLayout, wheelMesh } from "./vehicleKit";

type V3 = [number, number, number];
const spark = (i: number, k = 0) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };

function bricks(k: Mesher) {
  const reds = [0x9c4a33, 0xa85540, 0x8d4230, 0xb0604a], brick = (x: number, y: number, z: number, turn = 0, n = 0) => { k.paint(reds[Math.floor(spark(n, 3) * 4)], 0.92); k.at([x, y, z], () => k.box(0, 0, 0, 0.225, 0.07, 0.108), [0, turn, 0]); };
  let n = 0; for (let l = 0; l < 7; l++) for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { if (l === 6 && (i > 2 || j > 2)) continue; if (l < 6 && i > 0 && i < 4 && j > 0 && j < 3) continue; brick(-0.47 + i * 0.236 + (l % 2) * 0.02, 0.036 + l * 0.073, -0.18 + j * 0.119, (spark(++n) - 0.5) * 0.09, n); }
  for (let i = 0; i < 7; i++) brick(0.72 + spark(i, 1) * 0.35, 0.036 + (i > 4 ? 0.07 : 0), -0.2 + spark(i, 2) * 0.55, spark(i, 4) * 3, i + 90);
}
/** Building sand with a pan and a spade left in it. */
function sand(k: Mesher) {
  const rows: V3[][] = [], R = 9, C = 20; for (let r = 0; r <= R; r++) { const t = r / R, row: V3[] = []; for (let c = 0; c < C; c++) { const a = (c / C) * Math.PI * 2, w = 1 + 0.16 * Math.sin(a * 2 + 1) + 0.09 * Math.sin(a * 5), slope = 0.5 + 0.5 * Math.cos(Math.PI * t), h = 0.74 * (0.55 * slope + 0.45 * (1 - t)) * (1 + 0.12 * Math.sin(a * 3 + t * 6) * t) + 0.02 * Math.sin(a * 7 + t * 11) * t * (1 - t) * 4; row.push([Math.cos(a) * 1.35 * t * w, Math.max(-0.02, h - 0.02), Math.sin(a) * 1.1 * t * w]); } rows.push(row); }
  k.paint(0xa3916f, 1); k.skin(rows, true); k.paint(0x3a3d40, 0.5, 0.6); k.at([0.95, 0.3, 0.55], () => k.lathe(0, 0, 0, [[0.02, 0], [0.16, 0.02], [0.23, 0.1], [0.24, 0.1]], 14), [0.4, 0, 0.5]); k.paint(0x7a5a38, 0.85); k.tube([[-0.35, 0.5, 0.2], [-0.95, 1.35, 0.55]], 0.017, 6); k.paint(0x4a4d50, 0.5, 0.6); k.at([-0.3, 0.44, 0.18], () => k.box(0, 0, 0, 0.2, 0.02, 0.26), [0.6, 0.6, 0.4]);
}
/** String cot. */
function charpai(k: Mesher, spread: number | null) {
  k.paint(0x6e4a2c, 0.75); for (const x of [-0.44, 0.44]) for (const z of [-0.92, 0.92]) k.lathe(x, 0, z, [[0.026, 0], [0.03, 0.14], [0.04, 0.2], [0.03, 0.27], [0.036, 0.46], [0.042, 0.52], [0, 0.53]], 8); for (const x of [-0.44, 0.44]) k.tube([[x, 0.42, -0.92], [x, 0.41, 0], [x, 0.42, 0.92]], 0.026, 7); for (const z of [-0.92, 0.92]) k.tube([[-0.44, 0.42, z], [0.44, 0.42, z]], 0.026, 7);
  k.paint(0xcdb98a, 0.95); const rows: V3[][] = []; for (let i = 0; i <= 8; i++) { const v = i / 8 - 0.5, row: V3[] = []; for (let j = 0; j <= 5; j++) { const u = j / 5 - 0.5; row.push([u * 0.88, 0.43 - 0.07 * (1 - 4 * u * u) * (1 - 4 * v * v), v * 1.82]); } rows.push(row); } k.skin(rows); k.skin(rows, false, true); k.paint(0x8c7a52, 0.95); for (let i = 0; i < 13; i++) k.tube([[-0.42, 0.436, -0.84 + i * 0.14], [0, 0.4, -0.84 + i * 0.14], [0.42, 0.436, -0.84 + i * 0.14]], 0.006, 3);
  if (spread !== null) { k.paint(spread, 0.95); k.skin(rows.slice(1, 7).map(r => r.map(([x, y, z]): V3 => [x * 1.05, y + 0.022, z])), false); k.paint(0xe6dcc6, 0.95); k.box(0, 0.49, -0.7, 0.56, 0.1, 0.3, 0.045); }
}
function drum(k: Mesher, x: number, z: number, colour: number, h = 0.9) { k.paint(colour, 0.42); k.lathe(x, 0, z, [[0.25, 0], [0.28, 0.03], [0.28, h * 0.32], [0.265, h * 0.34], [0.28, h * 0.36], [0.28, h * 0.66], [0.265, h * 0.68], [0.28, h * 0.7], [0.28, h * 0.94], [0.25, h], [0.23, h], [0.225, h - 0.02], [0, h - 0.02]], 18); }
function drums(k: Mesher) {
  drum(k, -0.32, 0, 0x2659a0); drum(k, 0.3, -0.04, 0x2f62a8, 0.86); k.paint(0xb23a2e, 0.45); k.lathe(0.82, 0, 0.18, [[0.11, 0], [0.15, 0.27], [0.155, 0.28], [0.14, 0.27], [0.1, 0.03], [0, 0.03]], 14); k.paint(0xd8d2c0, 0.5); k.box(0.02, 0.17, 0.42, 0.2, 0.34, 0.13, 0.03); k.cyl(0.05, 0.34, 0.42, 0.025, 0.04, 8);
  k.paint(0x9a9ea2, 0.35, 0.7); k.cyl(-0.86, 0, 0.12, 0.02, 0.95, 7); k.tube([[-0.86, 0.94, 0.12], [-0.84, 0.99, 0.18], [-0.84, 0.94, 0.25]], 0.017, 6);
}
function crate(k: Mesher, x: number, y: number, z: number, colour: number, turn = 0) { k.at([x, y, z], () => { k.paint(colour, 0.5); for (const s of [-1, 1]) { k.box(s * 0.25, 0.14, 0, 0.018, 0.26, 0.36); k.box(0, 0.14, s * 0.18, 0.5, 0.26, 0.018); for (const h of [0.03, 0.26]) { k.box(s * 0.262, h, 0, 0.016, 0.035, 0.38); k.box(0, h, s * 0.192, 0.53, 0.035, 0.016); } } k.box(0, 0.015, 0, 0.48, 0.02, 0.34); k.paint(0x121214, 0.9); k.box(0, 0.05, 0, 0.47, 0.03, 0.33); }, [0, turn, 0]); }
function crates(k: Mesher) { crate(k, -0.3, 0, 0, 0x2f62a8, 0.05); crate(k, -0.29, 0.28, 0.01, 0xb23a2e, -0.06); crate(k, -0.31, 0.56, 0, 0xd8a32a, 0.1); crate(k, 0.3, 0, 0.05, 0xb23a2e, 0.2); crate(k, 0.29, 0.28, 0.04, 0x2f7a4a, 0.12); }
/** Washing on a line between two bamboos. */
function washing(k: Mesher, set: number) {
  k.paint(0xa98a52, 0.8); for (const x of [-1.9, 1.9]) k.at([x, 0, 0], () => { k.cyl(0, 0, 0, 0.032, 2.15, 7, 0.026); k.at([0, 2.05, 0], () => k.cyl(0, 0, 0, 0.018, 0.3, 5), [0.5, 0, 0]); }, [0, 0, x < 0 ? 0.06 : -0.06]); const line = (x: number) => 2.02 - 0.16 * (1 - (x / 1.85) ** 2); k.paint(0xd9d2c0, 0.9); k.tube(Array.from({ length: 9 }, (_, i): V3 => { const x = -1.85 + (i / 8) * 3.7; return [x, line(x), 0]; }), 0.007, 4);
  const sets = [[[-1.35, 0.62, 1.15, 0xc2185b], [-0.6, 0.55, 0.72, 0xf0ece2], [0.05, 0.42, 0.62, 0x3f6fae], [0.62, 0.46, 0.9, 0xe8742c], [1.3, 0.62, 0.66, 0xd9d2c0]], [[-1.4, 0.5, 0.7, 0x2f6f73], [-0.72, 0.6, 1.2, 0xf2c230], [0.02, 0.5, 0.6, 0xf4f1ea], [0.66, 0.5, 0.92, 0x7a2f3a], [1.32, 0.46, 0.7, 0x8fb4d9]]][set] as [number, number, number, number][];
  sets.forEach(([cx, w, h, colour], n) => { k.paint(colour, 0.95); const sheet = (side: number): V3[][] => Array.from({ length: 6 }, (_, r) => Array.from({ length: 7 }, (_, c): V3 => { const u = c / 6 - 0.5, t = r / 5, x = cx + u * w * (1 - 0.05 * t); return [x, line(x) - t * h * (side > 0 ? 1 : 0.9), side * (0.014 + 0.02 * t) + 0.03 * t * Math.sin(u * 14 + n) + 0.05 * t * Math.sin(n * 2.1)]; })); const a = sheet(1), b = sheet(-1); k.skin(a); k.skin(a, false, true); k.skin(b); k.skin(b, false, true); });
}
/** A corner everyone throws things on: tied bags, flattened boxes, torn sheet, coconut shells. */
function rubbish(k: Mesher) {
  const bags = [0x1b1c1f, 0xcfcabd, 0x26282c, 0xb9b3a4, 0x3a3f46, 0xd8d3c6, 0x5d6b73]; k.paint(0x6f6248, 1); k.dome(0, -0.02, 0, 0.95, 0.13, 12);
  for (let i = 0; i < 15; i++) { const a = spark(i) * 6.28, r = Math.sqrt(spark(i, 1)) * 0.74, s = 0.12 + spark(i, 2) * 0.13; k.paint(bags[i % bags.length], 0.62); k.at([Math.cos(a) * r, 0.05 + s * 0.4 + (r < 0.36 ? 0.13 : 0), Math.sin(a) * r * 0.8], () => { k.ball(0, 0, 0, s * 1.2, s * 0.62, s * 0.85, 7); k.ball(s * 0.5, s * 0.16, s * 0.2, s * 0.6, s * 0.44, s * 0.55, 6); k.ball(-s * 0.4, s * 0.1, -s * 0.3, s * 0.55, s * 0.4, s * 0.6, 6); k.cyl(0, s * 0.5, 0, 0.018, 0.07, 5, 0.04); }, [(spark(i, 3) - 0.5) * 0.9, spark(i, 4) * 6, (spark(i, 5) - 0.5) * 0.9]); }
  for (let i = 0; i < 9; i++) { k.paint([0x9a7a55, 0xa98660, 0xd9d3c4, 0x7f8f99][i % 4], 0.95); k.at([(spark(i, 7) - 0.5) * 2.3, 0.05 + 0.05 * spark(i, 13), (spark(i, 8) - 0.5) * 1.7], () => k.box(0, 0, 0, 0.2 + 0.24 * spark(i, 14), 0.01, 0.16 + 0.16 * spark(i, 15)), [(spark(i, 16) - 0.5) * 0.5, spark(i, 9) * 3, (spark(i, 6) - 0.5) * 0.5]); } k.paint(0x7a6a3e, 0.95); for (let i = 0; i < 5; i++) k.ball((spark(i, 11) - 0.5) * 1.9, 0.06, (spark(i, 12) - 0.5) * 1.4, 0.09, 0.075, 0.085, 7);
}
/** Clay water pots and a tulsi in its painted stand. */
function pots(k: Mesher) {
  const pot = (x: number, z: number, s: number) => { k.paint([0xa3522f, 0x95492a, 0xb0603a][Math.floor(spark(x * 9 + z) * 3)], 0.9); k.lathe(x, 0, z, ([[0.08, 0], [0.19, 0.09], [0.22, 0.19], [0.17, 0.31], [0.09, 0.36], [0.12, 0.41], [0.1, 0.4], [0.07, 0.35], [0, 0.34]] as [number, number][]).map(([r, y]) => [r * s, y * s]), 16); };
  pot(-0.75, 0.05, 1); pot(-0.34, -0.05, 0.86); pot(-0.55, 0.36, 0.7); k.paint(0xe9dcc0, 0.85); k.box(0.45, 0.06, 0, 0.62, 0.12, 0.62, 0.015); k.box(0.45, 0.36, 0, 0.4, 0.5, 0.4, 0.015); k.box(0.45, 0.65, 0, 0.52, 0.09, 0.52, 0.015); k.paint(0xb23a2e, 0.8); for (const [x, z, w, d] of [[0.45, 0.204, 0.16, 0.012], [0.654, 0, 0.012, 0.16], [0.246, 0, 0.012, 0.16]]) k.box(x, 0.38, z, w, 0.22, d);
  k.paint(0x4a3a26, 0.95); k.cyl(0.45, 0.66, 0, 0.17, 0.05, 12); for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.03 + (i % 6) * 0.033, y = 0.82 + (i % 9) * 0.055; k.paint([0x3f6b33, 0x4d7d3b, 0x365c2e][i % 3], 0.85); k.ball(0.45 + Math.cos(a) * r, y, Math.sin(a) * r, 0.05, 0.034, 0.05, 6); }
}
function firewood(k: Mesher) { let n = 0; for (let l = 0; l < 5; l++) for (let i = 0; i < 7 - l; i++) { n++; k.paint([0x6b4a2d, 0x7d5836, 0x5b3e26][n % 3], 0.95); k.at([(spark(n) - 0.5) * 0.16, 0.075 + l * 0.125, -0.42 + l * 0.07 + i * 0.14], () => k.cyl(0, 0, 0, 0.055 + spark(n, 2) * 0.022, 1.05 + spark(n, 1) * 0.3, 7, 0.06, "x"), [0, (spark(n, 3) - 0.5) * 0.09, 0]); } }
/** Cement in sacks under a sheet. */
function sacks(k: Mesher) { let n = 0; for (let l = 0; l < 4; l++) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { n++; if (l === 3 && i + j > 1) continue; k.paint([0xb9b2a0, 0xc4bdab, 0xa9a292][n % 3], 0.95); k.box(-0.34 + i * 0.68 + (spark(n) - 0.5) * 0.05, 0.075 + l * 0.14, -0.22 + j * 0.45, 0.64, 0.145, 0.42, 0.06); } }

/** A two-wheeler on its stand, made from the same model that is ridden in the traffic. */
function parked(kind: VehicleKind, colour: number): THREE.BufferGeometry {
  const H = VEHICLE_SPECS[kind].size[1], R = VEHICLE_SPECS[kind].wheelR, k = new Mesher(), parts: [THREE.BufferGeometry, THREE.Matrix4][] = [[kitGeometry(kind), new THREE.Matrix4().makeTranslation(0, H / 2, 0)], ...wheelLayout(kind).map((w): [THREE.BufferGeometry, THREE.Matrix4] => [wheelMesh(R, w.width, w.style), new THREE.Matrix4().makeTranslation(w.x, R, w.z)])], c = new THREE.Color(colour), p = new THREE.Vector3(), n = new THREE.Vector3(), lean = new THREE.Matrix4().makeRotationZ(kind === "scooter" ? 0.06 : 0.17);
  for (const [g, m] of parts) { const at = lean.clone().multiply(m), P = g.getAttribute("position"), N = g.getAttribute("normal"), C = g.getAttribute("color"), B = g.getAttribute("aPbr"), I = g.getIndex()!, base = k.pos.length / 3; for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i).applyMatrix4(at); n.fromBufferAttribute(N, i).transformDirection(at); k.pos.push(p.x, p.y, p.z); k.nor.push(n.x, n.y, n.z); const code = B.getZ(i); let col: number[] = [C.getX(i), C.getY(i), C.getZ(i)], r = B.getX(i), s = B.getY(i); if (code > 9.5) { if (code < 10.5) { col = [c.r, c.g, c.b]; r = 0.34; s = 0.25; } else if (code < 11.5) { col = [0.7, 0.73, 0.76]; r = 0.12; } else if (code < 12.5) { col = [0.32, 0.012, 0.012]; r = 0.2; } else if (code < 14.5) { col = [0.62, 0.22, 0.02]; r = 0.2; } else { col = [0.014, 0.019, 0.023]; r = 0.08; } } k.col.push(...col); k.pbr.push(r, s, 0); } for (let i = 0; i < I.count; i++) k.idx.push(base + I.getX(i)); }
  return k.geometry();
}
const solid = (f: (k: Mesher) => void) => () => { const k = new Mesher(); f(k); return k.geometry(); };
/** Everything there is, with the half size of the box one bumps into: along x, up, along z. */
export const YARD: Record<string, { make: () => THREE.BufferGeometry; half: V3 }> = {
  bikeRed: { make: () => parked("bike", 0x9a1f1f), half: [0.36, 0.5, 0.95] }, bikeBlack: { make: () => parked("bike", 0x17181b), half: [0.36, 0.5, 0.95] }, bikeBlue: { make: () => parked("bike", 0x1f3f7a), half: [0.36, 0.5, 0.95] }, scooterGrey: { make: () => parked("scooter", 0x8a9096), half: [0.34, 0.5, 0.85] }, scooterMaroon: { make: () => parked("scooter", 0x6e1f2a), half: [0.34, 0.5, 0.85] }, cruiser: { make: () => parked("cruiser", 0x2a3a2a), half: [0.4, 0.52, 1.02] },
  bricks: { make: solid(bricks), half: [0.6, 0.26, 0.26] }, sand: { make: solid(sand), half: [0.9, 0.24, 0.75] }, cot: { make: solid(k => charpai(k, null)), half: [0.48, 0.24, 0.96] }, bed: { make: solid(k => charpai(k, 0x8a3f55)), half: [0.48, 0.24, 0.96] }, drums: { make: solid(drums), half: [0.6, 0.45, 0.3] }, crates: { make: solid(crates), half: [0.56, 0.42, 0.22] },
  washingA: { make: solid(k => washing(k, 0)), half: [0, 0, 0] }, washingB: { make: solid(k => washing(k, 1)), half: [0, 0, 0] }, rubbish: { make: solid(rubbish), half: [0.6, 0.12, 0.5] }, pots: { make: solid(pots), half: [0.62, 0.34, 0.24] }, wood: { make: solid(firewood), half: [0.62, 0.3, 0.42] }, sacks: { make: solid(sacks), half: [0.66, 0.26, 0.44] }, cart: { make: solid(k => cart(k, 0x35607f)), half: [1, 0.48, 0.56] },
};
