/**
 * Builds solid models from simple parts and returns them as one geometry. Colour, roughness, metalness and glow travel with every
 * vertex, so a temple, a tea stall or a railway coach is a single draw call with a single shared material.
 */
import * as THREE from "three";
import { facadeUniforms } from "./facadeMaterial";

type V3 = [number, number, number];
const _p = new THREE.Vector3(), _n = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _nm = new THREE.Matrix3();

export class Mesher {
  pos: number[] = []; nor: number[] = []; col: number[] = []; pbr: number[] = []; idx: number[] = [];
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()]; private c = new THREE.Color(1, 1, 1); private r = 0.8; private k = 0; private g = 0;
  /** Finish for the parts that follow. `glow` above 0 lights up at night; below 0 it is always lit. */
  paint(color: THREE.ColorRepresentation, rough = 0.8, metal = 0, glow = 0) { this.c.set(color); this.r = rough; this.k = metal; this.g = glow; return this; }
  /** Run `f` in a moved, turned and scaled frame. */
  at(p: V3, f: () => void, turn: V3 = [0, 0, 0], scale: number | V3 = 1) {
    const s = typeof scale === "number" ? _s.set(scale, scale, scale) : _s.set(...scale); this.stack.push(this.top.clone().multiply(_m.compose(_p.set(...p), _q.setFromEuler(_e.set(turn[0], turn[1], turn[2], "YXZ")), s))); f(); this.stack.pop(); return this;
  }
  private get top() { return this.stack[this.stack.length - 1]; }
  /** Raw triangles: positions and normals in the current frame. */
  mesh(pos: ArrayLike<number>, nor: ArrayLike<number>, idx: ArrayLike<number>) {
    const m = this.top, base = this.pos.length / 3, flip = m.determinant() < 0; _nm.getNormalMatrix(m);
    for (let i = 0; i < pos.length; i += 3) { _p.set(pos[i], pos[i + 1], pos[i + 2]).applyMatrix4(m); _n.set(nor[i], nor[i + 1], nor[i + 2]).applyMatrix3(_nm).normalize(); this.pos.push(_p.x, _p.y, _p.z); this.nor.push(_n.x, _n.y, _n.z); this.col.push(this.c.r, this.c.g, this.c.b); this.pbr.push(this.r, this.k, this.g); }
    for (let i = 0; i < idx.length; i += 3) if (flip) this.idx.push(base + idx[i], base + idx[i + 2], base + idx[i + 1]); else this.idx.push(base + idx[i], base + idx[i + 1], base + idx[i + 2]); return this;
  }
  /** Another finished model, with the colours it has. */
  model(g: THREE.BufferGeometry) { const base = this.pos.length / 3, p = g.getAttribute("position"), n = g.getAttribute("normal"), c = g.getAttribute("color"), q = g.getAttribute("aPbr"); this.mesh(p.array, n.array, g.getIndex()!.array); for (let v = 0; v < p.count; v++) for (let i = 0; i < 3; i++) { this.col[(base + v) * 3 + i] = c.getComponent(v, i); this.pbr[(base + v) * 3 + i] = q.getComponent(v, i); } return this; }
  add(g: THREE.BufferGeometry) { const p = g.getAttribute("position"), n = g.getAttribute("normal"), i = g.getIndex(); this.mesh(p.array, n.array, i ? i.array : Array.from({ length: p.count }, (_, k) => k)); g.dispose(); return this; }
  /** Block centred at (x, y, z); `bevel` rounds its edges so they catch the light. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, bevel = 0) {
    const a = w / 2, b = h / 2, c = d / 2, e = Math.min(bevel, a * 0.95, b * 0.95, c * 0.95), pos: number[] = [], nor: number[] = [], idx: number[] = [];
    const face = (u: V3, v: V3, n: V3, hu: number, hv: number, hn: number) => { const k = pos.length / 3; for (const [s, t] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { for (let i = 0; i < 3; i++) pos.push([x, y, z][i] + u[i] * s * hu + v[i] * t * hv + n[i] * hn); nor.push(...n); } idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); };
    const X: V3 = [1, 0, 0], Y: V3 = [0, 1, 0], Z: V3 = [0, 0, 1], neg = (q: V3): V3 => [-q[0], -q[1], -q[2]];
    face(X, Y, Z, a - e, b - e, c); face(neg(X), Y, neg(Z), a - e, b - e, c); face(neg(Z), Y, X, c - e, b - e, a); face(Z, Y, neg(X), c - e, b - e, a); face(X, neg(Z), Y, a - e, c - e, b); face(X, Z, neg(Y), a - e, c - e, b);
    if (e > 0) { const strip = (n1: V3, h1: number, n2: V3, h2: number, along: V3, hl: number) => { const k = pos.length / 3; for (const s of [-1, 1]) for (const [n, o, ho, hn] of [[n1, n2, h2 - e, h1], [n2, n1, h1 - e, h2]] as [V3, V3, number, number][]) { for (let i = 0; i < 3; i++) pos.push([x, y, z][i] + n[i] * hn + o[i] * ho + along[i] * s * hl); nor.push(...n); } const cr = [n1[1] * n2[2] - n1[2] * n2[1], n1[2] * n2[0] - n1[0] * n2[2], n1[0] * n2[1] - n1[1] * n2[0]], f = cr[0] * along[0] + cr[1] * along[1] + cr[2] * along[2] > 0; if (f) idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); else idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); };
      for (const s of [1, -1]) for (const t of [1, -1]) { const f = (q: V3, g: number): V3 => (g > 0 ? q : neg(q)); strip(f(X, s), a, f(Y, t), b, Z, c - e); strip(f(X, s), a, f(Z, t), c, Y, b - e); strip(f(Y, s), b, f(Z, t), c, X, a - e); }
      for (const s of [1, -1]) for (const t of [1, -1]) for (const u of [1, -1]) { const k = pos.length / 3, P = [[s * a, t * (b - e), u * (c - e)], [s * (a - e), t * b, u * (c - e)], [s * (a - e), t * (b - e), u * c]], N = [[s, 0, 0], [0, t, 0], [0, 0, u]]; P.forEach((q, i) => { pos.push(x + q[0], y + q[1], z + q[2]); nor.push(N[i][0], N[i][1], N[i][2]); }); if (s * t * u > 0) idx.push(k, k + 1, k + 2); else idx.push(k, k + 2, k + 1); } }
    return this.mesh(pos, nor, idx);
  }
  /** Upright cylinder or cone standing on y; `axis` lays it along x or z, centred there. */
  cyl(x: number, y: number, z: number, r: number, h: number, seg = 14, r2 = r, axis: "x" | "y" | "z" = "y") { const g = new THREE.CylinderGeometry(r2, r, h, seg); if (axis === "x") g.rotateZ(-Math.PI / 2); else if (axis === "z") g.rotateX(Math.PI / 2); else g.translate(0, h / 2, 0); g.translate(x, y, z); return this.add(g); }
  /** Turned shape from [radius, height] pairs, bottom to top. */
  lathe(x: number, y: number, z: number, profile: [number, number][], seg = 24) { const g = new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(Math.max(p[0], 0.0001), p[1])), seg); g.translate(x, y, z); return this.add(g); }
  /** The same, lying along z. */
  lathe2(x: number, y: number, z: number, profile: [number, number][], seg = 24) { const g = new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(Math.max(p[0], 0.0001), p[1])), seg); g.rotateX(Math.PI / 2); g.translate(x, y, z); return this.add(g); }
  ball(x: number, y: number, z: number, rx: number, ry = rx, rz = rx, seg = 16) { const g = new THREE.SphereGeometry(1, seg, Math.max(6, Math.round(seg * 0.6))); g.scale(rx, ry, rz); g.computeVertexNormals(); g.translate(x, y, z); return this.add(g); }
  /** Half ball: a plain dome of radius r and height h standing on y. */
  dome(x: number, y: number, z: number, r: number, h = r, seg = 24) { const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.5), 0, Math.PI * 2, 0, Math.PI / 2); g.scale(r, h, r); g.computeVertexNormals(); g.translate(x, y, z); return this.add(g); }
  tube(points: V3[], r: number, seg = 6, closed = false, smooth = true) { const v = points.map(p => new THREE.Vector3(...p)); let path: THREE.Curve<THREE.Vector3>; if (smooth && v.length > 2) path = new THREE.CatmullRomCurve3(v, closed, "centripetal"); else { const c = new THREE.CurvePath<THREE.Vector3>(); for (let i = 0; i + 1 < v.length; i++) c.add(new THREE.LineCurve3(v[i], v[i + 1])); path = c; } return this.add(new THREE.TubeGeometry(path, Math.max(2, smooth ? points.length * 5 : points.length * 2), r, seg, closed)); }
  ring(x: number, y: number, z: number, R: number, r: number, axis: "x" | "y" | "z" = "y", seg = 28, arc = Math.PI * 2) { const g = new THREE.TorusGeometry(R, r, 8, seg, arc); if (axis === "x") g.rotateY(Math.PI / 2); else if (axis === "y") g.rotateX(Math.PI / 2); g.translate(x, y, z); return this.add(g); }
  /** Flat outline in the x-y plane pushed `depth` along +z, with optional holes. */
  slab(outline: [number, number][], depth: number, holes: [number, number][][] = [], z = 0, curve = 8) { const s = new THREE.Shape(outline.map(p => new THREE.Vector2(...p))); for (const h of holes) s.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(...p)))); const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: curve }); g.translate(0, 0, z); return this.add(g); }
  /** Smooth sheet through rows of points; `wrap` joins the last column to the first. The front is where row x column points. */
  skin(rows: V3[][], wrap = false, flip = false) {
    const R = rows.length, C = rows[0].length, pos: number[] = [], nor: number[] = [], idx: number[] = [], at = (r: number, c: number) => rows[Math.max(0, Math.min(R - 1, r))][wrap ? (c + C) % C : Math.max(0, Math.min(C - 1, c))], n = wrap ? C + 1 : C;
    for (let r = 0; r < R; r++) for (let c = 0; c < n; c++) { const p = at(r, c), u0 = at(r - 1, c), u1 = at(r + 1, c), v0 = at(r, c - 1), v1 = at(r, c + 1), a = [u1[0] - u0[0], u1[1] - u0[1], u1[2] - u0[2]], b = [v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]], x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0], l = (Math.hypot(x, y, z) || 1) * (flip ? -1 : 1); pos.push(...p); nor.push(x / l, y / l, z / l); }
    for (let r = 0; r + 1 < R; r++) for (let c = 0; c + 1 < n; c++) { const k = r * n + c; if (flip) idx.push(k, k + 1, k + n, k + 1, k + n + 1, k + n); else idx.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); } return this.mesh(pos, nor, idx);
  }
  /** Rounded body swept along z through stations [z, y, width, height]; `n` squares the section (2 is an ellipse, 5 nearly a box). */
  pod(stations: [number, number, number, number][], n = 2.6, seg = 20, x = 0) {
    const rows: V3[][] = [], S = stations, at = (i: number, k: number) => S[Math.max(0, Math.min(S.length - 1, i))][k]; for (let i = 0; i + 1 < S.length; i++) for (let q = 0; q < 5; q++) { const t = q / 5, c = (k: number) => { const a = at(i - 1, k), b = at(i, k), d = at(i + 1, k), e = at(i + 2, k); return 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t); }; rows.push(ringOf(c(0), c(1), Math.max(0.002, c(2)), Math.max(0.002, c(3)))); }
    const L = S[S.length - 1], F = S[0]; rows.push(ringOf(L[0], L[1], L[2], L[3])); rows.unshift(ringOf(F[0], F[1], 0.002, 0.002)); rows.push(ringOf(L[0], L[1], 0.002, 0.002)); return this.skin(rows, true, L[0] > F[0]);
    function ringOf(z: number, y: number, w: number, h: number): V3[] { return Array.from({ length: seg }, (_, i) => { const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return [x + (Math.sign(c) * Math.pow(Math.abs(c), 2 / n) * w) / 2, y + (Math.sign(s) * Math.pow(Math.abs(s), 2 / n) * h) / 2, z]; }); }
  }
  geometry() {
    const g = new THREE.BufferGeometry(), at = (n: string, a: number[], k: number) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), k)); at("position", this.pos, 3); at("normal", this.nor, 3); at("color", this.col, 3); at("aPbr", this.pbr, 3); g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.idx), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
/** Outline of an opening with a round or pointed head, anticlockwise from the lower left. */
export function archOutline(x: number, y: number, w: number, h: number, pointed = 0, seg = 10): [number, number][] {
  const r = w / 2, spring = y + h - r * (1 + pointed), out: [number, number][] = [[x - r, y], [x + r, y]]; for (let i = 0; i <= seg; i++) { const a = (Math.PI * i) / seg, k = Math.sin(a); out.push([x + Math.cos(a) * r, spring + k * r * (1 + pointed * k * k)]); } return out;
}

const models: THREE.MeshStandardMaterial[] = [];
/** The one material behind every Mesher model. Dust settles on ledges and the lower edges are grubbier, as they are in the city. `moving` pins the grime to the object instead of the ground, for wheels and people. */
export function modelMaterial(moving = false) {
  if (models[+moving]) return models[+moving]; const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: moving ? THREE.DoubleSide : THREE.FrontSide });
  m.onBeforeCompile = s => {
    s.uniforms.uNight = facadeUniforms.uNight; s.uniforms.uWet = facadeUniforms.uWet;
    s.vertexShader = "attribute vec3 aPbr; varying vec3 vPbr; varying vec3 vMw; varying float vUp;\n" + s.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
      { vec4 mw = vec4(transformed, 1.0); vec3 mn = objectNormal;
      #ifdef USE_INSTANCING
        mw = instanceMatrix * mw; mn = mat3(instanceMatrix) * mn;
      #endif
      vMw = ${moving ? "position" : "(modelMatrix * mw).xyz"}; vUp = normalize(mat3(modelMatrix) * mn).y; vPbr = aPbr; }`);
    s.fragmentShader = `uniform float uNight; uniform float uWet; varying vec3 vPbr; varying vec3 vMw; varying float vUp;
      float mh(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float mn3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(mh(i), mh(i + vec3(1, 0, 0)), f.x), mix(mh(i + vec3(0, 1, 0)), mh(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(mh(i + vec3(0, 0, 1)), mh(i + vec3(1, 0, 1)), f.x), mix(mh(i + vec3(0, 1, 1)), mh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
    ` + s.fragmentShader
      .replace("#include <color_fragment>", `#include <color_fragment>
        { float n = mn3(vMw * 1.7) * 0.6 + mn3(vMw * 7.0) * 0.4; float dull = vPbr.x; diffuseColor.rgb *= 1.0 + (n - 0.5) * 0.34 * dull; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.36, 0.28), clamp(vUp, 0.0, 1.0) * 0.16 * dull * (0.4 + n)); }`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(vPbr.x * mix(1.0, 0.7, uWet) + (mn3(vMw * 5.0) - 0.5) * 0.12, 0.03, 1.0);")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = vPbr.y;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += vColor.rgb * (vPbr.z < 0.0 ? -vPbr.z : vPbr.z * uNight);");
  };
  m.customProgramCacheKey = () => "kanpur-model" + moving; return (models[+moving] = m);
}
