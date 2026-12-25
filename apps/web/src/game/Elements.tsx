"use client";
/**
 * Weather one can touch: lightning that comes down over the roofs and the thunder that follows at the speed of sound, dry leaves and scraps
 * of paper scurrying along in the gusts, and the brown sheets of dust an andhi drives through the streets.
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useGraphics, useStore } from "../state/store";
import { bolt, weatherNow } from "./weather";
import { camYaw } from "./input";
import { daylight, shine } from "./daylight";
import { indoors } from "./homeLife";
import { playerPos } from "./refs";
import { shoulderCamera } from "./playerCamera";
import { sfx } from "../audio/sfx";

export function Elements() { return <><Lightning /><Litter /><Sheets /></>; }

// ---- lightning ----
type P3 = [number, number, number];
/** The way a stroke takes to the ground: halved again and again, each half knocked aside, with side strokes that die out in the air. */
export function strike(from: P3, to: P3, r: () => number): { a: P3; b: P3; w: number }[] {
  const out: { a: P3; b: P3; w: number }[] = [], path = (a: P3, b: P3, deep: number, off: number, w: number) => {
    let pts: P3[] = [a, b]; for (let k = 0; k < deep; k++) { const next: P3[] = [pts[0]]; for (let i = 0; i + 1 < pts.length; i++) { const p = pts[i], q = pts[i + 1], m: P3 = [(p[0] + q[0]) / 2 + (r() - 0.5) * off, (p[1] + q[1]) / 2 + (r() - 0.5) * off * 0.3, (p[2] + q[2]) / 2 + (r() - 0.5) * off]; next.push(m, q); } pts = next; off *= 0.54; }
    for (let i = 0; i + 1 < pts.length; i++) out.push({ a: pts[i], b: pts[i + 1], w }); return pts;
  };
  const tall = from[1] - to[1], main = path(from, to, 6, tall * 0.34, 1); for (let k = 0; k < 6; k++) { const i = 6 + Math.floor(r() * 44), p = main[i], long = tall * (0.1 + 0.2 * r()), a = r() * 6.283; path(p, [p[0] + Math.cos(a) * long, p[1] - long * (0.5 + 0.7 * r()), p[2] + Math.sin(a) * long], 3, long * 0.4, 0.4); } return out;
}
const SEGS = 64 + 6 * 8;
/** The light of one stroke after `t` seconds: it flickers two or three times and is gone. */
export const flicker = (t: number) => (t < 0 || t > 0.62 ? 0 : t < 0.07 ? 1 : t < 0.12 ? 0.22 : t < 0.2 ? 0.95 : t < 0.27 ? 0.3 : t < 0.33 ? 0.62 : 0.5 * Math.max(0, 1 - (t - 0.33) / 0.29));
function Lightning() {
  const next = useRef(4), at = useRef(-9), kit = useMemo(() => {
    const g = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(SEGS * 12), 3), way = new THREE.BufferAttribute(new Float32Array(SEGS * 12), 3), side = new THREE.BufferAttribute(new Float32Array(SEGS * 8), 2), idx: number[] = []; for (let i = 0; i < SEGS; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2); g.setAttribute("position", pos); g.setAttribute("aWay", way); g.setAttribute("aSide", side); g.setIndex(idx);
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 0 } }, vertexShader: "attribute vec3 aWay; attribute vec2 aSide; varying vec2 vS; void main() { vS = aSide; vec4 mv = viewMatrix * vec4(position, 1.0); vec3 w = (viewMatrix * vec4(aWay, 0.0)).xyz, s = normalize(cross(w, mv.xyz)); mv.xyz += s * aSide.x * aSide.y * max(1.4, -mv.z * 0.0062); gl_Position = projectionMatrix * mv; }", fragmentShader: "varying vec2 vS; uniform float uK; void main() { float d = abs(vS.x), core = smoothstep(0.24, 0.05, d), halo = pow(max(0.0, 1.0 - d), 3.0); gl_FragColor = vec4((vec3(5.0, 5.4, 6.2) * core + vec3(0.7, 0.85, 1.7) * halo) * uK * vS.y, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }" }), mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 3; return { g, pos, way, side, mat, mesh };
  }, []); useEffect(() => () => { kit.g.dispose(); kit.mat.dispose(); bolt.flash = 0; }, [kit]);
  useFrame(({ camera, clock }, raw) => {
    const dt = Math.min(raw, 0.1), s = useStore.getState(), t = clock.elapsedTime - at.current; bolt.flash = flicker(t) * (s.settings.reduceMotion ? 0.35 : 1); kit.mesh.visible = bolt.flash > 0.12; kit.mat.uniforms.uK.value = bolt.flash * shine() * 1.5; if (weatherNow.thunder < 0.5 || s.paused) return; next.current -= dt; if (next.current > 0) return;
    // somewhere over the city, more often than not where she is looking
    next.current = 5 + Math.random() * 11; const way = Math.random() < 0.7 ? camYaw.v + Math.PI + (Math.random() - 0.5) * 1.5 : Math.random() * 6.283, far = 220 + Math.pow(Math.random(), 1.3) * 950, x = camera.position.x + Math.sin(way) * far, z = camera.position.z + Math.cos(way) * far, top = 330 + Math.random() * 120; Object.assign(bolt, { x, z, top }); at.current = clock.elapsedTime;
    strike([x + (Math.random() - 0.5) * 190, top, z + (Math.random() - 0.5) * 190], [x, 4, z], Math.random).forEach((q, i) => { if (i >= SEGS) return; const d = [q.b[0] - q.a[0], q.b[1] - q.a[1], q.b[2] - q.a[2]]; for (let k = 0; k < 4; k++) { const p = k < 2 ? q.a : q.b; kit.pos.setXYZ(i * 4 + k, p[0], p[1], p[2]); kit.way.setXYZ(i * 4 + k, d[0], d[1], d[2]); kit.side.setXY(i * 4 + k, k % 2 ? 1 : -1, q.w); } }); kit.pos.needsUpdate = kit.way.needsUpdate = kit.side.needsUpdate = true;
    const near = Math.max(0, 1 - far / 1200); sfx.thunder(near, far / 343); if (near > 0.6) setTimeout(() => shoulderCamera.jolt(0.16 * near), (far / 343) * 1000);
  });
  return <primitive object={kit.mesh} />;
}

// ---- leaves and paper ----
const LEAVES = 150;
/** How hard the wind blows this moment; below a light breeze nothing on the ground moves. */
export const gustAt = (t: number, wind: number) => wind * (0.62 + 0.38 * Math.sin(t * 0.41) * Math.sin(t * 0.157 + 1.3) + 0.2 * Math.max(0, Math.sin(t * 1.13)));
function Litter() {
  const g = useGraphics(), n = g.effects === "low" ? 46 : g.effects === "medium" ? 90 : LEAVES, run = useRef(0), lift = useRef(0), kit = useMemo(() => {
    const geo = new THREE.InstancedBufferGeometry(), seed = new Float32Array(LEAVES * 4); let s = 99; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; for (let i = 0; i < seed.length; i++) seed[i] = rnd(); geo.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 0, 0.1, -0.55, 0, 0.1, 0.55, 1, 0, 0], 3)); geo.setIndex([0, 2, 1, 1, 2, 3]); geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seed, 4));
    const u = { uEye: { value: new THREE.Vector3() }, uTime: { value: 0 }, uRun: { value: 0 }, uLift: { value: 0 }, uFloor: { value: 0 }, uFade: { value: 1 }, uLight: { value: new THREE.Vector3(1, 1, 1) } };
    const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: u, vertexShader: `attribute vec4 aSeed; uniform vec3 uEye; uniform float uTime, uRun, uLift, uFloor, uFade; varying vec3 vC; varying vec3 vP; float h(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
      void main() {
        float w = aSeed.w, k = h(w * 3.0 + aSeed.x), box = 34.0, own = 0.7 + 0.7 * h(w + 2.0), go = uRun * own; vec2 at = aSeed.xz * box + vec2(go, go * 0.22 + 0.9 * sin(go * 0.7 + w * 40.0)), rel = mod(at - uEye.xz + box * 0.5, box) - box * 0.5;
        float hop = pow(max(0.0, sin(go * (0.5 + 0.5 * w) + w * 60.0)), 3.0), up = uLift * (0.25 + 3.4 * aSeed.y * aSeed.y) * hop, spin = go * (2.4 + 3.0 * w) + w * 80.0, tilt = smoothstep(0.0, 0.06, up) * (0.9 + 1.1 * sin(spin * 0.8 + w * 9.0));
        bool paper = k > 0.86; float size = (paper ? 0.075 : 0.024 + 0.026 * h(w * 5.0)) * step(length(rel), 16.0) * uFade; vec3 q = position * size; if (paper) q.z *= 1.35; q.yz = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * q.yz; q.xz = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * q.xz;
        vC = paper ? vec3(0.78, 0.76, 0.7) : k < 0.34 ? vec3(0.4, 0.24, 0.09) : k < 0.62 ? vec3(0.62, 0.45, 0.12) : k < 0.76 ? vec3(0.25, 0.32, 0.1) : vec3(0.85, 0.36, 0.05); vC *= 0.75 + 0.4 * h(w * 7.0); vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(uEye.x + rel.x + q.x, uFloor + 0.022 + up + q.y, uEye.z + rel.y + q.z, 1.0);
      }`, fragmentShader: "varying vec3 vC, vP; uniform vec3 uLight; void main() { gl_FragColor = vec4(vC * uLight * (1.0 - 0.3 * smoothstep(0.06, 0.0, abs(vP.z))), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }" }), mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; return { geo, mat, mesh, u };
  }, []); useEffect(() => () => { kit.geo.dispose(); kit.mat.dispose(); }, [kit]);
  useFrame(({ camera, clock }, raw) => { const dt = Math.min(raw, 0.1), gust = Math.max(0, gustAt(clock.elapsedTime, weatherNow.wind) - 0.15), u = kit.u, out = !indoors.home && !indoors.shop && playerPos.y < 1.3; run.current += gust * 6.4 * dt * (1 - 0.8 * weatherNow.wet); lift.current += (gust * 1.7 * (1 - weatherNow.wet) - lift.current) * Math.min(1, dt * 1.6); kit.geo.instanceCount = n; kit.mesh.visible = out; u.uEye.value.copy(camera.position); u.uTime.value = clock.elapsedTime; u.uRun.value = run.current; u.uLift.value = lift.current; daylight(u.uLight.value, 0.26, 0.24); });
  return <primitive object={kit.mesh} />;
}

// ---- sheets of dust ----
const SHEETS = 26;
function Sheets() {
  const g = useGraphics(), n = g.effects === "low" ? 9 : g.effects === "medium" ? 16 : SHEETS, run = useRef(0), kit = useMemo(() => {
    const geo = new THREE.InstancedBufferGeometry(), seed = new Float32Array(SHEETS * 4); let s = 4242; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; for (let i = 0; i < seed.length; i++) seed[i] = rnd(); geo.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seed, 4));
    const u = { uEye: { value: new THREE.Vector3() }, uRun: { value: 0 }, uK: { value: 0 }, uLight: { value: new THREE.Vector3(1, 1, 1) } };
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: `attribute vec4 aSeed; uniform vec3 uEye; uniform float uRun, uK; varying vec2 vP; varying vec3 vK; void main() { float box = 74.0, go = uRun * (0.75 + 0.5 * aSeed.w); vec2 at = aSeed.xz * box + vec2(go, go * 0.24), rel = mod(at - uEye.xz + box * 0.5, box) - box * 0.5; float size = 3.2 + 4.4 * aSeed.y, high = size * (0.3 + 0.28 * aSeed.w), d = length(rel); vP = position.xy; vK = vec3(aSeed.w * 37.0, go * 0.11, uK * smoothstep(5.0, 13.0, d) * smoothstep(37.0, 27.0, d)); vec4 mv = viewMatrix * vec4(uEye.x + rel.x, high, uEye.z + rel.y, 1.0); mv.xy += position.xy * vec2(size * 1.5, size * 0.62); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec2 vP; varying vec3 vK; uniform vec3 uLight; float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() { vec2 q = vP * vec2(1.7, 1.1) + vec2(vK.x + vK.y, vK.x * 0.7); float w = n(q) * 0.55 + n(q * 2.6) * 0.3 + n(q * 6.0) * 0.15, a = smoothstep(1.0, 0.1, length(vP) + (w - 0.5) * 0.9) * smoothstep(0.32, 0.72, w) * vK.z; if (a < 0.004) discard; gl_FragColor = vec4(uLight * vec3(1.0, 0.72, 0.44) * (0.8 + 0.4 * w), a * 0.42);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }), mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 6; return { geo, mat, mesh, u };
  }, []); useEffect(() => () => { kit.geo.dispose(); kit.mat.dispose(); }, [kit]);
  useFrame(({ camera, clock }, raw) => { const k = weatherNow.dust * (indoors.home || indoors.shop ? 0 : 1); kit.mesh.visible = k > 0.03; if (!kit.mesh.visible) return; run.current += Math.min(raw, 0.1) * (8 + 7 * gustAt(clock.elapsedTime, 1)); kit.geo.instanceCount = n; kit.u.uEye.value.copy(camera.position); kit.u.uRun.value = run.current; kit.u.uK.value = k; daylight(kit.u.uLight.value, 0.2, 0.26); });
  return <primitive object={kit.mesh} />;
}
