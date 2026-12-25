/**
 * What the trees are made of: a fluted, root-flared trunk with bark and the white-and-red lime wash the city paints on its roadside
 * trees, tapering limbs, and sprays of small leaves that are shaded as part of a round crown and glow when the sun is behind them.
 */
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { liveSky, sunNow } from "./skyTexture";

const rand = (start: number) => { let s = start; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
/** Stem one unit tall and one unit in radius at the base. A trunk flares into its roots; a limb only tapers. */
export function stemGeometry(trunk: boolean) {
  const rings = trunk ? 12 : 4, seg = trunk ? 14 : 6, pos: number[] = [], idx: number[] = [];
  for (let r = 0; r <= rings; r++) { const t = trunk ? (r / rings) ** 1.6 : r / rings; for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2, flare = trunk ? 0.62 * Math.exp(-t * 22) * (0.6 + 0.55 * Math.cos(a * 5 + 0.7) * Math.cos(a * 2)) : 0, flute = trunk ? 0.055 * Math.sin(a * 6 + t * 3) + 0.03 * Math.sin(a * 11 - t * 7) : 0.04 * Math.sin(a * 3 + t * 5), rad = (trunk ? 1 - 0.34 * t : 1 - 0.42 * t) * (1 + flute) + flare, bend = trunk ? 0.22 * Math.sin(t * 3.1) : 0.5 * Math.sin(t * Math.PI); pos.push(Math.cos(a) * rad + bend, t, Math.sin(a) * rad + bend * 0.4); } }
  for (let r = 0; r < rings; r++) for (let i = 0; i < seg; i++) { const a = r * seg + i, b = r * seg + ((i + 1) % seg); idx.push(a, a + seg, b, b, a + seg, b + seg); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** The shaded heart of a crown, seen only through gaps between the sprays. */
export function coreGeometry() {
  const raw = new THREE.IcosahedronGeometry(1, 2); raw.deleteAttribute("normal"); raw.deleteAttribute("uv"); const g = mergeVertices(raw, 1e-4); raw.dispose(); const p = g.getAttribute("position"), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(1 + 0.16 * Math.sin(v.x * 5.1 + v.y * 3.7) * Math.cos(v.z * 4.3 + v.x * 1.9) + 0.07 * Math.sin(v.y * 9.3 + v.z * 7.1)); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g;
}
/** Twigs and small leaves on a clear background. Light grey, so each spray's own colour sets the green. */
function sprayTexture() {
  const S = 512, c = document.createElement("canvas"); c.width = c.height = S; const x = c.getContext("2d")!, r = rand(7);
  const leaf = (px: number, py: number, a: number, len: number) => { const w = len * (0.2 + r() * 0.12), l = Math.round(128 + r() * 127), y = Math.round(l * (0.8 + r() * 0.16)); x.save(); x.translate(px, py); x.rotate(a); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(len * 0.42, -w, len, 0); x.quadraticCurveTo(len * 0.42, w, 0, 0); x.closePath(); x.fillStyle = `rgb(${l},${l},${y})`; x.fill(); x.strokeStyle = "rgba(30,34,20,0.4)"; x.lineWidth = 1; x.stroke(); x.beginPath(); x.moveTo(0, 0); x.lineTo(len * 0.95, 0); x.stroke(); x.restore(); };
  for (let k = 0; k < 19; k++) { const a = r() * Math.PI * 2, d = 30 + r() * 95, x0 = S / 2 + Math.cos(a) * d * 0.5, y0 = S / 2 + Math.sin(a) * d * 0.5, dir = a + (r() - 0.5) * 1.1, long = 95 + r() * 75, curl = (r() - 0.5) * 0.9; let px = x0, py = y0; x.strokeStyle = "rgb(88,72,52)"; x.lineWidth = 2; x.beginPath(); x.moveTo(px, py); const pts: [number, number, number][] = []; for (let i = 1; i <= 9; i++) { const q = dir + curl * (i / 9); px += Math.cos(q) * (long / 9); py += Math.sin(q) * (long / 9); x.lineTo(px, py); pts.push([px, py, q]); } x.stroke(); for (const [lx, ly, q] of pts) for (const side of [-1, 1]) leaf(lx, ly, q + side * (0.7 + r() * 0.5), 24 + r() * 17); leaf(px, py, dir + curl, 34); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
let spray: THREE.CanvasTexture | null = null;
const sprayMap = () => (spray ??= sprayTexture());
type Patch = (s: THREE.WebGLProgramParametersWithUniforms) => void;
const patch = (m: THREE.MeshStandardMaterial, key: string, f: Patch) => { m.onBeforeCompile = f; m.customProgramCacheKey = () => key; return m; };

/** Bark in vertical plates. On a trunk the city's lime wash covers the lowest metre, with a red ochre line above it. */
export function barkMaterial(trunk: boolean) {
  return patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94 }), "tree-bark" + trunk, s => {
    s.vertexShader = "varying vec3 vBark; varying float vWash;\n" + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 big = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vBark = vec3(atan(position.z, position.x) * 0.16 * big.x * 6.0, position.y * big.y, big.x); vWash = ${trunk ? "step(0.38, fract(instanceMatrix[3].x * 7.31 + instanceMatrix[3].z * 3.17)) * step(0.15, big.x)" : "0.0"};
      #endif`);
    s.fragmentShader = `varying vec3 vBark; varying float vWash; float bh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float bn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(bh(i), bh(i + vec2(1, 0)), f.x), mix(bh(i + vec2(0, 1)), bh(i + vec2(1, 1)), f.x), f.y); }\n` + s.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
      { vec2 q = vec2(vBark.x * 26.0, vBark.y * 5.0); q.x += bn(q * vec2(0.4, 0.7)) * 2.2; float plate = bn(q) * 0.65 + bn(q * 2.7) * 0.35, crack = smoothstep(0.36, 0.5, plate); vec3 bark = diffuseColor.rgb * mix(0.42, 1.12, crack) * (0.86 + 0.28 * bn(vBark.xy * 3.0));
        float edge = (bn(vBark.xy * 9.0) - 0.5) * 0.07, white = vWash * smoothstep(1.12 + edge, 1.09 + edge, vBark.y) * step(0.03, vBark.y), red = vWash * smoothstep(1.27 + edge, 1.24 + edge, vBark.y) * (1.0 - white); float worn = 0.5 + 0.5 * smoothstep(0.25, 0.55, bn(vBark.xy * vec2(16.0, 7.0)) * 0.6 + crack * 0.4);
        bark = mix(bark, vec3(0.74, 0.71, 0.64) * (0.8 + 0.2 * crack) * (0.72 + 0.28 * smoothstep(0.0, 0.5, vBark.y)), white * worn); bark = mix(bark, vec3(0.33, 0.09, 0.045) * (0.8 + 0.2 * crack), red * worn * step(0.03, vBark.y)); diffuseColor.rgb = bark; }`);
  });
}
/** Leaf sprays: `aOut` is the way out of the crown at each spray, used instead of the flat card's own normal. */
export function sprayMaterial() {
  return patch(new THREE.MeshStandardMaterial({ color: 0xffffff, map: sprayMap(), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.62 }), "tree-spray", s => {
    s.uniforms.uSunDir = liveSky.uniforms.uSunDir; s.uniforms.uSunNow = sunNow;
    s.vertexShader = "attribute vec3 aOut; varying vec3 vOut;\n" + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 face = normalize(mat3(instanceMatrix) * vec3(position.xy * 1.6, 0.75)); vOut = normalize((viewMatrix * vec4(normalize(aOut + face * 0.42 * sign(dot(face, aOut) + 1e-4)), 0.0)).xyz);
      #endif`);
    s.fragmentShader = "varying vec3 vOut; uniform vec3 uSunDir, uSunNow;\n" + s.fragmentShader.replace("#include <normal_fragment_begin>", "float faceDirection = 1.0; vec3 normal = normalize(vOut); vec3 nonPerturbedNormal = normal;")
      .replace("#include <emissivemap_fragment>", "{ vec3 toSun = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz); float through = pow(max(dot(normalize(vViewPosition), -toSun), 0.0), 3.0) * 0.55 + 0.1 * max(0.0, -dot(normal, toSun)); totalEmissiveRadiance += diffuseColor.rgb * vec3(1.05, 1.15, 0.42) * uSunNow * through * 0.3; }");
  });
}
/** The heart is drawn with the same leaves, laid over it from three sides and cut out, so even close up there is no smooth surface. */
export function coreMaterial() {
  return patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, side: THREE.DoubleSide }), "tree-heart", s => {
    s.uniforms.uLeaves = { value: sprayMap() }; s.vertexShader = "varying vec3 vHeart; varying vec3 vWay;\n" + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vHeart = position * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)) * 0.95 + instanceMatrix[3].xyz * 0.37; vWay = normal;
      #endif`);
    s.fragmentShader = "uniform sampler2D uLeaves; varying vec3 vHeart; varying vec3 vWay;\n" + s.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
      { vec3 w = pow(abs(normalize(vWay)), vec3(6.0)); w /= w.x + w.y + w.z; vec4 a = texture2D(uLeaves, vHeart.zy), b = texture2D(uLeaves, vHeart.xz + 0.37), c = texture2D(uLeaves, vHeart.xy + 0.61), leaf = w.x > w.y && w.x > w.z ? a : w.y > w.z ? b : c; if (leaf.a < 0.35) discard; diffuseColor.rgb *= leaf.rgb; }`);
  });
}
