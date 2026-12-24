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
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const ease = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
const len3 = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);
const ball = (x: number, y: number, z: number, cx: number, cy: number, cz: number, r: number) => len3(x - cx, y - cy, z - cz) - r;
function egg(x: number, y: number, z: number, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number) {
  const dx = (x - cx) / rx, dy = (y - cy) / ry, dz = (z - cz) / rz, k0 = len3(dx, dy, dz), k1 = len3(dx / rx, dy / ry, dz / rz);
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
}
function rod(x: number, y: number, z: number, a: V3, b: V3, ra: number, rb: number) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
  return len3(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t);
}
/** A limb or torso described by cross-sections: [height, centre x, centre z, half width, half depth], smoothly interpolated. */
type Section = [number, number, number, number, number];
function loft(rows: Section[], x: number, y: number, z: number) {
  const n = rows.length, yc = clamp(y, rows[0][0], rows[n - 1][0]); let i = 0; while (i < n - 2 && yc > rows[i + 1][0]) i++;
  const p1 = rows[i], p2 = rows[i + 1], p0 = rows[Math.max(0, i - 1)], p3 = rows[Math.min(n - 1, i + 2)], h = p2[0] - p1[0], t = (yc - p1[0]) / h, t2 = t * t, t3 = t2 * t;
  const at = (k: number) => { const m1 = (p2[k] - p0[k]) / (p2[0] - p0[0]) * h, m2 = (p3[k] - p1[k]) / (p3[0] - p1[0]) * h; return (2 * t3 - 3 * t2 + 1) * p1[k] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[k] + (t3 - t2) * m2; };
  const rx = at(3), rz = at(4), dx = (x - at(1)) / rx, dz = (z - at(2)) / rz, dr = (Math.sqrt(dx * dx + dz * dz) - 1) * Math.min(rx, rz), dy = Math.abs(y - yc);
  return dy > 0 ? (dr > 0 ? Math.sqrt(dr * dr + dy * dy) : dy) : dr;
}

// ---- skeleton ----
const SHOULDER: V3 = [0.165, 1.44, -0.01], UPPER_ARM = 0.28, FOREARM = 0.25;
export const HIP_Y = 0.94, THIGH_LEN = 0.43, SHIN_LEN = 0.425;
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
const BONE = Object.fromEntries(BONE_NAMES.map((n, i) => [n, i])) as Record<string, number>;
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
const TORSO_M: Section[] = [[0.86, 0, -0.012, 0.148, 0.1], [0.94, 0, -0.014, 0.168, 0.118], [1.02, 0, -0.006, 0.158, 0.108], [1.1, 0, 0, 0.146, 0.1], [1.2, 0, 0, 0.156, 0.108], [1.31, 0, 0, 0.17, 0.117], [1.4, 0, -0.01, 0.165, 0.1], [1.46, 0, -0.016, 0.112, 0.074], [1.51, 0, -0.012, 0.064, 0.063], [1.62, 0, -0.004, 0.056, 0.058]];
const TORSO_F: Section[] = [[0.86, 0, -0.012, 0.155, 0.102], [0.94, 0, -0.016, 0.174, 0.12], [1.02, 0, -0.008, 0.152, 0.104], [1.1, 0, 0, 0.124, 0.088], [1.2, 0, 0, 0.132, 0.094], [1.31, 0, 0.002, 0.147, 0.104], [1.4, 0, -0.01, 0.145, 0.088], [1.46, 0, -0.016, 0.095, 0.062], [1.51, 0, -0.012, 0.052, 0.052], [1.62, 0, -0.004, 0.046, 0.049]];
const LEG: Section[] = [[0.06, 0.087, -0.012, 0.033, 0.042], [0.16, 0.087, -0.014, 0.034, 0.041], [0.3, 0.088, -0.016, 0.047, 0.054], [0.4, 0.089, -0.014, 0.052, 0.059], [0.51, 0.09, 0, 0.053, 0.059], [0.66, 0.092, 0.002, 0.067, 0.073], [0.8, 0.094, 0, 0.082, 0.087], [0.93, 0.095, -0.004, 0.088, 0.096]];
const ARM: Section[] = [[0, 0, 0, 0.055, 0.057], [0.09, 0, 0, 0.049, 0.05], [0.2, 0, 0, 0.041, 0.043], [0.28, 0, 0, 0.037, 0.039], [0.34, 0, 0, 0.039, 0.041], [0.44, 0, 0, 0.03, 0.033], [0.53, 0, 0, 0.021, 0.027]];
/** Position along the arm (t) and across it (u, towards the back of the hand) for a point on either side. */
const armT = (ax: number, y: number) => ((ax - SHOULDER[0]) - (y - SHOULDER[1])) * C;
const armU = (ax: number, y: number) => ((ax - SHOULDER[0]) + (y - SHOULDER[1])) * C;
const FINGERS: [number, number, number][] = [[0.028, 0.708, 0.0088], [0.0095, 0.722, 0.0092], [-0.0095, 0.714, 0.0088], [-0.0275, 0.694, 0.0078]];
function handField(t: number, u: number, z: number) {
  let d = egg(t, u, z, 0.585, 0, 0, 0.066, 0.018, 0.045);
  for (const [fz, tip, r] of FINGERS) d = smin(d, rod(t, u, z, [0.615, 0, fz * 0.92], [tip, -0.014, fz], r, r * 0.78), 0.006);
  return smin(d, rod(t, u, z, [0.555, -0.002, 0.03], [0.622, -0.014, 0.066], 0.0125, 0.0088), 0.012);
}
/** Skull and jaw without features: hair is grown as an offset of this shape. */
const skull = (ax: number, y: number, z: number, f: boolean) => smin(egg(ax, y, z, 0, 1.715, -0.012, 0.074, 0.088, 0.094), egg(ax, y, z, 0, 1.655, 0.022, f ? 0.051 : 0.056, 0.076, 0.067), 0.035);
function headField(ax: number, y: number, z: number, f: boolean) {
  let d = skull(ax, y, z, f);
  d = smin(d, ball(ax, y, z, 0, 1.599, 0.063, f ? 0.018 : 0.023), 0.032);
  if (!f) d = smin(d, ball(ax, y, z, 0.043, 1.622, 0.012, 0.014), 0.03);
  d = smin(d, ball(ax, y, z, 0.041, 1.668, 0.055, 0.022), 0.03);
  d = smin(d, rod(ax, y, z, [0.012, 1.704, 0.078], [0.047, 1.701, 0.062], f ? 0.008 : 0.011, f ? 0.007 : 0.01), 0.02);
  d = smax(d, -ball(ax, y, z, 0.031, 1.686, 0.089, 0.0145), 0.012);
  d = smin(d, rod(ax, y, z, [0.018, 1.692, 0.0745], [0.044, 1.6905, 0.0665], 0.0046, 0.004), 0.006);
  d = smin(d, rod(ax, y, z, [0.019, 1.6795, 0.0735], [0.043, 1.68, 0.066], 0.0036, 0.0032), 0.006);
  d = smin(d, rod(ax, y, z, [0, 1.697, 0.081], [0, 1.655, f ? 0.1 : 0.103], 0.0075, f ? 0.0098 : 0.0118), 0.014);
  d = smin(d, ball(ax, y, z, f ? 0.0095 : 0.011, 1.65, 0.092, f ? 0.0068 : 0.008), 0.008);
  const lip = f ? 1.16 : 1;
  d = smin(d, rod(ax, y, z, [0, 1.6285, 0.0875], [0.022, 1.625, 0.0755], 0.0056 * lip, 0.003), 0.007);
  d = smin(d, rod(ax, y, z, [0, 1.6175, 0.086], [0.019, 1.622, 0.0755], 0.0066 * lip, 0.0032), 0.007);
  const ear = smax(egg(ax, y, z, 0.078, 1.676, -0.01, 0.0095, 0.031, 0.019), -egg(ax, y, z, 0.088, 1.678, -0.005, 0.008, 0.018, 0.009), 0.006);
  return smin(d, ear, 0.008);
}
export function bodyField(f: boolean): Sdf {
  const torso = f ? TORSO_F : TORSO_M, slim = f ? 0.86 : 1;
  return (x, y, z) => {
    const ax = Math.abs(x); let d = 10;
    if (y > 0.74) d = loft(torso, x, y, z);
    if (y < 1.14) {
      d = smin(d, loft(LEG, ax, y, z), 0.04);
      if (y < 0.2) d = smin(d, smin(rod(ax, y, z, [0.087, 0.053, -0.04], [0.09, 0.05, 0.05], 0.036, 0.034), rod(ax, y, z, [0.09, 0.046, 0.05], [0.094, 0.041, 0.15], 0.034, 0.024), 0.02), 0.03);
      if (y > 0.8 && z < 0) d = smin(d, ball(ax, y, z, 0.075, 0.93, -0.062, f ? 0.076 : 0.068), 0.05);
    }
    if (y > 1.1 && y < 1.5) d = f ? smin(d, egg(ax, y, z, 0.065, 1.285, 0.076, 0.05, 0.05, 0.046), 0.04) : smin(d, egg(ax, y, z, 0.075, 1.335, 0.07, 0.07, 0.055, 0.036), 0.05);
    if (y > 0.86 && y < 1.6 && ax > 0.05) { const t = armT(ax, y), u = armU(ax, y); d = smin(d, loft(ARM, u / slim, t, (z + 0.01) / slim) * slim, 0.035); if (t > 0.45) d = smin(d, handField(t, u, z + 0.01), 0.014); }
    if (y > 1.48) d = smin(d, headField(ax, y, z, f), 0.03);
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
  for (let k = 0, n = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, n++) val[n] = f(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell);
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
type Paint = (x: number, y: number, z: number, out: THREE.Color) => void;
function toGeometry(p: Patch, paint: Paint, weights: (x: number, y: number, z: number) => [number, number][] = weigh) {
  const n = p.pos.length / 3, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), col = new Float32Array(n * 3), uv = new Float32Array(n * 2), c = new THREE.Color();
  for (let v = 0; v < n; v++) { const x = p.pos[v * 3], y = p.pos[v * 3 + 1], z = p.pos[v * 3 + 2]; weights(x, y, z).forEach(([b, w], k) => { si[v * 4 + k] = b; sw[v * 4 + k] = w; }); paint(x, y, z, c); col[v * 3] = c.r; col[v * 3 + 1] = c.g; col[v * 3 + 2] = c.b; uv[v * 2] = x + z * 0.7; uv[v * 2 + 1] = y; }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(p.pos), 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(p.nor), 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4)); g.setIndex(p.idx); g.computeBoundingSphere(); return g;
}

// ---- body, eyes, brows ----
export function bodyPatch(f: boolean, detail = 1): Patch {
  const d = bodyField(f), isHand = (x: number, y: number) => { const ax = Math.abs(x); return armT(ax, y) > 0.525 && armU(ax, y) > -0.09; };
  const trunk = polygonise(d, [-0.6, -0.02, -0.2], [0.6, 1.6, 0.21], 0.0165 / detail, (x, y) => y < 1.545 && !isHand(x, y));
  const head = polygonise(d, [-0.1, 1.51, -0.125], [0.1, 1.82, 0.13], 0.0056 / detail, (_, y) => y >= 1.54);
  const hand = polygonise(d, [0.5, 0.88, -0.065], [0.71, 1.11, 0.075], 0.0052 / detail, (x, y) => armT(x, y) > 0.518);
  return join([trunk, head, hand, mirror(hand)]);
}
const BASE_SKIN = new THREE.Color(0xb07c5a), LIP = new THREE.Color(0x8a4a42), LASH = new THREE.Color(0x3a2620), PALM = new THREE.Color(0xc79a7c), STUBBLE = new THREE.Color(0x7d5c48);
function skinPaint(f: boolean): Paint {
  return (x, y, z, out) => {
    const ax = Math.abs(x); out.copy(BASE_SKIN).multiplyScalar(1 + Math.sin(x * 61 + y * 37) * Math.sin(y * 53 - z * 41) * 0.03);
    if (y > 1.55 && z > 0.02) {
      const lips = 1 - ease(0.7, 1.15, Math.sqrt((ax / 0.024) ** 2 + ((y - 1.6235) / 0.0105) ** 2)); if (z > 0.07) out.lerp(LIP, lips * (f ? 0.85 : 0.55));
      const lash = 1 - ease(0.5, 1, Math.sqrt(((ax - 0.031) / 0.016) ** 2 + ((y - 1.6895) / 0.004) ** 2)); if (z > 0.06) out.lerp(LASH, lash * (f ? 0.8 : 0.5));
      if (!f) out.lerp(STUBBLE, 0.4 * (1 - ease(1.625, 1.655, y)) * ease(1.575, 1.595, y) * (1 - lips));
    }
    const t = armT(ax, y), u = armU(ax, y); if (t > 0.54 && u < -0.004 && u > -0.05) out.lerp(PALM, 0.7);
  };
}
const onHead = (): [number, number][] => [[BONE.Head, 1]];
function eyesPatch() {
  const p: Patch = { pos: [], nor: [], idx: [] }, colours: number[] = [], white = new THREE.Color(0xe9e4dc), iris = new THREE.Color(0x3b2415), pupil = new THREE.Color(0x050404);
  for (const cx of [0.031, -0.031]) {
    const g = new THREE.SphereGeometry(0.0125, 22, 26); g.rotateX(PI / 2); const base = p.pos.length / 3, a = g.getAttribute("position"), n = g.getAttribute("normal");
    for (let v = 0; v < a.count; v++) { p.pos.push(a.getX(v) + cx, a.getY(v) + 1.686, a.getZ(v) + 0.0655); p.nor.push(n.getX(v), n.getY(v), n.getZ(v)); const ang = Math.acos(clamp(n.getZ(v), -1, 1)), c = ang < 0.2 ? pupil : ang < 0.5 ? iris : white; colours.push(c.r, c.g, c.b); }
    for (const i of Array.from(g.getIndex()!.array)) p.idx.push(i + base);
    g.dispose();
  }
  const geo = toGeometry(p, (_x, _y, _z, o) => { o.setRGB(1, 1, 1); }, onHead); geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(colours), 3)); return geo;
}
/** Eyebrows: thin strips laid on the real brow surface. */
function browsPatch(f: boolean) {
  const d = bodyField(f), p: Patch = { pos: [], nor: [], idx: [] }, front = (x: number, y: number) => { let z = 0.13; for (let i = 0; i < 40; i++) { const h = d(x, y, z); if (h < 0.0002) break; z -= h * 0.8; } return z; };
  for (const s of [1, -1]) {
    const base = p.pos.length / 3, n = 9;
    for (let i = 0; i < n; i++) { const k = i / (n - 1), x = s * (0.0135 + 0.036 * k), mid = 1.7045 + 0.0055 * Math.sin(k * 2.2) - 0.002 * k, half = (f ? 0.0022 : 0.0036) * (1 - 0.65 * k * k); for (const e of [-1, 1]) { const y = mid + e * half, g = [0, 0, 0], z = front(x, y); gradient(d, x, y, z, g); p.pos.push(x + g[0] * 0.0012, y + g[1] * 0.0012, z + g[2] * 0.0012); p.nor.push(g[0], g[1], g[2]); } }
    for (let i = 0; i + 1 < n; i++) { const a = base + i * 2; if (s > 0) p.idx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1); else p.idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  }
  return toGeometry(p, (_x, _y, _z, o) => { o.setHex(0x17100c); }, onHead);
}

// ---- hair ----
/** Lowest point hair grows from, by how far forward the point is: high on the forehead, above the ears, down to the nape. */
const hairline = (z: number) => 1.625 + (1.688 - 1.625) * ease(-0.07, -0.03, z) + (1.748 - 1.688) * ease(0, 0.055, z);
const strands = (x: number, y: number, z: number, n: number) => Math.sin(Math.atan2(x, z + 0.012) * n + y * 40) * 0.5 + Math.sin(Math.atan2(x, z + 0.012) * n * 2.3 + 1.7) * 0.5;
const HAIR_FALL: Section[] = [[1.34, 0, -0.142, 0.07, 0.014], [1.42, 0, -0.138, 0.086, 0.021], [1.52, 0, -0.112, 0.09, 0.03], [1.62, 0, -0.082, 0.088, 0.036], [1.72, 0, -0.06, 0.078, 0.042]];
export const HAIR_STYLES: Record<string, { field: Sdf; min: V3; max: V3 }> = {
  Hair_Buzzed: { field: (x, y, z) => smax(skull(Math.abs(x), y, z, false) - 0.0055, hairline(z) - y, 0.006), min: [-0.1, 1.6, -0.13], max: [0.1, 1.83, 0.12] },
  Hair_SimpleParted: { field: (x, y, z) => { const lift = 0.009 + 0.017 * ease(1.71, 1.79, y) + 0.006 * ease(0, 0.06, z), part = 0.008 * Math.exp(-(((x - 0.03) / 0.006) ** 2)) * ease(1.76, 1.79, y); return smax(skull(Math.abs(x), y, z, false) - lift + part - strands(x, y, z, 26) * 0.0016, hairline(z) - 0.004 - y, 0.008); }, min: [-0.115, 1.59, -0.145], max: [0.115, 1.85, 0.135] },
  Hair_Long: { field: (x, y, z) => { const ax = Math.abs(x), part = 0.007 * Math.exp(-((x / 0.005) ** 2)) * ease(1.75, 1.78, y), cap = smax(skull(ax, y, z, true) - 0.0135 + part, hairline(z) - 0.008 - y, 0.01), fall = loft(HAIR_FALL, x, y, z), lock = rod(ax, y, z, [0.074, 1.7, 0.018], [0.082, 1.56, 0.002], 0.013, 0.012); return smin(smin(cap, fall, 0.03), lock, 0.02) - strands(x, y, z, 24) * 0.0018; }, min: [-0.13, 1.3, -0.2], max: [0.13, 1.84, 0.13] },
  Hair_Buns: { field: (x, y, z) => smin(smax(skull(Math.abs(x), y, z, true) - 0.011, hairline(z) - 0.006 - y, 0.01), ball(x, y, z, 0, 1.7, -0.135, 0.041), 0.016) - strands(x, y, z, 30) * 0.0012, min: [-0.11, 1.59, -0.2], max: [0.11, 1.84, 0.13] },
  Hair_Beard: { field: (x, y, z) => { const ax = Math.abs(x), top = 1.632 + 0.05 * ease(0.045, 0.062, ax); return smax(smax(headField(ax, y, z, false) - 0.0045, y - top, 0.006), Math.max(0.0125 - Math.sqrt((ax * 0.55) ** 2 + (y - 1.6235) ** 2), 1.578 - y, -0.012 - z), 0.004); }, min: [-0.09, 1.56, -0.03], max: [0.09, 1.7, 0.13] },
};
const hairWeights = (_x: number, y: number, z: number): [number, number][] => { const tail = z < -0.05 ? 1 - ease(1.45, 1.6, y) : 0; if (tail <= 0.001) return [[BONE.Head, 1]]; return tail > 0.5 ? [[BONE.spine_03, tail], [BONE.Head, 1 - tail]] : [[BONE.Head, 1 - tail], [BONE.spine_03, tail]]; };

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
export interface Gait { time: number; speed: number; stance: number; drop: number; bob: number; raise: number; heel: number; arm: number; elbow: number; lean: number }
export const GAITS: Record<string, Gait> = {
  Walk_Loop: { time: 1, speed: 0.975, stance: 0.6, drop: 0.042, bob: 0.012, raise: 0.05, heel: 0.05, arm: 0.42, elbow: 0.22, lean: 0.03 },
  Jog_Fwd_Loop: { time: 0.6, speed: 5.357, stance: 0.24, drop: 0.11, bob: -0.028, raise: 0.24, heel: 0.07, arm: 0.75, elbow: 1.35, lean: 0.13 },
  Sprint_Loop: { time: 0.46, speed: 8.25, stance: 0.2, drop: 0.12, bob: -0.03, raise: 0.34, heel: 0.08, arm: 1.05, elbow: 1.5, lean: 0.24 },
};
/** Ankle path for one foot: on the ground it moves back at exactly the clip's ground speed, so the shoe never slides. */
export function footPath(g: Gait, phase: number) {
  const p = ((phase % 1) + 1) % 1, span = g.speed * g.time * g.stance;
  if (p < g.stance) { const q = p / g.stance, off = ease(0.62, 1, q); return { z: span * (0.5 - q), y: g.heel * off, pitch: -0.2 * (1 - ease(0, 0.18, q)) + 0.55 * off, grounded: true }; }
  const q = (p - g.stance) / (1 - g.stance); return { z: span * (ease(0, 1, q) - 0.5), y: g.heel * (1 - q) ** 2 + g.raise * Math.sin(PI * q) * (1 - 0.35 * q), pitch: 0.55 * (1 - ease(0, 0.55, q)) - 0.2 * ease(0.5, 1, q), grounded: false };
}
function gaitPose(g: Gait, k: number): Pose {
  const lift = -g.drop + g.bob * Math.cos(4 * PI * (k - g.stance / 2)), leg = (ph: number) => { const f = footPath(g, ph); return legFor(0.085 + f.y - (HIP_Y + lift), f.z, f.pitch); }, l = leg(k), r = leg(k + 0.5), c = Math.cos(2 * PI * k);
  return { lift, tilt: [g.lean * 0.4, -0.09 * c, 0], spine: [g.lean * 0.6, 0.16 * c, 0], head: [-g.lean * 0.7, -0.06 * c, 0], armL: [-g.arm * c, 0.1, 0.12], armR: [g.arm * c, 0.1, 0.12], elbowL: g.elbow - 0.15 * c, elbowR: g.elbow + 0.15 * c, hipL: l.hip + g.lean * 0.4, kneeL: l.knee, footL: l.foot, hipR: r.hip + g.lean * 0.4, kneeR: r.knee, footR: r.foot, grip: g.elbow > 1 ? 0.9 : 0.4 };
}
const wave = (k: number, n = 1, off = 0) => Math.sin(2 * PI * (k * n + off));
const SEAT: Pose = { lift: -0.42, hipL: 1.5, hipR: 1.5, kneeL: 1.5, kneeR: 1.5, splay: 0.09 };
const breathe = (k: number, extra: Pose = {}): Pose => ({ lift: -0.004, spine: [0.012 * wave(k), 0, 0], chest: [-0.02 * wave(k), 0, 0], head: [0.01 * wave(k, 1, 0.2), 0, 0], armL: [0.02 * wave(k), 0.1, 0.1], armR: [0.02 * wave(k), 0.1, 0.1], hipL: 0.04, kneeL: 0.08, footL: 0.04, hipR: 0.03, kneeR: 0.06, footR: 0.03, ...extra });
const CLIPS: Record<string, [number, (k: number) => Pose]> = {
  Idle_Loop: [4, k => breathe(k)],
  Idle_Talking_Loop: [3.2, k => breathe(k, { armL: [0.35 + 0.12 * wave(k, 2), 0.16, 0.5], elbowL: 1.25 + 0.3 * wave(k, 3), armR: [0.4 + 0.15 * wave(k, 2, 0.3), 0.18, 0.4], elbowR: 1.35 + 0.35 * wave(k, 2, 0.55), head: [0.05 * wave(k, 2), 0.12 * wave(k), 0.03 * wave(k, 3)], grip: 0.2 })],
  Jump_Loop: [0.8, k => ({ hipL: 0.85, kneeL: 1.2, footL: 0.3, hipR: 0.2, kneeR: 0.55, footR: 0.4, armL: [0.9 + 0.08 * wave(k), 0.5, 0], armR: [0.7 - 0.08 * wave(k), 0.6, 0], elbowL: 0.6, elbowR: 0.6, spine: [0.12, 0, 0] })],
  Sitting_Idle_Loop: [4, k => ({ ...SEAT, spine: [0.04 + 0.012 * wave(k), 0, 0], armL: [0.55, 0.12, 0.3], armR: [0.55, 0.12, 0.3], elbowL: 0.75, elbowR: 0.75, head: [0, 0.06 * wave(k), 0] })],
  Driving_Loop: [3, k => ({ ...SEAT, hipL: 1.42, hipR: 1.42, kneeL: 1.2, kneeR: 1.2, spine: [0.05, 0.02 * wave(k), 0], armL: [1.05 + 0.03 * wave(k), 0.12, 0.12], armR: [1.05 - 0.03 * wave(k), 0.12, 0.12], elbowL: 0.55, elbowR: 0.55, grip: 1.1 })],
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
function rig(meshes: [string, THREE.BufferGeometry, THREE.Material][], scale: number): HumanAsset {
  const scene = new THREE.Group(), figure = new THREE.Group(); figure.name = "Figure"; const bones = makeBones(); figure.add(bones[0]); figure.updateMatrixWorld(true); const skeleton = new THREE.Skeleton(bones);
  for (const [name, geo, material] of meshes) { const m = new THREE.SkinnedMesh(geo, material); m.name = name; m.frustumCulled = false; figure.add(m); m.bind(skeleton, new THREE.Matrix4()); }
  figure.scale.setScalar(scale); scene.add(figure); return { scene, scenes: [scene], animations: [] };
}
function makeBody(f: boolean) {
  const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), eye = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12 }), brow = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
  return rig([["Body", toGeometry(bodyPatch(f), skinPaint(f)), skin], ["Eyes", eyesPatch(), eye], ["Eyebrows", browsPatch(f), brow]], f ? 0.945 : 1);
}
function makeHair() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
  return rig(Object.entries(HAIR_STYLES).map(([name, h]): [string, THREE.BufferGeometry, THREE.Material] => [name, toGeometry(polygonise(h.field, h.min, h.max, 0.0072), (x, y, z, o) => { o.setScalar(0.42 + 0.1 * strands(x, y, z, 34)); }, hairWeights), material]), 1);
}
let built: HumanAssets | null = null;
/** Everything the character system needs, generated once and shared. */
export function humanAssets(): HumanAssets { return (built ??= { female: makeBody(true), male: makeBody(false), hair: makeHair(), anims: { scene: new THREE.Group(), scenes: [], animations: makeClips() } }); }
