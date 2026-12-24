/**
 * People built from maths. A body is a smooth signed-distance field (torso, limbs, skull, face, ears, fingers) turned into
 * a mesh with surface nets, skinned to a named skeleton, and moved by clips computed here. No model files are loaded.
 * Units are metres, the figure faces +Z and its left side is +X. The bind pose holds the arms 45 degrees out.
 */
import * as THREE from "three";

export type V3 = [number, number, number];
export type Sdf = (x: number, y: number, z: number) => number;
export interface HumanAsset { scene: THREE.Group; scenes: THREE.Group[]; animations: THREE.AnimationClip[] }
export interface HumanAssets { female: HumanAsset; male: HumanAsset; hair: HumanAsset; anims: HumanAsset }

const C = Math.SQRT1_2, PI = Math.PI;
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const ease = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
const len3 = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);
export const ball = (x: number, y: number, z: number, cx: number, cy: number, cz: number, r: number) => len3(x - cx, y - cy, z - cz) - r;
export function egg(x: number, y: number, z: number, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number) {
  const dx = (x - cx) / rx, dy = (y - cy) / ry, dz = (z - cz) / rz, k0 = len3(dx, dy, dz), k1 = len3(dx / rx, dy / ry, dz / rz);
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
}
export function rod(x: number, y: number, z: number, a: V3, b: V3, ra: number, rb: number) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
  return len3(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t);
}
/** A limb or torso described by cross-sections: [height, centre x, centre z, half width, half depth], smoothly interpolated. */
export type Section = [number, number, number, number, number];
export function loft(rows: Section[], x: number, y: number, z: number) {
  const n = rows.length, yc = clamp(y, rows[0][0], rows[n - 1][0]); let i = 0; while (i < n - 2 && yc > rows[i + 1][0]) i++;
  const p1 = rows[i], p2 = rows[i + 1], p0 = rows[Math.max(0, i - 1)], p3 = rows[Math.min(n - 1, i + 2)], h = p2[0] - p1[0], t = (yc - p1[0]) / h, t2 = t * t, t3 = t2 * t;
  const at = (k: number) => { const m1 = (p2[k] - p0[k]) / (p2[0] - p0[0]) * h, m2 = (p3[k] - p1[k]) / (p3[0] - p1[0]) * h; return (2 * t3 - 3 * t2 + 1) * p1[k] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[k] + (t3 - t2) * m2; };
  const rx = at(3), rz = at(4), dx = (x - at(1)) / rx, dz = (z - at(2)) / rz, dr = (Math.sqrt(dx * dx + dz * dz) - 1) * Math.min(rx, rz), dy = Math.abs(y - yc);
  return dy > 0 ? (dr > 0 ? Math.sqrt(dr * dr + dy * dy) : dy) : dr;
}

// ---- skeleton ----
const SHOULDER: V3 = [0.165, 1.44, -0.01], UPPER_ARM = 0.28, FOREARM = 0.25;
export const HIP_Y = 0.94;
export const THIGH_LEN = 0.43;
export const SHIN_LEN = 0.425;
const onArm = (t: number, z = -0.01): V3 => [SHOULDER[0] + C * t, SHOULDER[1] - C * t, z];
const sided = (name: string, parent: string, p: V3): [string, string, V3][] => [[name + "_l", parent, p], [name + "_r", parent.replace(/_l$/, "_r"), [-p[0], p[1], p[2]]]];
export const JOINTS: [string, string, V3][] = [
  ["root", "", [0, 0, 0]], ["pelvis", "root", [0, 0.97, 0]], ["spine_01", "pelvis", [0, 1.07, -0.005]], ["spine_02", "spine_01", [0, 1.19, -0.005]], ["spine_03", "spine_02", [0, 1.31, -0.005]],
  ["neck_01", "spine_03", [0, 1.5, -0.012]], ["Head", "neck_01", [0, 1.585, 0]],
  ...sided("clavicle", "spine_03", [0.03, 1.45, -0.005]), ...sided("upperarm", "clavicle_l", SHOULDER), ...sided("lowerarm", "upperarm_l", onArm(UPPER_ARM)), ...sided("hand", "lowerarm_l", onArm(UPPER_ARM + FOREARM)),
  ...sided("fingers", "hand_l", onArm(0.625)), ...sided("thumb", "hand_l", onArm(0.56, 0.018)),
  ...sided("thigh", "pelvis", [0.095, HIP_Y, 0]), ...sided("calf", "thigh_l", [0.09, HIP_Y - THIGH_LEN, 0]), ...sided("foot", "calf_l", [0.087, HIP_Y - THIGH_LEN - SHIN_LEN, -0.01]), ...sided("ball", "foot_l", [0.092, 0.035, 0.1]),
];
export const BONE_NAMES = JOINTS.map(j => j[0]);
export const BONE = Object.fromEntries(BONE_NAMES.map((n, i) => [n, i])) as Record<string, number>;
/** Hands (and what hangs from them) point their +Y along the fingers, so a held item simply extends along +Y. */
const handTurn = (name: string) => /^(hand|fingers|thumb)_l$/.test(name) ? -0.75 * PI : /^(hand|fingers|thumb)_r$/.test(name) ? 0.75 * PI : 0;
export function makeBones() {
  const bones = JOINTS.map(([name]) => { const b = new THREE.Bone(); b.name = name; return b; });
  JOINTS.forEach(([name, parent, p], i) => {
    if (!parent) return;
    const pi = BONE[parent], q = JOINTS[pi][2], turn = handTurn(parent);
    bones[i].position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (turn) bones[i].position.applyAxisAngle(new THREE.Vector3(0, 0, 1), -turn);
    bones[i].rotation.z = handTurn(name) - turn; bones[pi].add(bones[i]);
  });
  return bones;
}

// ---- the figure as a distance field ----
const TORSO_M: Section[] = [[0.79, 0, -0.004, 0.035, 0.04], [0.83, 0, -0.008, 0.1, 0.078], [0.88, 0, -0.012, 0.15, 0.106], [0.95, 0, -0.014, 0.166, 0.118], [1.02, 0, -0.006, 0.157, 0.108], [1.1, 0, 0, 0.147, 0.1], [1.2, 0, 0, 0.156, 0.107], [1.31, 0, -0.002, 0.168, 0.115], [1.39, 0, -0.01, 0.16, 0.1], [1.445, 0, -0.018, 0.112, 0.078], [1.485, 0, -0.02, 0.07, 0.064], [1.53, 0, -0.016, 0.056, 0.057], [1.6, 0, -0.006, 0.053, 0.055], [1.66, 0, 0, 0.04, 0.045]];
const TORSO_F: Section[] = [[0.79, 0, -0.004, 0.035, 0.04], [0.83, 0, -0.008, 0.105, 0.08], [0.88, 0, -0.014, 0.157, 0.108], [0.95, 0, -0.016, 0.173, 0.12], [1.02, 0, -0.008, 0.151, 0.104], [1.1, 0, 0, 0.125, 0.088], [1.2, 0, 0, 0.132, 0.094], [1.31, 0, 0, 0.146, 0.102], [1.39, 0, -0.01, 0.138, 0.088], [1.445, 0, -0.018, 0.094, 0.066], [1.485, 0, -0.02, 0.058, 0.053], [1.53, 0, -0.016, 0.0435, 0.0455], [1.6, 0, -0.006, 0.0415, 0.0445], [1.66, 0, 0, 0.034, 0.038]];
const LEG: Section[] = [[0.06, 0.087, -0.012, 0.033, 0.042], [0.16, 0.087, -0.014, 0.034, 0.041], [0.3, 0.088, -0.018, 0.047, 0.055], [0.4, 0.089, -0.016, 0.053, 0.06], [0.51, 0.09, 0, 0.053, 0.059], [0.66, 0.092, 0.002, 0.067, 0.073], [0.8, 0.094, 0, 0.081, 0.087], [0.88, 0.094, -0.002, 0.084, 0.092], [0.96, 0.088, -0.002, 0.068, 0.08], [1.02, 0.078, 0, 0.042, 0.054], [1.06, 0.07, 0, 0.015, 0.02]];
const ARM: Section[] = [[-0.055, 0, 0, 0.018, 0.018], [-0.025, 0, 0, 0.044, 0.046], [0.025, 0.002, 0, 0.055, 0.057], [0.1, 0, 0, 0.048, 0.05], [0.2, 0, 0, 0.041, 0.043], [0.28, 0, 0, 0.037, 0.039], [0.34, 0, 0, 0.039, 0.041], [0.44, 0, 0, 0.03, 0.033], [0.53, 0, 0, 0.021, 0.027], [0.56, 0, 0, 0.018, 0.024]];
/** Position along the arm (t) and across it (u, towards the back of the hand) for a point on either side. */
export const armT = (ax: number, y: number) => ((ax - SHOULDER[0]) - (y - SHOULDER[1])) * C;
export const armU = (ax: number, y: number) => ((ax - SHOULDER[0]) + (y - SHOULDER[1])) * C;
const FINGERS: [number, number, number][] = [[0.028, 0.708, 0.0088], [0.0095, 0.722, 0.0092], [-0.0095, 0.714, 0.0088], [-0.0275, 0.694, 0.0078]];
function handField(t: number, u: number, z: number) {
  let d = egg(t, u, z, 0.585, 0, 0, 0.066, 0.018, 0.045);
  for (const [fz, tip, r] of FINGERS) d = smin(d, rod(t, u, z, [0.615, 0, fz * 0.92], [tip, -0.014, fz], r, r * 0.78), 0.006);
  return smin(d, rod(t, u, z, [0.555, -0.002, 0.03], [0.622, -0.014, 0.066], 0.0125, 0.0088), 0.012);
}
/** Skull, cheeks and jaw without features: hair is grown as an offset of this shape. */
export const skull = (ax: number, y: number, z: number, f: boolean) => smin(smin(egg(ax, y, z, 0, 1.713, -0.014, 0.0755, 0.0895, 0.0955), egg(ax, y, z, 0, 1.67, 0.013, f ? 0.062 : 0.0655, 0.072, 0.072), 0.03), egg(ax, y, z, 0, 1.624, 0.027, f ? 0.0415 : 0.051, 0.046, f ? 0.0485 : 0.054), 0.03);
/** Eyeball centre, and the lens-shaped opening between the lids (two overlapping circles, outer corner slightly raised). */
const EYE: V3 = [0.0315, 1.6864, 0.0612];
const almond = (ax: number, y: number, f: boolean) => { const dx = ax - EYE[0], dy = y - EYE[1] - dx * 0.1; return Math.sqrt(dx * dx + (Math.abs(dy) + (f ? 0.016 : 0.0163)) ** 2) - 0.0215; };
const lipField = (ax: number, y: number, z: number, f: boolean) => { const k = f ? 1.08 : 1; return Math.min(rod(ax, y, z, [0, 1.6268, 0.0832], [0.009, 1.628, 0.082], 0.0038 * k, 0.0036 * k), rod(ax, y, z, [0.009, 1.628, 0.082], [0.0218, 1.6238, 0.0736], 0.0036 * k, 0.0014), rod(ax, y, z, [0, 1.6174, 0.0826], [0.0205, 1.6228, 0.0738], 0.005 * k, 0.0014)); };
/** Height of the line where the lips meet. */
const mouthLine = (ax: number) => 1.6221 + 0.055 * ax;
const nostril = (ax: number, y: number, z: number) => egg(ax, y, z, 0.0056, 1.6468, 0.0975, 0.0032, 0.0035, 0.0055);
export function headField(ax: number, y: number, z: number, f: boolean) {
  let d = smin(skull(ax, y, z, f), ball(ax, y, z, 0, 1.5925, 0.066, f ? 0.0155 : 0.02), 0.028);
  if (!f) d = smin(d, ball(ax, y, z, 0.045, 1.624, 0.012, 0.0165), 0.028);
  d = smin(d, ball(ax, y, z, 0.0405, 1.664, 0.0515, 0.0205), 0.028);
  d = smin(d, rod(ax, y, z, [0.011, 1.7035, 0.0765], [0.05, 1.7005, 0.056], f ? 0.0066 : 0.0095, f ? 0.0062 : 0.0088), 0.026);
  d = smax(d, -ball(ax, y, z, 0.0325, 1.6875, 0.0995, 0.0245), 0.014);
  d = smin(d, ball(ax, y, z, EYE[0], EYE[1], EYE[2], 0.0139), 0.006);
  d = smax(d, -Math.max(almond(ax, y, f), 0.05 - z), 0.0016);
  d = smin(d, rod(ax, y, z, [0, 1.695, 0.0785], [0, 1.662, 0.0965], 0.0062, 0.0082), 0.012);
  d = smin(d, ball(ax, y, z, 0, 1.6565, f ? 0.0985 : 0.1005, f ? 0.0092 : 0.0108), 0.01);
  d = smin(d, ball(ax, y, z, f ? 0.0092 : 0.0108, 1.6525, 0.0915, f ? 0.0062 : 0.0074), 0.006);
  d = smax(d, -nostril(ax, y, z), 0.002);
  d = smin(d, rod(ax, y, z, [0, 1.622, 0.0818], [0.021, 1.6232, 0.0734], 0.0036, 0.0018), 0.005);
  d = smin(d, lipField(ax, y, z, f), 0.0055);
  const ez = z + 0.012 + (y - 1.678) * 0.28, ear = smax(egg(ax, y, ez, 0.0755, 1.678, 0, 0.0085, 0.0275, 0.0165), -egg(ax, y, ez, 0.0845, 1.681, 0.004, 0.0068, 0.0165, 0.008), 0.004);
  return smin(d, ear, 0.008);
}
export function bodyField(f: boolean): Sdf {
  const torso = f ? TORSO_F : TORSO_M, slim = f ? 0.86 : 1;
  return (x, y, z) => {
    const ax = Math.abs(x); let d = 10;
    if (y > 0.7) d = loft(torso, x, y, z);
    if (y < 1.16) {
      d = smin(d, loft(LEG, ax, y, z), 0.04);
      if (y < 0.2) d = smin(d, smin(rod(ax, y, z, [0.087, 0.053, -0.04], [0.09, 0.05, 0.05], 0.036, 0.034), rod(ax, y, z, [0.09, 0.046, 0.05], [0.094, 0.041, 0.15], 0.034, 0.024), 0.02), 0.03);
      if (y > 0.8 && z < 0) d = smin(d, ball(ax, y, z, 0.075, 0.93, -0.062, f ? 0.076 : 0.068), 0.05);
    }
    if (y > 1.1 && y < 1.52) d = f ? smin(d, egg(ax, y, z, 0.063, 1.285, 0.07, 0.052, 0.052, 0.046), 0.045) : smin(d, egg(ax, y, z, 0.075, 1.335, 0.066, 0.07, 0.055, 0.036), 0.05);
    if (y > 1.28 && y < 1.62) d = smin(d, rod(ax, y, z, [0.035, 1.482, -0.022], [0.155, 1.44, -0.012], 0.038 * slim, 0.047 * slim), 0.045);
    if (y > 0.86 && y < 1.62 && ax > 0.05) { const t = armT(ax, y), u = armU(ax, y); d = smin(d, loft(ARM, u / slim, t, (z + 0.01) / slim) * slim, 0.035); if (t > 0.45) d = smin(d, handField(t, u, z + 0.01), 0.014); }
    if (y > 1.5) d = smin(d, headField(ax, y, z, f), 0.022);
    return d;
  };
}

// ---- surface nets ----
export interface Patch { pos: number[]; nor: number[]; idx: number[] }
const EDGES: [number, number][] = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
function gradient(f: Sdf, x: number, y: number, z: number, out: number[]) {
  const e = 0.0012, gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e), l = len3(gx, gy, gz) || 1; out[0] = gx / l; out[1] = gy / l; out[2] = gz / l;
}
/** Mesh the zero surface of a field inside a box. Vertices are pulled onto the exact surface and take their normals from it. */
export function polygonise(f: Sdf, min: V3, max: V3, cell: number, keep: (x: number, y: number, z: number) => boolean = () => true): Patch {
  const nx = Math.ceil((max[0] - min[0]) / cell) + 1, ny = Math.ceil((max[1] - min[1]) / cell) + 1, nz = Math.ceil((max[2] - min[2]) / cell) + 1, val = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1);
  // Sample in small blocks and skip any block whose centre is far from the surface: most of the box is empty air.
  const B = 4, reach = cell * B * 1.1 + 0.012;
  for (let k0 = 0; k0 < nz; k0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 < nx; i0 += B) {
    const mid = f(min[0] + (i0 + B / 2) * cell, min[1] + (j0 + B / 2) * cell, min[2] + (k0 + B / 2) * cell), far = Math.abs(mid) > reach;
    for (let k = k0; k < Math.min(nz, k0 + B); k++) for (let j = j0; j < Math.min(ny, j0 + B); j++) for (let i = i0; i < Math.min(nx, i0 + B); i++) val[i + j * nx + k * nx * ny] = far ? mid : f(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell);
  }
  const pos: number[] = [], nor: number[] = [], c = new Array<number>(8), g = [0, 0, 0], sy = nx, sz = nx * ny;
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = i + j * sy + k * sz; let inside = 0; for (let q = 0; q < 8; q++) { c[q] = val[o + (q & 1) + ((q >> 1) & 1) * sy + (q >> 2) * sz]; if (c[q] < 0) inside++; }
    if (inside === 0 || inside === 8) continue;
    let x = 0, y = 0, z = 0, n = 0;
    for (const [a, b] of EDGES) { if ((c[a] < 0) === (c[b] < 0)) continue; const t = c[a] / (c[a] - c[b]); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
    x = min[0] + (i + x / n) * cell; y = min[1] + (j + y / n) * cell; z = min[2] + (k + z / n) * cell;
    for (let r = 0; r < 2; r++) { gradient(f, x, y, z, g); const d = clamp(f(x, y, z), -cell * 0.4, cell * 0.4); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; }
    gradient(f, x, y, z, g); id[o] = pos.length / 3; pos.push(x, y, z); nor.push(g[0], g[1], g[2]);
  }
  const quads: number[] = [];
  const quad = (a: number, b: number, d: number, e: number, flip: boolean) => {
    if (a < 0 || b < 0 || d < 0 || e < 0) return;
    const m = (k: number) => (pos[a * 3 + k] + pos[b * 3 + k] + pos[d * 3 + k] + pos[e * 3 + k]) / 4; if (!keep(m(0), m(1), m(2))) return;
    if (flip) quads.push(a, d, b, a, e, d); else quads.push(a, b, d, a, d, e);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = i + j * sy + k * sz, s = val[o] < 0;
    if (s !== (val[o + 1] < 0)) quad(id[o - sy - sz], id[o - sz], id[o], id[o - sy], !s);
    if (s !== (val[o + sy] < 0)) quad(id[o - 1 - sz], id[o - 1], id[o], id[o - sz], !s);
    if (s !== (val[o + sz] < 0)) quad(id[o - 1 - sy], id[o - sy], id[o], id[o - 1], !s);
  }
  const map = new Int32Array(pos.length / 3).fill(-1), P: number[] = [], N: number[] = [];
  const idx = quads.map(v => { if (map[v] < 0) { map[v] = P.length / 3; P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); N.push(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]); } return map[v]; });
  return { pos: P, nor: N, idx };
}
function join(patches: Patch[]): Patch { const out: Patch = { pos: [], nor: [], idx: [] }; for (const p of patches) { const base = out.pos.length / 3; for (const v of p.pos) out.pos.push(v); for (const v of p.nor) out.nor.push(v); for (const i of p.idx) out.idx.push(i + base); } return out; }
function mirror(p: Patch): Patch { const pos = p.pos.map((v, i) => i % 3 === 0 ? -v : v), nor = p.nor.map((v, i) => i % 3 === 0 ? -v : v), idx: number[] = []; for (let i = 0; i < p.idx.length; i += 3) idx.push(p.idx[i], p.idx[i + 2], p.idx[i + 1]); return { pos, nor, idx }; }

// ---- skin weights ----
/** Which bones move a point, from where it sits on the figure. Returns up to four [bone, weight], strongest first, summing to 1. */
export function weigh(x: number, y: number, z: number): [number, number][] {
  const s = x >= 0 ? "_l" : "_r", ax = Math.abs(x), t = armT(ax, y), u = armU(ax, y), w: Record<string, number> = {};
  const arm = ease(-0.04, 0.06, t) * ease(-0.092, -0.052, u), rest = 1 - arm;
  if (arm > 0) {
    const fore = ease(0.235, 0.325, t), hand = ease(0.5, 0.55, t), thumb = ease(0.028, 0.042, z) * ease(0.55, 0.58, t), fingers = ease(0.61, 0.64, t) * (1 - thumb);
    w["upperarm" + s] = arm * (1 - fore); w["lowerarm" + s] = arm * fore * (1 - hand); w["thumb" + s] = arm * hand * thumb; w["fingers" + s] = arm * hand * fingers; w["hand" + s] = arm * hand * Math.max(0, 1 - thumb - fingers);
  }
  if (rest > 0) {
    const leg = 1 - ease(0.85, 0.99, y), body = rest * (1 - leg), clav = ease(0.06, 0.14, ax) * ease(1.36, 1.42, y) * 0.8, s1 = ease(1, 1.1, y), s2 = ease(1.11, 1.23, y), s3 = ease(1.23, 1.34, y), neck = ease(1.47, 1.53, y), head = Math.max(ease(1.55, 1.61, y), ease(0.02, 0.05, z) * ease(1.53, 1.57, y));
    const chest = body * s3 * (1 - neck); w.pelvis = body * (1 - s1); w.spine_01 = body * s1 * (1 - s2); w.spine_02 = body * s2 * (1 - s3); w["clavicle" + s] = chest * clav; w.spine_03 = chest * (1 - clav); w.neck_01 = body * neck * (1 - head); w.Head = body * neck * head;
    const calf = 1 - ease(0.455, 0.565, y), foot = 1 - ease(0.06, 0.12, y), toe = ease(0.07, 0.11, z) * foot; w["thigh" + s] = rest * leg * (1 - calf); w["calf" + s] = rest * leg * calf * (1 - foot); w["foot" + s] = rest * leg * (foot - toe); w["ball" + s] = rest * leg * toe;
  }
  const top = Object.entries(w).filter(e => e[1] > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((n, e) => n + e[1], 0) || 1;
  return top.length ? top.map(([n, v]): [number, number] => [BONE[n], v / sum]) : [[BONE.pelvis, 1]];
}
export type Paint = (x: number, y: number, z: number, out: THREE.Color) => void;
export type Weights = (x: number, y: number, z: number) => [number, number][];
export function toGeometry(p: Patch, paint: Paint, weights: Weights = weigh, uvOf: (x: number, y: number, z: number) => [number, number] = (x, y, z) => [x + z * 0.7, y]) {
  const n = p.pos.length / 3, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), col = new Float32Array(n * 3), uv = new Float32Array(n * 2), c = new THREE.Color();
  for (let v = 0; v < n; v++) { const x = p.pos[v * 3], y = p.pos[v * 3 + 1], z = p.pos[v * 3 + 2]; weights(x, y, z).forEach(([b, w], k) => { si[v * 4 + k] = b; sw[v * 4 + k] = w; }); paint(x, y, z, c); col[v * 3] = c.r; col[v * 3 + 1] = c.g; col[v * 3 + 2] = c.b; const t = uvOf(x, y, z); uv[v * 2] = t[0]; uv[v * 2 + 1] = t[1]; }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(p.pos), 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(p.nor), 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4)); g.setIndex(p.idx); g.computeBoundingSphere(); return g;
}

// ---- body, eyes, brows ----
const inFace = (x: number, y: number, z: number, grow: number) => z > 0.034 - grow && y > 1.584 - grow && y < 1.716 + grow && Math.abs(x) < 0.064 + grow;
/** The whole body as overlapping patches: coarse where clothes cover it, fine on the hands, finest on the face. */
export function bodyPatch(f: boolean, detail = 1): Patch {
  const d = bodyField(f), isHand = (x: number, y: number) => { const ax = Math.abs(x); return armT(ax, y) > 0.525 && armU(ax, y) > -0.09; };
  const trunk = polygonise(d, [-0.6, -0.02, -0.2], [0.6, 1.6, 0.21], 0.0172 / detail, (x, y) => y < 1.552 && !isHand(x, y));
  const head = polygonise(d, [-0.1, 1.5, -0.125], [0.1, 1.82, 0.13], 0.0064 / detail, (x, y, z) => y >= 1.528 && !inFace(x, y, z, -0.006));
  const face = polygonise(d, [-0.012, 1.565, 0.02], [0.08, 1.735, 0.125], 0.0028 / detail, (x, y, z) => x > -0.002 && inFace(x, y, z, 0));
  const hand = polygonise(d, [0.49, 0.88, -0.065], [0.71, 1.13, 0.075], 0.0056 / detail, (x, y) => armT(x, y) > 0.505);
  return join([trunk, head, face, mirror(face), hand, mirror(hand)]);
}
const BASE_SKIN = new THREE.Color(0xb07c5a), LIP = new THREE.Color(0x9a564c), LASH = new THREE.Color(0x24160f), PALM = new THREE.Color(0xc79a7c), STUBBLE = new THREE.Color(0x7d5c48), DARK = new THREE.Color(0x2c1812), BLUSH = new THREE.Color(0xb8705a);
function skinPaint(f: boolean): Paint {
  return (x, y, z, out) => {
    const ax = Math.abs(x); out.copy(BASE_SKIN).multiplyScalar(1 + Math.sin(x * 61 + y * 37) * Math.sin(y * 53 - z * 41) * 0.025);
    if (y > 1.55 && z > 0.02) {
      out.lerp(BLUSH, 0.35 * (1 - ease(0.008, 0.032, ball(ax, y, z, 0.041, 1.655, 0.062, 0))));
      if (!f) out.lerp(STUBBLE, 0.4 * (1 - ease(1.628, 1.655, y)) * ease(1.575, 1.595, y));
      const rim = almond(ax, y, f), above = y - EYE[1] - (ax - EYE[0]) * 0.1 > 0;
      if (z > 0.045 && rim < 0.006) out.lerp(LASH, (1 - ease(0.0002, above ? 0.0034 : 0.0022, Math.abs(rim))) * (above ? (f ? 0.92 : 0.75) : f ? 0.5 : 0.3));
      out.lerp(LIP, (1 - ease(-0.0004, 0.0018, lipField(ax, y, z, f))) * (f ? 0.8 : 0.5)); if (z > 0.06 && ax < 0.024) out.lerp(DARK, 0.6 * (1 - ease(0.0004, 0.0021, Math.abs(y - mouthLine(ax))))); out.lerp(DARK, 1 - ease(0.0002, 0.0022, nostril(ax, y, z)));
    }
    const t = armT(ax, y), u = armU(ax, y); if (t > 0.54 && u < -0.004 && u > -0.05) out.lerp(PALM, 0.7);
  };
}
const onHead: Weights = () => [[BONE.Head, 1]];
/** Eyeballs as rings around the line of sight, so pupil, iris, limbal ring and white have clean edges. */
function eyesGeometry() {
  const p: Patch = { pos: [], nor: [], idx: [] }, colours: number[] = [], n = 24, r = 0.0122;
  const rings: [number, number][] = [[0.001, 0x050404], [0.17, 0x050404], [0.2, 0x2a170c], [0.33, 0x5a3820], [0.44, 0x3a2212], [0.49, 0x140c08], [0.54, 0xcfc4ba], [0.9, 0xdcd4ca], [1.5, 0xd2c2b6], [2, 0xb08d80]];
  for (const s of [1, -1]) {
    const base = p.pos.length / 3;
    for (const [a, hex] of rings) { const c = new THREE.Color(hex), bulge = r * (1 + 0.045 * (1 - ease(0.25, 0.6, a))); for (let i = 0; i < n; i++) { const t = i / n * 2 * PI, x = Math.sin(a) * Math.cos(t), y = Math.sin(a) * Math.sin(t), z = Math.cos(a); p.pos.push(s * EYE[0] + x * bulge, EYE[1] + y * bulge, EYE[2] + z * bulge); p.nor.push(x, y, z); colours.push(c.r, c.g, c.b); } }
    for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < n; i++) { const a = base + k * n + i, b = base + k * n + (i + 1) % n; p.idx.push(a, a + n, b + n, a, b + n, b); }
  }
  const geo = toGeometry(p, (_x, _y, _z, o) => { o.setRGB(1, 1, 1); }, onHead); geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(colours), 3)); return geo;
}
/** Distance from the viewer's side to a surface, straight along z. Used to lay thin things (brows, buttons, straps) on it. */
export function frontZ(d: Sdf, x: number, y: number, from = 0.2) { let z = from; for (let i = 0; i < 60; i++) { const h = d(x, y, z); if (h < 0.0002) break; z -= h * 0.8; } return z; }
/** A ribbon laid on a surface through points of given half height. */
export function strip(d: Sdf, points: [number, number, number][], lift: number, out: Patch, across: "x" | "y" = "y") {
  const base = out.pos.length / 3, g = [0, 0, 0];
  for (const [px, py, half] of points) for (const e of [-1, 1]) { const x = across === "x" ? px + e * half : px, y = across === "y" ? py + e * half : py, z = frontZ(d, x, y); gradient(d, x, y, z, g); out.pos.push(x + g[0] * lift, y + g[1] * lift, z + g[2] * lift); out.nor.push(g[0], g[1], g[2]); }
  for (let i = 0; i + 1 < points.length; i++) { const a = base + i * 2; out.idx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1); }
}
function browsGeometry(f: boolean) {
  const p: Patch = { pos: [], nor: [], idx: [] }, d = bodyField(f);
  for (const s of [1, -1]) strip(d, Array.from({ length: 10 }, (_, i): [number, number, number] => { const k = i / 9; return [s * (0.0125 + 0.0365 * k), 1.7032 + 0.006 * Math.sin(k * 2.4) - 0.0035 * k, (f ? 0.0018 : 0.003) * (1 - 0.7 * k * k)]; }), 0.0009, p);
  return toGeometry(p, (_x, _y, _z, o) => { o.setHex(0x2a1d16); }, onHead);
}

// ---- hair ----
/** Lowest point hair grows from, by how far forward the point is: high on the forehead, above the ears, down to the nape. */
const hairline = (z: number) => 1.618 + 0.078 * ease(-0.085, -0.035, z) + 0.05 * ease(0.004, 0.05, z);
/** Thickness of hair: under the skin below the hairline, thin at it, full a few centimetres above, so there is no helmet edge. */
const grown = (x: number, y: number, z: number, full: number, f = false) => { const a = y - hairline(z) + (f ? 0.003 - 0.012 * (1 - ease(0, 0.05, Math.abs(x))) * ease(0.03, 0.055, z) : -0.007 * ease(0.004, 0.03, Math.abs(x)) * ease(0.03, 0.055, z)); return full * ease(0, 0.05, a) - 0.005 * (1 - ease(-0.004, 0.012, a)); };
const groove = (x: number, y: number, at: number, depth: number) => depth * Math.exp(-(((x - at) / 0.0065) ** 2)) * ease(1.745, 1.78, y);
const HAIR_FALL: Section[] = [[1.33, 0, -0.15, 0.07, 0.012], [1.42, 0, -0.145, 0.088, 0.02], [1.52, 0, -0.105, 0.094, 0.034], [1.6, 0, -0.066, 0.092, 0.05], [1.68, 0, -0.046, 0.089, 0.06], [1.745, 0, -0.036, 0.07, 0.056], [1.775, 0, -0.03, 0.03, 0.03]];
const beardMask = (ax: number, y: number, z: number) => ease(-0.004, 0.01, 1.63 + 0.05 * ease(0.045, 0.06, ax) - y) * ease(0.0095, 0.014, Math.sqrt((ax * 0.6) ** 2 + (y - 1.6225) ** 2)) * ease(-0.02, 0, z) * ease(1.572, 1.584, y);
const tacheMask = (ax: number, y: number, z: number) => ease(1.6285, 1.6315, y) * (1 - ease(1.6385, 1.6425, y + ax * 0.12)) * (1 - ease(0.024, 0.031, ax)) * ease(0.05, 0.06, z);
export interface HairStyle { field: Sdf; min: V3; max: V3; cell?: number; keep: (x: number, y: number, z: number) => boolean }
const outside = (f: boolean) => (x: number, y: number, z: number) => (z < 0.03 || y > hairline(z) - 0.009) && headField(Math.abs(x), y, z, f) > -0.0035;
export const HAIR_STYLES: Record<string, HairStyle> = {
  Hair_Buzzed: { field: (x, y, z) => skull(Math.abs(x), y, z, false) - grown(x, y, z, 0.0055), min: [-0.1, 1.6, -0.13], max: [0.1, 1.83, 0.11], keep: outside(false) },
  Hair_SimpleParted: { field: (x, y, z) => skull(Math.abs(x), y, z, false) - grown(x, y, z, 0.0105 + 0.014 * ease(1.715, 1.785, y) + 0.004 * ease(0, 0.06, z) * ease(1.745, 1.775, y) + 0.004 * ease(-0.03, 0.05, x)) + groove(x, y, -0.03, 0.008), min: [-0.115, 1.59, -0.145], max: [0.115, 1.86, 0.13], keep: outside(false) },
  Hair_Long: { field: (x, y, z) => smin(skull(Math.abs(x), y, z, true) - grown(x, y, z, 0.0125, true) + groove(x, y, 0, 0.007), loft(HAIR_FALL, x, y, z), 0.018), min: [-0.125, 1.31, -0.2], max: [0.125, 1.84, 0.12], keep: outside(true) },
  Hair_Buns: { field: (x, y, z) => smin(skull(Math.abs(x), y, z, true) - grown(x, y, z, 0.0105, true) + groove(x, y, 0, 0.005), ball(x, y, z, 0, 1.712, -0.132, 0.036), 0.014), min: [-0.11, 1.59, -0.19], max: [0.11, 1.84, 0.12], keep: outside(true) },
  Hair_Beard: { field: (x, y, z) => { const ax = Math.abs(x); return headField(ax, y, z, false) - (0.0062 * beardMask(ax, y, z) - 0.0028); }, min: [-0.09, 1.56, -0.03], max: [0.09, 1.7, 0.12], cell: 0.0055, keep: (x, y, z) => beardMask(Math.abs(x), y, z) > 0.06 },
  Hair_Moustache: { field: (x, y, z) => { const ax = Math.abs(x); return headField(ax, y, z, false) - (0.0052 * tacheMask(ax, y, z) - 0.0018); }, min: [-0.04, 1.615, 0.05], max: [0.04, 1.655, 0.115], cell: 0.0034, keep: (x, y, z) => tacheMask(Math.abs(x), y, z) > 0.05 },
};
const hairWeights: Weights = (_x, y, z) => { const tail = z < -0.05 ? 1 - ease(1.45, 1.6, y) : 0; if (tail <= 0.001) return [[BONE.Head, 1]]; return tail > 0.5 ? [[BONE.spine_03, tail], [BONE.Head, 1 - tail]] : [[BONE.Head, 1 - tail], [BONE.spine_03, tail]]; };
let strandTextures: { map: THREE.DataTexture; normalMap: THREE.DataTexture } | null = null;
/** Fine strands running root to tip: a grey map (tinted by hair colour) and its relief. */
function strandMaps() {
  if (strandTextures) return strandTextures;
  const N = 256, M = 64, h = new Float32Array(N * M), map = new Uint8Array(N * M * 4), rel = new Uint8Array(N * M * 4);
  const rnd = (i: number, k: number) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
  for (let y = 0; y < M; y++) { const v = y / M * 4, k = Math.floor(v), w = ease(0, 1, v - k); for (let x = 0; x < N; x++) { const at = (i: number, s: number) => rnd(i + s, k) * (1 - w) + rnd(i + s, (k + 1) % 4) * w, c = x / 8, ci = Math.floor(c), cf = ease(0, 1, c - ci); h[y * N + x] = 0.55 * at(x, 0) + 0.45 * (at(ci, 900) * (1 - cf) + at((ci + 1) % 32, 900) * cf); } }
  for (let y = 0; y < M; y++) for (let x = 0; x < N; x++) { const i = y * N + x, o = i * 4, g = Math.round((0.3 + 0.5 * h[i]) * 255), nx = (h[y * N + (x + N - 1) % N] - h[y * N + (x + 1) % N]) * 1.1, l = Math.sqrt(nx * nx + 1); map[o] = map[o + 1] = map[o + 2] = g; map[o + 3] = 255; rel[o] = Math.round((nx / l * 0.5 + 0.5) * 255); rel[o + 1] = 128; rel[o + 2] = Math.round((1 / l * 0.5 + 0.5) * 255); rel[o + 3] = 255; }
  const tex = (data: Uint8Array<ArrayBuffer>) => { const t = new THREE.DataTexture(data, N, M, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };
  strandTextures = { map: tex(map), normalMap: tex(rel) }; strandTextures.map.colorSpace = THREE.SRGBColorSpace; return strandTextures;
}

// ---- clips ----
interface Pose { lift?: number; push?: number; tilt?: V3; spine?: V3; chest?: V3; head?: V3; armL?: V3; armR?: V3; elbowL?: number; elbowR?: number; hipL?: number; hipR?: number; kneeL?: number; kneeR?: number; footL?: number; footR?: number; splay?: number; grip?: number }
const Q = (a: V3) => new THREE.Quaternion().setFromEuler(new THREE.Euler(a[0], a[1], a[2], "XYZ"));
const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);
const about = (a: THREE.Vector3, r: number) => new THREE.Quaternion().setFromAxisAngle(a, r);
const ELBOW_L = new THREE.Vector3(-C, -C, 0), ELBOW_R = new THREE.Vector3(-C, C, 0);
/** Arm as [raised forward, lifted sideways, turned inward] in radians from hanging straight down. */
const armQ = (a: V3, left: boolean) => about(AX, -a[0]).multiply(about(AZ, left ? a[1] : -a[1])).multiply(about(AY, left ? -a[2] : a[2])).multiply(about(AZ, left ? -PI / 4 : PI / 4));
function poseBones(p: Pose): Record<string, THREE.Quaternion> {
  const v = (a?: V3): V3 => a ?? [0, 0, 0], part = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k], grip = p.grip ?? 0.35, splay = p.splay ?? 0.03;
  return { pelvis: Q(v(p.tilt)), spine_01: Q(part(v(p.spine), 0.5)), spine_02: Q(part(v(p.spine), 0.5)), spine_03: Q(v(p.chest)), neck_01: Q(part(v(p.head), 0.4)), Head: Q(part(v(p.head), 0.6)),
    upperarm_l: armQ(p.armL ?? [0, 0.1, 0], true), upperarm_r: armQ(p.armR ?? [0, 0.1, 0], false), lowerarm_l: about(ELBOW_L, p.elbowL ?? 0.18), lowerarm_r: about(ELBOW_R, p.elbowR ?? 0.18), hand_l: about(AZ, -0.75 * PI), hand_r: about(AZ, 0.75 * PI), fingers_l: about(AZ, -grip), fingers_r: about(AZ, grip),
    thigh_l: about(AX, -(p.hipL ?? 0)).multiply(about(AZ, splay)), thigh_r: about(AX, -(p.hipR ?? 0)).multiply(about(AZ, -splay)), calf_l: about(AX, p.kneeL ?? 0), calf_r: about(AX, p.kneeR ?? 0), foot_l: about(AX, p.footL ?? 0), foot_r: about(AX, p.footR ?? 0) };
}
/** Hip, knee and ankle angles that put the ankle at a height and distance ahead of the hip (two-bone solution). */
export function legFor(dy: number, dz: number, pitch: number) {
  const reach = Math.min(Math.sqrt(dy * dy + dz * dz), (THIGH_LEN + SHIN_LEN) * 0.998), knee = PI - Math.acos(clamp((THIGH_LEN ** 2 + SHIN_LEN ** 2 - reach * reach) / (2 * THIGH_LEN * SHIN_LEN), -1, 1));
  const hip = Math.atan2(dz, -dy) + Math.acos(clamp((THIGH_LEN ** 2 + reach * reach - SHIN_LEN ** 2) / (2 * THIGH_LEN * reach), -1, 1)); return { hip, knee, foot: hip - knee + pitch };
}
export interface Gait { speed: number; time: number; stance: number; drop: number; bob: number; raise: number; arm: number; elbow: number; lean: number; toe: number; shift: number }
/** Five gaits. Between them HumanAvatar blends the two nearest, in step, so any speed looks natural. */
export const GAITS: Record<string, Gait> = {
  Stroll_Loop: { speed: 0.9, time: 1.15, stance: 0.62, drop: 0.03, bob: 0.009, raise: 0.045, arm: 0.28, elbow: 0.18, lean: 0.01, toe: 0.7, shift: 0.03 },
  Walk_Loop: { speed: 1.6, time: 0.92, stance: 0.58, drop: 0.062, bob: 0.016, raise: 0.06, arm: 0.48, elbow: 0.28, lean: 0.03, toe: 0.95, shift: 0.04 },
  Jog_Loop: { speed: 3.2, time: 0.72, stance: 0.36, drop: 0.09, bob: -0.026, raise: 0.17, arm: 0.6, elbow: 1.3, lean: 0.08, toe: 0.95, shift: -0.04 },
  Run_Loop: { speed: 5.4, time: 0.64, stance: 0.26, drop: 0.118, bob: -0.03, raise: 0.28, arm: 0.85, elbow: 1.45, lean: 0.13, toe: 1, shift: -0.06 },
  Sprint_Loop: { speed: 8.5, time: 0.48, stance: 0.2, drop: 0.112, bob: -0.026, raise: 0.4, arm: 1.12, elbow: 1.5, lean: 0.22, toe: 1.05, shift: -0.07 },
};
/** The ball of the foot sits 5 cm below and 11 cm ahead of the ankle; heel to ball is 16.5 cm. */
const BALL_Y = 0.035, ANKLE_UP = 0.05, ANKLE_BACK = 0.11, HEEL = 0.165;
/**
 * One foot through a stride. While it is on the ground the ball of the foot travels back at exactly the gait's speed, the
 * heel lands first and peels up last; the ankle follows from the foot's pitch. Returns ankle height, ankle reach and pitch.
 */
export function footPath(g: Gait, phase: number) {
  const p = ((phase % 1) + 1) % 1, span = g.speed * g.time * g.stance, grounded = p < g.stance; let ballZ: number, up = 0, pitch: number;
  if (grounded) { const q = p / g.stance; ballZ = g.shift + span * (0.5 - q); pitch = g.toe * ease(0.5, 1.06, q) - 0.22 * (1 - ease(0, 0.16, q)); }
  else { const q = (p - g.stance) / (1 - g.stance); ballZ = g.shift + span * (ease(0, 1, q) - 0.5); up = g.raise * Math.sin(PI * q) * (1 - 0.3 * q); pitch = g.toe * ease(0.5, 1.06, 1) * (1 - ease(0, 0.5, q)) - 0.22 * ease(0.55, 1, q); }
  if (pitch < 0) up += HEEL * Math.sin(-pitch); // heel on the ground, toes raised
  return { y: BALL_Y + up + ANKLE_UP * Math.cos(pitch) + ANKLE_BACK * Math.sin(pitch), z: ballZ + ANKLE_UP * Math.sin(pitch) - ANKLE_BACK * Math.cos(pitch), pitch, grounded, ballZ, ballY: BALL_Y + up };
}
function gaitPose(g: Gait, k: number): Pose {
  const lift = -g.drop + g.bob * Math.cos(4 * PI * (k - g.stance / 2)), leg = (ph: number) => { const f = footPath(g, ph); return legFor(f.y - (HIP_Y + lift), f.z, f.pitch); }, l = leg(k), r = leg(k + 0.5), c = Math.cos(2 * PI * k), s = Math.sin(2 * PI * k), run = g.elbow > 1;
  return { lift, tilt: [g.lean * 0.4, -0.09 * c, (run ? 0.03 : 0.045) * s], spine: [g.lean * 0.6, 0.17 * c, (run ? -0.03 : -0.05) * s], head: [-g.lean * 0.7, -0.07 * c, 0], armL: [-g.arm * c + (run ? 0.1 : 0.04), 0.14, 0.14], armR: [g.arm * c + (run ? 0.1 : 0.04), 0.14, 0.14], elbowL: g.elbow - 0.16 * c, elbowR: g.elbow + 0.16 * c, hipL: l.hip + g.lean * 0.4, kneeL: l.knee, footL: l.foot, hipR: r.hip + g.lean * 0.4, kneeR: r.knee, footR: r.foot, grip: run ? 0.95 : 0.42 };
}
const wave = (k: number, n = 1, off = 0) => Math.sin(2 * PI * (k * n + off));
const SEAT: Pose = { lift: -0.42, hipL: 1.5, hipR: 1.5, kneeL: 1.5, kneeR: 1.5, splay: 0.09 };
const breathe = (k: number, extra: Pose = {}): Pose => ({ lift: -0.004, spine: [0.012 * wave(k), 0, 0], chest: [-0.02 * wave(k), 0, 0], head: [0.01 * wave(k, 1, 0.2), 0, 0], armL: [0.02 * wave(k), 0.17, 0.12], armR: [0.02 * wave(k), 0.17, 0.12], hipL: 0.04, kneeL: 0.08, footL: 0.04, hipR: 0.03, kneeR: 0.06, footR: 0.03, ...extra });
const CLIPS: Record<string, [number, (k: number) => Pose]> = {
  Idle_Loop: [4, k => breathe(k)],
  Idle_Talking_Loop: [3.2, k => breathe(k, { armL: [0.35 + 0.12 * wave(k, 2), 0.16, 0.5], elbowL: 1.25 + 0.3 * wave(k, 3), armR: [0.4 + 0.15 * wave(k, 2, 0.3), 0.18, 0.4], elbowR: 1.35 + 0.35 * wave(k, 2, 0.55), head: [0.05 * wave(k, 2), 0.12 * wave(k), 0.03 * wave(k, 3)], grip: 0.2 })],
  Jump_Loop: [0.8, k => ({ hipL: 0.85, kneeL: 1.2, footL: 0.3, hipR: 0.2, kneeR: 0.55, footR: 0.4, armL: [0.9 + 0.08 * wave(k), 0.5, 0], armR: [0.7 - 0.08 * wave(k), 0.6, 0], elbowL: 0.6, elbowR: 0.6, spine: [0.12, 0, 0] })],
  Sitting_Idle_Loop: [4, k => ({ ...SEAT, spine: [0.04 + 0.012 * wave(k), 0, 0], armL: [0.55, 0.12, 0.3], armR: [0.55, 0.12, 0.3], elbowL: 0.75, elbowR: 0.75, head: [0, 0.06 * wave(k), 0] })],
  Driving_Loop: [3, k => ({ ...SEAT, hipL: 1.42, hipR: 1.42, kneeL: 1.2, kneeR: 1.2, spine: [0.05, 0.02 * wave(k), 0], armL: [1.05 + 0.03 * wave(k), 0.12, 0.12], armR: [1.05 - 0.03 * wave(k), 0.12, 0.12], elbowL: 0.55, elbowR: 0.55, grip: 1.1 })],
  Riding_Loop: [3, k => ({ ...SEAT, hipL: 1.15, hipR: 1.15, kneeL: 1.35, kneeR: 1.35, footL: 0.15, footR: 0.15, splay: 0.3, spine: [0.22 + 0.01 * wave(k), 0, 0], head: [-0.2, 0.05 * wave(k), 0], armL: [0.95, 0.24, 0.05], armR: [0.95, 0.24, 0.05], elbowL: 0.35, elbowR: 0.35, grip: 1.3 })],
  Rowing_Loop: [2.4, k => { const s = wave(k), c = wave(k, 1, 0.25); return { ...SEAT, lift: -0.5, hipL: 1.35, hipR: 1.35, kneeL: 0.95 + 0.12 * s, kneeR: 0.95 + 0.12 * s, spine: [0.16 + 0.3 * s, 0, 0], head: [-0.1 - 0.2 * s, 0, 0], armL: [0.95 + 0.22 * c, 0.15, 0.1], armR: [0.95 + 0.22 * c, 0.15, 0.1], elbowL: 0.75 - 0.5 * s, elbowR: 0.75 - 0.5 * s, grip: 1.4 }; }],
  Dance_Loop: [1.2, k => { const b = Math.abs(wave(k)), s = wave(k); return { lift: -0.05 + 0.04 * b, hipL: 0.35 + 0.35 * Math.max(0, s), kneeL: 0.6 + 0.6 * Math.max(0, s), footL: 0.25, hipR: 0.35 + 0.35 * Math.max(0, -s), kneeR: 0.6 + 0.6 * Math.max(0, -s), footR: 0.25, armL: [2.5 + 0.25 * s, 0.45, 0], armR: [2.5 - 0.25 * s, 0.45, 0], elbowL: 0.7 + 0.4 * b, elbowR: 0.7 + 0.4 * b, spine: [0, 0.22 * s, 0.1 * s], head: [0, -0.15 * s, 0], splay: 0.14, grip: 0.1 }; }],
  Interact: [1.4, k => breathe(k, { armR: [2.5, 0.35 + 0.28 * wave(k, 2), 0], elbowR: 0.45 + 0.25 * wave(k, 2, 0.25), head: [0, -0.1, 0], grip: 0.05 })],
  Punch_Cross: [0.7, k => { const j = Math.sin(PI * clamp(k * 1.6, 0, 1)); return { lift: -0.05, tilt: [0, 0.35 * j, 0], spine: [0.1, 0.4 * j, 0], armR: [0.7 + 0.85 * j, 0.15, 0.3 * (1 - j)], elbowR: 2 - 1.85 * j, armL: [0.8, 0.12, 0.4], elbowL: 1.95, hipL: 0.45, kneeL: 0.5, footL: 0.05, hipR: -0.2, kneeR: 0.4, footR: -0.1, grip: 1.4 }; }],
  Sword_Attack: [0.8, k => { const j = ease(0.15, 0.5, k) * (1 - ease(0.7, 1, k)); return { lift: -0.05, spine: [-0.08 + 0.32 * j, 0.45 - 0.9 * j, 0], armR: [2.6 - 1.75 * j, 0.25, 0.4 * j], elbowR: 1.3 - 1.05 * j, armL: [0.5, 0.3, 0.2], elbowL: 0.9, hipL: 0.42, kneeL: 0.5, footL: 0.08, hipR: -0.2, kneeR: 0.35, footR: -0.1, grip: 1.4 }; }],
  Pistol_Idle_Loop: [3, k => breathe(k, { armR: [1.5 + 0.01 * wave(k), 0.02, 0.16], elbowR: 0.08, armL: [1.42, 0.02, 0.5], elbowL: 0.32, grip: 1.2 })],
  Pistol_Shoot: [0.5, k => { const j = Math.exp(-k * 9) - Math.exp(-9); return breathe(0, { armR: [1.5 + 0.28 * j, 0.02, 0.16], elbowR: 0.08 + 0.3 * j, armL: [1.42 + 0.25 * j, 0.02, 0.5], elbowL: 0.32 + 0.2 * j, chest: [-0.08 * j, 0, 0], grip: 1.2 }); }],
  Hit_Chest: [0.6, k => { const j = Math.sin(PI * k); return breathe(0, { lift: -0.004 - 0.02 * j, spine: [-0.35 * j, 0.15 * j, 0], head: [0.3 * j, 0, 0], armL: [0.6 * j, 0.1 + 0.4 * j, 0], armR: [0.5 * j, 0.1 + 0.4 * j, 0], elbowL: 0.18 + 0.8 * j, elbowR: 0.18 + 0.8 * j }); }],
  Hit_Head: [1.6, k => breathe(k, { lift: -0.01, spine: [0.15 + 0.1 * wave(k), 0.12 * wave(k, 1, 0.25), 0.1 * wave(k)], head: [0.25 + 0.12 * wave(k), 0.2 * wave(k, 1, 0.3), 0.18 * wave(k)], armL: [0.3, 0.3, 0], armR: [1.9, 0.35, 0.5], elbowR: 2.1 })],
  Death01: [1.1, k => { const j = ease(0, 0.85, k), b = Math.sin(PI * clamp(k, 0, 1)); return { lift: -0.84 * j, push: -0.35 * j, tilt: [-1.5 * j, 0, 0], hipL: 0.7 * b + 0.15 * j, kneeL: 1.1 * b + 0.3 * j, hipR: 0.4 * b, kneeR: 0.8 * b + 0.1 * j, armL: [0.5 * b, 0.1 + j, 0], armR: [0.4 * b, 0.1 + 1.1 * j, 0], elbowL: 0.4, elbowR: 0.5, head: [0.35 * b, 0.4 * j, 0] }; }],
  PickUp_Table: [1.6, k => { const j = Math.sin(PI * k); return breathe(0, { spine: [0.18 * j, 0, 0], head: [0.2 * j, 0, 0], armR: [0.25 + 0.75 * j, 0.1, 0.35], elbowR: 0.7 + 1.1 * j, armL: [0.4 * j, 0.12, 0.4], elbowL: 0.3 + 1.1 * j, grip: 0.8 }); }],
};
for (const [name, g] of Object.entries(GAITS)) CLIPS[name] = [g.time, k => gaitPose(g, k)];
export const CLIP_NAMES = Object.keys(CLIPS);
export function makeClips(keys = 28) {
  return CLIP_NAMES.map(name => {
    const [time, pose] = CLIPS[name], times: number[] = [], hips: number[] = [], turns: Record<string, number[]> = {};
    for (let i = 0; i <= keys; i++) {
      const k = i / keys, p = pose(k); times.push(k * time); hips.push(0, 0.97 + (p.lift ?? 0), p.push ?? 0);
      for (const [b, q] of Object.entries(poseBones(p))) { const a = (turns[b] ??= []), n = a.length, s = n && a[n - 4] * q.x + a[n - 3] * q.y + a[n - 2] * q.z + a[n - 1] * q.w < 0 ? -1 : 1; a.push(q.x * s, q.y * s, q.z * s, q.w * s); }
    }
    return new THREE.AnimationClip(name, time, [new THREE.VectorKeyframeTrack("pelvis.position", times, hips), ...Object.entries(turns).map(([b, a]) => new THREE.QuaternionKeyframeTrack(b + ".quaternion", times, a))]);
  });
}

// ---- assembly ----
const made = new Map<string, HumanAsset>();
const once = (key: string, make: () => HumanAsset) => { let a = made.get(key); if (!a) { a = make(); made.set(key, a); } return a; };
function rig(meshes: [string, THREE.BufferGeometry, THREE.Material][], scale: number): HumanAsset {
  const scene = new THREE.Group(), figure = new THREE.Group(); figure.name = "Figure"; const bones = makeBones(); figure.add(bones[0]); figure.updateMatrixWorld(true); const skeleton = new THREE.Skeleton(bones);
  for (const [name, geo, material] of meshes) { const m = new THREE.SkinnedMesh(geo, material); m.name = name; m.frustumCulled = false; figure.add(m); m.bind(skeleton, new THREE.Matrix4()); }
  figure.scale.setScalar(scale); scene.add(figure); return { scene, scenes: [scene], animations: [] };
}
/** Women stand a little shorter on the same skeleton. */
export const FEMALE_SCALE = 0.945;
/** Body, eyes and brows. Detail 1 is for close-ups; lower values are coarser, for the crowd. */
export const humanBody = (f: boolean, detail = 1) => once(["body", f, detail].join(), () => rig([
  ["Body", toGeometry(bodyPatch(f, detail), skinPaint(f)), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58 })],
  ["Eyes", eyesGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08 })],
  ["Eyebrows", browsGeometry(f), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })],
], f ? FEMALE_SCALE : 1));
export const humanHair = (name: string, detail = 1) => once(["hair", name, detail].join(), () => {
  const h = HAIR_STYLES[name] ?? HAIR_STYLES.Hair_SimpleParted, uv = (x: number, y: number, z: number): [number, number] => [Math.abs(Math.atan2(x, z + 0.012)) * 0.9, y * 3];
  return rig([[name, toGeometry(polygonise(h.field, h.min, h.max, (h.cell ?? 0.0074) / detail, h.keep), (_x, _y, _z, o) => { o.setRGB(1, 1, 1); }, hairWeights, uv), new THREE.MeshStandardMaterial({ ...strandMaps(), normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.5 })]], 1);
});
let clips: THREE.AnimationClip[] | null = null;
export const humanClips = () => (clips ??= makeClips());
