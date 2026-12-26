/**
 * The ground of one map tile. Streets, footpaths and parks are painted into a small mask as soft-edged distance bands; the shader then
 * cuts crisp, broken asphalt edges out of that mask and fills it with tarmac, pavers, grass or river silt, drifted dust, repair
 * patches, manholes and, in the rain, standing water. One quad per tile, so nothing in the ground can flicker against anything else. Open
 * road does not work out the grass and pavers it would cover, nor a footpath the tarmac: half of it all would be painted over. What makes
 * one patch of ground lighter, drier or barer than the next comes from noise that repeats only after hundreds of metres (grain.ts), so that
 * no pattern of tiles shows from a roof.
 */
import * as THREE from "three";
import { surfaceTexture } from "./proceduralTextures";
import { facadeUniforms } from "./facadeMaterial";
import { TILE } from "./groundMask";
import { graphicsNow } from "../state/store";
import { grainSheets } from "./grain";

/** The mask as the graphics card wants it. */
export function maskTexture(data: Uint8Array, size: number) { const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; t.onUpdate = () => { (t.image as { data: unknown }).data = null; }; return t; }

/** Where the ground lies a little lower and rain stays: 1 in the middle of a puddle. Effects.tsx mirrors the street in the same ones. */
export const PUDDLE = "smoothstep(0.0, -0.11, m2 * 0.7 + m3 * 0.5)";
const BODY = `
  {
    vec2 w = vGw, wx = dFdx(w), wy = dFdy(w); vec4 mask = texture2D(uMask, vGuv); if (mask.a < 0.5) discard; vec3 mk = mask.rgb; float far = clamp(length(abs(wx) + abs(wy)) * 6.0, 0.0, 1.0);
    vec3 dA = texture2D(uDirtC, w / 9.0).rgb; float m1 = texture2D(uMottle, w / 640.0).r - 0.5, m2 = texture2D(uMottle, vec2(-w.y, w.x) / 102.4).r - 0.5, m3 = texture2D(uMottle, vec2(w.y, -w.x) / 211.0).r - 0.5, d0 = dA.r - 0.376; // each goes about 0.13 (the last 0.06) to either side of nothing: broad, small and middling patches, and grit
    float jag = -0.144 + d0 * 0.34 + m2 * 0.09;
    float road = smoothstep(0.46, 0.53, mk.r + jag * 0.55), pave = smoothstep(0.44, 0.52, mk.g + jag * 0.3), park = smoothstep(0.35, 0.65, mk.b + jag * 0.5);
    // silt: the bare earth of the plain, trodden darker beside the tarmac
    vec3 dirt = dA * (1.01 + 0.63 * m3); dirt = mix(dirt, dirt * vec3(0.72, 0.7, 0.68), smoothstep(0.05, 0.45, mk.r) * 0.6); dirt *= vec3(0.92, 0.97, 1.08); vec3 col = dirt; float rough = 0.97; vec2 nm = vec2(0.0);
    if (road < 0.998) {
    nm = (textureGrad(uDirtN, w / 5.0, wx / 5.0, wy / 5.0).xy - 0.5) * 1.1;
    // grass: the blades come from the picture, without its own dry spots, which used to come back every seven metres
    float scrub = smoothstep(0.06, 0.22, m1 * 0.8 + m3 * 0.6 + d0 * 0.4) * (1.0 - smoothstep(0.02, 0.22, mk.r + mk.g)) * 0.55, green = max(park, scrub);
    if (green > 0.002) { vec3 gr = textureGrad(uGrassC, w / 7.0, wx / 7.0, wy / 7.0).rgb * clamp(vec3(0.0613, 0.0891, 0.0155) / max(textureLod(uGrassC, w / 7.0, 5.0).rgb, 0.004), 0.45, 2.2) * (0.82 + 0.5 * m1 + 0.3 * m3); gr = mix(gr, vec3(0.3, 0.255, 0.12) * (0.82 + 1.2 * d0), smoothstep(0.05, 0.24, m2 * 0.6 + m1 * 0.7 + d0 * 0.5) * 0.6); col = mix(col, gr * vec3(0.8, 0.76, 0.56), green); }
    // (squares that are given a number of their own are counted round and round, 257 to a side: far from the middle of the city the plain count is too big for a graphics card to tell one from the next, and stones lay in rows)
    // bare ground looked at closely: wheel ruts, stones pressed into the dust, bits of straw
    float bare = uFine * (1.0 - road) * (1.0 - pave) * (1.0 - green), stand = smoothstep(1.0, 0.45, far) * bare, close = smoothstep(0.62, 0.2, far) * bare;
    if (stand > 0.01) {
      float run = w.x * 0.83 + w.y * 0.557, side = w.y * 0.83 - w.x * 0.557 + 1.7 * sin(run * 0.105 + m1 * 1.9), lane = fract(side / 9.4) * 9.4, off = min(abs(lane - 3.3), abs(lane - 4.7)), rut = smoothstep(0.15, 0.06, off) * smoothstep(0.05, 0.2, m2 + 0.3 * d0), tread = 0.5 + 0.5 * sin(run * 52.0 + off * 38.0);
      col *= 1.0 - stand * rut * (0.13 + 0.17 * tread * close); col *= 1.0 + 0.1 * stand * smoothstep(0.12, 0.2, off) * smoothstep(0.3, 0.2, off) * smoothstep(0.05, 0.2, m2); nm *= 1.0 - 0.5 * stand * rut;
    }
    if (close > 0.01) {
      vec2 q = w * 13.0, c = floor(q), f = fract(q), lean = vec2(0.0); float best = 9.0, id = 0.0, thick = 0.035 + 0.17 * smoothstep(0.02, 0.2, m2 + 0.4 * d0); // more of them here than there
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)); float h1 = fract(sin(dot(mod(c + g, 257.0), vec2(127.1, 311.7))) * 43758.5453), h2 = fract(h1 * 57.31), h3 = fract(h1 * 913.7); if (h3 > thick) continue; vec2 o = f - g - 0.12 - 0.76 * vec2(h1, h2); float a = h2 * 6.28, r = 0.1 + 0.95 * h3; o = mat2(cos(a), -sin(a), sin(a), cos(a)) * o * vec2(1.0, 1.35); float d = length(o) / r; if (d < best) { best = d; id = h1; lean = (f - g - 0.12 - 0.76 * vec2(h1, h2)) / r; } }
      float stone = smoothstep(1.0, 0.8, best + 0.25 * d0 - 0.056) * close; vec3 sc = mix(vec3(0.3, 0.275, 0.245), vec3(0.47, 0.39, 0.3), id) * (0.7 + 0.55 * fract(id * 31.7)); col *= 1.0 - 0.38 * close * smoothstep(1.55, 1.0, best) * (1.0 - stone); col = mix(col, sc, stone); nm = mix(nm, lean * 0.85, stone);
      vec2 s5 = w * 4.3, sc5 = mod(floor(s5), 257.0); float hs = fract(sin(dot(sc5, vec2(269.5, 183.3))) * 43758.5453); vec2 so = fract(s5) - 0.25 - 0.5 * vec2(fract(hs * 17.3), fract(hs * 71.9)); float sa = hs * 40.0; so = mat2(cos(sa), -sin(sa), sin(sa), cos(sa)) * so; float straw = step(hs, 0.34) * smoothstep(0.013, 0.007, abs(so.y + 0.35 * so.x * so.x)) * smoothstep(0.16, 0.13, abs(so.x)) * close; col = mix(col, vec3(0.6, 0.5, 0.31) * (0.7 + 0.6 * fract(hs * 91.0)), straw * 0.85);
    }
    // footpath pavers, sunk and stained, with a dusty joint against the buildings
    float slab = pave * (1.0 - park); if (slab > 0.002) { vec3 pv = textureGrad(uPaveC, w / 4.0, wx / 4.0, wy / 4.0).rgb * (0.712 + 0.3 * m1 + 0.18 * d0); pv = mix(pv, dirt * 0.95, smoothstep(0.07, 0.2, m2 * 0.7 + m3 * 0.35 + d0 * 0.9) * 0.6); col = mix(col, pv * vec3(0.86, 0.82, 0.76), slab); nm = mix(nm, (textureGrad(uPaveN, w / 4.0, wx / 4.0, wy / 4.0).xy - 0.5) * 1.5, slab); }
    }
    float pit = 0.0;
    if (road > 0.002) {
    // tarmac
    vec3 a1 = textureGrad(uAsphC, w / 3.1, wx / 3.1, wy / 3.1).rgb, a2 = textureGrad(uAsphC, vec2(w.y, -w.x) / 11.3 + 0.37, vec2(wx.y, -wx.x) / 11.3, vec2(wy.y, -wy.x) / 11.3).rgb; vec3 as = mix(a1, a2, 0.45); as = vec3(dot(as, vec3(0.333))) * vec3(1.05, 1.0, 0.93) * (0.844 + 0.3 * m1);
    vec2 pc = w / 11.0, pid = floor(pc), pf = fract(pc) - 0.5; float ph = fract(sin(dot(pid, vec2(127.1, 311.7))) * 43758.5453); vec2 pr = mat2(cos(ph * 6.0), -sin(ph * 6.0), sin(ph * 6.0), cos(ph * 6.0)) * (pf + (ph - 0.5) * 0.3); float patchy = step(0.66, ph) * smoothstep(0.02, 0.0, max(abs(pr.x) - 0.13 - 0.12 * ph, abs(pr.y) - 0.09 - 0.1 * fract(ph * 7.0)) + (d0 - 0.224) * 0.04); as = mix(as, as * 0.62, patchy); // fresh repair patches
    float wear = smoothstep(0.06, 0.2, m1 * 0.6 + m2 * 0.7); as = mix(as, as * 1.22 + 0.012, wear * 0.6); float oil = smoothstep(0.1, 0.2, m2 * 0.8 - m1 * 0.3 + d0 * 0.5); as *= 1.0 - 0.28 * oil * smoothstep(0.75, 1.0, mk.r);
    float dust = clamp(smoothstep(0.92, 0.48, mk.r + jag * 0.4) * 0.85 + smoothstep(0.07, 0.25, m3 * 0.9 + d0 * 0.5) * 0.3, 0.0, 0.9); as = mix(as, dirt * vec3(0.72, 0.67, 0.59), dust);
    vec2 bowl = vec2(0.0); if (uFine > 0.5 && far < 0.95 && mk.r > 0.6) { // where the tarmac has given way: cracked all over first, then holed, worse on some streets than on others
      float poor = smoothstep(0.05, 0.2, m1 * 1.1 + m3 * 0.3);
      vec2 hc = w / 7.0, hi = floor(hc); float hh = fract(sin(dot(hi, vec2(41.7, 289.3))) * 43758.5453); vec2 ho = (fract(hc) - 0.28 - 0.44 * vec2(fract(hh * 5.1), fract(hh * 19.3))) * 7.0; float hr = 0.24 + 0.5 * fract(hh * 7.7), hd = length(ho * vec2(1.0, 0.7 + 0.6 * fract(hh * 3.1))) / hr - 0.2 + d0 * 2.2 + m2 * 0.5, has = step(hh, 0.05 + 0.3 * poor) * step(0.66, mk.r);
      pit = has * smoothstep(1.0, 0.84, hd); bowl = has * normalize(ho + 1e-4) * smoothstep(1.06, 0.92, hd) * smoothstep(0.45, 0.84, hd); as *= 1.0 - 0.34 * has * smoothstep(1.5, 1.0, hd) * (1.0 - pit); as = mix(as, dirt * (0.49 + 0.4 * d0), pit);
      float craze = smoothstep(0.25, 0.75, poor) * smoothstep(0.7, 0.3, far) * smoothstep(-0.08, 0.12, m2 + 0.5 * d0); if (craze > 0.01) { vec2 q = w * 2.3 + vec2(m3, m2) * 0.6, c = floor(q), f = fract(q); float a = 9.0, b = 9.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)), k = mod(c + g, 257.0), o = g + 0.1 + 0.8 * fract(sin(vec2(dot(k, vec2(127.1, 311.7)), dot(k, vec2(269.5, 183.3)))) * 43758.5453) - f; float d = dot(o, o); if (d < a) { b = a; a = d; } else if (d < b) b = d; } as *= 1.0 - 0.55 * craze * smoothstep(0.075, 0.012, sqrt(b) - sqrt(a)); }
    }
    vec2 mc = w / 37.0, mi = floor(mc); float mh = fract(sin(dot(mi, vec2(269.5, 183.3))) * 43758.5453); vec2 md = (fract(mc) - vec2(0.3 + 0.4 * mh, 0.3 + 0.4 * fract(mh * 13.0))) * 37.0; float ml = length(md); // manhole covers
    if (ml < 0.46 && mk.r > 0.85) { float ring = smoothstep(0.46, 0.44, ml); vec2 gd = abs(fract(md / 0.09) - 0.5); as = mix(as, vec3(0.13, 0.12, 0.11) + 0.07 * step(0.32, max(gd.x, gd.y)) * step(ml, 0.33), ring); }
    col = mix(col, as, road); nm = mix(nm, (textureGrad(uAsphN, w / 3.1, wx / 3.1, wy / 3.1).xy - 0.5) * 0.9 * (1.0 - dust * 0.7), road); nm -= bowl * 1.25 * road; rough = mix(rough, 0.86, road);
    }
    float gutter = road * (1.0 - smoothstep(0.52, 0.6, mk.r + jag * 0.3)) * smoothstep(0.4, 0.6, mk.g); col *= 1.0 - 0.42 * gutter; // dirt line where tarmac meets the kerb
    float low = ${PUDDLE}, wet = uWet * (1.0 - park * 0.6), pool = max(wet * low, smoothstep(0.1, 0.5, uWet) * pit * road); col *= 1.0 - 0.46 * wet; rough = mix(rough, 0.5, wet * (0.14 + 0.62 * road + 0.5 * pave * (1.0 - road))); rough = mix(rough, 0.04, pool); nm *= 1.0 - pool; col = mix(col, col * vec3(0.55, 0.56, 0.6), pool);
    if (uRain > 0.02 && pool > 0.05 && far < 0.7) { // rings where drops fall into the standing water
      vec2 lean = vec2(0.0); for (int k = 0; k < 2; k++) { vec2 q = w * (k == 0 ? 2.7 : 4.3) + float(k) * 7.31, c = mod(floor(q), 257.0); float h = fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453), t = fract(uTime * (0.8 + 0.6 * h) + h * 7.0); vec2 o = fract(q) - 0.5 - (vec2(fract(h * 17.3), fract(h * 71.9)) - 0.5) * 0.44; float d = length(o), r = t * 0.46; lean += (o / max(d, 1e-3)) * sin(clamp((d - r) * 46.0, -6.283, 6.283)) * smoothstep(0.14, 0.0, abs(d - r)) * (1.0 - t); }
      nm += lean * 0.55 * uRain * pool * smoothstep(0.7, 0.3, far); }
    diffuseColor.rgb = col; gRough = rough; gN = normalize(vec3(nm.x * (1.0 - far * 0.8), 1.0, nm.y * (1.0 - far * 0.8)));
  }
`;
let shared: Record<string, { value: unknown }> | null = null;
function maps() { return (shared ??= { uAsphC: { value: surfaceTexture("asphalt", "color") }, uAsphN: { value: surfaceTexture("asphalt", "normal") }, uPaveC: { value: surfaceTexture("pavement", "color") }, uPaveN: { value: surfaceTexture("pavement", "normal") }, uGrassC: { value: surfaceTexture("grass", "color") }, uDirtC: { value: surfaceTexture("dirt", "color") }, uDirtN: { value: surfaceTexture("dirt", "normal") }, uMottle: grainSheets().uMottle }); }
/** Ground material for one tile; the program is shared, only the mask differs. */
export function groundMaterial(mask: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, maps(), { uMask: { value: mask }, uWet: facadeUniforms.uWet, uRain: facadeUniforms.uRain, uTime: facadeUniforms.uTime, uFine: { value: graphicsNow().near >= 0.75 ? 1 : 0 } });
    s.vertexShader = "varying vec2 vGuv; varying vec2 vGw;\n" + s.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n vGuv = uv; vGw = (modelMatrix * vec4(transformed, 1.0)).xz;");
    s.fragmentShader = "uniform sampler2D uMask, uAsphC, uAsphN, uPaveC, uPaveN, uGrassC, uDirtC, uDirtN, uMottle; uniform float uWet, uFine, uRain, uTime; varying vec2 vGuv; varying vec2 vGw; float gRough; vec3 gN;\n" + s.fragmentShader.replace("#include <map_fragment>", BODY).replace("#include <roughnessmap_fragment>", "float roughnessFactor = gRough;").replace("#include <normal_fragment_maps>", "normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);").replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n reflectedLight.indirectSpecular *= 1.0 - 0.62 * uWet; // walls, trees and cars stand between a street and most of the sky; Effects.tsx puts them back into it");
  };
  m.customProgramCacheKey = () => "kanpur-ground"; return m;
}
/** Flat quad covering a tile whose corner is (x0, z0). */
export function groundQuad(x0: number, z0: number) {
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([x0, 0, z0, x0 + TILE, 0, z0, x0, 0, z0 + TILE, x0 + TILE, 0, z0 + TILE], 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); g.setIndex([0, 2, 1, 1, 2, 3]); return g;
}
