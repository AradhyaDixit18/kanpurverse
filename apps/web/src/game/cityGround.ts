/**
 * The ground of one map tile. Streets, footpaths and parks are painted into a small mask as soft-edged distance bands; the shader then
 * cuts crisp, broken asphalt edges out of that mask and fills it with tarmac, pavers, grass or river silt, drifted dust, repair
 * patches, manholes and, in the rain, standing water. One quad per tile, so nothing in the ground can flicker against anything else.
 */
import * as THREE from "three";
import { surfaceTexture } from "./proceduralTextures";
import { facadeUniforms } from "./facadeMaterial";
import { TILE } from "./groundMask";
import { graphicsNow } from "../state/store";

/** The mask as the graphics card wants it. */
export function maskTexture(data: Uint8Array, size: number) { const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; t.onUpdate = () => { (t.image as { data: unknown }).data = null; }; return t; }

const BODY = `
  {
    vec2 w = vGw; vec4 mask = texture2D(uMask, vGuv); if (mask.a < 0.5) discard; vec3 mk = mask.rgb; float far = clamp(length(fwidth(w)) * 6.0, 0.0, 1.0);
    vec3 dA = texture2D(uDirtC, w / 9.0).rgb, dB = texture2D(uDirtC, vec2(w.y, -w.x) / 31.0).rgb; float n0 = dA.r, n1 = texture2D(uDirtC, w / 97.0).g, n2 = texture2D(uConcC, vec2(-w.y, w.x) / 17.0).g;
    float jag = (n0 - 0.62) * 0.34 + (n2 - 0.64) * 0.22;
    float road = smoothstep(0.46, 0.53, mk.r + jag * 0.55), pave = smoothstep(0.44, 0.52, mk.g + jag * 0.3), park = smoothstep(0.35, 0.65, mk.b + jag * 0.5);
    // silt: the bare earth of the plain, trodden darker beside the tarmac
    vec3 dirt = dA * (0.52 + 1.7 * dB.g); dirt = mix(dirt, dirt * vec3(0.72, 0.7, 0.68), smoothstep(0.05, 0.45, mk.r) * 0.6); dirt *= vec3(0.92, 0.97, 1.08); vec3 col = dirt; float rough = 0.97; vec2 nm = (texture2D(uDirtN, w / 5.0).xy - 0.5) * 1.1;
    // grass
    vec3 gr = texture2D(uGrassC, w / 7.0).rgb * (0.62 + 0.7 * n1); gr = mix(gr, vec3(0.42, 0.37, 0.2) * (0.6 + 0.6 * n0), smoothstep(0.56, 0.72, n2 * 0.5 + n1 * 0.55) * 0.75); float scrub = smoothstep(0.41, 0.57, n1 * 0.55 + n2 * 0.45 + 0.1 * (n0 - 0.6)) * (1.0 - smoothstep(0.02, 0.22, mk.r + mk.g)) * 0.72; col = mix(col, gr * vec3(0.8, 0.76, 0.56), max(park, scrub));
    // bare ground looked at closely: wheel ruts, stones pressed into the dust, bits of straw
    float bare = uFine * (1.0 - road) * (1.0 - pave) * (1.0 - max(park, scrub)), stand = smoothstep(1.0, 0.45, far) * bare, close = smoothstep(0.62, 0.2, far) * bare;
    if (stand > 0.01) {
      float run = w.x * 0.83 + w.y * 0.557, side = w.y * 0.83 - w.x * 0.557 + 1.7 * sin(run * 0.105 + n1 * 5.0), lane = fract(side / 9.4) * 9.4, off = min(abs(lane - 3.3), abs(lane - 4.7)), rut = smoothstep(0.15, 0.06, off) * smoothstep(0.42, 0.56, n2 + 0.12 * (n0 - 0.6)), tread = 0.5 + 0.5 * sin(run * 52.0 + off * 38.0);
      col *= 1.0 - stand * rut * (0.13 + 0.17 * tread * close); col *= 1.0 + 0.1 * stand * smoothstep(0.12, 0.2, off) * smoothstep(0.3, 0.2, off) * smoothstep(0.42, 0.56, n2); nm *= 1.0 - 0.5 * stand * rut;
    }
    if (close > 0.01) {
      vec2 q = w * 13.0, c = floor(q), f = fract(q), lean = vec2(0.0); float best = 9.0, id = 0.0;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)); float h1 = fract(sin(dot(c + g, vec2(127.1, 311.7))) * 43758.5453), h2 = fract(h1 * 57.31), h3 = fract(h1 * 913.7); if (h3 > 0.1 + 0.26 * n1) continue; vec2 o = f - g - 0.12 - 0.76 * vec2(h1, h2); float a = h2 * 6.28, r = 0.1 + 0.95 * h3; o = mat2(cos(a), -sin(a), sin(a), cos(a)) * o * vec2(1.0, 1.35); float d = length(o) / r; if (d < best) { best = d; id = h1; lean = (f - g - 0.12 - 0.76 * vec2(h1, h2)) / r; } }
      float stone = smoothstep(1.0, 0.8, best + 0.25 * (n0 - 0.6)) * close; vec3 sc = mix(vec3(0.3, 0.275, 0.245), vec3(0.47, 0.39, 0.3), id) * (0.7 + 0.55 * fract(id * 31.7)); col *= 1.0 - 0.38 * close * smoothstep(1.55, 1.0, best) * (1.0 - stone); col = mix(col, sc, stone); nm = mix(nm, lean * 0.85, stone);
      vec2 s5 = w * 4.3, sc5 = floor(s5); float hs = fract(sin(dot(sc5, vec2(269.5, 183.3))) * 43758.5453); vec2 so = fract(s5) - 0.25 - 0.5 * vec2(fract(hs * 17.3), fract(hs * 71.9)); float sa = hs * 40.0; so = mat2(cos(sa), -sin(sa), sin(sa), cos(sa)) * so; float straw = step(hs, 0.34) * smoothstep(0.013, 0.007, abs(so.y + 0.35 * so.x * so.x)) * smoothstep(0.16, 0.13, abs(so.x)) * close; col = mix(col, vec3(0.6, 0.5, 0.31) * (0.7 + 0.6 * fract(hs * 91.0)), straw * 0.85);
    }
    // footpath pavers, sunk and stained, with a dusty joint against the buildings
    vec3 pv = texture2D(uPaveC, w / 4.0).rgb * (0.5 + 0.5 * n1 + 0.18 * n0); pv = mix(pv, dirt * 0.95, smoothstep(0.6, 0.74, n2 * 0.55 + n0 * 0.45) * 0.85); col = mix(col, pv * vec3(0.86, 0.82, 0.76), pave * (1.0 - park)); nm = mix(nm, (texture2D(uPaveN, w / 4.0).xy - 0.5) * 1.5, pave * (1.0 - park));
    // tarmac
    vec3 a1 = texture2D(uAsphC, w / 3.1).rgb, a2 = texture2D(uAsphC, vec2(w.y, -w.x) / 11.3 + 0.37).rgb; vec3 as = mix(a1, a2, 0.45); as = vec3(dot(as, vec3(0.333))) * vec3(1.05, 1.0, 0.93) * (0.7 + 0.5 * n1);
    vec2 pc = w / 11.0, pid = floor(pc), pf = fract(pc) - 0.5; float ph = fract(sin(dot(pid, vec2(127.1, 311.7))) * 43758.5453); vec2 pr = mat2(cos(ph * 6.0), -sin(ph * 6.0), sin(ph * 6.0), cos(ph * 6.0)) * (pf + (ph - 0.5) * 0.3); float patchy = step(0.66, ph) * smoothstep(0.02, 0.0, max(abs(pr.x) - 0.13 - 0.12 * ph, abs(pr.y) - 0.09 - 0.1 * fract(ph * 7.0)) + (n0 - 0.6) * 0.04); as = mix(as, as * 0.62, patchy); // fresh repair patches
    float wear = smoothstep(0.62, 0.76, n1 * 0.5 + n2 * 0.5); as = mix(as, as * 1.22 + 0.02, wear * 0.6); float oil = smoothstep(0.7, 0.8, n2 * 0.6 + n0 * 0.4); as *= 1.0 - 0.28 * oil * smoothstep(0.75, 1.0, mk.r);
    float dust = clamp(smoothstep(0.92, 0.48, mk.r + jag * 0.4) * 0.85 + smoothstep(0.58, 0.8, n0 * 0.45 + n1 * 0.55) * 0.35, 0.0, 0.9); as = mix(as, dirt * vec3(0.72, 0.67, 0.59), dust);
    float pit = 0.0; vec2 bowl = vec2(0.0); if (uFine > 0.5 && far < 0.95 && mk.r > 0.6) { // where the tarmac has given way: cracked all over first, then holed, worse on some streets than on others
      float poor = smoothstep(0.4, 0.62, n1 * 0.65 + n2 * 0.35);
      vec2 hc = w / 7.0, hi = floor(hc); float hh = fract(sin(dot(hi, vec2(41.7, 289.3))) * 43758.5453); vec2 ho = (fract(hc) - 0.28 - 0.44 * vec2(fract(hh * 5.1), fract(hh * 19.3))) * 7.0; float hr = 0.24 + 0.5 * fract(hh * 7.7), hd = length(ho * vec2(1.0, 0.7 + 0.6 * fract(hh * 3.1))) / hr + (n0 - 0.6) * 1.2 + (n2 - 0.64) * 1.0, has = step(hh, 0.05 + 0.3 * poor) * step(0.66, mk.r);
      pit = has * smoothstep(1.0, 0.84, hd); bowl = has * normalize(ho + 1e-4) * smoothstep(1.06, 0.92, hd) * smoothstep(0.45, 0.84, hd); as *= 1.0 - 0.34 * has * smoothstep(1.5, 1.0, hd) * (1.0 - pit); as = mix(as, dirt * (0.34 + 0.4 * n0), pit);
      float craze = smoothstep(0.25, 0.75, poor) * smoothstep(0.7, 0.3, far) * smoothstep(0.35, 0.6, n2 + 0.2 * (n0 - 0.6)); if (craze > 0.01) { vec2 q = w * 2.3 + (dB.rg - 0.6) * 1.4, c = floor(q), f = fract(q); float a = 9.0, b = 9.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)), o = g + 0.1 + 0.8 * fract(sin(vec2(dot(c + g, vec2(127.1, 311.7)), dot(c + g, vec2(269.5, 183.3)))) * 43758.5453) - f; float d = dot(o, o); if (d < a) { b = a; a = d; } else if (d < b) b = d; } as *= 1.0 - 0.55 * craze * smoothstep(0.075, 0.012, sqrt(b) - sqrt(a)); }
    }
    vec2 mc = w / 37.0, mi = floor(mc); float mh = fract(sin(dot(mi, vec2(269.5, 183.3))) * 43758.5453); vec2 md = (fract(mc) - vec2(0.3 + 0.4 * mh, 0.3 + 0.4 * fract(mh * 13.0))) * 37.0; float ml = length(md); // manhole covers
    if (ml < 0.46 && mk.r > 0.85) { float ring = smoothstep(0.46, 0.44, ml); vec2 gd = abs(fract(md / 0.09) - 0.5); as = mix(as, vec3(0.13, 0.12, 0.11) + 0.07 * step(0.32, max(gd.x, gd.y)) * step(ml, 0.33), ring); }
    col = mix(col, as, road); nm = mix(nm, (texture2D(uAsphN, w / 3.1).xy - 0.5) * 0.9 * (1.0 - dust * 0.7), road); nm -= bowl * 1.25 * road; rough = mix(rough, 0.86, road);
    float gutter = road * (1.0 - smoothstep(0.52, 0.6, mk.r + jag * 0.3)) * smoothstep(0.4, 0.6, mk.g); col *= 1.0 - 0.42 * gutter; // dirt line where tarmac meets the kerb
    float low = smoothstep(0.52, 0.4, n2 * 0.55 + n1 * 0.45 + 0.04 * n0), wet = uWet * (1.0 - park * 0.6), pool = max(wet * low, smoothstep(0.1, 0.5, uWet) * pit * road); col *= 1.0 - 0.46 * wet; rough = mix(rough, 0.5, wet * (0.14 + 0.62 * road + 0.5 * pave * (1.0 - road))); rough = mix(rough, 0.04, pool); nm *= 1.0 - pool; col = mix(col, col * vec3(0.55, 0.56, 0.6), pool);
    if (uRain > 0.02 && pool > 0.05 && far < 0.7) { // rings where drops fall into the standing water
      vec2 lean = vec2(0.0); for (int k = 0; k < 2; k++) { vec2 q = w * (k == 0 ? 2.7 : 4.3) + float(k) * 7.31, c = floor(q); float h = fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453), t = fract(uTime * (0.8 + 0.6 * h) + h * 7.0); vec2 o = fract(q) - 0.5 - (vec2(fract(h * 17.3), fract(h * 71.9)) - 0.5) * 0.44; float d = length(o), r = t * 0.46; lean += (o / max(d, 1e-3)) * sin(clamp((d - r) * 46.0, -6.283, 6.283)) * smoothstep(0.14, 0.0, abs(d - r)) * (1.0 - t); }
      nm += lean * 0.55 * uRain * pool * smoothstep(0.7, 0.3, far); }
    diffuseColor.rgb = col; gRough = rough; gN = normalize(vec3(nm.x * (1.0 - far * 0.8), 1.0, nm.y * (1.0 - far * 0.8)));
  }
`;
let shared: Record<string, { value: unknown }> | null = null;
function maps() { return (shared ??= { uAsphC: { value: surfaceTexture("asphalt", "color") }, uAsphN: { value: surfaceTexture("asphalt", "normal") }, uPaveC: { value: surfaceTexture("pavement", "color") }, uPaveN: { value: surfaceTexture("pavement", "normal") }, uGrassC: { value: surfaceTexture("grass", "color") }, uDirtC: { value: surfaceTexture("dirt", "color") }, uDirtN: { value: surfaceTexture("dirt", "normal") }, uConcC: { value: surfaceTexture("concrete", "color") } }); }
/** Ground material for one tile; the program is shared, only the mask differs. */
export function groundMaterial(mask: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, maps(), { uMask: { value: mask }, uWet: facadeUniforms.uWet, uRain: facadeUniforms.uRain, uTime: facadeUniforms.uTime, uFine: { value: graphicsNow().near >= 0.75 ? 1 : 0 } });
    s.vertexShader = "varying vec2 vGuv; varying vec2 vGw;\n" + s.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n vGuv = uv; vGw = (modelMatrix * vec4(transformed, 1.0)).xz;");
    s.fragmentShader = "uniform sampler2D uMask, uAsphC, uAsphN, uPaveC, uPaveN, uGrassC, uDirtC, uDirtN, uConcC; uniform float uWet, uFine, uRain, uTime; varying vec2 vGuv; varying vec2 vGw; float gRough; vec3 gN;\n" + s.fragmentShader.replace("#include <map_fragment>", BODY).replace("#include <roughnessmap_fragment>", "float roughnessFactor = gRough;").replace("#include <normal_fragment_maps>", "normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);").replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n reflectedLight.indirectSpecular *= 1.0 - 0.62 * uWet; // walls, trees and cars stand between a street and most of the sky; Effects.tsx puts them back into it");
  };
  m.customProgramCacheKey = () => "kanpur-ground"; return m;
}
/** Flat quad covering a tile whose corner is (x0, z0). */
export function groundQuad(x0: number, z0: number) {
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([x0, 0, z0, x0 + TILE, 0, z0, x0, 0, z0 + TILE, x0 + TILE, 0, z0 + TILE], 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); g.setIndex([0, 2, 1, 1, 2, 3]); return g;
}
