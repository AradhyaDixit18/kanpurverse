/**
 * What a brush would add to a face, computed once in front view: skin that varies in tone, brows hair by hair, kajal and lid creases, lips
 * with fine lines, stubble, the soft edge of the hairline, and a height map for pores and folds. It lies over the modelled head
 * (proceduralHuman.ts), whose curves it follows. Then the shader that shows it: light sinks a little way into skin and comes out red.
 */
import * as THREE from "three";
import { almond, ease, EYE, frontZ, headField, lipIn, lipLow, lipTop, mouthLine, rootAbove } from "./proceduralHuman";

/** The part of the head it covers (m, in the standing figure), and the picture's size. */
export const FACE = { x0: -0.084, y0: 1.566, w: 0.168, h: 0.206, W: 576, H: 704 };
export interface FaceArt { /** sRGB colour; alpha is how much of the skin is covered by the roots of the hair, which take the colour of the hair itself. */ colour: Uint8Array<ArrayBuffer>; /** Height (128 is level, 255 is one millimetre up) and shine. */ relief: Uint8Array<ArrayBuffer> }
const px = FACE.w / FACE.W, hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x: number, y: number) { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; }
/** Distance to the nearest of a scatter of points, for pores. */
function cells(x: number, y: number) { const i = Math.floor(x), j = Math.floor(y); let best = 9; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const dx = i + a + hash(i + a, j + b) - x, dy = j + b + hash(j + b + 9.7, i + a) - y; best = Math.min(best, dx * dx + dy * dy); } return Math.sqrt(best); }
const line = (d: number, w: number) => Math.exp(-((d / w) ** 2));
const lin = (hex: number) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const SKIN = lin(0xb08569), LIP_F = lin(0x9c5349), LIP_M = lin(0x96604f), KAJAL = lin(0x120b09), HAIR = lin(0x19110d), DARK = lin(0x2a130d);

export function paintFace(f: boolean): FaceArt {
  const { W, H } = FACE, n = W * H, R = new Float32Array(n * 3), hi = new Float32Array(n), sh = new Float32Array(n), root = new Float32Array(n);
  // how far each point of the forehead lies above the edge of the hair, on a coarse grid
  const GX = 30, GY = 20, edgeAt = new Float32Array(GX * GY), head = (x: number, y: number, z: number) => headField(Math.abs(x), y, z, f); for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) { const ax = i * 0.003, y = 1.7 + j * 0.004; edgeAt[j * GX + i] = rootAbove(ax, y, frontZ(head, ax, y), f); }
  const above0 = (ax: number, y: number) => { const u = Math.min(GX - 1.001, ax / 0.003), v = Math.min(GY - 1.001, Math.max(0, (y - 1.7) / 0.004)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = j * GX + i; return (edgeAt[o] * (1 - a) + edgeAt[o + 1] * a) * (1 - b) + (edgeAt[o + GX] * (1 - a) + edgeAt[o + GX + 1] * a) * b; };
  const over = (o: number, c: number[], a: number) => { const q = o * 3; R[q] += (c[0] - R[q]) * a; R[q + 1] += (c[1] - R[q + 1]) * a; R[q + 2] += (c[2] - R[q + 2]) * a; }, tone = (o: number, r: number, g: number, b: number) => { const q = o * 3; R[q] *= r; R[q + 1] *= g; R[q + 2] *= b; };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = FACE.x0 + (i + 0.5) * px, y = FACE.y0 + ((j + 0.5) * FACE.h) / H, ax = Math.abs(x), o = j * W + i, broad = noise(x * 95 + 3, y * 95) - 0.5, mid = noise(x * 420, y * 420 + 7) - 0.5, t = 1 + broad * 0.1 + mid * 0.055; R[o * 3] = SKIN[0] * t; R[o * 3 + 1] = SKIN[1] * t * (1 - broad * 0.05); R[o * 3 + 2] = SKIN[2] * t * (1 - broad * 0.08);
    // warmth over the cheeks, nose and chin; a cooler, darker ring round the eyes; a paler brow
    const cheek = Math.exp(-(((ax - 0.041) / 0.017) ** 2) - ((y - 1.6555) / 0.0135) ** 2), tip = Math.exp(-((ax / 0.011) ** 2) - ((y - 1.655) / 0.009) ** 2), chin = Math.exp(-((ax / 0.013) ** 2) - ((y - 1.598) / 0.01) ** 2), red = cheek * (f ? 0.2 : 0.11) + tip * 0.13 + chin * 0.07; tone(o, 1 + red * 0.25, 1 - red * 0.62, 1 - red * 0.5);
    const ex = (ax - EYE[0]) / 0.0205, ey = (y - EYE[1] + 0.002) / 0.0145, hollow = Math.exp(-(ex * ex + ey * ey) * 0.9) * (f ? 0.17 : 0.24); tone(o, 1 - hollow * 0.82, 1 - hollow, 1 - hollow * 0.94); const brow = ease(1.712, 1.735, y) * (1 - ease(0.02, 0.055, ax)); tone(o, 1 + brow * 0.035, 1 + brow * 0.035, 1 + brow * 0.02);
    let h = 0, g = 0.45 - ease(0.03, 0.06, ax) * 0.12 + tip * 0.12 + brow * 0.05;
    // folds: over the lid, under the eye, from the wing of the nose to the corner of the mouth, under the lip
    const e = almond(ax, y, f), above = y > EYE[1] - 0.0011 + (ax - EYE[0]) * (f ? 0.13 : 0.09), inEye = ax > 0.014 && ax < 0.05;
    if (inEye && above && e > 0) { const c = line(e - 0.0036, 0.0006) * ease(0.05, 0.043, ax) * ease(0.0165, 0.021, ax); tone(o, 1 - c * 0.42, 1 - c * 0.5, 1 - c * 0.5); h -= c * 0.32; const lid = ease(0.0042, 0.002, e); tone(o, 1 - lid * (f ? 0.14 : 0.06), 1 - lid * (f ? 0.2 : 0.08), 1 - lid * (f ? 0.18 : 0.07)); h += lid * 0.12; g += lid * 0.1; }
    if (inEye && !above && e > 0) { const c = line(e - 0.0062, 0.0011) * ease(0.018, 0.024, ax) * ease(0.047, 0.04, ax); tone(o, 1 - c * 0.07, 1 - c * 0.09, 1 - c * 0.09); h -= c * 0.08; }
    { const u = Math.min(1, Math.max(0, (1.656 - y) / 0.03)), cx = 0.0148 + 0.0135 * Math.pow(u, 0.8), c = line(ax - cx, 0.0016 + u * 0.0012) * ease(1.6565, 1.652, y) * ease(1.624, 1.633, y) * (f ? 0.55 : 1); tone(o, 1 - c * 0.13, 1 - c * 0.17, 1 - c * 0.17); h -= c * 0.2; } { const c = line(y - (1.6085 + ax * ax * 6), 0.0022) * (1 - ease(0.006, 0.017, ax)); tone(o, 1 - c * 0.08, 1 - c * 0.1, 1 - c * 0.1); }
    { const wx = (ax - (f ? 0.0088 : 0.0104)) / (f ? 0.0064 : 0.0075), wy = (y - 1.6532) / 0.0072, r = Math.sqrt(wx * wx + wy * wy), c = line(r - 1.02, 0.1) * ease(0.004, 0.0085, ax) * ease(1.6475, 1.651, y); tone(o, 1 - c * 0.24, 1 - c * 0.3, 1 - c * 0.3); h -= c * 0.22; const nx = (ax - 0.0056) / 0.0036, ny = (y - 1.6476 - (ax - 0.0056) * 0.28) / 0.0021; over(o, DARK, 0.92 * ease(1.25, 0.72, Math.sqrt(nx * nx + ny * ny))); }
    // lips: deeper towards the middle line, a little paler where the lower one swells, fine upright lines, a light edge
    const inside = lipIn(ax, y, f); if (inside > -0.0016) { const a = ease(-0.0003, 0.0005, inside), m = mouthLine(ax), up = y >= m, u = up ? (y - m) / Math.max(1e-4, lipTop(ax, f) - m) : (m - y) / Math.max(1e-4, m - lipLow(ax, f)), wr = (noise(x * 1500 + broad * 6, y * 260) - 0.5) * 0.24 + (noise(x * 3100, y * 400) - 0.5) * 0.12, deep = (up ? 0.86 : 1.04) * (0.72 + 0.32 * Math.min(1, u * 1.9)) * (1 + wr) * (1 - 0.16 * ease(0.013, 0.023, ax)), L = f ? LIP_F : LIP_M; over(o, [L[0] * deep, L[1] * deep, L[2] * deep], a * (f ? 0.92 : 0.72)); h += a * (wr * 0.5 + 0.06); g = g * (1 - a) + a * (f ? 0.72 : 0.5); const edge = line(inside + 0.0006, 0.0005) * 0.1; tone(o, 1 + edge, 1 + edge, 1 + edge); const gap = line(y - m, 0.00062) * ease(0.0245, 0.0225, ax); over(o, DARK, gap * 0.88); h -= gap * 0.5; const corner = Math.exp(-(((ax - 0.0242) / 0.0019) ** 2) - ((y - 1.6236) / 0.0016) ** 2); over(o, DARK, corner * 0.42); }
    // kajal along both lids, drawn out a touch at the outer corner
    if (inEye && e < 0.006) { const wing = f ? Math.exp(-(((ax - 0.0478) / 0.0028) ** 2) - ((y - (1.6888 + (ax - 0.0465) * 0.55)) / 0.0008) ** 2) : 0, a = Math.max(line(Math.max(0, e - (above ? 0.0004 : 0.0001)), above ? (f ? 0.0009 : 0.0005) : f ? 0.00055 : 0.00035) * (above ? (f ? 0.97 : 0.72) : (f ? 0.72 : 0.3) * ease(0.017, 0.028, ax)), wing * 0.85); over(o, KAJAL, a); g -= a * 0.15; }
    const pore = cells(x * 1250, y * 1250), where = 0.35 + 0.65 * Math.max(tip, Math.exp(-(((ax - 0.022) / 0.013) ** 2) - ((y - 1.66) / 0.014) ** 2)) + (f ? 0 : 0.2); if (inside < 0) { const p = ease(0.42, 0.1, pore) * where; h -= p * 0.075; tone(o, 1 - p * 0.05, 1 - p * 0.07, 1 - p * 0.07); h += (noise(x * 900, y * 700) - 0.5) * 0.045; } g += mid * 0.1; hi[o] = h; sh[o] = g;
    if (y > 1.705) root[o] = ease(-0.0035, 0.0085, above0(ax, y) + (noise(x * 1500 + 5, y * 120) - 0.5) * 0.0125 + (noise(x * 480 + 9, y * 60) - 0.5) * 0.006); // the hair thins out over a centimetre instead of stopping at a line
  }
  /** One hair: a tapering stroke. */
  const hair = (x0: number, y0: number, x1: number, y1: number, wide: number, a: number, lift: number, roots = false) => {
    const X0 = (x0 - FACE.x0) / px, Y0 = ((y0 - FACE.y0) / FACE.h) * H, X1 = (x1 - FACE.x0) / px, Y1 = ((y1 - FACE.y0) / FACE.h) * H, r = wide / px, dx = X1 - X0, dy = Y1 - Y0, l2 = dx * dx + dy * dy || 1e-6; for (let j = Math.max(0, Math.floor(Math.min(Y0, Y1) - r - 1)); j <= Math.min(H - 1, Math.ceil(Math.max(Y0, Y1) + r + 1)); j++) for (let i = Math.max(0, Math.floor(Math.min(X0, X1) - r - 1)); i <= Math.min(W - 1, Math.ceil(Math.max(X0, X1) + r + 1)); i++) { const t = Math.min(1, Math.max(0, ((i + 0.5 - X0) * dx + (j + 0.5 - Y0) * dy) / l2)), d = Math.hypot(i + 0.5 - X0 - dx * t, j + 0.5 - Y0 - dy * t), w = r * (1 - 0.75 * t), k = Math.min(1, Math.max(0, w + 0.55 - d)) * a * (1 - 0.35 * t); if (k <= 0) continue; const o = j * W + i; if (roots) root[o] += (1 - root[o]) * k; else over(o, HAIR, k); hi[o] += k * lift; }
  };
  for (const s of [1, -1]) { // brows: upright at the root, sweeping outwards and lying flatter towards the tail
    const N = f ? 170 : 250; for (let q = 0; q < N; q++) { const u = Math.pow((q + hash(q, s * 3.1)) / N, 0.92), v = hash(q * 1.7, s + 5) * 2 - 1, half = (f ? 0.0024 : 0.0036) * (1 - 0.68 * Math.pow(u, 1.6)) * (0.62 + 0.38 * ease(0, 0.12, u)), cx = 0.0128 + 0.0402 * u, cy = (f ? 1.7042 : 1.7022) + (f ? 0.0062 : 0.0038) * Math.sin(Math.min(1, u * 1.18) * Math.PI * 0.62) - (f ? 0.0075 : 0.0058) * Math.pow(Math.max(0, u - 0.62) / 0.38, 1.5), x0 = cx + (hash(q, 8) - 0.5) * 0.0012, y0 = cy + v * half, turn = 1.35 - 1.25 * Math.pow(u, 0.6) - v * 0.32, len = (0.0046 + 0.0022 * hash(q, 21)) * (0.72 + 0.28 * u); hair(s * x0, y0, s * (x0 + Math.cos(turn) * len), y0 + Math.sin(turn) * len * (v > 0.3 ? 0.62 : 1), 0.00019, (f ? 0.62 : 0.7) * ease(-0.05, 0.1, u), 0.1); }
    // the first short hairs below the hairline
    for (let q = 0; q < 620; q++) { const u = hash(q, s * 7.7 + 40), x0 = 0.0008 + 0.062 * u, out = 0.002 - Math.pow(hash(q, 77), 1.8) * 0.0125; let lo = 1.7, up = 1.772; for (let k = 0; k < 9; k++) { const m = (lo + up) / 2; if (above0(x0, m) < out) lo = m; else up = m; } const a = 1.5 - 1.15 * u * (f ? 1 : 0.4) + (hash(q, 91) - 0.5) * 0.7, len = 0.005 + 0.008 * hash(q, 33); hair(s * x0, lo, s * (x0 + Math.cos(a) * len), lo + Math.sin(a) * len, 0.00015, 0.5, 0.05, true); }
  }
  if (!f) for (let q = 0; q < 9000; q++) { const x = (hash(q, 1) - 0.5) * 0.132, y = 1.572 + hash(q, 2) * 0.092, ax = Math.abs(x), beard = ease(1.633 + ax * 0.62, 1.622 + ax * 0.62, y) * ease(1.573, 1.585, y), tache = ease(1.6335, 1.6355, y) * ease(1.6465, 1.643, y) * ease(0.03, 0.022, ax), k = Math.max(beard, tache); if (hash(q, 3) > k || lipIn(ax, y, f) > -0.0008) continue; hair(x, y, x + (hash(q, 4) - 0.5) * 0.0007, y - 0.0009, 0.0002, 0.3, 0.05); }
  const colour = new Uint8Array(n * 4), relief = new Uint8Array(n * 2), srgb = (v: number) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(Math.min(1, v), 1 / 2.4) - 0.055)); for (let o = 0; o < n; o++) { for (let c = 0; c < 3; c++) colour[o * 4 + c] = srgb(Math.max(0, R[o * 3 + c])); colour[o * 4 + 3] = Math.round(255 * Math.min(1, root[o])); relief[o * 2] = Math.max(0, Math.min(255, Math.round(128 + hi[o] * 127))); relief[o * 2 + 1] = Math.max(0, Math.min(255, Math.round(sh[o] * 255))); } return { colour, relief };
}
const arts = new Map<boolean, FaceArt>();
/** One that was painted elsewhere (paintShop.ts). */
export function keepFace(f: boolean, a: FaceArt) { if (!arts.has(f)) arts.set(f, a); }
export const faceArt = (f: boolean) => { let a = arts.get(f); if (!a) { a = paintFace(f); arts.set(f, a); } return a; };

// ---- showing it ----
const maps = new Map<boolean, { colour: THREE.DataTexture; relief: THREE.DataTexture }>();
function textures(f: boolean) {
  let m = maps.get(f); if (m) return m; const a = faceArt(f), finish = (t: THREE.DataTexture) => { t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
  const colour = finish(new THREE.DataTexture(a.colour, FACE.W, FACE.H, THREE.RGBAFormat)); colour.colorSpace = THREE.SRGBColorSpace; colour.needsUpdate = true; m = { colour, relief: finish(new THREE.DataTexture(a.relief, FACE.W, FACE.H, THREE.RGFormat)) }; maps.set(f, m); return m;
}
const n1 = (v: number) => v.toFixed(5);
/** Light that enters skin comes out a little further round the curve, red most of all. */
const SOFT = /reflectedLight\.directDiffuse \+= irradiance \* BRDF_Lambert\( material\.diffuseColor \);/;
/** Skin for people seen close: the painted face over the body's own colour, pores in the shading, and light that softens into red at the edge of shadow. */
export function skinMaterial(f: boolean): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.56 }); m.customProgramCacheKey = () => "kanpur-skin";
  m.onBeforeCompile = function (this: THREE.Material, s) {
    const t = textures(f); s.uniforms.uFace = { value: t.colour }; s.uniforms.uRelief = { value: t.relief }; s.uniforms.uRoots = { value: this.userData.roots ?? new THREE.Color(0x0c0a09) };
    s.vertexShader = "varying vec3 vBind;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vBind = position;");
    s.fragmentShader = `varying vec3 vBind; uniform sampler2D uFace, uRelief; uniform vec3 uRoots; float faceOn; vec2 faceUv; vec2 faceMix;
      vec3 bumped(vec3 p, vec3 n, vec2 dH, float side) { vec3 sx = dFdx(p), sy = dFdy(p), r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1) * side; vec3 v = abs(det) * n - sign(det) * (dH.x * r1 + dH.y * r2); float l = length(v); return l > 1e-12 ? v / l : n; }
    ` + s.fragmentShader
      .replace("#include <lights_physical_pars_fragment>", THREE.ShaderChunk.lights_physical_pars_fragment.replace(SOFT, "{ float nl = dot( geometryNormal, directLight.direction ); vec3 w = vec3( 0.2, 0.11, 0.075 ); reflectedLight.directDiffuse += clamp( ( nl + w ) / ( ( 1.0 + w ) * ( 1.0 + w ) ), 0.0, 1.0 ) * directLight.color * BRDF_Lambert( material.diffuseColor ); }"))
      .replace("#include <color_fragment>", `faceUv = (vBind.xy - vec2(${n1(FACE.x0)}, ${n1(FACE.y0)})) / vec2(${n1(FACE.w)}, ${n1(FACE.h)}); vec2 edge = min(faceUv, 1.0 - faceUv); faceOn = smoothstep(0.012, 0.034, vBind.z) * smoothstep(0.0, 0.05, min(edge.x, edge.y));
        faceMix = texture2D(uRelief, faceUv).rg; vec4 painted = texture2D(uFace, faceUv); diffuseColor.rgb *= mix(vColor.rgb, painted.rgb, faceOn); diffuseColor.rgb = mix(diffuseColor.rgb, uRoots, painted.a * faceOn);`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(roughness, 1.0 - faceMix.g, faceOn);")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        if (faceOn > 0.01) { vec2 dx = dFdx(faceUv), dy = dFdy(faceUv); float near = smoothstep(0.004, 0.0006, length(dx) + length(dy)); normal = bumped(-vViewPosition, normal, vec2(texture2D(uRelief, faceUv + dx).r - faceMix.r, texture2D(uRelief, faceUv + dy).r - faceMix.r) * 0.00165 * faceOn * near, faceDirection); }`);
  }; return m;
}
/** Hair: light runs along the strands in two bands, a white one near the root and a coloured one behind it. */
export function hairMaterial(maps2: { map: THREE.Texture; normalMap: THREE.Texture }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ ...maps2, normalScale: new THREE.Vector2(0.75, 0.75), roughness: 0.58 }); m.customProgramCacheKey = () => "kanpur-hair";
  m.onBeforeCompile = s => {
    s.vertexShader = "attribute float part; varying float vPart; varying vec3 vStrand; varying vec3 vRoot;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vRoot = position; vPart = part;").replace("#include <skinnormal_vertex>", "vec3 along = normalize(vec3(position.x * 2.2, -0.9 + smoothstep(1.74, 1.8, position.y) * 0.7, -0.35)); if (position.y < 1.61 && abs(abs(part) - 1.0) < 0.01) along = vec3(0.81, 0.58 * part, 0.0); along -= objectNormal * dot(along, objectNormal); along /= max(length(along), 1e-4);\n#include <skinnormal_vertex>\n #ifdef USE_SKINNING\n along = (skinMatrix * vec4(along, 0.0)).xyz;\n #endif\n vStrand = normalMatrix * along;");
    s.fragmentShader = "varying float vPart; varying vec3 vStrand; varying vec3 vRoot; vec3 strand; float shiftBy;\n float band(vec3 t, vec3 h, float e) { float d = dot(t, h); return smoothstep(-1.0, 0.0, d) * pow(sqrt(max(1e-5, 1.0 - d * d)), e); }\n" + s.fragmentShader
      .replace("#include <lights_physical_pars_fragment>", THREE.ShaderChunk.lights_physical_pars_fragment.replace("reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );", "{ vec3 hv = directLight.direction + geometryViewDir; hv /= max(length(hv), 1e-4); float lit = smoothstep(-0.25, 0.5, dot(geometryNormal, directLight.direction)); reflectedLight.directSpecular += directLight.color * lit * (0.012 * band(normalize(strand + geometryNormal * (shiftBy - 0.09)), hv, 120.0) + (material.diffuseColor * 0.24 + 0.002) * band(normalize(strand + geometryNormal * (shiftBy + 0.12)), hv, 26.0)); }"))
      .replace("#include <map_fragment>", "#include <map_fragment>\n { float d = abs(vPart + 0.0008 * sin(vRoot.z * 190.0)), w = 0.0011 + 0.0005 * sin(vRoot.z * 830.0), on = smoothstep(1.747, 1.757, vRoot.y) * smoothstep(-0.05, -0.02, vRoot.z); diffuseColor.rgb *= 1.0 - 0.5 * on * (1.0 - smoothstep(0.0, 0.006, d)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.27, 0.15, 0.095), 0.7 * on * (1.0 - smoothstep(w * 0.4, w * 1.6, d))); }")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n strand = vStrand - normal * dot(vStrand, normal); strand /= max(length(strand), 1e-4); shiftBy = (texture2D(map, vMapUv * vec2(1.0, 0.35)).g - 0.55) * 0.34;");
  }; return m;
}
