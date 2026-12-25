/**
 * Two shaders that draw every wall, window, door, shutter and shop in the city. Nothing here is an image: brick courses, plaster
 * stains, window grilles, curtains and stocked shop interiors are computed per pixel, so they stay sharp up close and never repeat.
 *
 * Openings are flat quads a centimetre off the wall. The shader follows the line of sight past that quad into the wall, which gives
 * windows a real reveal and shops a real room behind them without any extra geometry.
 */
import * as THREE from "three";

/** Shared by every facade material and the ground. `uNight` runs 0 (day) to 1 (night), `uWet` follows the rain and dries after it, `uRain` is what falls right now. `uCity` is the night as the city lights it: 0 when the mains fail. */
export const facadeUniforms = { uNight: { value: 0 }, uCity: { value: 0 }, uWet: { value: 0 }, uRain: { value: 0 }, uTime: { value: 0 } };

/** What an opening quad shows. */
export const OPENING = { casement: 0, sliding: 1, louvred: 2, ventilator: 3, door: 4, gate: 5, shop: 6, shutter: 7, arch: 8, glazing: 9, mill: 10 } as const;
/** What an open shop sells: the whole part of its seed. */
export const STOCK = { kirana: 0, snacks: 1, cloth: 2, chemist: 3, hardware: 4, electronics: 5 } as const;
/** What a wall quad is made of. */
export const WALL = { painted: 0, brick: 1, cement: 2, redbrick: 3, marble: 4, glassPanel: 5 } as const;

const NOISE = `
  float fh1(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
  float fh2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float fvn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fh2(i), fh2(i + vec2(1.0, 0.0)), f.x), mix(fh2(i + vec2(0.0, 1.0)), fh2(i + vec2(1.0, 1.0)), f.x), f.y); }
  float ffbm(vec2 p) { return fvn(p) * 0.5 + fvn(p * 2.03 + 17.1) * 0.27 + fvn(p * 4.1 + 5.7) * 0.15 + fvn(p * 8.3 + 31.0) * 0.08; }
  float fss(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
  float fbox(float x, float a, float b, float w) { return clamp((x - a) / w + 0.5, 0.0, 1.0) * clamp((b - x) / w + 0.5, 0.0, 1.0); }
  vec3 fpack(float h) { return h < 0.2 ? vec3(0.58, 0.1, 0.07) : h < 0.36 ? vec3(0.74, 0.5, 0.1) : h < 0.5 ? vec3(0.13, 0.3, 0.17) : h < 0.64 ? vec3(0.1, 0.2, 0.42) : h < 0.78 ? vec3(0.7, 0.66, 0.56) : h < 0.88 ? vec3(0.46, 0.22, 0.08) : vec3(0.4, 0.13, 0.24); }
  float fbar(float x, float period, float width, float w) { float f = abs(fract(x / period) - 0.5) * period; float hard = clamp((width * 0.5 - f) / w + 0.5, 0.0, 1.0); return mix(hard, width / period, clamp(w * 2.2 / period - 0.35, 0.0, 1.0)); }
`;
const VERT_HEAD = `
  attribute vec4 aFace; attribute vec3 aTint;
  varying vec2 vFp; flat varying vec4 vFace; flat varying vec3 vTint; varying vec3 vFw; flat varying vec3 vFn;
`;
const VERT_BODY = `
  vFp = uv; vFace = aFace; vTint = aTint; vFw = (modelMatrix * vec4(transformed, 1.0)).xyz; vFn = normalize(mat3(modelMatrix) * normal);
`;
const FRAG_HEAD = `
  uniform float uNight; uniform float uWet;
  varying vec2 vFp; flat varying vec4 vFace; flat varying vec3 vTint; varying vec3 vFw; flat varying vec3 vFn;
  vec3 fNormal; float fRough; float fMetal; vec3 fGlow;
  ${NOISE}
`;

/** Wall attributes: aFace = (material, seed, wall top in metres, storey height); aTint = paint; uv = metres along and up the wall. */
const WALL_BODY = `
  {
    vec2 p = vFp; float seed = vFace.y, topGap = vFace.z - p.y; int mat = int(vFace.x + 0.5);
    vec2 fw = fwidth(p); float px = max(max(fw.x, fw.y), 0.0005), near = 1.0 - fss(0.012, 0.07, px);
    fNormal = vFn; fRough = 0.93; fMetal = 0.0; fGlow = vec3(0.0);
    float cloud = ffbm(p * 0.33 + seed * 91.7), run = ffbm(vec2(p.x * 2.3, p.y * 0.2) + seed * 37.0), grain = fvn(p * 46.0);
    vec3 c = vTint * (0.86 + 0.26 * cloud);
    vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), vFn));
    if (mat == 1 || mat == 3) { // brick, laid in stretcher bond
      vec2 b = p / vec2(0.236, 0.078); float row = floor(b.y); b.x += 0.5 * mod(row, 2.0); vec2 id = vec2(floor(b.x), row), f = fract(b); vec2 w = max(fw / vec2(0.236, 0.078), 0.002);
      float mortar = 1.0 - fbox(f.x, 0.025, 0.975, w.x) * fbox(f.y, 0.075, 0.925, w.y); mortar = mix(0.2, mortar, near);
      float tone = mix(0.5, fh2(id + seed * 17.0), near); vec3 clay = mat == 3 ? vec3(0.42, 0.105, 0.065) : vec3(0.44, 0.2, 0.125);
      c = clay * (0.72 + 0.56 * tone) * (0.85 + 0.3 * cloud); c = mix(c, vec3(0.42, 0.38, 0.33) * (0.8 + 0.3 * cloud), mortar * 0.85);
      fNormal = normalize(fNormal + near * 0.5 * (T * (fss(0.93, 1.0, f.x) - fss(0.07, 0.0, f.x)) + vec3(0.0, 1.0, 0.0) * (fss(0.86, 1.0, f.y) - fss(0.14, 0.0, f.y))));
      if (mat == 1) { float skim = fss(0.55, 0.62, ffbm(p * 0.6 + seed * 13.0)); c = mix(c, vec3(0.45, 0.43, 0.4) * (0.8 + 0.35 * cloud), skim); }
    } else if (mat == 2) { // bare cement render, floated by hand
      c = vec3(0.47, 0.455, 0.43) * (0.74 + 0.5 * cloud); c *= 0.94 + 0.12 * fvn(p * vec2(1.4, 9.0));
    } else if (mat == 4) { // white marble slabs
      vec2 s = p / vec2(0.9, 0.6); vec2 f = fract(s); float vein = 1.0 - fss(0.0, 0.05, abs(ffbm(p * 1.3 + floor(s) * 3.1) - 0.5)); c = vTint * (0.93 + 0.1 * fh2(floor(s))) * (1.0 - 0.1 * vein);
      c *= 1.0 - 0.18 * near * (1.0 - fbox(f.x, 0.006, 0.994, fw.x) * fbox(f.y, 0.008, 0.992, fw.y)); fRough = 0.34;
    }
    if (mat == 0) { // paint over plaster: peels low down and under the roof line, shows cement beneath
      float peel = fss(0.66, 0.7, ffbm(p * 0.9 + seed * 53.0) + 0.14 * fss(1.6, 0.0, p.y) + 0.1 * fss(1.4, 0.0, topGap) - 0.12 * fh1(seed * 7.0));
      c = mix(c, vec3(0.5, 0.475, 0.43) * (0.8 + 0.3 * cloud), peel * 0.8);
      float cr = abs(ffbm(p * 0.55 + seed * 29.0) - 0.5); c *= 1.0 - 0.2 * near * (1.0 - fss(0.0, 0.003 + px * 0.12, cr)) * fss(0.48, 0.62, ffbm(p * 0.21 + seed * 7.0));
    }
    if (mat != 4) {
      float stain = fss(0.46, 0.8, run) * fss(4.5, 0.0, topGap), band = 1.0 - fss(0.0, 0.5, fract((vFace.z - p.y) / vFace.w) * vFace.w);
      c *= 1.0 - 0.52 * stain - 0.12 * band * (0.4 + run);
      float damp = fss(1.3, 0.0, p.y + (cloud - 0.5) * 1.7); c = mix(c, c * vec3(0.5, 0.47, 0.42) + vec3(0.02, 0.022, 0.01), damp * 0.8);
      c = mix(c, vec3(0.43, 0.37, 0.29), 0.1 + 0.16 * fss(3.0, 0.0, p.y)); // street dust
      c *= 0.95 + 0.1 * grain * near;
    }
    c *= mix(0.62, 1.0, fss(0.0, 1.5, p.y)); // sky light is blocked near the pavement
    fNormal = normalize(fNormal + near * 0.16 * (T * (fvn(p * 9.0) - fvn(p * 9.0 + vec2(0.35, 0.0))) + vec3(0.0, 1.0, 0.0) * (fvn(p * 9.0) - fvn(p * 9.0 + vec2(0.0, 0.35)))));
    diffuseColor.rgb = c * (1.0 - 0.25 * uWet); fRough = mix(fRough, 0.6, uWet * 0.5);
  }
`;

/** Opening attributes: aFace = (kind, seed, width, height), where the whole part of a shop's seed is what it sells (see STOCK); aTint = frame or shutter colour; uv = metres from the lower left corner. */
const OPEN_BODY = `
  {
    vec2 p = vFp; int kind = int(vFace.x + 0.5); float seed = vFace.y; vec2 S = vFace.zw; vec2 fw = fwidth(p); float px = max(max(fw.x, fw.y), 0.0006), near = 1.0 - fss(0.01, 0.06, px);
    if (kind == 8) { float r = S.x * 0.5; if (p.y > S.y - r && length(p - vec2(r, S.y - r)) > r) discard; }
    fNormal = vFn; fRough = 0.8; fMetal = 0.0; fGlow = vec3(0.0); vec3 up = vec3(0.0, 1.0, 0.0), T = normalize(cross(up, vFn));
    vec3 V = normalize(cameraPosition - vFw); vec2 slope = -vec2(dot(V, T), V.y) / max(dot(V, vFn), 0.06); // metres sideways per metre of depth
    float stock = floor(seed); seed = fract(seed);
    float r1 = fh1(seed * 91.3 + 1.7), r2 = fh1(seed * 47.9 + 3.1), r3 = fh1(seed * 133.7 + 7.7), r4 = fh1(seed * 71.1 + 11.3);
    float depth = kind == 6 ? 3.2 + 1.6 * r1 : kind == 7 ? 0.1 : kind == 9 ? 0.06 : kind == 3 ? 0.12 : kind == 5 ? 0.08 : 0.17;
    // walk the sight line from the wall face to the back of the recess
    float tx = slope.x > 0.0 ? (S.x - p.x) / max(slope.x, 1e-4) : p.x / max(-slope.x, 1e-4), ty = slope.y > 0.0 ? (S.y - p.y) / max(slope.y, 1e-4) : p.y / max(-slope.y, 1e-4);
    float t = min(depth, min(tx, ty)); bool back = t >= depth - 1e-5; vec2 q = p + slope * t; vec3 sideN = tx < ty ? -sign(slope.x) * T : vec3(0.0, -sign(slope.y), 0.0);
    vec3 c; float shade = 1.0;
    if (kind == 6) { // ------------------------------------------------------------------ open shop: a room 3 to 5 m deep
      vec2 g; vec3 hit = vec3(q, t);
      if (back) g = q; else g = tx < ty ? vec2(t, q.y) : vec2(q.x, t);
      bool floorOrCeiling = !back && ty <= tx;
      if (floorOrCeiling) { if (slope.y > 0.0) { c = vec3(0.62, 0.6, 0.55); float tube = fbox(abs(q.x - S.x * 0.5), -0.6, 0.6, px) * fbox(t, 1.1, 1.18, px * 4.0); c += tube * 3.0; }
        else { vec2 tl = fract(vec2(q.x, t) / 0.45); c = vec3(0.4, 0.37, 0.33) * (0.9 + 0.2 * fh2(floor(vec2(q.x, t) / 0.45))) * (1.0 - 0.3 * near * (1.0 - fbox(tl.x, 0.02, 0.98, px * 4.0) * fbox(tl.y, 0.02, 0.98, px * 4.0))); } }
      else { // shelves of goods round the walls
        float rowH = stock < 1.5 ? 0.3 : stock < 2.5 ? 0.42 : stock < 3.5 ? 0.24 : 0.36; float row = floor(g.y / rowH), fy = fract(g.y / rowH); float cw = (stock < 1.5 ? 0.13 : stock < 2.5 ? 0.3 : stock < 3.5 ? 0.08 : 0.2) * (0.7 + 0.6 * fh2(vec2(row, seed * 31.0)));
        float col = floor(g.x / cw), fx = fract(g.x / cw), h = fh2(vec2(col + seed * 57.0, row)), h3 = fh2(vec2(col, row + 3.7 + seed * 19.0));
        vec3 good = fpack(h) * (0.75 + 0.4 * h3); good = stock < 1.5 ? mix(good, vec3(0.62, 0.55, 0.42), 0.18) : stock < 2.5 ? mix(good, good.brg, step(0.5, fract(h * 7.0))) * 1.15 : stock < 3.5 ? mix(vec3(0.74, 0.78, 0.76), good, 0.3) : stock < 4.5 ? mix(vec3(0.33, 0.27, 0.2), good, 0.16) : mix(vec3(0.1, 0.115, 0.14), good, 0.36);
        float fill = step(fy, 0.45 + 0.42 * h3) * fbox(fx, 0.05, 0.95, max(px * 3.0 / cw, 0.02)); vec3 rack = vec3(0.3, 0.24, 0.18);
        c = mix(rack * 0.45, good, fill * step(0.09, h)); c = mix(c, rack, 1.0 - fss(0.03, 0.06, fy)); c = mix(vec3(0.3, 0.27, 0.25), c, clamp(1.4 - px * 7.0, 0.35, 1.0)); if (g.y > S.y - 0.42) c = vec3(0.55, 0.52, 0.47); }
      float shade2 = 1.0 - 0.13 * hit.z; c *= shade2;
      // counter across part of the front, with a glass case in sweet shops and chemists
      float cz = 0.55, cy = 0.95; vec2 cp = p + slope * cz; float c0 = r3 < 0.5 ? 0.0 : S.x * 0.32, c1 = r3 < 0.5 ? S.x * 0.68 : S.x;
      if (t > cz && cp.x > c0 && cp.x < c1 && cp.y < cy && cp.y > 0.0) { vec3 wood = mix(vec3(0.33, 0.2, 0.11), vec3(0.62, 0.62, 0.6), step(0.5, r4)); c = wood * (0.8 + 0.2 * fvn(cp * vec2(2.0, 30.0))); if (r4 > 0.4 && cp.y > 0.34) { vec2 tr = vec2(cp.x / 0.24, cp.y / 0.2); float tk = fh2(floor(tr) + seed * 9.0); vec2 tb = fract(tr * vec2(5.0, 3.0)) - 0.5; vec3 sweet = tk < 0.3 ? vec3(0.62, 0.33, 0.08) : tk < 0.55 ? vec3(0.72, 0.62, 0.42) : tk < 0.75 ? vec3(0.36, 0.16, 0.07) : vec3(0.32, 0.42, 0.2); c = mix(vec3(0.5, 0.5, 0.48) * 0.5, sweet * (0.75 + 0.5 * fss(0.5, 0.1, length(tb))), step(0.16, fract(tr.y)) * 0.85); fRough = 0.15; } if (cp.y > cy - 0.05) c = vec3(0.7, 0.68, 0.64); }
      else if (t > cz && slope.y < 0.0) { float td = (p.y - cy) / max(-slope.y, 1e-4); vec2 tp = p + slope * td; if (td > cz && td < 1.05 && tp.x > c0 && tp.x < c1) { c = vec3(0.6, 0.57, 0.5); float k = fh2(floor(vec2(tp.x, td) / 0.14) + seed); if (k > 0.55) c = fpack(fract(k * 5.0)) * 0.9; } }
      // packets hanging in strips from the lintel
      vec2 hp = p + slope * 0.12; float hc = floor(hp.x / 0.14); if (stock < 1.5 && hp.x > 0.0 && hp.x < S.x && hp.y > S.y - 0.35 - 0.5 * fh1(hc + seed * 77.0) && fh1(hc * 1.7 + seed * 5.0) > 0.35) { float seg = fract(hp.y / 0.11); c = fpack(fh1(hc + seed)) * (0.8 + 0.5 * step(0.12, seg)); }
      float lamp = 0.32 + 1.15 * uNight; fGlow = c * lamp * (0.65 + 0.35 * shade2) * vec3(1.0, 0.97, 0.9); shade = 0.55; fNormal = back ? vFn : sideN; fRough = max(fRough, 0.6);
      if (p.y > S.y - 0.24) { c = vTint * (0.7 + 0.3 * step(0.5, fract(p.y / 0.04))); fGlow = vec3(0.0); shade = 0.8; fNormal = vFn; } // rolled-up shutter
    } else if (!back) { // reveal of the opening, seen from an angle
      c = vec3(0.62, 0.58, 0.51) * (kind == 7 ? 0.6 : 1.0); fNormal = sideN; shade = slope.y > 0.0 && ty <= tx ? 0.42 : 0.72;
    } else if (kind == 7) { // -------------------------------------------------------------- rolling steel shutter
      float slat = fract(q.y / 0.085); c = vTint * (0.8 + 0.25 * fvn(q * 1.7 + seed * 9.0)); float rust = fss(0.62, 0.8, ffbm(q * vec2(1.1, 0.7) + seed * 23.0) + 0.16 * fss(0.6, 0.0, q.y)); c = mix(c, vec3(0.24, 0.12, 0.065), rust * 0.75);
      fNormal = normalize(vFn + up * (slat - 0.5) * 0.95 * near); c *= mix(0.86, 0.72 + 0.34 * fss(0.0, 0.3, slat), near); fRough = 0.52; fMetal = 0.25; if (q.y < 0.09) c = vec3(0.17);
      vec2 hd = abs(q - vec2(S.x * 0.5, 0.42)); if (hd.x < 0.16 && hd.y < 0.02) c = vec3(0.08); // lifting handle
      vec2 bill = (q - vec2(S.x * (0.16 + 0.5 * r2), 1.15 + 0.4 * r3)) / vec2(0.36, 0.5); if (r1 > 0.45 && bill.x > 0.0 && bill.x < 1.0 && bill.y > 0.0 && bill.y < 1.0) { c = mix(vec3(0.75, 0.72, 0.6), 0.5 + 0.5 * cos(6.2831 * (r4 + vec3(0.0, 0.3, 0.6))), step(0.62, bill.y)) * (1.0 - 0.3 * step(0.5, fract(bill.y * 9.0)) * step(bill.y, 0.6)); fRough = 0.9; }
    } else if (kind == 4 || kind == 5) { // ------------------------------------------------- timber door or sheet-iron gate
      vec2 d = q / S; float leaf = kind == 5 || S.x > 1.15 ? 2.0 : 1.0, lx = fract(d.x * leaf); c = vTint * (0.8 + 0.28 * fvn(q * vec2(22.0, 1.6) + seed * 8.0)); vec2 pn = vec2(lx, fract(d.y * (kind == 5 ? 2.0 : 3.0)));
      float inset = fbox(pn.x, 0.14, 0.86, px * leaf / S.x * 1.5) * fbox(pn.y, 0.1, 0.9, px * 3.0 / S.y * 1.5); c *= mix(1.0, 0.74, inset * near); fNormal = normalize(vFn + near * 0.6 * (T * (fss(0.2, 0.12, pn.x) - fss(0.8, 0.88, pn.x))));
      c *= 1.0 - 0.6 * fbox(lx, -1.0, 0.012, px); if (kind == 5) { fRough = 0.55; fMetal = 0.3; c = mix(c, vec3(0.22, 0.11, 0.06), 0.6 * fss(0.6, 0.8, ffbm(q * 1.6 + seed * 31.0))); }
      vec2 kn = abs(q - vec2(leaf > 1.5 ? S.x * 0.44 : S.x * 0.86, 1.05)); if (kn.x < 0.035 && kn.y < 0.09) { c = vec3(0.62, 0.5, 0.25); fMetal = 0.8; fRough = 0.35; } shade = 0.85;
    } else if (kind == 3) { // -------------------------------------------------------------- concrete louvre in a bathroom wall
      float l = fract(q.y / 0.11); c = mix(vec3(0.05), vec3(0.55, 0.52, 0.47), step(0.45, l)); fNormal = normalize(vFn + up * 0.6 * step(0.45, l));
    } else { // ------------------------------------------------------------------------------ glass: casement, sliding, louvred, arched, curtain wall, mill
      float panesX = kind == 9 ? max(1.0, floor(S.x / 1.15 + 0.5)) : kind == 10 ? max(2.0, floor(S.x / 0.42 + 0.5)) : kind == 1 && S.x > 1.7 ? 3.0 : 2.0, panesY = kind == 9 ? max(1.0, floor(S.y / 1.6 + 0.5)) : kind == 10 ? max(3.0, floor(S.y / 0.42 + 0.5)) : kind == 8 ? 3.0 : 1.0;
      vec2 cell = q / S * vec2(panesX, panesY), id = floor(cell), f = fract(cell) * S / vec2(panesX, panesY), cs = S / vec2(panesX, panesY); float fr = kind == 9 ? 0.03 : kind == 10 ? 0.018 : kind == 1 ? 0.035 : 0.055;
      float pane = fbox(f.x, fr, cs.x - fr, px) * fbox(f.y, fr, cs.y - fr, px); float ph = fh2(id + seed * 61.0);
      // what stands behind the glass: a curtain, or the dim room
      vec2 rq = p + slope * (depth + 1.7); vec3 room = vec3(0.1, 0.095, 0.085) * (0.6 + 0.7 * fvn(rq * 1.3 + seed * 5.0)); float cur = step(0.42, fh1(id.x + seed * 13.0)); vec3 cl = mix(vec3(0.5, 0.45, 0.37), 0.4 + 0.28 * cos(6.2831 * (r2 + vec3(0.0, 0.3, 0.62))), 0.6); float fold = 0.72 + 0.28 * sin(q.x * 58.0 + 2.0 * sin(q.x * 13.0)); if (cur > 0.5 && kind != 10) room = mix(room, cl * mix(0.86, fold, near) * 0.55, 0.88);
      if (kind == 10 && ph > 0.78) room = vec3(0.012); vec3 glass = mix(room, vec3(0.3, 0.29, 0.26), 0.16 + 0.12 * fvn(q * 3.0 + seed)); if (kind == 9) glass = mix(vec3(0.035, 0.06, 0.075), vTint * 0.35, 0.5) * (0.8 + 0.4 * ph);
      bool solid = kind == 2 && ph > 0.3; vec3 frame = vTint;
      if (solid) { float l = fract(f.y / 0.055); glass = vTint * (0.62 + 0.4 * l); }
      c = mix(frame * (0.85 + 0.2 * fvn(q * 14.0)), glass, pane); fRough = mix(0.62, solid ? 0.7 : 0.07, pane); fMetal = kind == 1 || kind == 9 ? 0.35 * (1.0 - pane) : 0.0; shade = mix(1.0, 0.92, pane);
      float lit = step(0.5 - 0.12 * step(8.5, float(kind)), fh1(seed * 211.0 + (kind == 9 ? id.x * 3.0 + id.y * 7.0 : 0.0))) * uNight * pane * (solid ? 0.12 : 1.0) * (kind == 10 ? 0.0 : 1.0); vec3 bulb = r4 > 0.45 ? vec3(1.0, 0.74, 0.42) : vec3(0.82, 0.92, 1.0); fGlow = bulb * lit * mix(vec3(0.6), cl + 0.25, cur) * (0.75 + 0.35 * r1);
      if (kind < 3 || kind == 8) { // security grille a few centimetres in front of the panes
        vec2 gq = p + slope * 0.045; float style = floor(r3 * 4.0), bars = 0.0, gw = max(px, 0.0015);
        if (style < 1.0) bars = max(fbar(gq.y, 0.125, 0.014, gw), fbar(gq.x, S.x / 3.0, 0.016, gw)); else if (style < 2.0) bars = max(fbar(gq.x, 0.105, 0.014, gw), fbar(gq.y, S.y / 2.0, 0.018, gw)); else if (style < 3.0) { vec2 dd = vec2(gq.x + gq.y, gq.x - gq.y); bars = max(fbar(dd.x, 0.24, 0.018, gw * 1.4), fbar(dd.y, 0.24, 0.018, gw * 1.4)); }
        if (bars > 0.0) { c = mix(c, mix(vec3(0.045), vTint * 0.35, step(0.6, r4)), bars * 0.9); fRough = mix(fRough, 0.5, bars); fGlow *= 1.0 - bars * 0.8; } }
    }
    // soft contact shadow where the lintel and jambs meet the opening
    if (kind != 6) { float lip = fss(0.0, 0.34, S.y - p.y); shade *= mix(0.5, 1.0, lip) * mix(0.78, 1.0, fss(0.0, 0.12, min(p.x, S.x - p.x))); }
    diffuseColor.rgb = c * shade;
  }
`;

function patch(mat: THREE.MeshStandardMaterial, body: string, key: string) {
  mat.onBeforeCompile = shader => {
    shader.uniforms.uNight = facadeUniforms.uCity; shader.uniforms.uWet = facadeUniforms.uWet;
    shader.vertexShader = VERT_HEAD + shader.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n" + VERT_BODY);
    shader.fragmentShader = FRAG_HEAD + shader.fragmentShader
      .replace("#include <map_fragment>", body)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = fRough;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = fMetal;")
      .replace("#include <normal_fragment_maps>", "normal = normalize((viewMatrix * vec4(fNormal, 0.0)).xyz);")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += fGlow;");
  };
  mat.customProgramCacheKey = () => "kanpur-" + key;
  return mat;
}

let wall: THREE.MeshStandardMaterial | null = null, opening: THREE.MeshStandardMaterial | null = null;
/** One material for every wall in the city, so a whole block is a single draw call. */
export function wallMaterial() { return (wall ??= patch(new THREE.MeshStandardMaterial({ roughness: 0.93 }), WALL_BODY, "wall")); }
/** One material for every window, door, shutter and shopfront. Drawn just in front of the wall it sits in. */
export function openingMaterial() { return (opening ??= patch(new THREE.MeshStandardMaterial({ roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, envMapIntensity: 1.3 }), OPEN_BODY, "opening")); }
