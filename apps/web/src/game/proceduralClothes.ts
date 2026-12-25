/**
 * Clothes cut from maths. Each garment is a loose surface around the body (its own wider cross-sections, with folds),
 * trimmed at hem, cuffs and neckline and skinned to the same skeleton; fabrics are woven into small tiling textures.
 * No model or image files are loaded.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BONE, armT, armU, ball, bodyField, ease, frontZ, loft, polygonise, rod, smax, smin, strip, toGeometry, weigh, type Paint, type Patch, type Sdf, type Section, type V3, type Weights } from "./proceduralHuman";
import { tileFbm, tileNoise } from "./proceduralTextures";

export type TopCut = "tee" | "shirt" | "fullshirt" | "tucked" | "kurta" | "kurti" | "jacket" | "blouse";
export type BottomCut = "jeans" | "leggings" | "cargo" | "palazzo" | "salwar" | "saree";
export type ShoeCut = "std" | "boots" | "juttis";
export type BandCut = "dupatta" | "pallu" | "strap" | "straps" | "belt";

// ---- cross-sections, looser than the body in proceduralHuman.ts ----
const BODICE_M: Section[] = [[0.82, 0, -0.008, 0.2, 0.153], [0.95, 0, -0.009, 0.198, 0.15], [1.08, 0, -0.002, 0.178, 0.131], [1.2, 0, 0, 0.174, 0.127], [1.31, 0, 0, 0.181, 0.13], [1.39, 0, -0.01, 0.17, 0.113], [1.445, 0, -0.018, 0.122, 0.089], [1.485, 0, -0.02, 0.082, 0.076], [1.55, 0, -0.016, 0.066, 0.066]];
const BODICE_F: Section[] = [[0.82, 0, -0.01, 0.204, 0.156], [0.95, 0, -0.012, 0.2, 0.151], [1.06, 0, -0.004, 0.163, 0.12], [1.14, 0, 0.002, 0.143, 0.108], [1.24, 0, 0.006, 0.152, 0.121], [1.3, 0, 0.007, 0.159, 0.13], [1.39, 0, -0.008, 0.148, 0.1], [1.445, 0, -0.018, 0.104, 0.076], [1.485, 0, -0.02, 0.07, 0.064], [1.55, 0, -0.016, 0.055, 0.057]];
const SKIRT: Section[] = [[0.4, 0, -0.006, 0.252, 0.202], [0.56, 0, -0.006, 0.238, 0.187], [0.7, 0, -0.007, 0.222, 0.172]];
const SLEEVE: Section[] = [[-0.065, 0, 0, 0.02, 0.02], [-0.03, 0, 0, 0.055, 0.057], [0.025, 0.002, 0, 0.068, 0.07], [0.12, 0, 0, 0.066, 0.067], [0.22, 0, 0, 0.063, 0.063], [0.32, 0, 0, 0.056, 0.056], [0.44, 0, 0, 0.046, 0.047], [0.52, 0, 0, 0.038, 0.041], [0.56, 0, 0, 0.036, 0.039]];
/** Women's sleeves are cut closer to the shoulder. */
const SLEEVE_F: Section[] = [[-0.065, 0, 0, 0.02, 0.02], [-0.03, 0, 0, 0.053, 0.056], [0.025, 0.001, 0, 0.0635, 0.067], [0.12, 0, 0, 0.0605, 0.063], [0.22, 0, 0, 0.057, 0.0585], [0.32, 0, 0, 0.0525, 0.0535], [0.44, 0, 0, 0.0445, 0.0455], [0.52, 0, 0, 0.038, 0.041], [0.56, 0, 0, 0.036, 0.039]];
const HIPS: Section[] = [[0.79, 0, -0.004, 0.045, 0.05], [0.83, 0, -0.008, 0.115, 0.092], [0.885, 0, -0.013, 0.168, 0.122], [0.95, 0, -0.015, 0.183, 0.133], [1.01, 0, -0.009, 0.174, 0.123], [1.06, 0, -0.004, 0.162, 0.113]];
const LEGS: Record<"jeans" | "fitted" | "salwar" | "palazzo", Section[]> = {
  jeans: [[0.02, 0.088, -0.0135, 0.0595, 0.079], [0.075, 0.088, -0.0135, 0.0585, 0.0775], [0.12, 0.088, -0.0135, 0.0545, 0.0655], [0.3, 0.088, -0.015, 0.058, 0.067], [0.42, 0.089, -0.012, 0.064, 0.072], [0.51, 0.09, 0, 0.065, 0.071], [0.66, 0.092, 0.001, 0.078, 0.085], [0.8, 0.094, 0, 0.091, 0.099], [0.9, 0.094, -0.002, 0.092, 0.105], [0.98, 0.086, -0.002, 0.07, 0.086], [1.05, 0.07, 0, 0.02, 0.03]],
  fitted: [[0.02, 0.088, -0.01, 0.056, 0.064], [0.12, 0.088, -0.012, 0.053, 0.06], [0.3, 0.088, -0.015, 0.058, 0.067], [0.42, 0.089, -0.012, 0.064, 0.072], [0.51, 0.09, 0, 0.065, 0.071], [0.66, 0.092, 0.001, 0.078, 0.085], [0.8, 0.094, 0, 0.091, 0.099], [0.9, 0.094, -0.002, 0.092, 0.105], [0.98, 0.086, -0.002, 0.07, 0.086], [1.05, 0.07, 0, 0.02, 0.03]],
  salwar: [[0.055, 0.09, -0.01, 0.045, 0.052], [0.1, 0.094, -0.01, 0.07, 0.078], [0.3, 0.1, -0.01, 0.092, 0.102], [0.5, 0.101, -0.002, 0.095, 0.105], [0.7, 0.099, 0, 0.094, 0.106], [0.85, 0.096, 0, 0.093, 0.106], [0.95, 0.088, -0.002, 0.076, 0.092], [1.04, 0.07, 0, 0.02, 0.03]],
  palazzo: [[0.03, 0.118, 0, 0.112, 0.132], [0.3, 0.106, -0.004, 0.1, 0.115], [0.55, 0.099, 0, 0.094, 0.104], [0.75, 0.096, 0, 0.092, 0.103], [0.88, 0.094, -0.002, 0.092, 0.106], [0.97, 0.086, -0.002, 0.072, 0.09], [1.05, 0.07, 0, 0.02, 0.03]],
};
const SAREE: Section[] = [[0.02, 0, -0.004, 0.2, 0.178], [0.25, 0, -0.004, 0.19, 0.166], [0.5, 0, -0.004, 0.188, 0.16], [0.7, 0, -0.006, 0.194, 0.157], [0.86, 0, -0.011, 0.198, 0.148], [0.96, 0, -0.014, 0.189, 0.138], [1.05, 0, -0.006, 0.16, 0.117]];
const LEAF: Section[] = [[1.5, 0, -0.018, 0.107, 0.1], [1.525, 0, -0.018, 0.091, 0.087], [1.55, 0, -0.017, 0.0755, 0.074], [1.565, 0, -0.016, 0.072, 0.071]];
const BAND: Section[] = [[1.5, 0, -0.018, 0.08, 0.077], [1.53, 0, -0.017, 0.073, 0.071], [1.56, 0, -0.016, 0.07, 0.069]];

// ---- folds ----
/** Gathers at the waist, pulls from the armpit, hanging pleats below the hip. Positive lifts the cloth. */
function folds(x: number, y: number, z: number) {
  const a = Math.atan2(x, z + 0.01), ax = Math.abs(x);
  const waist = 0.0034 * Math.sin(y * 74 + 2.2 * Math.sin(a * 3 + 1) + x * 9) * ease(0.84, 0.92, y) * (1 - ease(1.12, 1.24, y));
  const pull = 0.0028 * Math.sin((y - ax * 0.9) * 64 + Math.sin(z * 20)) * ease(1.16, 1.26, y) * (1 - ease(1.36, 1.43, y)) * ease(0.05, 0.12, ax);
  return waist * 0.8 + pull + 0.0075 * Math.sin(a * 11 + Math.sin(a * 3) * 1.4) * (1 - ease(0.6, 0.92, y));
}
const crush = (t: number, z: number) => 0.0026 * Math.sin(t * 92 + 2 * Math.sin(z * 55)) * (Math.exp(-(((t - 0.29) / 0.075) ** 2)) + 0.5 * ease(0.4, 0.5, t));
const legFolds = (ax: number, y: number, z: number) => { const a = Math.atan2(ax - 0.09, z); return 0.0034 * Math.sin(y * 96 + 2 * Math.sin(a + 1)) * (1 - ease(0.09, 0.24, y)) + 0.0026 * Math.sin(y * 82 + 1.6 * Math.sin(a * 2)) * Math.exp(-(((y - 0.5) / 0.075) ** 2)) + 0.003 * Math.sin((y + ax * 0.8) * 70) * ease(0.78, 0.86, y) * (1 - ease(0.93, 0.98, y)); };
/** Folds shade themselves: a little darker in the hollows, lighter on the ridges. */
const shaded = (fold: (x: number, y: number, z: number) => number): Paint => (x, y, z, o) => { o.setScalar(Math.min(1.05, Math.max(0.72, 0.97 + fold(x, y, z) * 34))); };
const flat = (v: number): Paint => (_x, _y, _z, o) => { o.setScalar(v); };

// ---- weights and texture coordinates ----
/** Below the hip a skirt follows both thighs, shared smoothly across the middle so it stretches instead of tearing. */
const skirtWeights: Weights = (x, y, z) => {
  if (y > 0.97 || Math.abs(x) > 0.28) return weigh(x, y, z);
  const left = ease(-0.075, 0.075, x), hip = 0.12 + 0.88 * ease(0.74, 0.97, y), calf = (1 - ease(0.4, 0.6, y)) * 0.85, leg = 1 - hip;
  const all: [number, number][] = [[BONE.pelvis, hip], [BONE.thigh_l, leg * (1 - calf) * left], [BONE.thigh_r, leg * (1 - calf) * (1 - left)], [BONE.calf_l, leg * calf * left], [BONE.calf_r, leg * calf * (1 - left)]];
  const top = all.filter(e => e[1] > 0.001).sort((p, q) => q[1] - p[1]).slice(0, 4), sum = top.reduce((n, e) => n + e[1], 0); return top.map(([b, w]): [number, number] => [b, w / sum]);
};
/** Metres of cloth: around the body and down it, or around and along a sleeve. */
const clothUv = (x: number, y: number, z: number): [number, number] => { const ax = Math.abs(x), t = armT(ax, y), u = armU(ax, y); return t > 0.05 && ax > 0.17 && u > -0.1 ? [Math.abs(Math.atan2(z + 0.01, u)) * 0.06 + 0.3, t] : [Math.abs(Math.atan2(x, z + 0.01)) * 0.165, y]; };
const legUv = (x: number, y: number, z: number): [number, number] => [Math.abs(Math.atan2(z, Math.abs(x) - 0.09)) * 0.075, y];

/** Cut a mesh exactly along the line where the limit is zero, so hems, cuffs, collars and necklines are clean curves. */
export function trim(p: Patch, limit: Sdf): Patch {
  const n = p.pos.length / 3, l = new Float64Array(n), pos = p.pos.slice(), nor = p.nor.slice(), idx: number[] = [], cuts = new Map<number, number>();
  for (let v = 0; v < n; v++) l[v] = limit(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
  const cut = (a: number, b: number) => {
    const lo = Math.min(a, b), hi = Math.max(a, b), key = lo * n + hi, hit = cuts.get(key); if (hit !== undefined) return hit;
    const t = l[lo] / (l[lo] - l[hi]), v = pos.length / 3, m = [0, 1, 2].map(k => nor[lo * 3 + k] + (nor[hi * 3 + k] - nor[lo * 3 + k]) * t), len = Math.sqrt(m[0] ** 2 + m[1] ** 2 + m[2] ** 2) || 1;
    for (let k = 0; k < 3; k++) { pos.push(pos[lo * 3 + k] + (pos[hi * 3 + k] - pos[lo * 3 + k]) * t); nor.push(m[k] / len); }
    cuts.set(key, v); return v;
  };
  for (let i = 0; i < p.idx.length; i += 3) {
    const t = [p.idx[i], p.idx[i + 1], p.idx[i + 2]], inside = t.map(v => l[v] < 0), k = inside.filter(Boolean).length;
    if (k === 3) idx.push(t[0], t[1], t[2]); if (k === 0 || k === 3) continue;
    const odd = inside.indexOf(k === 1), a = t[odd], b = t[(odd + 1) % 3], c = t[(odd + 2) % 3], ab = cut(a, b), ac = cut(a, c);
    if (k === 1) idx.push(a, ab, ac); else idx.push(ab, b, c, ab, c, ac);
  }
  const map = new Int32Array(pos.length / 3).fill(-1), out: Patch = { pos: [], nor: [], idx: [] };
  for (const v of idx) { if (map[v] < 0) { map[v] = out.pos.length / 3; for (let k = 0; k < 3; k++) { out.pos.push(pos[v * 3 + k]); out.nor.push(nor[v * 3 + k]); } } out.idx.push(map[v]); }
  return out;
}
/** An open piece of cloth: the outer surface, kept only where the limit is negative. */
const sheet = (outer: Sdf, limit: Sdf, min: V3, max: V3, cell: number): Patch => trim(polygonise(outer, min, max, cell, (x, y, z) => limit(x, y, z) < cell * 1.8), limit);
/** The least distance (m) cloth keeps from the skin. */
export const CLEAR = 0.0085;

// ---- tops ----
interface TopSpec { hem: number; cuff: number; loose: number; neck: number; dip: number; collar: "leaf" | "band" | "none"; placket: number; skirt: boolean }
export const TOP_CUTS: Record<TopCut, TopSpec> = {
  tee: { hem: 0.87, cuff: 0.2, loose: 0.002, neck: 0.077, dip: 0.012, collar: "none", placket: 0, skirt: false },
  shirt: { hem: 0.85, cuff: 0.225, loose: 0.006, neck: 0.072, dip: 0.014, collar: "leaf", placket: 0.875, skirt: false },
  fullshirt: { hem: 0.85, cuff: 0.525, loose: 0.006, neck: 0.072, dip: 0.014, collar: "leaf", placket: 0.875, skirt: false },
  tucked: { hem: 1.005, cuff: 0.225, loose: -0.014, neck: 0.072, dip: 0.014, collar: "leaf", placket: 1.03, skirt: false },
  kurta: { hem: 0.55, cuff: 0.525, loose: 0.012, neck: 0.07, dip: 0.004, collar: "band", placket: 1.22, skirt: true },
  kurti: { hem: 0.6, cuff: 0.36, loose: 0.003, neck: 0.076, dip: 0.022, collar: "none", placket: 1.27, skirt: true },
  jacket: { hem: 0.92, cuff: 0.535, loose: 0.018, neck: 0.076, dip: 0.02, collar: "leaf", placket: 0.94, skirt: false },
  blouse: { hem: 1.135, cuff: 0.15, loose: -0.006, neck: 0.08, dip: 0.018, collar: "none", placket: 0, skirt: false },
};
function bodice(f: boolean, loose: number, skirt: boolean, clear = CLEAR): Sdf {
  const skin = bodyField(f);
  const rows = [...(skirt ? SKIRT : []), ...(f ? BODICE_F : BODICE_M)], slim = f ? 0.87 : 1, arm = f ? SLEEVE_F : SLEEVE;
  return (x, y, z) => {
    const ax = Math.abs(x); let d = loft(rows, x, y, z) - loose;
    if (y > 1.22 && y < 1.64) d = smin(d, rod(ax, y, z, [0.035, 1.482, -0.022], [0.155, 1.442, -0.012], 0.05 * slim + loose / 2, 0.059 * slim + loose / 2), 0.04);
    if (y > 0.84 && y < 1.64 && ax > 0.05) { const t = armT(ax, y), u = armU(ax, y); d = smin(d, loft(arm, u / slim, t, (z + 0.01) / slim) * slim - loose * 0.6 - crush(t, z), 0.028); }
    return smin(d - folds(x, y, z), skin(x, y, z) - clear, 0.012);
  };
}
/** On the arm rather than on the side of the body or a wide skirt. */
const onArm = (ax: number, y: number) => ax > 0.2 && armU(ax, y) > -0.115;
const neckHole = (x: number, y: number, z: number, r: number, dip: number) => y > 1.36 ? r + dip * ease(0.01, 0.075, z) * (1 - ease(0.03, 0.09, Math.abs(x))) - Math.sqrt(x * x + (z + 0.018) ** 2) : -1;
function makeTop(cut: TopCut, f: boolean, detail: number) {
  const s = TOP_CUTS[cut], outer = bodice(f, s.loose, s.skirt), slim = f ? 0.85 : 1, weights = s.skirt ? skirtWeights : weigh, parts: THREE.BufferGeometry[] = [];
  const limit: Sdf = (x, y, z) => { const ax = Math.abs(x); return Math.max(s.hem - y, y - 1.56, neckHole(x, y, z, s.neck * (f ? 0.92 : 1), s.dip), onArm(ax, y) ? armT(ax, y) - s.cuff : -1); };
  const reach = 0.165 + s.cuff * 0.7072 + 0.085;
  parts.push(toGeometry(sheet(outer, limit, [-reach, s.hem - 0.03, -0.25], [reach, 1.58, 0.25], 0.0135 / detail), shaded((x, y, z) => folds(x, y, z) + (Math.abs(x) > 0.2 ? crush(armT(Math.abs(x), y), z) : 0)), weights, clothUv));
  if (s.collar !== "none") {
    const leaf = s.collar === "leaf", rows = leaf ? LEAF : BAND, lower = (z: number) => z + 0;
    const at = (y: number, z: number) => y + 0.036 * ease(-0.01, 0.065, lower(z)); // the collar sits lower at the throat
    parts.push(toGeometry(sheet((x, y, z) => loft(rows, x / slim, at(y, z), z / slim) * slim, (x, y, z) => { const c = at(y, z); return Math.max(c - 1.557, (leaf ? 1.512 : 1.52) - c, z > 0.01 ? (leaf ? 0.005 + (1.557 - c) * 0.5 : 0.007) - Math.abs(x) : -1); }, [-0.12, 1.44, -0.13], [0.12, 1.575, 0.1], 0.0082 / detail), flat(1.02), weigh, clothUv));
  }
  if (s.placket) {
    let open = 1.5; while (open > 1.3 && limit(0, open, frontZ(outer, 0, open)) > -0.002) open -= 0.002; // start exactly at the neckline
    const band: Patch = { pos: [], nor: [], idx: [] }, n = 26, half = cut === "kurti" ? 0.022 : 0.015;
    strip(outer, Array.from({ length: n }, (_, i): [number, number, number] => [0, open + (s.placket - open) * i / (n - 1), half]), 0.0018, band, "x"); parts.push(toGeometry(band, flat(cut === "kurti" ? 1.35 : 0.9), weights, clothUv));
    if (cut !== "jacket") { const dots: Patch = { pos: [], nor: [], idx: [] }; for (let y = open - 0.03; y > s.placket + 0.02; y -= cut === "kurti" ? 0.035 : 0.085) { const z = frontZ(outer, 0, y) + 0.0045, b = dots.pos.length / 3; dots.pos.push(0, y, z + 0.001); dots.nor.push(0, 0, 1); for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; dots.pos.push(Math.cos(a) * 0.0058, y + Math.sin(a) * 0.0058, z - 0.002); dots.nor.push(Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.7); dots.idx.push(b, b + 1 + k, b + 1 + (k + 1) % 8); } } if (dots.idx.length) parts.push(toGeometry(dots, flat(0.5), weights, clothUv)); }
  }
  return mergeGeometries(parts)!;
}

/**
 * Where clothes hide the skin, a few centimetres inside every edge. That skin is not drawn at all, so it can never show
 * through cloth however a person bends.
 */
export function hides(top: TopCut, f: boolean) {
  const s = TOP_CUTS[top], edge = 0.03, neck = s.neck * (f ? 0.92 : 1);
  return (x: number, y: number, z: number) => {
    const ax = Math.abs(x), arm = onArm(ax, y); if (!arm && y > 0.2 && y < 1) return true;
    return y > s.hem + edge && y < 1.56 && neckHole(x, y, z, neck, s.dip) < -edge && (!arm || armT(ax, y) < s.cuff - edge);
  };
}

// ---- trousers, salwar, saree ----
function makeBottom(cut: BottomCut, f: boolean, detail: number) {
  const skin = bodyField(f), clearOf = (d: number, x: number, y: number, z: number) => y > 0.13 ? smin(d, skin(x, y, z) - CLEAR * 0.8, 0.012) : d;
  if (cut === "saree") {
    // wrapped cloth: loose diagonal folds all round, a fan of pleats at the front
    const fold = (x: number, y: number, z: number) => { const a = Math.atan2(x, z), front = ease(0.02, 0.08, z) * (1 - ease(0.05, 0.085, Math.abs(x - 0.01))); return (0.007 * Math.cos((x - 0.01) * 165) * front + 0.005 * Math.sin(a * 5 + y * 7) * (1 - front)) * (1 - ease(0.82, 1, y)); };
    return toGeometry(sheet((x, y, z) => clearOf(loft(SAREE, x, y, z) - fold(x, y, z), x, y, z), (x, y) => Math.max(y - 1.05, 0.028 - y, Math.abs(x) - 0.26), [-0.28, 0, -0.24], [0.28, 1.08, 0.24], 0.0128 / detail), shaded(fold), skirtWeights, clothUv);
  }
  const rows = cut === "salwar" ? LEGS.salwar : cut === "palazzo" ? LEGS.palazzo : cut === "leggings" ? LEGS.fitted : LEGS.jeans, loose = cut === "cargo" ? 0.013 : cut === "leggings" ? -0.0065 : cut === "jeans" ? 0 : 0.002, hem = cut === "salwar" ? 0.07 : cut === "leggings" ? 0.085 : cut === "palazzo" ? 0.034 : 0.058, wide = cut === "palazzo" || cut === "salwar";
  const fold = (x: number, y: number, z: number) => legFolds(Math.abs(x), y, z) * (cut === "leggings" ? 0.35 : 1) + (wide ? 0.005 * Math.sin(Math.atan2(Math.abs(x) - 0.1, z) * 7) * (1 - ease(0.7, 0.9, y)) : 0);
  const outer: Sdf = (x, y, z) => { const ax = Math.abs(x); let d = loft(rows, ax, y, z) - loose; if (y > 0.68) d = smin(d, loft(HIPS, x, y, z) - loose * 0.4, 0.032); if (cut === "cargo" && y > 0.4 && y < 0.8) d = smin(d, Math.max(Math.abs(ax - 0.168) - 0.022, Math.abs(y - 0.6) - 0.075, Math.abs(z) - 0.06), 0.012); return clearOf(d - fold(x, y, z), x, y, z); };
  return toGeometry(sheet(outer, (x, y) => Math.max(y - 1.034, hem - y, Math.abs(x) - 0.245), [-0.27, 0, -0.19], [0.27, 1.065, 0.18], 0.0135 / detail), shaded(fold), weigh, legUv);
}

// ---- cloth and straps worn over a top ----
function makeBand(kind: BandCut, cut: TopCut, f: boolean, detail: number) {
  const s = TOP_CUTS[cut], lift = kind === "dupatta" || kind === "pallu" ? 0.013 : kind === "belt" ? 0.007 : 0.0105, base = bodice(f, Math.max(0, s.loose) + lift, true, CLEAR + lift), skin = bodyField(f);
  const ripple = (x: number, y: number, z: number) => kind === "dupatta" || kind === "pallu" ? 0.004 * Math.sin((y - x * 0.9) * 95 + z * 20) : 0;
  const outer: Sdf = kind === "belt" ? (x, y, z) => Math.min(loft(HIPS, x, y, z), loft(f ? BODICE_F : BODICE_M, x, y, z) + 0.012, skin(x, y, z) - 0.009) - 0.007 : (x, y, z) => base(x, y, z) - ripple(x, y, z);
  const limits: Record<BandCut, Sdf> = {
    belt: (_x, y) => Math.max(y - 1.043, 1.003 - y),
    straps: (x, y, z) => Math.max(Math.abs(Math.abs(x) - 0.092) - 0.021, 1.1 - y, -0.075 - z),
    strap: (x, y) => Math.max(Math.abs(0.51 * y - 0.86 * x - 0.64) - 0.019, 0.95 - y), // over the left shoulder, down to the bag on the right hip
    // a shallow U across the chest, both ends falling behind the shoulders
    dupatta: (x, y, z) => { const ax = Math.abs(x), front = Math.max(Math.abs(y - 1.325 - 0.155 * (ax / 0.14) ** 2) - 0.055, -0.02 - z), back = Math.max(Math.abs(ax - 0.1) - 0.046, 0.72 - y, z - 0.04); return Math.min(front, back); },
    // from the right hip across to the left shoulder, then loose down the back
    pallu: (x, y, z) => Math.min(Math.max(Math.abs(0.88 * x - 0.475 * y + 0.6246) - 0.078, -0.03 - z, 0.98 - y), Math.max(Math.abs(x - 0.095) - 0.085, 0.58 - y, z - 0.035)),
  };
  const limit: Sdf = (x, y, z) => Math.max(limits[kind](x, y, z), y - 1.56, Math.abs(x) - 0.26, onArm(Math.abs(x), y) ? armT(Math.abs(x), y) - 0.06 : -1, kind === "belt" ? -1 : neckHole(x, y, z, 0.066, 0));
  return toGeometry(sheet(outer, limit, [-0.29, 0.55, -0.28], [0.29, 1.6, 0.28], (kind === "pallu" || kind === "dupatta" ? 0.0125 : 0.0098) / detail), shaded(ripple), kind === "pallu" ? skirtWeights : weigh, clothUv);
}

// ---- footwear ----
/** Outline of the sole seen from above: heel, waist, ball and toe as one rounded shape. */
const outline = (ax: number, z: number) => smin(smin(rod(ax, 0, z, [0.087, 0, -0.046], [0.0868, 0, 0.018], 0.0365, 0.0335), rod(ax, 0, z, [0.0868, 0, 0.018], [0.0925, 0, 0.1], 0.0335, 0.0445), 0.012), rod(ax, 0, z, [0.0925, 0, 0.1], [0.0915, 0, 0.143], 0.0445, 0.0365), 0.012);
/** The toe turns up a little. */
const spring = (z: number) => 0.0075 * ease(0.105, 0.185, z);
const LACE = { from: 0.022, gap: 0.0168, n: 5 };
const laceAt = (ax: number, z: number) => { const i = Math.round((z - LACE.from) / LACE.gap); return i < 0 || i >= LACE.n ? 0 : Math.exp(-(((z - LACE.from - i * LACE.gap + (Math.abs(ax - 0.089) - 0.008) * 0.16) / 0.0038) ** 2)) * ease(0.0205, 0.0165, Math.abs(ax - 0.089)); };
function makeShoes(cut: ShoeCut, detail: number) {
  const skin = bodyField(false), top = cut === "boots" ? 0.27 : cut === "juttis" ? 0.075 : 0.112, flatSole = cut === "juttis" ? 0.011 : cut === "boots" ? 0.029 : 0.0275;
  const outer: Sdf = (x, y, z) => {
    const ax = Math.abs(x), lift = spring(z), h = y - lift; let d = smin(rod(ax, y, z, [0.087, 0.062, -0.036], [0.0905, 0.054, 0.062], 0.0425, 0.0385), rod(ax, y, z, [0.0905, 0.051, 0.055], [0.0925, 0.0415, 0.138], 0.0385, 0.0315), 0.026);
    if (cut !== "juttis") d = smin(d, rod(ax, y, z, [0.087, 0.075, -0.02], [0.087, cut === "boots" ? 0.3 : 0.125, -0.015], 0.048, cut === "boots" ? 0.056 : 0.0455), 0.03); else d = smin(d, ball(ax, y, z, 0.094, 0.066, 0.18, 0.012), 0.03);
    d = Math.max(d, 0.012 - y); if (cut !== "juttis" && y > 0.05) d -= 0.0028 * laceAt(ax, z);
    const base = smax(outline(ax, z) - (cut === "juttis" ? -0.003 : 0.0015), Math.abs(h - flatSole / 2 - 0.003) - flatSole / 2, 0.005);
    return Math.min(smin(d, base, 0.0035), skin(x, y, z) - 0.006);
  };
  // the seam over the sole, the gaps between the laces, the line of the toe cap and the collar
  const paint: Paint = (x, y, z, o) => { const ax = Math.abs(x), h = y - spring(z); if (cut === "juttis") { o.setScalar(h < 0.014 ? 0.45 : 1); return; } const sole = h < flatSole + 0.0028, seam = Math.exp(-(((h - flatSole - 0.0048) / 0.0034) ** 2)), mouth = y > 0.05 && z > 0.008 && z < 0.103 && Math.abs(ax - 0.089) < 0.018, cap = Math.exp(-(((z - 0.117 + (ax - 0.092) ** 2 * 9) / 0.0034) ** 2)) * ease(0.04, 0.05, h); o.setScalar(sole ? (h < 0.007 ? 0.42 : cut === "boots" ? 0.5 : 0.96) : Math.max(0.42, (mouth ? 0.5 + 0.62 * laceAt(ax, z) : 1) - 0.5 * seam - 0.36 * cap - 0.25 * ease(top - 0.012, top, y))); };
  return toGeometry(sheet(outer, (_x, y) => Math.max(y - top, 0.0035 - y), [-0.17, -0.01, -0.12], [0.17, top + 0.03, 0.22], (detail >= 1 ? 0.005 : 0.0096) / detail), paint, weigh);
}

const cache = new Map<string, THREE.BufferGeometry>();
const once = (key: string, make: () => THREE.BufferGeometry) => { let g = cache.get(key); if (!g) { g = make(); cache.set(key, g); } return g; };
export const topGeometry = (cut: TopCut, f: boolean, detail = 1) => once(["top", cut, f, detail].join(), () => makeTop(cut, f, detail));
export const bottomGeometry = (cut: BottomCut, f: boolean, detail = 1) => once(["bottom", cut, f, detail].join(), () => makeBottom(cut, f, detail));
export const bandGeometry = (kind: BandCut, over: TopCut, f: boolean, detail = 1) => once(["band", kind, over, f, detail].join(), () => makeBand(kind, over, f, detail));
export const shoeGeometry = (cut: ShoeCut, detail = 1) => once(["shoes", cut, detail].join(), () => makeShoes(cut, detail));

// ---- fabrics ----
export type Weave = "plain" | "check" | "stripe" | "print" | "denim" | "silk" | "leather" | "knit";
/** One tile of cloth, 24 cm square: brightness (tinted by the garment's colour) and thread relief, both 0..1. */
function thread(weave: Weave, px: number, py: number, N: number): [number, number] {
  const u = px / N, v = py / N, n = tileNoise(u, v, 128, 5) - 0.5, slub = tileFbm(u, v, 8, 4, 9) - 0.5, warp = px % 4 < 2 ? 1 : 0, weft = py % 4 < 2 ? 1 : 0, cotton = (warp ^ weft) ? 0.62 : 0.38, base = 0.93 + n * 0.06 + slub * 0.08;
  if (weave === "denim") { const twill = (px + py) % 6 < 3 ? 1 : 0; return [0.72 + twill * 0.12 + n * 0.2 + slub * 0.2, twill * 0.6 + n * 0.3]; }
  if (weave === "check") { const p = (px * 6 / N) % 1, q = (py * 6 / N) % 1; let b = base; if (p < 0.36) b *= 0.82; if (q < 0.36) b *= 0.82; if (Math.abs(p - 0.68) < 0.03) b *= 0.55; if (Math.abs(q - 0.68) < 0.03) b *= 0.55; return [b, cotton]; }
  if (weave === "stripe") return [(px * 8 / N) % 1 < 0.14 ? base * 0.58 : base, cotton];
  if (weave === "print" || weave === "silk") { // small block-printed flowers on cotton, larger woven ones on silk
    const k = weave === "print" ? 8 : 4, row = Math.floor(v * k), p = (u * k + (row % 2) * 0.5) % 1 - 0.5, q = (v * k) % 1 - 0.5, r = Math.hypot(p, q), petal = 0.15 + 0.065 * Math.cos(Math.atan2(q, p) * 5 + row), leaf = weave === "print" ? Math.hypot((p - 0.27) * 2.6 + q * 0.9, q + 0.2) : 1; if (weave === "print") return [(r < 0.045 ? 0.66 : r < petal ? 1.12 : r < petal + 0.035 ? 0.62 : leaf < 0.075 ? 1.05 : 0.8) + n * 0.05 + slub * 0.06, cotton];
    return [(r < petal + 0.02 ? 1.02 : r < petal + 0.07 ? 0.6 : 0.8) + n * 0.05, 0.5 + (px % 3 === 0 ? 0.12 : 0)]; }
  if (weave === "leather") { const c = tileFbm(u, v, 26, 3, 15); return [0.86 + (c - 0.5) * 0.3, c]; }
  if (weave === "knit") return [base, (px % 6 < 3 ? 0.6 : 0.4) + ((py + (px % 6 < 3 ? 0 : 2)) % 4 < 2 ? 0.1 : 0)];
  return [base, cotton];
}
const weaves = new Map<Weave, { map: THREE.DataTexture; normalMap: THREE.DataTexture }>();
function fabric(weave: Weave) {
  const hit = weaves.get(weave); if (hit) return hit;
  const N = 256, h = new Float32Array(N * N), col = new Uint8Array(N * N * 4), rel = new Uint8Array(N * N * 4), k = weave === "denim" || weave === "leather" ? 1.6 : 0.9;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const [b, r] = thread(weave, x, y, N), i = y * N + x; h[i] = r; col[i * 4] = col[i * 4 + 1] = col[i * 4 + 2] = Math.round(Math.min(1, Math.max(0, b)) * 255); col[i * 4 + 3] = 255; }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, nx = (h[y * N + (x + N - 1) % N] - h[y * N + (x + 1) % N]) * k, ny = (h[((y + N - 1) % N) * N + x] - h[((y + 1) % N) * N + x]) * k, l = Math.sqrt(nx * nx + ny * ny + 1); rel[i * 4] = Math.round((nx / l * 0.5 + 0.5) * 255); rel[i * 4 + 1] = Math.round((ny / l * 0.5 + 0.5) * 255); rel[i * 4 + 2] = Math.round((1 / l * 0.5 + 0.5) * 255); rel[i * 4 + 3] = 255; }
  const tex = (d: Uint8Array<ArrayBuffer>) => { const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 0.24, 1 / 0.24); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; };
  const made = { map: tex(col), normalMap: tex(rel) }; made.map.colorSpace = THREE.SRGBColorSpace; weaves.set(weave, made); return made;
}
const cloths = new Map<string, THREE.MeshStandardMaterial>();
/** Shared material for a colour and weave. Both faces are drawn, so the inside of a sleeve or hem is cloth too. */
export function cloth(color: number, weave: Weave = "plain") {
  const key = weave + color; let m = cloths.get(key);
  if (!m) { m = new THREE.MeshStandardMaterial({ ...fabric(weave), color, normalScale: new THREE.Vector2(0.55, 0.55), roughness: weave === "silk" ? 0.42 : weave === "leather" ? 0.46 : weave === "denim" ? 0.9 : 0.84, vertexColors: true, side: THREE.DoubleSide }); cloths.set(key, m); }
  return m;
}
const solids = new Map<string, THREE.MeshStandardMaterial>();
/** Plain material for buckles, bags, frames and caps (no vertex colours). */
export function solid(color: number, roughness = 0.6, metalness = 0) { const key = [color, roughness, metalness].join(); let m = solids.get(key); if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness, metalness }); solids.set(key, m); } return m; }
