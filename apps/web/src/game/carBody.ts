/**
 * Car bodies sculpted in code. Each car is a solid defined by a side outline, a cabin outline and a rounded plan shape, meshed to a
 * smooth skin; the paint shader then draws windows, lamps, grille, shut lines, cladding and road dirt from the same measurements, so
 * they stay sharp at any distance. Every design is original. Measurements are in metres: z forward, y up from the road.
 */
import * as THREE from "three";
import { VEHICLE_SPECS, type VehicleKind } from "@kanpurverse/shared";
import { polygonise } from "./proceduralHuman";
import { facadeUniforms } from "./facadeMaterial";

type P2 = [number, number];
interface Lines { gc: number; hood: P2; cowl: P2; header: P2; peak: P2; roofRear: P2; glassBase: P2; deck?: P2; tumble: number; round: number; plan: number; lamp: "slim" | "round" | "tall"; third?: boolean; clad: number; flare: number; frontOH: number; twoTone?: boolean; /** Blue and red bands down the sides. */ police?: boolean; /** Body width when the wheels stand outside it, and how far the whole body is raised. */ bodyW?: number; lift?: number }
/** The lines each body is drawn from. */
export const DESIGNS: Partial<Record<VehicleKind, Lines>> = {
  hatchback: { gc: 0.19, hood: [1.72, 0.77], cowl: [1.0, 0.98], header: [0.16, 1.43], peak: [-0.45, 1.497], roofRear: [-1.48, 1.4], glassBase: [-1.83, 1.03], tumble: 0.23, round: 0.075, plan: 13, lamp: "slim", clad: 0, flare: 0.018, frontOH: 0.72 },
  taxi: { gc: 0.19, hood: [1.76, 0.81], cowl: [0.94, 0.99], header: [0.34, 1.42], peak: [-0.3, 1.49], roofRear: [-0.96, 1.42], glassBase: [-1.4, 1.03], deck: [-1.84, 1], tumble: 0.2, round: 0.08, plan: 12, lamp: "round", clad: 0, flare: 0.015, frontOH: 0.74, twoTone: true },
  sedan: { gc: 0.18, hood: [1.8, 0.76], cowl: [1.04, 0.965], header: [0.2, 1.42], peak: [-0.35, 1.487], roofRear: [-0.96, 1.41], glassBase: [-1.54, 1.05], deck: [-1.9, 1.03], tumble: 0.24, round: 0.075, plan: 13, lamp: "slim", clad: 0, flare: 0.015, frontOH: 0.76 },
  compactsuv: { gc: 0.23, hood: [1.84, 0.93], cowl: [1.08, 1.09], header: [0.42, 1.56], peak: [-0.4, 1.625], roofRear: [-1.6, 1.55], glassBase: [-1.9, 1.17], tumble: 0.21, round: 0.07, plan: 16, lamp: "slim", third: true, clad: 0.13, flare: 0.028, frontOH: 0.76 },
  suv: { gc: 0.26, hood: [2.12, 1.05], cowl: [1.16, 1.2], header: [0.64, 1.78], peak: [-0.4, 1.86], roofRear: [-2.04, 1.82], glassBase: [-2.24, 1.27], tumble: 0.17, round: 0.06, plan: 22, lamp: "tall", third: true, clad: 0.15, flare: 0.034, frontOH: 0.84 },
  muv: { gc: 0.21, hood: [2.12, 0.92], cowl: [1.32, 1.1], header: [0.6, 1.7], peak: [-0.5, 1.785], roofRear: [-2, 1.7], glassBase: [-2.26, 1.19], tumble: 0.2, round: 0.075, plan: 16, lamp: "tall", third: true, clad: 0, flare: 0.018, frontOH: 0.86 },
  policejeep: { gc: 0.26, hood: [2.12, 1.05], cowl: [1.16, 1.2], header: [0.64, 1.78], peak: [-0.4, 1.86], roofRear: [-2.04, 1.82], glassBase: [-2.24, 1.27], tumble: 0.17, round: 0.06, plan: 22, lamp: "tall", third: true, clad: 0.15, flare: 0.034, frontOH: 0.84, police: true },
  supercar: { gc: 0.155, hood: [1.94, 0.655], cowl: [0.98, 0.85], header: [0.0, 1.135], peak: [-0.42, 1.187], roofRear: [-1.06, 1.1], glassBase: [-1.74, 0.915], deck: [-2.08, 0.9], tumble: 0.33, round: 0.085, plan: 8, lamp: "slim", clad: 0, flare: 0.05, frontOH: 0.95 },
  monster: { gc: 1.3, hood: [2.24, 2.11], cowl: [1.16, 2.27], header: [0.64, 2.85], peak: [-0.4, 2.985], roofRear: [-2.1, 2.9], glassBase: [-2.36, 2.34], tumble: 0.17, round: 0.06, plan: 22, lamp: "tall", third: true, clad: 0.12, flare: 0.05, frontOH: 0.975, bodyW: 1.92, lift: 1.07 },
  offroader: { gc: 0.28, hood: [1.9, 1.1], cowl: [0.96, 1.2], header: [0.74, 1.83], peak: [-0.3, 1.88], roofRear: [-1.86, 1.86], glassBase: [-1.94, 1.29], tumble: 0.1, round: 0.045, plan: 30, lamp: "round", clad: 0.16, flare: 0.05, frontOH: 0.66 },
};
/** Width of the body itself, which on a monster truck is less than the width over the wheels. */
export const widthOf = (kind: VehicleKind) => DESIGNS[kind]?.bodyW ?? VEHICLE_SPECS[kind].size[0];
export const axlesOf = (kind: VehicleKind) => { const s = VEHICLE_SPECS[kind], front = s.size[2] / 2 - (DESIGNS[kind]?.frontOH ?? (s.size[2] - s.wheelBase) / 2); return { front, rear: front - s.wheelBase }; };
/** Blend two solids over a distance k: union and intersection with a rounded join. */
const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }, smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
const mix2 = (a: P2, b: P2, t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Signed distance to a smooth closed outline, looked up from a fine grid (negative inside). */
function outlineField(pts: P2[], z0: number, y0: number, z1: number, y1: number, cell = 0.02) {
  const n = pts.length, s: P2[] = []; for (let i = 0; i < n; i++) { const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n], d = pts[(i + 2) % n], da = Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])) || 1, db = Math.sqrt(Math.hypot(c[0] - b[0], c[1] - b[1])) || 1, dc = Math.sqrt(Math.hypot(d[0] - c[0], d[1] - c[1])) || 1; for (let k = 0; k < 7; k++) { const t = k / 7; s.push([0, 1].map(q => { const t1 = (b[q] - a[q]) / da - (c[q] - a[q]) / (da + db) + (c[q] - b[q]) / db, t2 = (c[q] - b[q]) / db - (d[q] - b[q]) / (db + dc) + (d[q] - c[q]) / dc, m1 = t1 * db, m2 = t2 * db; return b[q] + m1 * t + (3 * (c[q] - b[q]) - 2 * m1 - m2) * t * t + (2 * (b[q] - c[q]) + m1 + m2) * t * t * t; }) as P2); } }
  const W = Math.ceil((z1 - z0) / cell) + 2, H = Math.ceil((y1 - y0) / cell) + 2, g = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const z = z0 + i * cell, y = y0 + j * cell; let d = Infinity, inside = false; for (let k = 0, q = s.length - 1; k < s.length; q = k++) { const a = s[k], b = s[q], dz = b[0] - a[0], dy = b[1] - a[1], t = clamp(((z - a[0]) * dz + (y - a[1]) * dy) / (dz * dz + dy * dy || 1), 0, 1), e = (z - a[0] - dz * t) ** 2 + (y - a[1] - dy * t) ** 2; if (e < d) d = e; if (a[1] > y !== b[1] > y && z < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside; } g[j * W + i] = (inside ? -1 : 1) * Math.sqrt(d); }
  return (z: number, y: number) => { const u = clamp((z - z0) / cell, 0, W - 1.001), v = clamp((y - y0) / cell, 0, H - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * W + i; return (g[k] * (1 - a) + g[k + 1] * a) * (1 - b) + (g[k + W] * (1 - a) + g[k + W + 1] * a) * b; };
}
/** The body as a solid: negative inside. */
export function carField(kind: VehicleKind) {
  const c = DESIGNS[kind]!, [, H, L] = VEHICLE_SPECS[kind].size, hl = L / 2, w = widthOf(kind) / 2, up = c.lift ?? 0, R = VEHICLE_SPECS[kind].wheelR, ax = axlesOf(kind), Ra = R + 0.06, tail = c.deck ?? [-hl + 0.07, c.glassBase[1] - 0.05] as P2, belt = (c.cowl[1] + c.glassBase[1]) / 2;
  const lower: P2[] = [[hl - 0.16, c.gc], [hl - 0.05, c.gc + 0.1], [hl, c.gc + 0.3], [hl - 0.03, c.hood[1] - 0.15], [c.hood[0], c.hood[1]], [mix2(c.hood, c.cowl, 0.5)[0], mix2(c.hood, c.cowl, 0.5)[1] + 0.028], c.cowl, [0.1, belt - 0.01], [c.glassBase[0] * 0.55, belt + 0.01], ...(c.deck ? [[c.glassBase[0] - 0.02, c.glassBase[1] - 0.01] as P2] : []), tail, [-hl + 0.02, tail[1] - 0.14], [-hl, c.gc + 0.36], [-hl + 0.03, c.gc + 0.14], [-hl + 0.16, c.gc + 0.01], [-hl * 0.55, c.gc - 0.01], [0, c.gc - 0.015], [hl * 0.55, c.gc - 0.01]];
  const cabin: P2[] = [[c.cowl[0] + 0.12, c.cowl[1] - 0.08], [mix2(c.cowl, c.header, 0.5)[0], mix2(c.cowl, c.header, 0.5)[1] + 0.02], c.header, [(c.header[0] + c.peak[0]) / 2, (c.header[1] + c.peak[1]) / 2 + 0.018], c.peak, [(c.peak[0] + c.roofRear[0]) / 2, (c.peak[1] + c.roofRear[1]) / 2 + 0.02], c.roofRear, [mix2(c.roofRear, c.glassBase, 0.55)[0] - 0.015, mix2(c.roofRear, c.glassBase, 0.55)[1] + 0.03], [c.glassBase[0] - 0.03, c.glassBase[1] - 0.09], [c.glassBase[0] * 0.5, belt - 0.15], [0.2, belt - 0.15]];
  const P = outlineField(lower, -hl - 0.2, 0, hl + 0.2, H + 0.2), C = outlineField(cabin, -hl - 0.2, 0, hl + 0.2, H + 0.2), bow = c.lamp === "round" && !c.deck ? 0.02 : 0.11;
  return (x: number, y: number, z: number) => {
    const a = Math.abs(x), u = Math.abs(z) / hl, plan = u < 1 ? Math.pow(1 - Math.pow(u, c.plan), 0.42) : 0, rf = Math.hypot(z - ax.front, y - R), rr = Math.hypot(z - ax.rear, y - R), r = Math.min(rf, rr);
    const swell = c.flare * Math.exp(-(((r - Ra - 0.03) / 0.09) ** 2)), low = y - up < 0.62 ? 0.075 * ((0.62 - y + up) / 0.4) ** 2 : 0.05 * ((y - up - 0.62) / 0.42) ** 2, crease = 0.012 * clamp((y - belt + 0.2) / 0.03, 0, 1);
    const side = (a - (w - 0.012 - Math.max(0, c.flare - 0.014)) * plan - swell + low + crease) * 0.94, body = smax(P(z, y), side, c.round), t = clamp((y - belt) / (H - belt), 0, 1.1), zc = z + bow * (a / w) ** 2 * (z > c.peak[0] ? 1 : -0.7), wall = (a - (w - 0.075 - (c.tumble - 0.075) * Math.pow(t, 1.25)) * (0.55 + 0.45 * plan)) * 0.93;
    let d = smin(body, smax(C(zc, y), wall, c.round * 1.15), 0.035); const cut = Math.max(r - Ra + 0.022, w - 0.3 - a); d = smax(d, -cut, 0.012); return d;
  };
}
const meshes = new Map<string, THREE.BufferGeometry>();
/** Skin of a car in its own frame (origin at half height). `cell` is the mesh size: 0.045 up close, 0.1 far away. */
export function carGeometry(kind: VehicleKind, cell = 0.045) {
  const key = kind + cell, hit = meshes.get(key); if (hit) return hit; const [W, H, L] = VEHICLE_SPECS[kind].size, m = cell * 2, p = polygonise(carField(kind), [-W / 2 - m, Math.min(0.05, DESIGNS[kind]!.gc - 0.17), -L / 2 - m], [W / 2 + m, H + m, L / 2 + m], cell), g = new THREE.BufferGeometry();
  const pos = new Float32Array(p.pos); g.setAttribute("aRaw", new THREE.BufferAttribute(pos.slice(), 3)); for (let i = 1; i < pos.length; i += 3) pos[i] -= H / 2; g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(p.nor), 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(p.idx), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); meshes.set(key, g); return g;
}

/** Measurements the paint shader needs, derived from the same lines as the solid. */
function sheet(kind: VehicleKind): THREE.Vector4[] {
  const c = DESIGNS[kind]!, [, , L] = VEHICLE_SPECS[kind].size, w = widthOf(kind) / 2, hl = L / 2, R = VEHICLE_SPECS[kind].wheelR, ax = axlesOf(kind), V = (a: number, b: number, d: number, e: number) => new THREE.Vector4(a, b, d, e);
  const u: P2[] = [[c.header[0] - 0.06, c.header[1] - 0.085], [c.peak[0], c.peak[1] - 0.1], [c.roofRear[0] + 0.14, c.roofRear[1] - 0.09]], den = (u[0][0] - u[1][0]) * (u[0][0] - u[2][0]) * (u[1][0] - u[2][0]), q = (u[2][0] * (u[1][1] - u[0][1]) + u[1][0] * (u[0][1] - u[2][1]) + u[0][0] * (u[2][1] - u[1][1])) / den, b = (u[2][0] ** 2 * (u[0][1] - u[1][1]) + u[1][0] ** 2 * (u[2][1] - u[0][1]) + u[0][0] ** 2 * (u[1][1] - u[2][1])) / den, a = u[0][1] - q * u[0][0] ** 2 - b * u[0][0];
  const zF = c.cowl[0] - 0.2, zR = c.glassBase[0] + (c.deck ? 0.2 : 0.34), yF = c.cowl[1] + 0.045, yR = c.glassBase[1] + 0.02, sF = (c.cowl[0] - c.header[0]) / (c.header[1] - c.cowl[1]) * 0.98, sR = c.deck ? ((c.roofRear[0] - c.glassBase[0]) / (c.roofRear[1] - c.glassBase[1])) * 0.9 : 0.35, zB = (zF + zR) / 2 + (c.third ? 0.34 : 0.1), top = w - c.tumble;
  const lampY = c.hood[1] - (c.lamp === "round" ? 0.15 : 0.085), tailTall = !c.deck;
  return [V(yF, yR, zF, zR), V(a, b, q, sF), V(sR, zB, c.third ? zB - 0.98 : -99, c.lamp === "round" && !c.deck ? 0.045 : 0.034), V(c.cowl[1] + 0.035, c.header[1] - 0.045, w - 0.17, top - 0.055), V(c.glassBase[1] + 0.045, c.roofRear[1] - 0.045, w - 0.24, top - 0.09),
    c.lamp === "round" ? V(w - 0.27, lampY, 0.095, 0.095) : V(w - 0.235, lampY, 0.185, c.lamp === "tall" ? 0.095 : 0.062), V(c.lamp === "round" ? 0 : 0.3, c.lamp === "round" ? 0.095 : 0.03, hl - 0.62, c.lamp === "round" ? 1 : 0), tailTall ? V(w - 0.15, c.glassBase[1] - 0.1, 0.085, 0.17) : V(w - 0.25, (c.deck as P2)[1] - 0.15, 0.2, 0.07), V(tailTall ? -0.1 : -0.12, 0.03, -hl + 0.5, 0),
    V(lampY - (c.lamp === "round" ? 0 : 0.02), w - (c.lamp === "round" ? 0.42 : 0.47), c.lamp === "slim" ? 0.042 : 0.075, 0.03), V(c.gc + 0.17, w - 0.36, 0.07, 0.03), V(c.cowl[0] - 0.03, zB, Math.max(ax.rear + (R + 0.06) * 0.55, zR + 0.02), c.gc + 0.13), V(c.clad, c.hood[1], w - 0.2, c.twoTone ? 1 : c.police ? 2 : 0), V(ax.front, ax.rear, R + 0.06, R), V(hl, c.gc, c.cowl[1], c.glassBase[1])];
}
const COMMON = `
  uniform vec4 uQ[15]; uniform vec3 uPaint; uniform vec4 uLamp; uniform float uPass, uNight, uWet; varying vec3 vRaw; varying vec3 vRn; float cRough, cMetal, cCoat; vec3 cGlow, cBend;
  float cs(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
  float rbox(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  float ch(vec2 p) { return fract(sin(dot(p, vec2(41.7, 289.3))) * 43758.5453); }
  float cn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(ch(i), ch(i + vec2(1, 0)), f.x), mix(ch(i + vec2(0, 1)), ch(i + vec2(1, 1)), f.x), f.y); }
  float line(float d, float w, float px) { return 1.0 - cs(w * 0.5, w * 0.5 + px, abs(d)); }
`;
const BODY = `
  { vec3 p = vRaw, n = normalize(vRn); float ax = abs(p.x), y = p.y, z = p.z, px = max(length(fwidth(p)) * 0.75, 0.0006); cCoat = 1.0; cGlow = vec3(0.0); cBend = vec3(0.0);
    float arch = min(length(vec2(z - uQ[13].x, y - uQ[13].w)), length(vec2(z - uQ[13].y, y - uQ[13].w))); if (arch < uQ[13].z && ax > uQ[12].z + 0.1 && abs(n.x) > 0.35) discard; // the mesh cuts the wheel arch a little small; the exact circle is cut here
    vec3 c = uPaint; cRough = 0.36; cMetal = 0.42; float bl = mix(uQ[0].y, uQ[0].x, clamp((z - uQ[0].w) / (uQ[0].z - uQ[0].w), 0.0, 1.0)), glass = 9.0;
    if (uQ[12].w > 1.5) { float down = bl - y; if (abs(n.x) > 0.45 && down > 0.17 && down < 0.33) c = vec3(0.012, 0.045, 0.3); else if (abs(n.x) > 0.45 && down > 0.345 && down < 0.385) c = vec3(0.55, 0.01, 0.015); else if (n.z > 0.0 && n.y > 0.55 && ax < 0.42 && z > uQ[14].x - 0.75) c = vec3(0.012, 0.045, 0.3); }
    else if (uQ[12].w > 0.5) c = y > bl - 0.02 && y < uQ[1].x + 0.03 && abs(n.x) > 0.5 ? c : (y > bl - 0.02 ? vec3(0.78, 0.52, 0.03) : vec3(0.012));
    if (abs(n.x) > 0.42 && y > bl - 0.12) { // side windows, with black pillars
      vec2 e = vec2(max(bl - y, y - (uQ[1].x + uQ[1].y * z + uQ[1].z * z * z)), max(z - (uQ[0].z - (y - bl) * uQ[1].w), (uQ[0].w + (y - bl) * uQ[2].x) - z)); float d = length(max(e + 0.05, 0.0)) + min(max(e.x, e.y) + 0.05, 0.0) - 0.05; glass = d;
      if (d < 0.0) { c = vec3(0.012); cRough = 0.12; cMetal = 0.0; float post = min(abs(z - uQ[2].y), abs(z - uQ[2].z)); if (post < uQ[2].w) glass = 1.0; } else if (d < 0.02) { c = vec3(0.012); cRough = 0.5; cMetal = 0.0; cCoat = 0.0; } }
    if (n.z > 0.18 && y > uQ[3].x - 0.12) { float t = (y - uQ[3].x) / (uQ[3].y - uQ[3].x), h = mix(uQ[3].z, uQ[3].w, t), d = rbox(vec2(ax * (uQ[3].z / max(h, 0.01)), y - (uQ[3].x + uQ[3].y) * 0.5), vec2(uQ[3].z, (uQ[3].y - uQ[3].x) * 0.5), 0.05); glass = d; if (d < 0.022) { c = vec3(0.012); cRough = d < 0.0 ? 0.1 : 0.55; cMetal = 0.0; if (d > 0.0) cCoat = 0.0; } }
    if (n.z < -0.12 && y > uQ[4].x - 0.12) { float t = (y - uQ[4].x) / (uQ[4].y - uQ[4].x), h = mix(uQ[4].z, uQ[4].w, t), d = rbox(vec2(ax * (uQ[4].z / max(h, 0.01)), y - (uQ[4].x + uQ[4].y) * 0.5), vec2(uQ[4].z, (uQ[4].y - uQ[4].x) * 0.5), 0.05); glass = d; if (d < 0.02) { c = vec3(0.012); cRough = d < 0.0 ? 0.1 : 0.55; cMetal = 0.0; if (d > 0.0) cCoat = 0.0; float w = abs(fract(y / 0.028) - 0.5); if (d < -0.03 && w < 0.06) c = vec3(0.06, 0.03, 0.02); } }
    bool isGlass = glass < 0.0; if (uPass < 0.5 && isGlass) discard; if (uPass > 0.5 && uPass < 1.5 && !isGlass) discard;
    if (!isGlass) {
      float side = cs(0.5, 0.75, abs(n.x));
      // shut lines round the doors, bonnet and boot
      float g = 0.0; if (side > 0.1 && y > uQ[11].w - 0.02) { float up = step(y, bl + 0.02), d = min(min(abs(z - uQ[11].x), abs(z - uQ[11].y)), abs(z - uQ[11].z - 0.12 * cs(bl, bl - 0.45, y))); g = max(g, line(d, 0.0055, px) * up * step(uQ[11].w, y)); g = max(g, line(y - uQ[11].w, 0.007, px) * step(uQ[11].z, z) * step(z, uQ[11].x)); if (glass < 0.2) g = max(g, line(glass - 0.045, 0.006, px) * step(bl, y)); vec2 f = vec2(z - uQ[13].y + 0.12, y - bl + 0.17); if (p.x < 0.0) g = max(g, line(length(f) - 0.075, 0.005, px)); }
      if (n.y > 0.35 && y < bl + 0.06 && z > 0.0) g = max(g, line(ax - uQ[12].z + 0.05 * cs(uQ[14].x - 0.9, uQ[14].x, z), 0.007, px)); if (n.z < -0.2 && y < uQ[4].x) { g = max(g, line(ax - uQ[12].z + 0.02, 0.007, px) * step(uQ[14].y + 0.42, y)); g = max(g, line(y - uQ[14].y - 0.42, 0.008, px) * step(ax, uQ[12].z - 0.02)); } if (n.z > 0.2 && z > uQ[14].x - 0.5) g = max(g, line(y - uQ[12].y + 0.03 - 0.05 * ax, 0.007, px) * step(uQ[9].y, ax)); if (side > 0.1 && abs(z) > uQ[13].x + uQ[13].z) g = max(g, line(y - uQ[14].y - 0.36, 0.006, px));
      c *= 1.0 - 0.93 * g; if (g > 0.3) { cCoat = 0.0; cRough = 0.7; }
      // lamps
      if (z > uQ[6].z && n.z > -0.2) { vec2 q = vec2(ax - uQ[5].x, y - uQ[5].y); q.y -= uQ[6].x * q.x; float d = rbox(q, uQ[5].zw, uQ[6].y); if (d < 0.0) { vec2 b = vec2(mod(q.x + 0.045, 0.09) - 0.045, q.y); float bulb = uQ[6].w > 0.5 ? length(q) : length(b), drl = cs(0.012, 0.004, abs(d + 0.016)); c = mix(vec3(0.05, 0.055, 0.06), vec3(0.75, 0.78, 0.8), cs(0.055, 0.03, bulb) + 0.35 * cs(0.35, 0.8, fract(q.x * 38.0))); c = mix(c, vec3(0.9), drl); cRough = 0.08; cMetal = 0.55; cGlow = vec3(1.0, 0.95, 0.84) * (uLamp.x * (0.35 + 2.4 * cs(0.05, 0.0, bulb)) + 0.16 * drl); float amber = step(0.55, q.x / uQ[5].z); float ind = p.x > 0.0 ? uLamp.z : uLamp.w; if (amber > 0.5 && uQ[6].w < 0.5) { c = mix(c, vec3(0.55, 0.25, 0.03), 0.6); cGlow = mix(cGlow, vec3(1.0, 0.45, 0.04) * ind * 3.0, 0.85); } } else if (d < 0.01) { c = vec3(0.015); } }
      if (z < uQ[8].z && n.z < 0.35) { vec2 q = vec2(ax - uQ[7].x, y - uQ[7].y); q.x += uQ[8].x * q.y; float d = rbox(q, uQ[7].zw, uQ[8].y); if (d < 0.0) { float seg = cs(0.02, 0.012, abs(d + 0.022)), rib = 0.75 + 0.25 * step(0.5, fract((uQ[7].z > uQ[7].w ? q.x : q.y) * 34.0)); vec2 k = q / uQ[7].zw; float zone = uQ[7].z > uQ[7].w ? k.x : -k.y; c = vec3(0.3, 0.008, 0.012) * rib; cRough = 0.09; cMetal = 0.0; cGlow = vec3(1.0, 0.03, 0.03) * (0.06 + uLamp.y * (0.5 + 1.2 * seg)); if (zone > 0.52) { float ind = p.x > 0.0 ? uLamp.z : uLamp.w; c = vec3(0.45, 0.2, 0.03) * rib; cGlow = vec3(1.0, 0.42, 0.03) * ind * 2.6; } else if (zone < -0.62) { c = vec3(0.6) * rib; cGlow = vec3(0.0); } } else if (d < 0.009) c = vec3(0.015); }
      // grille, lower intake, number-plate recess
      if (n.z > 0.25 && z > uQ[14].x - 0.45) { float d = rbox(vec2(ax, y - uQ[9].x), uQ[9].yz, uQ[9].w), e = rbox(vec2(ax, y - uQ[10].x), uQ[10].yz, uQ[10].w), m = min(d, e); if (m < 0.0) { vec2 h = vec2(p.x, y) * 46.0; h.x += 0.5 * floor(h.y); float hole = cs(0.18, 0.36, max(abs(fract(h.x) - 0.5), abs(fract(h.y) - 0.5))); c = mix(vec3(0.006), vec3(0.03), hole); cRough = 0.6; cMetal = 0.1; cCoat = 0.0; if (d < 0.0 && abs(y - uQ[9].x) < 0.008) { c = vec3(0.62); cRough = 0.16; cMetal = 1.0; } } else if (d < 0.012) { c = vec3(0.6); cRough = 0.15; cMetal = 1.0; } else if (e < 0.012) { c = vec3(0.02); cRough = 0.7; cCoat = 0.0; } }
      // dark cladding, sills and wheel wells
      float ra = min(length(vec2(z - uQ[13].x, y - uQ[13].w)), length(vec2(z - uQ[13].y, y - uQ[13].w))); bool well = ra < uQ[13].z - 0.004; float clad = uQ[12].x; if (well || y < uQ[14].y + 0.045 || n.y < -0.6) { c = vec3(0.014); cRough = 0.9; cMetal = 0.0; cCoat = 0.0; } else if (clad > 0.0 && (ra < uQ[13].z + 0.05 || y < uQ[14].y + clad)) { c = vec3(0.022); cRough = 0.72; cMetal = 0.0; cCoat = 0.0; }
      if (clad > 0.0 && n.y > 0.55 && y > uQ[3].y && abs(ax - uQ[3].w - 0.03) < 0.02) { c = vec3(0.4); cRough = 0.3; cMetal = 0.9; } // roof rails
      // dust thrown up by the wheels
      float film = cn(vec2(z * 5.0, y * 9.0)) * 0.6 + cn(vec2(z * 23.0, y * 31.0)) * 0.4, low = cs(uQ[14].y + 0.55, uQ[14].y, y) * (0.35 + 0.5 * film) + 0.05 * film + 0.12 * cs(0.6, 1.0, n.y) * film; low *= (1.0 - 0.6 * uWet) * (well ? 0.12 : 1.0); c = mix(c, vec3(0.32, 0.265, 0.2), clamp(low, 0.0, 0.6)); cRough = mix(cRough, 0.8, clamp(low * 1.1, 0.0, 0.7)); cCoat *= 1.0 - clamp(low * 1.2, 0.0, 0.85);
    } else { c = vec3(0.02, 0.028, 0.03); cRough = 0.03; cMetal = 0.0; cCoat = 1.0; if (uPass > 1.5) c = vec3(0.012, 0.016, 0.019); }
    diffuseColor.rgb = c; if (uPass > 0.5 && uPass < 1.5) diffuseColor.a = 0.5; }
`;
export interface CarSkin { near: THREE.MeshPhysicalMaterial; glass: THREE.MeshPhysicalMaterial; far: THREE.MeshPhysicalMaterial; lamp: THREE.Vector4; dispose: () => void }
const sheets = new Map<VehicleKind, THREE.Vector4[]>();
/** Paint and glass for one car. `lamp` is (headlights, tail lights, left indicator, right indicator) and may be changed every frame. With `many` the paint comes with each instance, as `aBody`. */
export function carSkin(kind: VehicleKind, color: number, lamp = new THREE.Vector4(), many = false): CarSkin {
  let q = sheets.get(kind); if (!q) sheets.set(kind, (q = sheet(kind))); const paint = new THREE.Color(color), quads = q;
  const make = (pass: number) => { const m = new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: pass === 1 ? 1.6 : 1.15, transparent: pass === 1, depthWrite: pass !== 1 });
    m.onBeforeCompile = s => {
      s.uniforms.uQ = { value: quads }; s.uniforms.uPaint = { value: paint }; s.uniforms.uLamp = { value: lamp }; s.uniforms.uPass = { value: pass }; s.uniforms.uNight = facadeUniforms.uNight; s.uniforms.uWet = facadeUniforms.uWet;
      s.vertexShader = (many ? "attribute vec4 aBody; varying vec3 uPaint;\n" : "") + "attribute vec3 aRaw; varying vec3 vRaw; varying vec3 vRn;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vRaw = aRaw; vRn = normal;" + (many ? " uPaint = aBody.rgb;" : ""));
      s.fragmentShader = (many ? COMMON.replace("uniform vec3 uPaint;", "varying vec3 uPaint;") : COMMON) + s.fragmentShader.replace("#include <map_fragment>", BODY).replace("#include <roughnessmap_fragment>", "float roughnessFactor = cRough;").replace("#include <metalnessmap_fragment>", "float metalnessFactor = cMetal;").replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += cGlow;").replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\n material.clearcoat *= cCoat;");
    }; m.customProgramCacheKey = () => "kanpur-car" + many; return m; };
  const near = make(0), glass = make(1), far = make(2); return { near, glass, far, lamp, dispose: () => { near.dispose(); glass.dispose(); far.dispose(); } };
}
