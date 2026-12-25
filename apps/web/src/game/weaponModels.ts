/**
 * Things to fight with, built in code. A model is made in the frame of the hand that holds it: +Z leaves the fist on the thumb side, +Y is
 * where the fingers point. Sticks run along +Z from the butt; the pistol's barrel and the spray's nozzle point along +Y.
 */
import * as THREE from "three";
import { Mesher, modelMaterial } from "./mesher";
import { PALM } from "./motionClips";

interface Make { build: (k: Mesher) => void; /** Metres from the butt to where the hand usually is, and when it is only carried. */ grip: number; carry: number; hand: "r" | "l"; /** Length beyond the butt. */ long: number }
const wrap = (k: Mesher, z0: number, z1: number, r: number, turns: number) => { const pts: [number, number, number][] = []; for (let i = 0; i <= turns * 10; i++) { const a = (i / 10) * Math.PI * 2; pts.push([Math.cos(a) * r, Math.sin(a) * r, z0 + ((z1 - z0) * i) / (turns * 10)]); } k.tube(pts, 0.0028, 5); };
const MAKES: Record<string, Make> = {
  // seasoned bamboo: swollen joints, a slight bow, iron at both ends and a cloth grip
  w_lathi: { grip: 0.42, carry: 0.98, hand: "r", long: 1.62, build: k => {
    const L = 1.62, n = 9, rad = (z: number) => 0.0155 + 0.0035 * (1 - z / L), bow = (z: number) => 0.012 * Math.sin((z / L) * Math.PI); for (let i = 0; i < n; i++) { const a = (i / n) * L, b = ((i + 1) / n) * L; k.paint([0xc69a52, 0xb98a45, 0xcaa35f][i % 3], 0.42); k.at([bow((a + b) / 2), 0, 0], () => k.cyl(0, 0, (a + b) / 2, rad(a), b - a, 14, rad(b), "z")); if (i) { k.paint(0x8a6632, 0.55); k.at([bow(a), 0, 0], () => k.ring(0, 0, a, rad(a) + 0.0008, 0.0026, "z", 16)); } }
    k.paint(0x4b4d50, 0.35, 0.85); k.cyl(0, 0, 0.03, 0.021, 0.062, 14, 0.021, "z"); k.cyl(0, 0, L - 0.035, 0.0185, 0.072, 14, 0.0185, "z"); k.paint(0x7a2420, 0.9); k.at([bow(0.42), 0, 0], () => { k.cyl(0, 0, 0.42, 0.0205, 0.24, 14, 0.0205, "z"); wrap(k, 0.3, 0.54, 0.021, 9); }); } },
  // English willow: rounded shoulders, a spine down the back, a taped toe and a rubber grip
  w_bat: { grip: 0.13, carry: 0.13, hand: "r", long: 0.86, build: k => {
    k.paint(0x1d4f9a, 0.85); k.cyl(0, 0, 0.15, 0.0165, 0.3, 14, 0.0165, "z"); k.paint(0x173f7c, 0.85); wrap(k, 0.01, 0.295, 0.0172, 15); k.paint(0x15161a, 0.7); k.ball(0, 0, 0.004, 0.0195, 0.0195, 0.008, 14);
    k.paint(0xd9bd88, 0.38); const rows: [number, number, number][][] = [], S = [[0.29, 0.018, 0.017, 0], [0.315, 0.03, 0.016, 0.3], [0.345, 0.05, 0.015, 0.7], [0.4, 0.054, 0.0145, 1], [0.6, 0.054, 0.016, 1.55], [0.74, 0.054, 0.0155, 1.35], [0.83, 0.053, 0.013, 0.6], [0.855, 0.047, 0.01, 0.25], [0.862, 0.03, 0.004, 0]];
    for (const [z, w, t, spine] of S) rows.push([[-w, t, z], [-w * 0.55, t * 1.12, z], [0, t * 1.16, z], [w * 0.55, t * 1.12, z], [w, t, z], [w, -t * 0.55, z], [w * 0.5, -t * (0.75 + spine * 0.35), z], [0, -t * (0.9 + spine * 0.85), z], [-w * 0.5, -t * (0.75 + spine * 0.35), z], [-w, -t * 0.55, z]]); k.skin(rows, true, true);
    k.paint(0xb3261f, 0.5); k.box(0, 0.0186, 0.47, 0.062, 0.0012, 0.1); k.paint(0xf0e9d6, 0.5); k.box(0, 0.0192, 0.47, 0.05, 0.0012, 0.03); k.paint(0x1f7a4a, 0.5); k.box(0, 0.0194, 0.6, 0.03, 0.0012, 0.05); } },
  // stun baton: ribbed grip, guard ring, two brass prongs with a blue spark between them
  w_baton: { grip: 0.08, carry: 0.08, hand: "r", long: 0.52, build: k => {
    k.paint(0x16171a, 0.75); k.cyl(0, 0, 0.09, 0.0175, 0.18, 16, 0.0175, "z"); for (let i = 0; i < 9; i++) k.ring(0, 0, 0.02 + i * 0.018, 0.0178, 0.0022, "z", 18); k.paint(0x2c2e33, 0.45, 0.4); k.cyl(0, 0, 0.19, 0.029, 0.014, 20, 0.029, "z"); k.paint(0x0f1013, 0.35, 0.2); k.cyl(0, 0, 0.33, 0.0155, 0.27, 16, 0.0145, "z"); k.paint(0xf2c400, 0.5); for (const z of [0.24, 0.42]) k.cyl(0, 0, z, 0.0163, 0.014, 16, 0.0163, "z"); k.paint(0x2b2d31, 0.4, 0.5); k.cyl(0, 0, 0.475, 0.0175, 0.024, 16, 0.0175, "z"); k.paint(0xc79a3a, 0.25, 0.9); for (const s of [-1, 1]) k.cyl(s * 0.0085, 0, 0.5, 0.0024, 0.034, 8, 0.0016, "z"); k.paint(0x7fc8ff, 0.3, 0, -3.2); k.box(0, 0, 0.505, 0.011, 0.0022, 0.0022); } },
  // pepper spray: a small red can with a flip guard
  w_spray: { grip: 0, carry: 0, hand: "r", long: 0.1, build: k => {
    k.paint(0xb3122e, 0.32, 0.25); k.lathe2(0, 0, -0.062, [[0.0001, 0], [0.0185, 0.001], [0.0195, 0.006], [0.0195, 0.098], [0.0165, 0.108], [0.011, 0.113]], 22); k.paint(0xf4efe2, 0.4); k.cyl(0, 0, -0.018, 0.0198, 0.034, 22, 0.0198, "z"); k.paint(0x1d1d1f, 0.5); k.cyl(0, 0, 0.022, 0.0199, 0.01, 22, 0.0199, "z"); k.paint(0x121315, 0.55); k.box(0, 0, 0.062, 0.022, 0.028, 0.026, 0.006); k.box(0, -0.004, 0.08, 0.018, 0.03, 0.008, 0.003); k.paint(0xd8d8d6, 0.3, 0.6); k.cyl(0, 0.017, 0.064, 0.0028, 0.008, 10, 0.0028, "y"); } },
  // an invented pellet sidearm with an orange safety tip
  w_pellet: { grip: 0, carry: 0, hand: "r", long: 0.16, build: k => {
    k.paint(0x1c1d20, 0.6); k.at([0, -0.012, -0.018], () => { k.box(0, 0, 0, 0.027, 0.046, 0.098, 0.009); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) k.box(s * 0.0138, 0, -0.036 + i * 0.013, 0.0022, 0.03, 0.005); }, [0.16, 0, 0]); k.paint(0x2a2c31, 0.42, 0.35); k.box(0, 0.05, 0.043, 0.0255, 0.17, 0.024, 0.005); k.paint(0x3c4047, 0.3, 0.75); k.box(0, 0.05, 0.066, 0.0245, 0.176, 0.026, 0.006); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) k.box(s * 0.0125, -0.028 + i * 0.006, 0.067, 0.0016, 0.0026, 0.018);
    k.paint(0x0d0e10, 0.5, 0.3); k.box(0, -0.03, 0.082, 0.005, 0.007, 0.007); k.box(0, 0.128, 0.081, 0.003, 0.006, 0.006); k.cyl(0, 0.05, 0.066, 0.0062, 0.182, 12, 0.0062, "y"); k.paint(0xe8641c, 0.45); k.cyl(0, 0.137, 0.066, 0.0098, 0.014, 14, 0.0098, "y"); k.paint(0x1c1d20, 0.5, 0.3); k.ring(0, 0.032, 0.02, 0.0165, 0.0028, "x", 22); k.box(0, 0.026, 0.022, 0.004, 0.005, 0.02, 0.002); k.paint(0xb9bdc4, 0.3, 0.8); k.box(0.0128, 0.03, 0.05, 0.001, 0.012, 0.005); } },
  // slingshot: a forked guava branch bound with twine
  w_gulel: { grip: 0.06, carry: 0.06, hand: "l", long: 0.2, build: k => {
    k.paint(0x7a5533, 0.72); k.tube([[0, 0, 0], [0.002, 0, 0.05], [0, 0, 0.115]], 0.0125, 10); for (const s of [-1, 1]) k.tube([[0, 0, 0.108], [s * 0.022, 0, 0.13], [s * 0.043, 0, 0.165], [s * 0.046, 0, 0.2]], 0.0088, 9); k.paint(0x9a7a52, 0.8); k.ball(0, 0, 0.0, 0.0125, 0.0125, 0.007, 12); k.paint(0xc9b27c, 0.95); wrap(k, 0.03, 0.092, 0.0135, 9); for (const s of [-1, 1]) { k.paint(0x2a1a12, 0.85); k.cyl(s * 0.0455, 0, 0.19, 0.0112, 0.013, 12, 0.0112, "z"); } } },
  // sutli bomb: a firecracker wound in green twine
  w_sutli: { grip: 0, carry: 0, hand: "r", long: 0.05, build: k => { k.paint(0x4f6b33, 0.95); k.ball(0, 0, 0, 0.026, 0.026, 0.026, 16); k.paint(0x7f9a4a, 0.95); for (let i = 0; i < 7; i++) k.at([0, 0, 0], () => k.ring(0, 0, 0, 0.0258, 0.0034, "y", 24), [i * 0.9, i * 0.6, i * 1.3]); k.paint(0x8d8778, 0.9); k.tube([[0, 0, 0.024], [0.004, 0.002, 0.04], [0.01, 0.004, 0.052]], 0.0018, 5); } },
};
/** Held now and then, but nothing to fight with. */
const PROPS: Record<string, Make> = {
  kulhad: { grip: 0, carry: 0, hand: "r", long: 0.08, build: k => k.at([0, 0.004, -0.035], () => { k.paint(0x9a5a34, 0.9); k.lathe(0, 0, 0, [[0.024, 0], [0.026, 0.004], [0.036, 0.074], [0.039, 0.08], [0.035, 0.08], [0.031, 0.062], [0, 0.062]], 18); k.paint(0x8a5a30, 0.25); k.cyl(0, 0.06, 0, 0.031, 0.004, 18); }, [Math.PI / 2, 0, 0]) },
};
const makeOf = (id: string) => MAKES[id] ?? PROPS[id];
export const WEAPON_IDS = Object.keys(MAKES);
export const handOf = (id: string): "r" | "l" => makeOf(id)?.hand ?? "r";
/** Distance from the butt to the hand, for blows or as told. */
export const gripOf = (id: string, asked?: number) => asked ?? makeOf(id)?.grip ?? 0;
export const carryGrip = (id: string) => makeOf(id)?.carry ?? 0;
export const lengthOf = (id: string) => makeOf(id)?.long ?? 0.2;
const built = new Map<string, THREE.BufferGeometry>();
export function weaponGeometry(id: string) { let g = built.get(id); if (!g) { const k = new Mesher(); (makeOf(id) ?? MAKES.w_lathi).build(k); g = k.geometry(); built.set(id, g); } return g; }
/** A held item: put it on the hand bone. */
export function weaponMesh(id: string): THREE.Object3D { const g = new THREE.Group(); g.name = "held"; const m = new THREE.Mesh(weaponGeometry(id), modelMaterial(true)); m.castShadow = true; m.receiveShadow = true; g.add(m); g.position.set((handOf(id) === "r" ? -1 : 1) * PALM[0], PALM[1], PALM[2]); placeHeld(g, gripOf(id)); return g; }
/** Slides the item through the fist so the hand sits `grip` metres from its butt. */
export function placeHeld(o: THREE.Object3D, grip: number) { o.children[0].position.z = -grip; }
