/**
 * The ground of one map tile. Streets, footpaths and parks are painted into a small mask as soft-edged distance bands; the shader then
 * cuts crisp, broken asphalt edges out of that mask and fills it with tarmac, pavers, grass or river silt, drifted dust, repair
 * patches, manholes and, in the rain, standing water. One quad per tile, so nothing in the ground can flicker against anything else.
 */
import * as THREE from "three";
import { surfaceTexture } from "./proceduralTextures";
import { facadeUniforms } from "./facadeMaterial";

export const TILE = 250;
export interface GroundRoad { w: number; pw?: number; cls: string; pts: [number, number][] }
/** Metres outside (+) or inside (-) the kerb and the mask value painted there; 0.5 is the kerb itself. */
const BANDS: [number, number][] = [[1.3, 0.12], [0.85, 0.25], [0.4, 0.38], [0, 0.5], [-0.45, 0.63], [-0.95, 0.75], [-1.6, 0.88], [-2.4, 1]];

/** Red: distance into the carriageway. Green: into the footpath. Blue: parkland. Alpha: land; rivers and lakes are cut away. */
export function paintGround(size: number, x0: number, z0: number, roads: GroundRoad[], parks: [number, number][][], yards: [number, number][][], water: [number, number][][]) {
  const c = document.createElement("canvas"); c.width = c.height = size; const g = c.getContext("2d")!, k = size / TILE; g.fillStyle = "#000"; g.fillRect(0, 0, size, size); g.globalCompositeOperation = "lighten"; g.lineCap = "round"; g.lineJoin = "round";
  const trace = (pts: [number, number][], close = false) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo((p[0] - x0) * k, (p[1] - z0) * k) : g.moveTo((p[0] - x0) * k, (p[1] - z0) * k))); if (close) g.closePath(); };
  for (const p of parks) { g.fillStyle = "rgb(0,0,255)"; trace(p, true); g.fill(); }
  for (const p of yards) { g.fillStyle = "rgb(0,150,0)"; trace(p, true); g.fill(); }
  for (const r of roads) { const pave = r.cls === "service" ? 0 : (r.pw ?? 2.2); if (pave > 0.3) for (const [d, v] of BANDS.slice(1, 6)) { const w = r.w + 2 * (pave + d); g.strokeStyle = "rgb(0," + Math.round(v * 255) + ",0)"; g.lineWidth = w * k; trace(r.pts); g.stroke(); } }
  for (const r of roads) for (const [d, v] of BANDS) { const w = r.w + 2 * d; if (w < 0.4) continue; g.strokeStyle = "rgb(" + Math.round(v * 255) + ",0,0)"; g.lineWidth = w * k; trace(r.pts); g.stroke(); }
  g.globalCompositeOperation = "destination-out"; for (const p of water) { g.fillStyle = "#000"; trace(p, true); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.premultiplyAlpha = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4; t.colorSpace = THREE.NoColorSpace; return t;
}

const BODY = `
  {
    vec2 w = vGw; vec4 mask = texture2D(uMask, vGuv); if (mask.a < 0.5) discard; vec3 mk = mask.rgb; float far = clamp(length(fwidth(w)) * 6.0, 0.0, 1.0);
    vec3 dA = texture2D(uDirtC, w / 9.0).rgb, dB = texture2D(uDirtC, vec2(w.y, -w.x) / 31.0).rgb; float n0 = dA.r, n1 = texture2D(uDirtC, w / 97.0).g, n2 = texture2D(uConcC, vec2(-w.y, w.x) / 17.0).g;
    float jag = (n0 - 0.62) * 0.34 + (n2 - 0.64) * 0.22;
    float road = smoothstep(0.46, 0.53, mk.r + jag * 0.55), pave = smoothstep(0.44, 0.52, mk.g + jag * 0.3), park = smoothstep(0.35, 0.65, mk.b + jag * 0.5);
    // silt: the bare earth of the plain, trodden darker beside the tarmac
    vec3 dirt = dA * (0.52 + 1.7 * dB.g); dirt = mix(dirt, dirt * vec3(0.72, 0.7, 0.68), smoothstep(0.05, 0.45, mk.r) * 0.6); dirt *= vec3(0.92, 0.97, 1.08); vec3 col = dirt; float rough = 0.97; vec2 nm = (texture2D(uDirtN, w / 5.0).xy - 0.5) * 1.1;
    // grass
    vec3 gr = texture2D(uGrassC, w / 7.0).rgb * (0.62 + 0.7 * n1); gr = mix(gr, vec3(0.42, 0.37, 0.2) * (0.6 + 0.6 * n0), smoothstep(0.56, 0.72, n2 * 0.5 + n1 * 0.55) * 0.75); float scrub = smoothstep(0.44, 0.6, n1 * 0.55 + n2 * 0.45 + 0.1 * (n0 - 0.6)) * (1.0 - smoothstep(0.02, 0.22, mk.r + mk.g)) * 0.72; col = mix(col, gr * vec3(0.8, 0.76, 0.56), max(park, scrub));
    // footpath pavers, sunk and stained, with a dusty joint against the buildings
    vec3 pv = texture2D(uPaveC, w / 4.0).rgb * (0.5 + 0.5 * n1 + 0.18 * n0); pv = mix(pv, dirt * 0.95, smoothstep(0.6, 0.74, n2 * 0.55 + n0 * 0.45) * 0.85); col = mix(col, pv * vec3(0.86, 0.82, 0.76), pave * (1.0 - park)); nm = mix(nm, (texture2D(uPaveN, w / 4.0).xy - 0.5) * 1.5, pave * (1.0 - park));
    // tarmac
    vec3 a1 = texture2D(uAsphC, w / 3.1).rgb, a2 = texture2D(uAsphC, vec2(w.y, -w.x) / 11.3 + 0.37).rgb; vec3 as = mix(a1, a2, 0.45); as = vec3(dot(as, vec3(0.333))) * vec3(1.0, 0.985, 0.96) * (0.56 + 0.5 * n1);
    vec2 pc = w / 11.0, pid = floor(pc), pf = fract(pc) - 0.5; float ph = fract(sin(dot(pid, vec2(127.1, 311.7))) * 43758.5453); vec2 pr = mat2(cos(ph * 6.0), -sin(ph * 6.0), sin(ph * 6.0), cos(ph * 6.0)) * (pf + (ph - 0.5) * 0.3); float patchy = step(0.66, ph) * smoothstep(0.02, 0.0, max(abs(pr.x) - 0.13 - 0.12 * ph, abs(pr.y) - 0.09 - 0.1 * fract(ph * 7.0)) + (n0 - 0.6) * 0.04); as = mix(as, as * 0.62, patchy); // fresh repair patches
    float wear = smoothstep(0.62, 0.76, n1 * 0.5 + n2 * 0.5); as = mix(as, as * 1.22 + 0.02, wear * 0.6); float oil = smoothstep(0.7, 0.8, n2 * 0.6 + n0 * 0.4); as *= 1.0 - 0.28 * oil * smoothstep(0.75, 1.0, mk.r);
    float dust = clamp(smoothstep(0.92, 0.48, mk.r + jag * 0.4) * 0.85 + smoothstep(0.58, 0.8, n0 * 0.45 + n1 * 0.55) * 0.35, 0.0, 0.9); as = mix(as, dirt * vec3(0.72, 0.67, 0.59), dust);
    vec2 mc = w / 37.0, mi = floor(mc); float mh = fract(sin(dot(mi, vec2(269.5, 183.3))) * 43758.5453); vec2 md = (fract(mc) - vec2(0.3 + 0.4 * mh, 0.3 + 0.4 * fract(mh * 13.0))) * 37.0; float ml = length(md); // manhole covers
    if (ml < 0.46 && mk.r > 0.85) { float ring = smoothstep(0.46, 0.44, ml); vec2 gd = abs(fract(md / 0.09) - 0.5); as = mix(as, vec3(0.13, 0.12, 0.11) + 0.07 * step(0.32, max(gd.x, gd.y)) * step(ml, 0.33), ring); }
    col = mix(col, as, road); nm = mix(nm, (texture2D(uAsphN, w / 3.1).xy - 0.5) * 0.9 * (1.0 - dust * 0.7), road); rough = mix(rough, 0.86, road);
    float gutter = road * (1.0 - smoothstep(0.52, 0.6, mk.r + jag * 0.3)) * smoothstep(0.4, 0.6, mk.g); col *= 1.0 - 0.42 * gutter; // dirt line where tarmac meets the kerb
    float low = smoothstep(0.52, 0.4, n2 * 0.55 + n1 * 0.45 + 0.04 * n0), wet = uWet * (1.0 - park * 0.6), pool = wet * low; col *= 1.0 - 0.42 * wet; rough = mix(rough, 0.42, wet * 0.8); rough = mix(rough, 0.04, pool); nm *= 1.0 - pool; col = mix(col, col * vec3(0.55, 0.56, 0.6), pool);
    diffuseColor.rgb = col; gRough = rough; gN = normalize(vec3(nm.x * (1.0 - far * 0.8), 1.0, nm.y * (1.0 - far * 0.8)));
  }
`;
let shared: Record<string, { value: unknown }> | null = null;
function maps() { return (shared ??= { uAsphC: { value: surfaceTexture("asphalt", "color") }, uAsphN: { value: surfaceTexture("asphalt", "normal") }, uPaveC: { value: surfaceTexture("pavement", "color") }, uPaveN: { value: surfaceTexture("pavement", "normal") }, uGrassC: { value: surfaceTexture("grass", "color") }, uDirtC: { value: surfaceTexture("dirt", "color") }, uDirtN: { value: surfaceTexture("dirt", "normal") }, uConcC: { value: surfaceTexture("concrete", "color") } }); }
/** Ground material for one tile; the program is shared, only the mask differs. */
export function groundMaterial(mask: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, maps(), { uMask: { value: mask }, uWet: facadeUniforms.uWet });
    s.vertexShader = "varying vec2 vGuv; varying vec2 vGw;\n" + s.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n vGuv = uv; vGw = (modelMatrix * vec4(transformed, 1.0)).xz;");
    s.fragmentShader = "uniform sampler2D uMask, uAsphC, uAsphN, uPaveC, uPaveN, uGrassC, uDirtC, uDirtN, uConcC; uniform float uWet; varying vec2 vGuv; varying vec2 vGw; float gRough; vec3 gN;\n" + s.fragmentShader.replace("#include <map_fragment>", BODY).replace("#include <roughnessmap_fragment>", "float roughnessFactor = gRough;").replace("#include <normal_fragment_maps>", "normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);");
  };
  m.customProgramCacheKey = () => "kanpur-ground"; return m;
}
/** Flat quad covering a tile whose corner is (x0, z0). */
export function groundQuad(x0: number, z0: number) {
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([x0, 0, z0, x0 + TILE, 0, z0, x0, 0, z0 + TILE, x0 + TILE, 0, z0 + TILE], 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); g.setIndex([0, 2, 1, 1, 2, 3]); return g;
}
