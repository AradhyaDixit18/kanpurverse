"use client";
/**
 * What a fight throws into the air: dust and sparks where a blow lands, the streak of a pellet, a hanging mist of chilli, and sutli bombs
 * that arc, bounce, fizz and go off. One pool of small camera-facing patches and one of streaks, whatever is happening.
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useRapier } from "@react-three/rapier";
import * as THREE from "three";
import { enemies, hurtPlayer, marks, wound } from "./combatRuntime";
import { weaponGeometry } from "./weaponModels";
import { modelMaterial } from "./mesher";
import { shoulderCamera } from "./playerCamera";
import { playerPos } from "./refs";
import { sunNow } from "./skyTexture";
import { nightFactor } from "./NightLights";
import { useStore } from "../state/store";
import { useLamp } from "./lampPool";
import { sfx } from "../audio/sfx";

const N = 220, STREAKS = 14, FUSE = 1.35;
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; size: number; grow: number; /** 0 dust, 1 spark or flash, 2 mist, 3 smoke */ kind: number; drag: number; fall: number }
interface Cracker { p: THREE.Vector3; v: THREE.Vector3; fuse: number; spin: number; mesh: THREE.Mesh }
const thrown: { p: THREE.Vector3; v: THREE.Vector3 }[] = [];
/** Let one go from here at this velocity. */
export function throwCracker(p: THREE.Vector3, v: THREE.Vector3) { thrown.push({ p, v }); }

export function CombatFx() {
  const { world, rapier } = useRapier(), bits = useRef<Bit[]>([]), streaks = useRef<{ a: THREE.Vector3; b: THREE.Vector3; age: number }[]>([]), crackers = useRef<Cracker[]>([]), glow = useRef(0), lamp = useLamp(() => ({ x: 0, y: 1, z: 0, color: "#ffb060", power: 0, reach: 18 }), []); lamp.urgent = true;
  const kit = useMemo(() => {
    const g = new THREE.InstancedBufferGeometry(), at = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage), how = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute("aAt", at); g.setAttribute("aHow", how); g.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uLight: { value: new THREE.Vector3(1, 1, 1) } }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: "attribute vec4 aAt; attribute vec4 aHow; varying vec2 vP; varying vec4 vHow; varying float vUp; void main() { vP = position.xy; vHow = aHow; vec4 mv = viewMatrix * vec4(aAt.xyz, 1.0); float a = aHow.y * 6.283, c = cos(a), s = sin(a); vec2 o = mat2(c, s, -s, c) * position.xy * aAt.w; vUp = aAt.y + dot(o, viewMatrix[1].xy); mv.xy += o; gl_Position = projectionMatrix * mv; }",
      fragmentShader: `varying vec2 vP; varying vec4 vHow; varying float vUp; uniform vec3 uLight; float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() { float d = length(vP), age = vHow.x, k = vHow.z; vec3 col; float a; if (k > 0.5 && k < 1.5) { a = pow(max(0.0, 1.0 - d), 2.2) * (1.0 - age) * (1.0 - age); col = mix(vec3(9.0, 3.2, 0.7), vec3(14.0, 11.0, 8.0), smoothstep(0.5, 0.0, d)); gl_FragColor = vec4(col * a * vHow.w, 0.0); }
          else { float w = n(vP * 1.8 + vHow.y * 31.0) * 0.6 + n(vP * 4.3 + vHow.y * 17.0) * 0.4; a = smoothstep(1.0, 0.1, d + (w - 0.5) * 0.9) * smoothstep(1.0, 0.75, d) * smoothstep(0.0, 0.12, age) * pow(1.0 - age, 1.4) * smoothstep(0.0, 0.2, vUp) * vHow.w; col = k < 0.5 ? vec3(0.95, 0.8, 0.6) : k < 2.5 ? vec3(1.0, 0.52, 0.3) : vec3(0.62, 0.6, 0.6); gl_FragColor = vec4(uLight * col * (0.75 + 0.5 * w) * a, a); }
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }), mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 6;
    const line = new THREE.BufferGeometry(); line.setAttribute("position", new THREE.BufferAttribute(new Float32Array(STREAKS * 12), 3).setUsage(THREE.DynamicDrawUsage)); line.setAttribute("aFade", new THREE.BufferAttribute(new Float32Array(STREAKS * 8), 2).setUsage(THREE.DynamicDrawUsage)); const idx: number[] = []; for (let i = 0; i < STREAKS; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2); line.setIndex(idx); line.setDrawRange(0, 0); const lm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: "attribute vec2 aFade; varying vec2 vF; void main() { vF = aFade; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }", fragmentShader: "varying vec2 vF; void main() { float e = 1.0 - abs(vF.x); gl_FragColor = vec4(vec3(1.0, 0.86, 0.6) * e * vF.y * 0.7, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }" }), lines = new THREE.Mesh(line, lm); lines.frustumCulled = false; lines.renderOrder = 6;
    return { mesh, mat, at, how, g, lines, line, lm };
  }, []);
  useEffect(() => () => { kit.g.dispose(); kit.mat.dispose(); kit.line.dispose(); kit.lm.dispose(); }, [kit]); const root = useRef<THREE.Group>(null);
  const add = (b: Partial<Bit> & { x: number; y: number; z: number }) => { const list = bits.current; if (list.length >= N) list.shift(); list.push({ vx: 0, vy: 0, vz: 0, age: 0, life: 0.5, size: 0.1, grow: 1, kind: 0, drag: 2, fall: 0, ...b }); }, R = (k: number) => (Math.random() - 0.5) * k;
  const burst = (n: number, x: number, y: number, z: number, d: [number, number, number], speed: number, wide: number, make: Partial<Bit>) => { for (let i = 0; i < n; i++) { const v = speed * (0.35 + Math.random()); add({ x, y, z, vx: d[0] * v + R(wide), vy: d[1] * v + R(wide), vz: d[2] * v + R(wide), ...make, life: (make.life ?? 0.4) * (0.6 + Math.random() * 0.8), size: (make.size ?? 0.1) * (0.6 + Math.random() * 0.8) }); } };
  function bang(p: THREE.Vector3) {
    sfx.bang(); glow.current = 1; lamp.x = p.x; lamp.y = p.y + 0.5; lamp.z = p.z; add({ x: p.x, y: p.y + 0.3, z: p.z, kind: 1, size: 1.6, life: 0.16, grow: 1.6 }); burst(26, p.x, p.y + 0.15, p.z, [0, 0.6, 0], 5, 13, { kind: 1, size: 0.07, life: 0.55, fall: 9, drag: 1.2, grow: 0.4 }); burst(16, p.x, p.y + 0.25, p.z, [0, 0.5, 0], 1.4, 4.5, { kind: 3, size: 0.45, life: 1.7, drag: 2.4, grow: 2.4 }); burst(8, p.x, p.y + 0.05, p.z, [0, 0.1, 0], 1, 7, { kind: 0, size: 0.35, life: 0.9, drag: 3, grow: 2 });
    const mine = Math.hypot(playerPos.x - p.x, playerPos.z - p.z); shoulderCamera.jolt(Math.max(0, 0.85 - mine * 0.05)); if (mine < 2.4) hurtPlayer(Math.round(14 * (1 - mine / 2.6)), "enemy", { x: p.x, z: p.z }); for (const e of enemies.values()) { if (e.knockedAt) continue; const dx = e.pos.x - p.x, dz = e.pos.z - p.z, d = Math.hypot(dx, dz); if (d < 5) wound(e, Math.round(34 * (1 - d / 6.5)), 2.6, dx / (d || 1), dz / (d || 1), 5.5 * (1 - d / 6)); }
  }
  useFrame(({ camera }, raw) => {
    const dt = Math.min(raw, 0.06), s = useStore.getState(), list = bits.current; if (s.paused) return;
    for (const m of marks.splice(0)) {
      const d: [number, number, number] = [m.dx, m.dy, m.dz]; if (m.kind === "hit") { burst(5, m.x, m.y, m.z, d, 1.2, 1.6, { size: 0.1, life: 0.42, grow: 1.8, drag: 4 }); add({ x: m.x, y: m.y, z: m.z, kind: 1, size: 0.16 + 0.14 * m.power, life: 0.1, grow: 1.4 }); } else if (m.kind === "block") burst(7, m.x, m.y, m.z, d, 2.4, 3, { size: 0.05, life: 0.35, fall: 7, grow: 0.5 }); else if (m.kind === "spark") { burst(14, m.x, m.y, m.z, d, 1.5, 6, { kind: 1, size: 0.035, life: 0.35, fall: 6, grow: 0.3 }); add({ x: m.x, y: m.y, z: m.z, kind: 1, size: 0.4, life: 0.12 }); }
      else if (m.kind === "wall") { burst(8, m.x, m.y, m.z, d, 1.8, 1.8, { size: 0.09, life: 0.6, grow: 2, drag: 3.5, fall: 1.5 }); burst(3, m.x, m.y, m.z, d, 3, 2, { kind: 1, size: 0.02, life: 0.2, fall: 8 }); } else if (m.kind === "mist") burst(18, m.x, m.y, m.z, d, 5.2, 1.5, { kind: 2, size: 0.17, life: 1.1, grow: 3.2, drag: 3.6 });
      else if (m.kind === "shot") { add({ x: m.x + m.dx * 0.12, y: m.y + 0.06, z: m.z + m.dz * 0.12, kind: 1, size: 0.12, life: 0.05 }); const a = new THREE.Vector3(m.x, m.y, m.z), b = a.clone().addScaledVector(new THREE.Vector3(...d), Math.max(1, m.power)); streaks.current.push({ a, b, age: 0 }); if (streaks.current.length > STREAKS) streaks.current.shift(); }
    }
    // crackers in flight, then fizzing on the ground
    for (const t of thrown.splice(0)) { const mesh = new THREE.Mesh(weaponGeometry("w_sutli"), modelMaterial(true)); mesh.castShadow = true; root.current?.add(mesh); crackers.current.push({ p: t.p, v: t.v, fuse: FUSE, spin: Math.random() * 6, mesh }); }
    crackers.current = crackers.current.filter(c => {
      c.fuse -= dt; c.v.y -= 11 * dt; const far = c.v.length() * dt, way = c.v.clone().normalize(), hit = far > 1e-4 ? world.castRayAndGetNormal(new rapier.Ray(c.p, way), far + 0.03, true, rapier.QueryFilterFlags.ONLY_FIXED) : null; if (hit) { c.p.addScaledVector(way, Math.max(0, hit.timeOfImpact - 0.03)); const n = new THREE.Vector3(hit.normal.x, hit.normal.y, hit.normal.z), into = c.v.dot(n); if (into < 0) c.v.addScaledVector(n, -1.38 * into).multiplyScalar(0.62); if (Math.abs(into) > 1.4) sfx.tread("stone", 0.8); } else c.p.addScaledVector(c.v, dt); if (c.p.y < 0.03) { c.p.y = 0.03; if (c.v.y < 0) c.v.set(c.v.x * 0.6, -c.v.y * 0.32, c.v.z * 0.6); }
      c.spin += c.v.length() * dt * 5; c.mesh.position.copy(c.p); c.mesh.rotation.set(c.spin, c.spin * 0.7, 0); if (Math.random() < dt * 60) add({ x: c.p.x, y: c.p.y + 0.05, z: c.p.z, vx: R(1.4), vy: 0.8 + Math.random(), vz: R(1.4), kind: 1, size: 0.022, life: 0.22, fall: 4, grow: 0.2 }); if (c.fuse > 0) return true; root.current?.remove(c.mesh); bang(c.p); return false;
    });
    for (let i = list.length - 1; i >= 0; i--) { const b = list[i]; b.age += dt / b.life; if (b.age >= 1) { list.splice(i, 1); continue; } const k = Math.exp(-dt * b.drag); b.vx *= k; b.vy = b.vy * k - b.fall * dt; b.vz *= k; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y < 0.02) { b.y = 0.02; b.vy *= -0.3; } }
    kit.mesh.visible = list.length > 0; kit.g.instanceCount = list.length; if (list.length) { list.forEach((b, i) => { kit.at.setXYZW(i, b.x, b.y, b.z, b.size * (0.6 + b.grow * Math.sqrt(b.age))); kit.how.setXYZW(i, b.age, (i * 0.618) % 1, b.kind, b.kind === 0 ? 0.42 : b.kind === 2 ? 0.34 : b.kind === 3 ? 0.5 : 1); }); kit.at.needsUpdate = true; kit.how.needsUpdate = true; (kit.mat.uniforms.uLight.value as THREE.Vector3).copy(sunNow.value).multiplyScalar(0.16).addScalar(0.1 * (1 - nightFactor()) + 0.014); }
    const S = streaks.current; for (const q of S) q.age += dt / 0.09; streaks.current = S.filter(q => q.age < 1); kit.lines.visible = streaks.current.length > 0; if (streaks.current.length) { const P = kit.line.getAttribute("position") as THREE.BufferAttribute, F = kit.line.getAttribute("aFade") as THREE.BufferAttribute, side = new THREE.Vector3(), mid = new THREE.Vector3(), a = new THREE.Vector3(); streaks.current.forEach((q, i) => { const d = q.b.clone().sub(q.a), L = d.length(); d.normalize(); a.copy(q.a).addScaledVector(d, L * q.age * 0.6); mid.copy(q.a).sub(camera.position); side.crossVectors(d, mid).normalize().multiplyScalar(0.012); P.setXYZ(i * 4, a.x - side.x, a.y - side.y, a.z - side.z); P.setXYZ(i * 4 + 1, a.x + side.x, a.y + side.y, a.z + side.z); P.setXYZ(i * 4 + 2, q.b.x - side.x, q.b.y - side.y, q.b.z - side.z); P.setXYZ(i * 4 + 3, q.b.x + side.x, q.b.y + side.y, q.b.z + side.z); for (let k = 0; k < 4; k++) F.setXY(i * 4 + k, k % 2 ? 1 : -1, (k < 2 ? 0.1 : 1) * (1 - q.age)); }); P.needsUpdate = true; F.needsUpdate = true; kit.line.setDrawRange(0, streaks.current.length * 6); }
    glow.current = Math.max(0, glow.current - dt * 6); lamp.power = glow.current * 70;
  });
  return <group ref={root}><primitive object={kit.mesh} /><primitive object={kit.lines} /></group>;
}
