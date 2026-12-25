"use client";
/**
 * Dust kicked up by shoes and tyres, and exhaust: soft puffs that swell, drift with the wind and thin out. One draw call of small
 * camera-facing patches, lit by the sun of the moment.
 */
import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { graphicsNow } from "../state/store";
import { film, sunNow } from "./skyTexture";
import { nightFactor } from "./NightLights";
import { weatherNow } from "./weather";

const N = 150; interface Puff { x: number; y: number; z: number; age: number; life: number; size: number; seed: number; tone: number }
const pool: Puff[] = [];
const add = (p: Omit<Puff, "age" | "seed">) => { if (pool.length >= N) pool.shift(); pool.push({ ...p, age: 0, seed: Math.random() }); };
/** Road dust at a point. `s` is about its size: 1 for a running step, 2 for a sliding tyre. */
export function puff(x: number, y: number, z: number, s = 1) { const k = graphicsNow().dustScale; if (k <= 0 || (k < 1 && Math.random() > k) || weatherNow.wet > 0.5) return; add({ x: x + (Math.random() - 0.5) * 0.2, y: y + 0.05, z: z + (Math.random() - 0.5) * 0.2, life: 0.7 + s * 0.35, size: 0.16 + s * 0.2, tone: 1 }); }
/** A breath of exhaust. */
export function smoke(x: number, y: number, z: number, s = 1) { if (graphicsNow().dustScale <= 0) return; add({ x, y, z, life: 0.9 + s * 0.5, size: 0.08 + s * 0.12, tone: 0 }); }

/** Steam off a kettle, breath off hot food. */
export function steam(x: number, y: number, z: number, s = 1) { add({ x, y, z, life: 1.1 + s * 0.9, size: 0.07 + s * 0.09, tone: 3 }); }
/** Rubber burning on tarmac. */
export function tyre(x: number, y: number, z: number, s = 1) { const k = graphicsNow().dustScale; if (k <= 0 || (k < 1 && Math.random() > k)) return; add({ x: x + (Math.random() - 0.5) * 0.25, y: y + 0.08, z: z + (Math.random() - 0.5) * 0.25, life: 1 + s * 0.7, size: 0.24 + s * 0.3, tone: 4 }); }
/** Water thrown up by a hull or a wheel. */
export function spray(x: number, y: number, z: number, s = 1) { if (graphicsNow().dustScale <= 0) return; add({ x, y, z, life: 0.45 + s * 0.2, size: 0.16 + s * 0.16, tone: 2 }); }

export function Dust() {
  const { mesh, mat, at, look } = useMemo(() => {
    const g = new THREE.InstancedBufferGeometry(), at = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), look = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3); at.setUsage(THREE.DynamicDrawUsage); look.setUsage(THREE.DynamicDrawUsage); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute("aAt", at); g.setAttribute("aLook", look); g.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uLight: { value: new THREE.Vector3(1, 1, 1) } },
      vertexShader: "attribute vec4 aAt; attribute vec3 aLook; varying vec2 vP; varying vec3 vLook; varying float vUp; void main() { vP = position.xy; vLook = aLook; vec4 mv = viewMatrix * vec4(aAt.xyz, 1.0); float a = aLook.y * 6.283, c = cos(a), s = sin(a); vec2 o = mat2(c, s, -s, c) * position.xy * aAt.w; vUp = aAt.y + dot(o, viewMatrix[1].xy) + (aLook.z > 1.5 && aLook.z < 3.5 ? 0.5 : 0.0); mv.xy += o; gl_Position = projectionMatrix * mv; }",
      fragmentShader: `varying vec2 vP; varying vec3 vLook; varying float vUp; uniform vec3 uLight; float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() { float d = length(vP), age = vLook.x, w = n(vP * 1.7 + vLook.y * 31.0) * 0.6 + n(vP * 4.1 + vLook.y * 17.0) * 0.4, a = smoothstep(1.0, 0.15, d + (w - 0.5) * 0.9) * smoothstep(1.0, 0.75, d) * smoothstep(0.0, 0.22, vUp) * smoothstep(0.0, 0.12, age) * pow(1.0 - age, 1.6) * (vLook.z > 2.5 && vLook.z < 3.5 ? 0.24 : mix(0.3, 0.42, min(vLook.z, 1.0))); gl_FragColor = vec4(uLight * (vLook.z < 1.5 ? mix(vec3(0.17, 0.17, 0.18), vec3(1.0, 0.86, 0.66), vLook.z) : vLook.z < 2.5 ? vec3(1.35) : vLook.z < 3.5 ? vec3(1.25) : vec3(0.86, 0.85, 0.84)) * (0.8 + 0.4 * w), a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 5; return { mesh, mat, at, look };
  }, []);
  useEffect(() => () => { mesh.geometry.dispose(); mat.dispose(); }, [mesh, mat]);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1); for (let i = pool.length - 1; i >= 0; i--) { const p = pool[i]; p.age += dt / p.life; if (p.age >= 1) pool.splice(i, 1); } const g = mesh.geometry as THREE.InstancedBufferGeometry; mesh.visible = pool.length > 0; g.instanceCount = pool.length; if (!pool.length) return;
    pool.forEach((p, i) => { p.y += dt * (p.tone === 2 ? 2.6 * (0.45 - p.age) : (p.tone === 3 ? 0.55 : p.tone ? 0.28 : 0.42) * (1 - p.age)); p.x += dt * (0.12 + weatherNow.wind * 0.5); p.z += dt * 0.08; at.setXYZW(i, p.x, p.y + p.size * 0.4, p.z, p.size * (0.6 + 2.1 * Math.sqrt(p.age))); look.setXYZ(i, p.age, p.seed, p.tone); }); at.needsUpdate = true; look.needsUpdate = true;
    (mat.uniforms.uLight.value as THREE.Vector3).copy(sunNow.value).multiplyScalar(0.15).addScalar(0.1 * (1 - nightFactor()) * Math.min(1, Math.pow(2.2 / film.exposure.value, 1.6)) + 0.01); // as bright as the ground it comes from, at dusk too
  });
  return <primitive object={mesh} />;
}
