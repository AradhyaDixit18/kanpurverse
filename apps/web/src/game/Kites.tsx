"use client";
/** Paper kites over the roofs, as there are over Kanpur on any fine afternoon: each tugs, sways and dives on a string that ends at somebody's terrace. Worked out on the graphics card; two draw calls for all of them. */
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useGraphics } from "../state/store";
import { nightFactor } from "./NightLights";
import { daylight } from "./daylight";
import { weatherNow } from "./weather";

const MOST = 44, STEPS = 10;
/** Where kite `aSeed` is at a time: over its own terrace, out along the wind, never still. */
const WHERE = `float h(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
  vec3 home(vec4 s) { vec2 box = vec2(520.0), at = s.xz * box, rel = mod(at - uEye.xz + box * 0.5, box) - box * 0.5; return vec3(uEye.x + rel.x, 8.0 + 7.0 * s.w, uEye.z + rel.y); }
  vec3 kite(vec4 s, float t) { float p = s.w * 40.0, reel = 34.0 + 46.0 * s.y, dive = pow(max(0.0, sin(t * (0.11 + 0.07 * s.w) + p)), 14.0), a = 0.35 * sin(t * 0.23 + p) + 0.16 * sin(t * 0.71 + p * 2.0), up = 0.78 + 0.1 * sin(t * 0.37 + p) - 0.38 * dive; vec2 w = vec2(cos(a) * 0.97 + 0.2 * dive, sin(a) + 0.24); return home(s) + vec3(w.x * reel * sqrt(1.0 - up * up), up * reel, w.y * reel * sqrt(1.0 - up * up)) + vec3(0.7 * sin(t * 1.9 + p), 0.5 * sin(t * 2.7 + p * 3.0), 0.7 * cos(t * 1.6 + p)); }`;
export function Kites() {
  const g = useGraphics(), n = g.effects === "low" ? 14 : g.effects === "medium" ? 26 : MOST, up = useRef(0), kit = useMemo(() => {
    let s = 31337; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }, seed = new Float32Array(MOST * 4); for (let i = 0; i < seed.length; i++) seed[i] = rnd(); const aSeed = new THREE.InstancedBufferAttribute(seed, 4), u = { uEye: { value: new THREE.Vector3() }, uTime: { value: 0 }, uUp: { value: 0 }, uLight: { value: new THREE.Vector3(1, 1, 1) } };
    const sail = new THREE.InstancedBufferGeometry(); sail.setAttribute("position", new THREE.Float32BufferAttribute([0, 1, 0, -0.92, 0.12, 0.16, 0.92, 0.12, 0.16, 0, -0.86, 0, 0, 0.12, 0, -0.17, -1.16, 0.02, 0.17, -1.16, 0.02], 3)); sail.setIndex([0, 1, 4, 0, 4, 2, 1, 3, 4, 4, 3, 2, 3, 5, 6]); sail.setAttribute("aSeed", aSeed);
    const cloth = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: u, vertexShader: `attribute vec4 aSeed; uniform vec3 uEye; uniform float uTime, uUp; varying vec2 vP; varying float vS; varying float vF; ${WHERE}
      void main() { vec3 c = kite(aSeed, uTime), q = kite(aSeed, uTime + 0.25), way = normalize(c - home(aSeed)), roll = (q - c); float a = clamp(dot(roll, vec3(-way.z, 0.0, way.x)) * 0.5, -1.3, 1.3); vec3 out3 = -way, x = normalize(cross(vec3(0.0, 1.0, 0.0), out3)), y = cross(out3, x), X = x * cos(a) + y * sin(a), Y = -x * sin(a) + y * cos(a); float size = (0.62 + 0.3 * h(aSeed.w)) * uUp * (1.0 + 1.1 * smoothstep(30.0, 190.0, distance(c, uEye))); vP = position.xy; vS = h(aSeed.w * 3.0 + aSeed.x); vF = 0.75 + 0.25 * abs(dot(out3, normalize(uEye - c))); gl_Position = projectionMatrix * viewMatrix * vec4(c + (X * position.x + Y * position.y - out3 * position.z) * size, 1.0); }`,
      fragmentShader: `varying vec2 vP; varying float vS, vF; uniform vec3 uLight; vec3 hue(float k) { return k < 0.17 ? vec3(0.85, 0.05, 0.04) : k < 0.34 ? vec3(0.95, 0.72, 0.04) : k < 0.5 ? vec3(0.05, 0.45, 0.14) : k < 0.67 ? vec3(0.08, 0.2, 0.72) : k < 0.84 ? vec3(0.9, 0.2, 0.5) : vec3(0.92, 0.9, 0.84); }
        void main() { vec3 a = hue(vS), b = hue(fract(vS * 7.31 + 0.23)); float k = fract(vS * 13.7), part = k < 0.34 ? step(0.0, vP.x) : k < 0.67 ? step(0.12, vP.y) : step(length(vP - vec2(0.0, 0.1)), 0.42); vec3 c = mix(a, b, part) * (1.0 - 0.7 * smoothstep(0.03, 0.012, abs(vP.x))); gl_FragColor = vec4(c * uLight * vF, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    const line = new THREE.InstancedBufferGeometry(), run: number[] = []; for (let i = 0; i < STEPS; i++) run.push(i / STEPS, 0, 0, (i + 1) / STEPS, 0, 0); line.setAttribute("position", new THREE.Float32BufferAttribute(run, 3)); line.setAttribute("aSeed", aSeed); const string = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: `attribute vec4 aSeed; uniform vec3 uEye; uniform float uTime, uUp; varying float vA; ${WHERE} void main() { vec3 a = home(aSeed), b = kite(aSeed, uTime); float k = position.x; vec3 p = mix(a, b, k); p.y -= sin(3.14159 * k) * 3.2; vA = uUp * 0.34 * smoothstep(260.0, 60.0, distance(p, uEye)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`, fragmentShader: "varying float vA; uniform vec3 uLight; void main() { gl_FragColor = vec4(uLight * 0.9, vA);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }" });
    const sails = new THREE.Mesh(sail, cloth), strings = new THREE.LineSegments(line, string); for (const m of [sails, strings]) { m.frustumCulled = false; m.visible = false; } sails.name = "kites"; return { u, sail, line, cloth, string, sails, strings };
  }, []); useEffect(() => () => { for (const d of [kit.sail, kit.line, kit.cloth, kit.string]) d.dispose(); }, [kit]);
  useFrame(({ camera, clock }, raw) => { const W = weatherNow, fair = nightFactor() < 0.35 && W.rain < 0.15 && W.dust < 0.4 && W.fogFar > 0.6 ? 1 : 0; up.current += (fair - up.current) * Math.min(1, Math.min(raw, 0.1) * 0.8); const on = up.current > 0.02; kit.sails.visible = kit.strings.visible = on; if (!on) return; kit.sail.instanceCount = kit.line.instanceCount = n; kit.u.uEye.value.copy(camera.position); kit.u.uTime.value = clock.elapsedTime; kit.u.uUp.value = up.current; daylight(kit.u.uLight.value, 0.24, 0.42); });
  return <><primitive object={kit.sails} /><primitive object={kit.strings} /></>;
}
