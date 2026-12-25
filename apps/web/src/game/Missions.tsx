"use client";
/** Marks in the street itself: a ring of light on the ground where the story goes next, and a small golden star over whoever has work for her. */
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { MISSIONS, byPresence, chapterFor, sideMissionsOpen, stepOf, storyUnlocked } from "@kanpurverse/shared";
import { useStore } from "../state/store";
import { playerPos } from "./refs";
import { nightFactor } from "./NightLights";

const NONE: string[] = [];
export function MissionMarkers() {
  const mission = useStore(s => s.mission), done = useStore(s => s.profile?.missionsCompleted ?? NONE), open = useMemo(() => MISSIONS.filter(m => !done.includes(m.id) && (chapterFor(m.id) ? storyUnlocked(m.id, done) : sideMissionsOpen(done))), [done]);
  return <>{mission && byPresence(stepOf(mission.def, mission.index)) && <Spot key={mission.def.id + mission.index} p={mission.def.checkpoints[mission.index]} r={Math.min(mission.def.radius, 6)} />}{!mission && open.map(m => <Star key={m.id} p={m.start} main={!!chapterFor(m.id)} />)}</>;
}
const vertex = "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
/** A ring on the ground with a low wall of light that thins as she steps in. */
function Spot({ p, r }: { p: [number, number]; r: number }) {
  const u = useMemo(() => ({ uTime: { value: 0 }, uFade: { value: 1 }, uGain: { value: 1 } }), []);
  const [disc, wall] = useMemo(() => [
    new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: vertex, fragmentShader: "varying vec2 vUv; uniform float uTime, uFade, uGain; void main() { vec2 q = vUv * 2.0 - 1.0; float d = length(q), a = atan(q.y, q.x), ring = smoothstep(0.05, 0.0, abs(d - 0.93)), dash = smoothstep(0.35, 0.5, abs(fract(a * 1.909859 + uTime * 0.12) - 0.5) + 0.12) * smoothstep(0.03, 0.0, abs(d - 0.8)), wave = smoothstep(0.12, 0.0, abs(d - fract(uTime * 0.42) * 0.9)) * (1.0 - fract(uTime * 0.42)) * 0.4; float k = (ring + dash * 0.7 + wave + smoothstep(0.93, 0.2, d) * 0.05) * step(d, 1.0) * uFade; if (k < 0.004) discard; gl_FragColor = vec4(vec3(1.0, 0.72, 0.2) * uGain, k * 0.85); }" }),
    new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: u, vertexShader: vertex, fragmentShader: "varying vec2 vUv; uniform float uTime, uFade, uGain; void main() { float k = pow(1.0 - vUv.y, 2.6) * (0.75 + 0.25 * sin(vUv.x * 75.398 + uTime * 1.6)) * uFade * 0.3; if (k < 0.004) discard; gl_FragColor = vec4(vec3(1.0, 0.74, 0.26) * uGain, k); }" }),
  ], [u]);
  useFrame((_, dt) => { u.uTime.value += dt; const d = Math.hypot(playerPos.x - p[0], playerPos.z - p[1]); u.uFade.value = Math.min(1, 0.25 + d / (r * 2.2)) * Math.min(1, Math.max(0, (260 - d) / 60)); u.uGain.value = 1.35 - nightFactor() * 1.1; });
  return <group position={[p[0], 0.07, p[1]]}><mesh material={disc} rotation={[-Math.PI / 2, 0, 0]} renderOrder={4}><planeGeometry args={[r * 2, r * 2]} /></mesh><mesh material={wall} position={[0, 0.9, 0]} renderOrder={5}><cylinderGeometry args={[r * 0.93, r * 0.93, 1.8, 48, 1, true]} /></mesh></group>;
}
let gem: THREE.BufferGeometry | null = null; const gold: Record<string, THREE.MeshStandardMaterial> = {};
/** Four-pointed star, slim enough not to get in the way of the picture. */
function star() { if (gem) return gem; const s = new THREE.Shape(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, r = i % 2 ? 0.055 : 0.17; if (i) s.lineTo(Math.sin(a) * r, Math.cos(a) * r); else s.moveTo(Math.sin(a) * r, Math.cos(a) * r); } s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: 0.025, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.022, bevelSegments: 2 }); g.translate(0, 0, -0.0125); return (gem = g); }
const metal = (main: boolean) => (gold[String(main)] ??= new THREE.MeshStandardMaterial({ color: main ? "#ffc53d" : "#7fc4ff", metalness: 0.75, roughness: 0.25, emissive: main ? "#ff9a00" : "#1f7fd6", emissiveIntensity: 0.5 }));
function Star({ p, main }: { p: [number, number]; main: boolean }) {
  const ref = useRef<THREE.Mesh>(null); useFrame(({ clock, camera }) => { const m = ref.current; if (!m) return; const d = Math.hypot(camera.position.x - p[0], camera.position.z - p[1]); m.visible = d < 180 && !useStore.getState().cutscene; if (!m.visible) return; m.position.y = 2.42 + Math.sin(clock.elapsedTime * 1.8) * 0.05; m.rotation.y = clock.elapsedTime * 1.3; m.scale.setScalar(Math.max(1, d / 16)); });
  return <mesh ref={ref} geometry={star()} material={metal(main)} position={[p[0], 2.42, p[1]]} />;
}
