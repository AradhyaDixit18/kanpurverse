/**
 * Trees grown in code. Each species has a few individuals, built once as a single model: a fluted trunk with root flare and lime wash,
 * boughs that bend and fork, and sprays of the species' own leaves (needle-fine neem, heart-shaped peepal, long mango, drooping ashoka).
 * A street of them costs one draw per individual; far ones are pictures of the same models, taken when the game starts.
 */
import * as THREE from "three";
import { blueprint, rng, SPECIES, SPECIES_LIST, type Season, type Species } from "@kanpurverse/shared";
import { liveSky, sunNow } from "./skyTexture";
import { pack, unpack } from "./packing";
import { facadeUniforms } from "./facadeMaterial";
import { GRAIN_GLSL, grainSheets } from "./grain";

export const INDIVIDUALS = 3, COLS = 4, ROWS = 3;
type V3 = [number, number, number];
type LeafShape = "pinnate" | "heart" | "lance" | "droop" | "oval" | "fern";
/** Leaf shape, length of one leaf on a 512-pixel spray, how many, and how glossy. */
const LEAF: Record<Species, { shape: LeafShape; len: number; count: number; hang: number }> = {
  neem: { shape: "pinnate", len: 128, count: 17, hang: 0.25 }, peepal: { shape: "heart", len: 74, count: 40, hang: 0.45 }, banyan: { shape: "oval", len: 82, count: 38, hang: 0.1 }, mango: { shape: "lance", len: 118, count: 44, hang: 0.55 }, ashoka: { shape: "droop", len: 132, count: 40, hang: 1 },
  gulmohar: { shape: "fern", len: 150, count: 15, hang: 0.2 }, amaltas: { shape: "oval", len: 64, count: 46, hang: 0.3 }, jamun: { shape: "lance", len: 92, count: 48, hang: 0.25 }, eucalyptus: { shape: "droop", len: 118, count: 34, hang: 1.2 }, guava: { shape: "oval", len: 70, count: 44, hang: 0.15 }, hedge: { shape: "oval", len: 58, count: 62, hang: 0.1 }, palm: { shape: "lance", len: 0, count: 0, hang: 0 },
};
/** One spray per species on a sheet of light greys; the crown's own colour sets the green. */
function paintLeaves(cell: number) {
  const c = document.createElement("canvas"); c.width = COLS * cell; c.height = ROWS * cell; const x = c.getContext("2d")!, u = cell / 512; x.lineCap = "round";
  SPECIES_LIST.forEach((sp, n) => {
    const L = LEAF[sp], r = rng(n * 977 + 13); x.save(); x.beginPath(); x.rect((n % COLS) * cell, Math.floor(n / COLS) * cell, cell, cell); x.clip(); x.translate((n % COLS) * cell + cell / 2, Math.floor(n / COLS) * cell + cell / 2); x.scale(u, u);
    const blade = (len: number, w: number, tail: number) => { x.beginPath(); x.moveTo(0, 0); if (L.shape === "heart") { x.bezierCurveTo(len * 0.02, -w * 1.15, len * 0.5, -w * 1.05, len * 0.74, -w * 0.16); x.lineTo(len + tail, 0); x.lineTo(len * 0.74, w * 0.16); x.bezierCurveTo(len * 0.5, w * 1.05, len * 0.02, w * 1.15, 0, 0); } else { x.bezierCurveTo(len * 0.25, -w, len * 0.68, -w * 0.8, len, 0); x.bezierCurveTo(len * 0.68, w * 0.8, len * 0.25, w, 0, 0); } x.closePath(); };
    const leaf = (px: number, py: number, a: number, len: number) => {
      const light = 150 + r() * 95, warm = r() * 22, wide = L.shape === "heart" ? 0.4 : L.shape === "oval" ? 0.3 : L.shape === "droop" ? 0.09 : 0.15; x.save(); x.translate(px, py); x.rotate(a);
      if (L.shape === "pinnate" || L.shape === "fern") { const pairs = L.shape === "fern" ? 15 : 8; x.strokeStyle = "rgb(" + (light * 0.8 | 0) + "," + (light * 0.78 | 0) + "," + (light * 0.5 | 0) + ")"; x.lineWidth = 2.4; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(len * 0.5, len * 0.05, len, len * 0.02); x.stroke();
        for (let k = 1; k <= pairs; k++) for (const s of [-1, 1]) { const t = k / (pairs + 0.4), l = (L.shape === "fern" ? 30 : 40) * (0.6 + 0.8 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12))) * (0.85 + r() * 0.3); x.save(); x.translate(len * t, len * 0.05 * Math.sin(t * 2.6)); x.rotate(s * (0.95 + 0.25 * r())); const g = light * (0.86 + 0.24 * r()); x.fillStyle = "rgb(" + Math.min(255, g + warm | 0) + "," + Math.min(255, g + warm * 0.6 | 0) + "," + (g * 0.82 | 0) + ")"; blade(l, l * (L.shape === "fern" ? 0.2 : 0.17), 0); x.fill(); x.restore(); } }
      else { const w = len * wide, g = x.createLinearGradient(0, -w, 0, w); const tone = (k: number) => "rgb(" + Math.min(255, light * k + warm | 0) + "," + Math.min(255, light * k + warm * 0.6 | 0) + "," + (light * k * 0.84 | 0) + ")"; g.addColorStop(0, tone(1.04)); g.addColorStop(0.49, tone(0.9)); g.addColorStop(0.5, tone(0.76)); g.addColorStop(1, tone(0.86)); x.fillStyle = g; blade(len, w, L.shape === "heart" ? len * 0.24 : 0); x.fill(); x.strokeStyle = tone(1.18); x.lineWidth = 1.5; x.beginPath(); x.moveTo(2, 0); x.lineTo(len * 0.9, 0); x.stroke(); }
      x.restore();
    };
    if (sp === "palm") { // one whole frond, stalk along the middle, leaflets swept towards its tip
      x.strokeStyle = "rgb(196,190,120)"; x.lineWidth = 9; x.beginPath(); x.moveTo(-250, 0); x.lineTo(236, 0); x.stroke(); for (let k = 0; k < 58; k++) for (const s of [-1, 1]) { const t = (k + 0.5) / 58, len = 238 * Math.pow(Math.sin(Math.PI * (0.05 + 0.9 * t)), 0.5) * (0.88 + 0.16 * r()), g = 150 + r() * 80; x.save(); x.translate(-246 + 482 * t, 0); x.rotate(s * (1.2 - 0.55 * t + (r() - 0.5) * 0.12)); x.fillStyle = "rgb(" + (g * 0.98 | 0) + "," + (g | 0) + "," + (g * 0.8 | 0) + ")"; blade(len, 8.5, 0); x.fill(); x.restore(); } x.restore(); return; }
    // a twig that forks twice, leaves along it, densest towards the tips
    const spots: [number, number, number][] = []; x.strokeStyle = "rgb(96,80,58)"; for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2 + r() * 0.7, len = 105 + r() * 70, bend = (r() - 0.5) * 0.9; let px = 0, py = 0, d = a; x.lineWidth = 4.5; for (let i = 1; i <= 6; i++) { const nx = px + Math.cos(d) * len / 6, ny = py + Math.sin(d) * len / 6; x.beginPath(); x.moveTo(px, py); x.lineTo(nx, ny); x.stroke(); x.lineWidth *= 0.8; px = nx; py = ny; d += bend / 6; if (i > 1) spots.push([px, py, d]); } }
    for (let k = 0; k < L.count; k++) { const [px, py, d] = spots[Math.floor(r() ** 0.8 * spots.length)], len = L.len * (0.72 + 0.5 * r()), out = Math.hypot(px, py) + len; let a = d + (r() - 0.5) * 2.3; const down = Math.PI / 2; a += Math.sin(down - a) * L.hang * 0.6; leaf(px, py, a, out > 246 ? len * Math.max(0.35, (246 - Math.hypot(px, py)) / len) : len); }
    x.restore();
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
let leaves: THREE.CanvasTexture | null = null;
export const leafSheet = (cell = 512) => (leaves ??= paintLeaves(cell));

/** Vertices of one tree. `what` is leaf (1) or wood (0), how freely it sways, its place in the gust, and how lit it is. */
class Grove {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = []; what: number[] = []; idx: number[] = [];
  put(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, c: THREE.Color, leaf: number, free: number, phase: number, lit: number) { this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(u, v); this.col.push(c.r, c.g, c.b); this.what.push(leaf, free, phase, lit); return this.pos.length / 3 - 1; }
  /** Bent, tapering limb through points, with flutes and a root flare when it is the trunk. */
  limb(points: THREE.Vector3[], r0: number, r1: number, sides: number, c: THREE.Color, free0: number, free1: number, trunk = false, seed = 0) {
    const n = points.length, start = this.pos.length / 3, t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), o = new THREE.Vector3(), p = new THREE.Vector3(); let run = 0;
    for (let i = 0; i < n; i++) { t.subVectors(points[Math.min(n - 1, i + 1)], points[Math.max(0, i - 1)]).normalize(); a.set(Math.abs(t.y) > 0.9 ? 1 : 0, Math.abs(t.y) > 0.9 ? 0 : 1, 0).cross(t).normalize(); b.crossVectors(t, a); if (i) run += points[i].distanceTo(points[i - 1]); const k = i / (n - 1), y = points[i].y, base = r0 + (r1 - r0) * k;
      for (let s = 0; s <= sides; s++) { const q = (s / sides) * Math.PI * 2, flare = trunk ? 0.85 * Math.exp(-y * 4.2) * (0.55 + 0.6 * Math.max(0, Math.cos(q * 5 + seed))) : 0, flute = trunk ? 0.07 * Math.sin(q * 6 + y * 1.4 + seed) + 0.04 * Math.sin(q * 11 - y * 2) : 0.04 * Math.sin(q * 3 + run * 3), r = base * (1 + flare + flute); o.copy(a).multiplyScalar(Math.cos(q)).addScaledVector(b, Math.sin(q)); p.copy(points[i]).addScaledVector(o, r); this.put(p, o, (s / sides) * r0 * 6.28, run, c, 0, free0 + (free1 - free0) * k, 0, trunk ? 1 : 0.86); } }
    for (let i = 0; i + 1 < n; i++) for (let s = 0; s < sides; s++) { const q = start + i * (sides + 1) + s, w = q + sides + 1; this.idx.push(q, q + 1, w, q + 1, w + 1, w); }
  }
  packed() { return pack(this.pos, this.nor, this.idx, { half: { uv: [this.uv, 2] }, paint: { color: this.col }, full: {} })!; }
}
export interface TreeModel { near: THREE.BufferGeometry; mid: THREE.BufferGeometry; /** Trunk radius and height, crown half width, top. */ r: number; h: number; wide: number; top: number }
const DUST = new THREE.Color(0x8d8a68), UP = new THREE.Vector3(0, 1, 0);
/** Palms: a straight ringed stem and a crown of fronds, the young ones upright, the old ones hanging. */
function growPalm(which: number, season: Season): TreeModel {
  const b = blueprint("palm", 1009 * (which + 1) + 11 * 131, season, 1), sheet = SPECIES_LIST.indexOf("palm"), H = b.trunk.h, u0 = (sheet % COLS) / COLS, v0 = 1 - (Math.floor(sheet / COLS) + 1) / ROWS, du = 1 / COLS, dv = 1 / ROWS, bark = new THREE.Color(b.trunk.color), greens = SPECIES.palm.greens; let wide = 0, top = 0;
  const build = (lod: 0 | 1) => {
    const g = new Grove(), r = rng(which * 7919 + 77), lean = (r() - 0.5) * 0.35, stem = (t: number) => new THREE.Vector3(lean * t * t, H * t, lean * 0.6 * t * t); g.limb((lod ? [0, 0.1, 0.5, 1] : [0, 0.04, 0.12, 0.3, 0.5, 0.7, 0.9, 1]).map(t => { const p = stem(t); if (!t) p.y = -0.12; return p; }), b.trunk.r * 1.15, b.trunk.r * 0.72, lod ? 6 : 12, bark, 0, 0.1, true, which);
    const head = stem(1), col = new THREE.Color(), n = new THREE.Vector3(), p = new THREE.Vector3(), side = new THREE.Vector3(), rows = lod ? 4 : 7, N = lod ? 11 : 18; for (let i = 0; i < N; i++) {
      const a = i * 2.39996 + r() * 0.3, age = i / (N - 1), rise0 = 1.35 - 1.25 * age, bend = 1.15 + 0.55 * age, long = 2.5 + 0.7 * r(), w = 0.56 + 0.12 * r(), free = 0.8, ph = r(); let x = 0, y = 0; col.set(greens[i % greens.length]).lerp(DUST, 0.06 + 0.16 * age * r()).multiplyScalar(1.06 - 0.25 * age); const ids: number[][] = [];
      for (let k = 0; k <= rows; k++) { const t = k / rows, e = rise0 - bend * t * (0.5 + 0.5 * t), c = Math.cos(e), s = Math.sin(e); if (k) { x += (c * long) / rows; y += (s * long) / rows; } p.set(head.x + Math.cos(a) * (0.08 + x), head.y - 0.05 + y, head.z + Math.sin(a) * (0.08 + x)); n.set(-Math.cos(a) * s, c, -Math.sin(a) * s); side.set(-Math.sin(a), 0, Math.cos(a)); wide = Math.max(wide, Math.hypot(p.x, p.z) + 0.2); top = Math.max(top, p.y + 0.3); const lit = 0.62 + 0.38 * (1 - age * 0.7), half = w * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, 0.18 + t * 0.8)));
        ids.push([-1, 0, 1].map(q => g.put(p.clone().addScaledVector(side, q * half).addScaledVector(n, q ? -half * 0.42 : 0), n.clone().addScaledVector(side, q * 0.5).normalize(), u0 + du * (0.004 + 0.992 * t), v0 + dv * (0.5 + q * 0.494), col, 1, free * t, ph, lit))); }
      for (let k = 0; k < rows; k++) for (const q of [0, 1]) g.idx.push(ids[k][q], ids[k][q + 1], ids[k + 1][q], ids[k][q + 1], ids[k + 1][q + 1], ids[k + 1][q]); }
    const geo = unpack(g.packed(), true), w = new THREE.BufferAttribute(Uint8Array.from(g.what, x => Math.round(Math.max(0, Math.min(1, x)) * 255)), 4, true); geo.setAttribute("aWhat", w); return geo;
  };
  const near = build(0), mid = build(1); return { near, mid, r: b.trunk.r, h: H, wide, top };
}
function grow(sp: Species, which: number, season: Season, dense: number): TreeModel {
  if (sp === "palm") return growPalm(which, season);
  const b = blueprint(sp, 1009 * (which + 1) + SPECIES_LIST.indexOf(sp) * 131, season, 1), sheet = SPECIES_LIST.indexOf(sp), greens = SPECIES[sp].greens, hang = LEAF[sp].hang, bark = new THREE.Color(b.trunk.color), v = (p: V3) => new THREE.Vector3(...p);
  const centre = b.blobs.reduce((m, q) => m.add(v(q.p)), new THREE.Vector3()).divideScalar(b.blobs.length), low = Math.min(...b.blobs.map(q => q.p[1] - q.s[1])), top = Math.max(...b.blobs.map(q => q.p[1] + q.s[1])), wide = Math.max(...b.blobs.map(q => Math.hypot(q.p[0], q.p[2]) + q.s[0]));
  const build = (lod: 0 | 1) => {
    const g = new Grove(), r = rng(which * 7919 + sheet * 31 + 5), sides = lod ? 6 : 12, H = b.trunk.h, lean = (r() - 0.5) * 0.3, bow = (t: number) => new THREE.Vector3(Math.sin(t * 2.4 + which) * 0.1 * H * 0.12 + lean * t * 0.25, H * t, Math.cos(t * 2 + which * 2) * 0.08 * H * 0.12);
    const heights = lod ? [0, 0.12, 0.45, 1.06] : [0, 0.03, 0.08, 0.16, 0.3, 0.5, 0.75, 1.06]; g.limb(heights.map(t => { const p = bow(t); if (t === 0) p.y = -0.12; return p; }), b.trunk.r, b.trunk.r * 0.6, sides, bark, 0, 0.12, true, which * 2 + sheet);
    const tips: THREE.Vector3[] = [], limbCol = bark.clone().multiplyScalar(0.86);
    for (const q of b.blobs) { // a bough into every leaf mass, forking near its end
      const start = bow(0.72 + 0.3 * r()), end = v(q.p).add(new THREE.Vector3(0, q.s[1] * 0.1, 0)), mid = start.clone().lerp(end, 0.5).add(new THREE.Vector3((r() - 0.5) * 0.5, -0.18 * start.distanceTo(end) * (0.4 + r()), (r() - 0.5) * 0.5)), curve = new THREE.QuadraticBezierCurve3(start, mid, end), R = Math.max(0.045, b.trunk.r * (0.44 - 0.03 * b.blobs.indexOf(q)));
      g.limb(curve.getPoints(lod ? 2 : 5), R, R * 0.4, lod ? 4 : 7, limbCol, 0.15, 0.55); if (!lod) for (let k = 0; k < 5; k++) { const from = curve.getPoint(0.45 + 0.5 * r()), way = new THREE.Vector3(r() - 0.5, r() * 0.7 - 0.1, r() - 0.5).normalize(), to = v(q.p).add(new THREE.Vector3(way.x * q.s[0], way.y * q.s[1], way.z * q.s[2]).multiplyScalar(0.82)); tips.push(to); g.limb([from, from.clone().lerp(to, 0.55).add(new THREE.Vector3(0, 0.12, 0)), to], R * 0.32, 0.012, 4, limbCol, 0.4, 0.8); }
    }
    for (const q of b.roots) g.limb([v(q.p).setY(-0.05), v(q.p).setY(q.h * 0.5).add(new THREE.Vector3(0.05, 0, 0.03)), v(q.p).setY(q.h)], q.r * 0.75, q.r * 0.5, lod ? 3 : 5, limbCol, 0.05, 0.3);
    const p = new THREE.Vector3(), n = new THREE.Vector3(), out = new THREE.Vector3(), a = new THREE.Vector3(), c = new THREE.Vector3(), col = new THREE.Color(), q4 = new THREE.Quaternion(), u0 = (sheet % COLS) / COLS, v0 = 1 - (Math.floor(sheet / COLS) + 1) / ROWS, du = 1 / COLS, dv = 1 / ROWS;
    b.blobs.forEach((q, bi) => {
      const flower = !greens.some(x => x === q.color) && !/^#[2-8]/.test(q.color) ? q.color : null, leaf = flower ? greens[bi % greens.length] : q.color, count = Math.round((lod ? 9 : 34) * dense * (0.55 + 0.45 * q.s[0]) * (sp === "ashoka" ? 1.35 : 1)), size = (lod ? 1.75 : 0.98) * (sp === "hedge" ? 0.62 : Math.max(0.8, Math.min(1.35, q.s[0] * 0.62)));
      for (let k = 0; k < count; k++) {
        const y = 1 - (2 * (k + 0.5)) / count, th = k * 2.39996 + bi, st = Math.sqrt(1 - y * y), deep = lod ? 0.8 : 0.5 + 0.5 * Math.pow(r(), 0.45); out.set(Math.cos(th) * st, y, Math.sin(th) * st); p.set(q.p[0] + out.x * q.s[0] * deep, q.p[1] + out.y * q.s[1] * deep, q.p[2] + out.z * q.s[2] * deep);
        n.subVectors(p, centre).multiplyScalar(0.5 / Math.max(0.6, wide)).add(out).normalize(); // the way out of the whole crown and of this mass
        // each spray stands across the way out, tilted at random, and hangs if the species does
        c.set(r() - 0.5, r() - 0.5 - hang * 0.4, r() - 0.5).normalize(); a.copy(n).addScaledVector(c, 0.75).normalize(); q4.setFromUnitVectors(new THREE.Vector3(0, 0, 1), a); const spin = hang > 0.7 ? Math.PI + (r() - 0.5) * 0.5 : r() * 6.28, e1 = new THREE.Vector3(Math.cos(spin), Math.sin(spin), 0).applyQuaternion(q4), e2 = new THREE.Vector3(-Math.sin(spin), Math.cos(spin), 0).applyQuaternion(q4); if (hang > 0.7) { e2.set(0, 1, 0).addScaledVector(a, -a.y).normalize(); e1.crossVectors(e2, a).normalize(); }
        const s = size * (0.78 + 0.5 * r()), rise = (p.y - low) / Math.max(1, top - low), lit = (0.4 + 0.6 * Math.min(1, Math.max(0, rise * 1.1))) * (0.58 + 0.42 * Math.max(0, (deep - 0.5) / 0.5)), bloom = flower && r() < 0.62; col.set(bloom ? flower! : leaf); if (!bloom) col.lerp(DUST, 0.08 + 0.1 * r()); col.multiplyScalar((bloom ? 1 : 0.86 + 0.32 * r())); const free = 0.5 + 0.5 * Math.min(1, deep), ph = r(), droop = hang > 0.7 ? 0.35 : 0.12;
        const id = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => { const w = p.clone().addScaledVector(e1, sx * s * 0.5).addScaledVector(e2, sy * s * 0.5); w.y -= droop * s * 0.25 * (sx * sx * 0.5); const m = n.clone().addScaledVector(e1, sx * 0.34).addScaledVector(e2, sy * 0.34).normalize(); return g.put(w, m, u0 + du * (0.5 + sx * 0.496), v0 + dv * (0.5 + sy * 0.496), col, 1, free, ph, Math.min(1, lit)); }); g.idx.push(id[0], id[1], id[2], id[0], id[2], id[3]);
      }
    });
    if (!lod) { const ico = new THREE.IcosahedronGeometry(0.5, 1), ip = ico.getAttribute("position"); for (const f of b.fruit) { const long = sp === "mango" ? 1.5 : sp === "jamun" ? 1.3 : 1.05, base = g.pos.length / 3; col.set(f.color); for (let i = 0; i < ip.count; i++) { n.set(ip.getX(i), ip.getY(i), ip.getZ(i)).normalize(); p.set(f.p[0] + n.x * 0.5 * f.size / long, f.p[1] + n.y * 0.5 * f.size, f.p[2] + n.z * 0.5 * f.size / long); g.put(p, n, 0, 0, col, 0.5, 0.75, 0.3, 1); } for (let i = 0; i < ip.count; i += 3) g.idx.push(base + i, base + i + 1, base + i + 2); } ico.dispose(); }
    const made = g.packed(), geo = unpack(made, true); /* kept: the menu and the game each hand them to a card of their own */ const w = new THREE.BufferAttribute(Uint8Array.from(g.what, x => Math.round(Math.max(0, Math.min(1, x)) * 255)), 4, true); geo.setAttribute("aWhat", w); return geo;
  };
  void UP; return { near: build(0), mid: build(1), r: b.trunk.r, h: b.trunk.h, wide, top };
}
const grown = new Map<string, TreeModel>();
/** The `which`-th individual of a species (built once per season and density). */
export function treeModel(sp: Species, which: number, season: Season, dense = 1): TreeModel { const k = [sp, which, season, dense].join(); let m = grown.get(k); if (!m) { m = grow(sp, which, season, dense); grown.set(k, m); } return m; }

export const treeWind = { uTime: { value: 0 }, uWind: { value: 0.3 }, uHit: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, -99, 0)) }, uHitDir: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, /** Whoever the camera is looking at, as it sees them: leaves in between make way. */ uSee: { value: new THREE.Vector3(0, 0, -0.001) } };
const SWAY = `
  #ifdef USE_INSTANCING
    vec3 foot = instanceMatrix[3].xyz; float grade = length(instanceMatrix[1].xyz);
  #else
    vec3 foot = vec3(0.0); float grade = 1.0;
  #endif
  { float ph = foot.x * 0.37 + foot.z * 0.23, loose = aWhat.y, gust = 0.55 + 0.45 * sin(uTime * 0.6 + foot.x * 0.05 + foot.z * 0.04); float lift = clamp(position.y / 9.0, 0.0, 1.2);
    transformed.x += (sin(uTime * 1.1 + ph) * 0.09 + sin(uTime * 2.3 + ph * 1.7 + aWhat.z * 6.28) * 0.05 * loose) * uWind * lift * gust; transformed.z += (cos(uTime * 0.93 + ph * 1.3) * 0.08 + sin(uTime * 2.7 + aWhat.z * 9.0 + ph) * 0.05 * loose) * uWind * lift * gust;
    if (aWhat.x > 0.75) { float f = sin(uTime * (5.0 + aWhat.z * 3.0) + aWhat.z * 40.0) * 0.022 * uWind * gust; transformed += normal * f; transformed.y += f * 0.7; } }`;
const LEAN = `
  #ifdef USE_INSTANCING
  { vec2 bw = vec2(0.0); for (int i = 0; i < 4; i++) { vec4 h = uHit[i]; float e = uTime - h.z, d = distance(foot.xz, h.xy); if (e > 0.0 && e < 3.0 && d < 3.5) bw += uHitDir[i].xy * h.w * exp(-e * 1.6) * cos(e * 7.0) * (1.0 - d / 3.5); }
    if (dot(bw, bw) > 0.0) { float wy = position.y * grade; mvPosition.xyz += (viewMatrix * vec4(bw.x * wy * 0.22, 0.0, bw.y * wy * 0.22, 0.0)).xyz; gl_Position = projectionMatrix * mvPosition; } }
  #endif`;
const NOISE = "float bh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n" + GRAIN_GLSL + "float bn(vec2 p) { return grain2At(p); }\n";
/** Keeps leaves from thinning out with distance: the further down the mip chain, the more generous the cut. */
const CUT = "float cutOut(vec4 t, vec2 uv, float size) { vec2 d = fwidth(uv) * size; float lod = max(0.0, log2(max(d.x, d.y))); return t.a * (1.0 + lod * 0.28); }\n";
/** What is not there: the gaps between leaves, those right in front of the lens, and those between her and it. */
const thin = (cell: number, then: string) => `if (vWhat.x > 0.75) { vec4 t = texture2D(map, vMapUv); if (cutOut(t, vMapUv, ${(cell * COLS).toFixed(1)}) < 0.45) discard; float nd = length(vViewPosition), hz = bh(gl_FragCoord.xy); if (nd < 2.4 && hz > smoothstep(0.7, 2.3, nd)) discard; ${then} }
        { float al = dot(-vViewPosition, uSee) / dot(uSee, uSee); if (al > 0.0 && al < 0.96 && bh(gl_FragCoord.xy) > smoothstep(0.75, 1.7, length(vViewPosition + uSee * al))) discard; }`;
let wood: THREE.MeshStandardMaterial | null = null, shade: THREE.MeshDepthMaterial | null = null, veil: THREE.MeshBasicMaterial | null = null;
/** One material for bark, leaves and fruit. */
export function treeMaterial(cell = 512) {
  if (wood) return wood; const m = (wood = new THREE.MeshStandardMaterial({ map: leafSheet(cell), vertexColors: true, roughness: 0.7, side: THREE.DoubleSide })); Object.assign(m, { defines: { STANDARD: "", QUICK_SUN: "" } });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, treeWind, grainSheets()); s.uniforms.uSunDir = liveSky.uniforms.uSunDir; s.uniforms.uSunNow = sunNow; s.uniforms.uWet = facadeUniforms.uWet;
    s.vertexShader = "uniform float uTime, uWind; uniform vec4 uHit[4], uHitDir[4]; attribute vec4 aWhat; varying vec4 vWhat; varying vec4 vBark;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vWhat = aWhat;" + SWAY + "\n vBark = vec4(uv, position.y * grade, step(0.36, fract(foot.x * 7.31 + foot.z * 3.17)) * step(aWhat.y, 0.13));").replace("#include <project_vertex>", "#include <project_vertex>" + LEAN);
    s.fragmentShader = "varying vec4 vWhat; varying vec4 vBark; uniform vec3 uSunDir, uSunNow, uSee; uniform float uWet;\n" + NOISE + CUT + s.fragmentShader
      .replace("#include <map_fragment>", `float isLeaf = step(0.75, vWhat.x), isWood = step(vWhat.x, 0.25); ${thin(cell, "diffuseColor.rgb *= t.rgb;")}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        diffuseColor.rgb *= mix(0.62, 1.0, vWhat.w); if (isWood > 0.5) { vec2 q = vec2(vBark.x * 13.0, vBark.y * 4.2); q.x += bn(q * vec2(0.4, 0.7)) * 2.0; float plate = bn(q) * 0.62 + bn(q * 2.9) * 0.38, crack = smoothstep(0.34, 0.5, plate); vec3 bark = diffuseColor.rgb * mix(0.4, 1.14, crack) * (0.82 + 0.34 * bn(vBark.xy * 2.1));
          float edge = (bn(vBark.xz * 7.0) - 0.5) * 0.07, white = vBark.w * smoothstep(1.12 + edge, 1.09 + edge, vBark.z), red = vBark.w * smoothstep(1.27 + edge, 1.24 + edge, vBark.z) * (1.0 - white), worn = 0.45 + 0.55 * smoothstep(0.25, 0.55, bn(vBark.xz * vec2(12.0, 7.0)) * 0.6 + crack * 0.4);
          bark = mix(bark, vec3(0.74, 0.71, 0.64) * (0.8 + 0.2 * crack) * (0.7 + 0.3 * smoothstep(0.0, 0.5, vBark.z)), white * worn); bark = mix(bark, vec3(0.33, 0.09, 0.045) * (0.8 + 0.2 * crack), red * worn); diffuseColor.rgb = bark * (1.0 - 0.3 * uWet); }`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = isLeaf > 0.5 ? mix(0.58, 0.3, uWet) : isWood > 0.5 ? 0.95 : 0.35;")
      .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\n if (isLeaf > 0.5) { material.specularF90 = 0.22; material.specularColor = vec3(0.02); }")
      .replace("#include <normal_fragment_begin>", "float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;")
      // a leaf is too small and too dull to mirror the sky: it gleams with the same light that falls on it
      .replace("#include <lights_fragment_maps>", THREE.ShaderChunk.lights_fragment_maps.replace("radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );", "radiance += isLeaf > 0.5 ? iblIrradiance * RECIPROCAL_PI : getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );"))
      .replace("#include <emissivemap_fragment>", "if (isLeaf > 0.5) { vec3 toSun = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz); float through = pow(max(dot(normalize(vViewPosition), -toSun), 0.0), 3.0) * 0.6 + 0.12 * max(0.0, -dot(normal, toSun)); totalEmissiveRadiance += diffuseColor.rgb * vec3(1.05, 1.15, 0.42) * uSunNow * through * 0.3 * vWhat.w; }");
  };
  m.customProgramCacheKey = () => "kanpur-tree"; return m;
}
/**
 * A crown is ten leaves deep, and every one of them used to be lit before the next was painted over it. Drawn first, with this, a tree only
 * says how far off its foremost leaf is; then a single one is lit for each point. Set back a hair, so that the leaf itself still passes.
 */
export function treeVeil(cell = 512) {
  if (veil) return veil; const m = (veil = new THREE.MeshBasicMaterial({ map: leafSheet(cell), side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }));
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, treeWind); s.vertexShader = "uniform float uTime, uWind; uniform vec4 uHit[4], uHitDir[4]; attribute vec4 aWhat; varying vec4 vWhat; varying vec3 vViewPosition;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vWhat = aWhat;" + SWAY).replace("#include <project_vertex>", "#include <project_vertex>" + LEAN + "\n vViewPosition = - mvPosition.xyz;");
    s.fragmentShader = "varying vec4 vWhat; varying vec3 vViewPosition; uniform vec3 uSee;\n" + NOISE + CUT + s.fragmentShader.replace("#include <map_fragment>", thin(cell, "")).replace("#include <opaque_fragment>", "gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);").replace("#include <tonemapping_fragment>", "").replace("#include <colorspace_fragment>", "");
  };
  m.customProgramCacheKey = () => "kanpur-tree-veil"; return m;
}
/** The same tree as the sun sees it, with holes between the leaves. */
export function treeShade(cell = 512) {
  if (shade) return shade; const m = (shade = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafSheet(cell), side: THREE.DoubleSide }));
  m.onBeforeCompile = s => { Object.assign(s.uniforms, treeWind); s.vertexShader = "uniform float uTime, uWind; uniform vec4 uHit[4], uHitDir[4]; attribute vec4 aWhat; varying vec4 vWhat;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vWhat = aWhat;" + SWAY.replace("transformed += normal * f; ", "")); s.fragmentShader = "varying vec4 vWhat;\n" + CUT + s.fragmentShader.replace("#include <map_fragment>", `if (vWhat.x > 0.75) { vec4 t = texture2D(map, vMapUv); if (cutOut(t, vMapUv, ${(cell * COLS).toFixed(1)}) < 0.45) discard; }`); };
  m.customProgramCacheKey = () => "kanpur-tree-shade"; return m;
}

// ---- far trees: pictures of the models ----
const CELL = { w: 128, h: 160, cols: 8 };
export interface Portraits { map: THREE.Texture; at: (i: number) => [number, number, number, number]; size: { w: number; h: number }[]; geo: THREE.InstancedBufferGeometry; mat: THREE.MeshStandardMaterial; dispose: () => void }
/** Draws every individual once from the side, without light, into one sheet. */
export function portraits(gl: THREE.WebGLRenderer, models: TreeModel[], most: number): Portraits {
  const rows = Math.ceil(models.length / CELL.cols), target = new THREE.WebGLRenderTarget(CELL.w * CELL.cols, CELL.h * rows, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.NoColorSpace }), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, 0, -40, 40), mesh = new THREE.Mesh(), plain = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: { value: leafSheet() } },
    vertexShader: "attribute vec4 aWhat; attribute vec4 color; varying vec4 vWhat; varying vec3 vC; varying vec2 vU; void main() { vWhat = aWhat; vC = color.rgb; vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: "uniform sampler2D map; varying vec4 vWhat; varying vec3 vC; varying vec2 vU; void main() { vec3 c = vC; if (vWhat.x > 0.75) { vec4 t = texture2D(map, vU); if (t.a < 0.4) discard; c *= t.rgb; } gl_FragColor = vec4(sqrt(c * mix(0.62, 1.0, vWhat.w)), 1.0); }" });
  mesh.frustumCulled = false; mesh.material = plain; scene.add(mesh); const old = gl.getRenderTarget(), auto = gl.autoClear, clear = gl.getClearColor(new THREE.Color()), alpha = gl.getClearAlpha(); gl.setClearColor(0x3f4a2a, 0); gl.setRenderTarget(target); gl.clear(); gl.autoClear = false; const size: { w: number; h: number }[] = [];
  models.forEach((m, i) => { const w = m.wide * 1.04, h = m.top * 1.03; size.push({ w: w * 2, h }); cam.left = -w; cam.right = w; cam.top = h; cam.bottom = 0; cam.position.set(0, 0, 20); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix(); mesh.geometry = m.mid; target.viewport.set((i % CELL.cols) * CELL.w, Math.floor(i / CELL.cols) * CELL.h, CELL.w, CELL.h); target.scissor.copy(target.viewport); target.scissorTest = true; gl.setRenderTarget(target); gl.render(scene, cam); });
  target.scissorTest = false; gl.setRenderTarget(old); gl.autoClear = auto; gl.setClearColor(clear, alpha); plain.dispose();
  const at = (i: number): [number, number, number, number] => [(i % CELL.cols) / CELL.cols, Math.floor(i / CELL.cols) / rows, 1 / CELL.cols, 1 / rows], geo = new THREE.InstancedBufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); geo.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.setAttribute("aAt", new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute("aWho", new THREE.InstancedBufferAttribute(new Float32Array(most * 2), 2).setUsage(THREE.DynamicDrawUsage)); geo.instanceCount = 0;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9 }); mat.onBeforeCompile = s => { s.uniforms.uFar = { value: target.texture }; s.uniforms.uSize = { value: size.map(q => new THREE.Vector2(q.w, q.h)) }; s.uniforms.uGrid = { value: new THREE.Vector2(CELL.cols, rows) };
    s.vertexShader = `attribute vec4 aAt; attribute vec2 aWho; uniform vec2 uSize[${models.length}]; uniform vec2 uGrid; varying vec2 vFar; varying vec2 vIn; varying float vTone;\n` + s.vertexShader.replace("#include <begin_vertex>", "vec2 big = uSize[int(aWho.x + 0.5)] * aAt.w; vec2 away = normalize(cameraPosition.xz - aAt.xz); vec3 side = vec3(away.y, 0.0, -away.x); vec3 transformed = aAt.xyz + side * position.x * big.x + vec3(0.0, position.y * big.y, 0.0); vIn = vec2(position.x * 2.0, position.y); vTone = aWho.y; vec2 cell = vec2(mod(aWho.x, uGrid.x), floor(aWho.x / uGrid.x)); vFar = (cell + vec2((aWho.y > 0.5 ? 1.0 - uv.x : uv.x), uv.y)) / uGrid;").replace("#include <beginnormal_vertex>", "vec3 objectNormal = vec3(0.0, 1.0, 0.0);");
    s.fragmentShader = "uniform sampler2D uFar; varying vec2 vFar; varying vec2 vIn; varying float vTone;\n" + s.fragmentShader.replace("#include <map_fragment>", "vec4 pic = texture2D(uFar, vFar); if (pic.a < 0.42) discard; vec3 seen = pic.rgb / max(pic.a, 0.42); diffuseColor.rgb = seen * seen * (0.9 + 0.2 * vTone);").replace("#include <normal_fragment_begin>", "float faceDirection = 1.0; vec3 normal = normalize(vec3(vIn.x * 0.85, 0.15 + 0.75 * (vIn.y - 0.35), 0.62)); normal = normalize(normal + (viewMatrix * vec4(0.0, 0.35, 0.0, 0.0)).xyz); vec3 nonPerturbedNormal = normal;"); };
  mat.customProgramCacheKey = () => "kanpur-tree-far" + models.length; return { map: target.texture, at, size, geo, mat, dispose: () => { target.dispose(); geo.dispose(); mat.dispose(); } };
}
