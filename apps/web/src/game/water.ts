/** River and lake water: crossing wave trains, sky reflections, a silt-green body and a glitter path under the sun. No textures. */
import * as THREE from "three";
import { facadeUniforms } from "./facadeMaterial";

/** Water stands half a metre below the streets. */
export const WATER_Y = -0.5;
export const waterUniforms = { uTime: { value: 0 } };
const cache = new Map<string, THREE.MeshStandardMaterial>();
/** `flow` is the current in metres per second along +x and +z; `chop` scales the waves. */
export function waterMaterial(name: string, tint: number, flow: [number, number], chop = 1) {
  const hit = cache.get(name); if (hit) return hit; const m = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.06, metalness: 0, envMapIntensity: 1.5 });
  m.onBeforeCompile = s => {
    s.uniforms.uTime = waterUniforms.uTime; s.uniforms.uNight = facadeUniforms.uNight; s.uniforms.uFlow = { value: new THREE.Vector2(...flow) }; s.uniforms.uChop = { value: chop };
    s.vertexShader = "varying vec3 vWw;\n" + s.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n vWw = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    s.fragmentShader = `uniform float uTime, uNight, uChop; uniform vec2 uFlow; varying vec3 vWw; vec3 wN; float wF;
      float wh(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      vec3 wnd(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f); float a = wh(i), b = wh(i + vec2(1, 0)), c = wh(i + vec2(0, 1)), d = wh(i + vec2(1, 1)); return vec3(a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y, du * (vec2(b - a, c - a) + (a - b - c + d) * u.yx)); }
    ` + s.fragmentShader
      .replace("#include <map_fragment>", `
        { vec2 p = vWw.xz - uFlow * uTime; float t = uTime, far = clamp(length(fwidth(vWw.xz)) * 1.2, 0.0, 1.0); vec2 g = vec2(0.0);
          vec3 a = wnd(p * 0.22 + vec2(t * 0.11, -t * 0.07)), b = wnd(mat2(0.8, 0.6, -0.6, 0.8) * p * 0.71 + vec2(-t * 0.3, t * 0.22)), c = wnd(mat2(0.6, -0.8, 0.8, 0.6) * p * 2.3 + vec2(t * 0.62, t * 0.5)), d = wnd(p * 6.4 - vec2(t * 1.1, -t * 0.8));
          g = a.yz * 0.05 + b.yz * 0.075 + c.yz * 0.085 * (1.0 - far) + d.yz * 0.05 * (1.0 - far) * (1.0 - far); g *= uChop; wN = normalize(vec3(-g.x, 1.0, -g.y)); wF = far;
          vec3 V = normalize(cameraPosition - vWw); float graze = pow(1.0 - max(dot(V, wN), 0.0), 3.0); vec3 deep = diffuseColor.rgb, shoal = deep * vec3(1.5, 1.35, 1.0) + 0.02; float cloud = a.x * 0.6 + b.x * 0.4;
          diffuseColor.rgb = mix(mix(deep, shoal, cloud * 0.6), deep * 0.35, graze) * (1.0 - 0.6 * uNight); float scum = smoothstep(0.86, 0.95, b.x * 0.55 + c.x * 0.5); diffuseColor.rgb += scum * 0.035 * (1.0 - uNight); }`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(0.05, 0.17, wF);")
      .replace("#include <normal_fragment_maps>", "normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);");
  };
  m.customProgramCacheKey = () => "kanpur-water"; cache.set(name, m); return m;
}
/** Flat sheet from an outline. */
export function waterSheet(pts: [number, number][], y = WATER_Y) { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], -p[1]))), g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); return g; }
