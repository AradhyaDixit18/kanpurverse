"use client";
/**
 * The state of things after a bad day: vehicles that burn and go up (damage.ts keeps the score), the black shells they leave behind,
 * rockets in the air, and whatever people have dropped for her to pick up.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, RigidBody, useBeforePhysicsStep, useRapier } from "@react-three/rapier";
import * as THREE from "three";
import { VEHICLE_SPECS } from "@kanpurverse/shared";
import { blast, resetCarnage, shellAlong, stepShells, wrecks, type Wreck } from "./damage";
import { alongLine, mark } from "./combatRuntime";
import { carGeometry, DESIGNS } from "./carBody";
import { kitGeometry, wheelLayout, wheelMesh } from "./vehicleKit";
import { plainly } from "./vehicleModels";
import { Mesher, modelMaterial } from "./mesher";
import { rockets } from "./rockets";
import { pickups, type PickupKind } from "./pickups";
import { playerPos } from "./refs";
import { useLamp } from "./lampPool";
import { graphicsNow, useStore, tl } from "../state/store";
import { sfx } from "../audio/sfx";

let burnt: THREE.MeshStandardMaterial | null = null;
/** Bare metal, soot and rust. */
const ash = () => { if (!burnt) { burnt = new THREE.MeshStandardMaterial({ color: 0x1b1714, roughness: 0.94, metalness: 0.25 }); burnt.onBeforeCompile = s => { s.vertexShader = "varying vec3 vAsh;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vAsh = position;"); s.fragmentShader = "varying vec3 vAsh; float ah(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); } float an(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(ah(i), ah(i + vec3(1, 0, 0)), f.x), mix(ah(i + vec3(0, 1, 0)), ah(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(ah(i + vec3(0, 0, 1)), ah(i + vec3(1, 0, 1)), f.x), mix(ah(i + vec3(0, 1, 1)), ah(i + vec3(1, 1, 1)), f.x), f.y), f.z); }\n" + s.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n { float n = an(vAsh * 3.0) * 0.6 + an(vAsh * 11.0) * 0.4; diffuseColor.rgb = mix(vec3(0.012, 0.011, 0.01), mix(vec3(0.09, 0.045, 0.02), vec3(0.16, 0.15, 0.14), an(vAsh * 7.0)), smoothstep(0.42, 0.75, n)); }"); }; burnt.customProgramCacheKey = () => "kanpur-ash"; } return burnt; };

function Remains({ w }: { w: Wreck }) {
  const [W, H, L] = VEHICLE_SPECS[w.kind].size, [solid, setSolid] = useState(false), car = !!DESIGNS[w.kind], g = useRef<THREE.Group>(null), next = useRef(0), wheels = useMemo(() => wheelLayout(w.kind).filter((_, i) => i !== w.id % 4), [w]);
  useFrame((_, dt) => {
    const age = (performance.now() - w.at) / 1000, o = g.current, near = Math.hypot(playerPos.x - w.x, playerPos.z - w.z); if (o) { const k = Math.min(1, age / 0.75), hop = Math.sin(k * Math.PI) * 1.5; o.position.set(w.x, w.y + H / 2 + hop - 0.06, w.z); o.rotation.set(Math.sin(k * Math.PI) * 0.35, w.yaw + w.spin * k, Math.sin(k * Math.PI) * w.spin, "YXZ"); }
    if (!solid && age > 0.8 && near > Math.hypot(W, L) / 2 + 1.1) setSolid(true); if (near > 140 || useStore.getState().paused) return; next.current -= dt; if (next.current > 0) return; next.current = age < 16 ? 0.075 : 0.24; if (age > 55) return; const f = w.yaw + w.spin, a = (Math.random() - 0.4) * L * 0.8, b = (Math.random() - 0.5) * W * 0.7, x = w.x + Math.sin(f) * a + Math.cos(f) * b, z = w.z + Math.cos(f) * a - Math.sin(f) * b; mark({ kind: age < 22 ? "burn" : "fumes", x, y: w.y + H * 0.55, z, dx: 0, dy: 1, dz: 0, power: age < 22 ? Math.max(0.3, 1.1 - age / 24) : 1 });
  });
  return <>{solid && <RigidBody type="fixed" colliders={false} position={[w.x, w.y + H / 2, w.z]} rotation={[0, w.yaw + w.spin, 0]}><CuboidCollider args={[W / 2, H / 2, L / 2]} /></RigidBody>}<group ref={g} position={[w.x, w.y + H / 2, w.z]} rotation={[0, w.yaw, 0]}>{car && <mesh geometry={carGeometry(w.kind, 0.1)} material={ash()} castShadow receiveShadow />}<mesh geometry={plainly(kitGeometry(w.kind))} material={ash()} castShadow />{wheels.map((q, i) => <mesh key={i} geometry={plainly(wheelMesh(VEHICLE_SPECS[w.kind].wheelR, q.width, q.style))} material={ash()} position={[q.x, VEHICLE_SPECS[w.kind].wheelR - H / 2 - 0.05, q.z]} />)}</group></>;
}

// ---- rockets and pickups ----
const shapes = new Map<string, THREE.BufferGeometry>();
const shape = (key: string, build: (k: Mesher) => void) => { let g = shapes.get(key); if (!g) { const k = new Mesher(); build(k); g = k.geometry(); shapes.set(key, g); } return g; };
const rocketShape = () => shape("rocket", k => { k.paint(0x6b2a1e, 0.4, 0.2); k.cyl(0, 0, 0.34, 0.052, 0.16, 18, 0.006, "z"); k.paint(0x4c5a34, 0.55); k.cyl(0, 0, 0.05, 0.05, 0.44, 18, 0.05, "z"); k.paint(0xe2b32c, 0.5); k.cyl(0, 0, 0.18, 0.052, 0.04, 18, 0.052, "z"); k.paint(0x22241f, 0.6); for (let i = 0; i < 4; i++) k.at([0, 0, -0.16], () => k.box(0, 0.07, 0, 0.006, 0.09, 0.13), [0, 0, (i * Math.PI) / 2]); k.paint(0xffb060, 0.4, 0, -6); k.cyl(0, 0, -0.2, 0.038, 0.06, 14, 0.044, "z"); });
const ITEM: Record<PickupKind, () => THREE.BufferGeometry> = {
  cash: () => shape("cash", k => { for (let i = 0; i < 3; i++) { k.paint([0xb7c79a, 0xc9b3c9, 0xb9c4d6][i], 0.75); k.at([0.02 * i - 0.02, 0.022 + i * 0.03, 0.012 * i], () => { k.box(0, 0, 0, 0.27, 0.026, 0.125, 0.003); k.paint(0xf4efe2, 0.6); k.box(0, 0, 0, 0.045, 0.0285, 0.1275, 0.002); k.paint(0x4d6a3a, 0.7); k.box(0.085, 0.0136, 0, 0.05, 0.0008, 0.05); k.box(-0.085, 0.0136, 0, 0.05, 0.0008, 0.05); }, [0, i * 0.35, 0]); } }),
  ammo: () => shape("ammo", k => { k.paint(0x4c5a34, 0.6, 0.2); k.box(0, 0.1, 0, 0.3, 0.17, 0.17, 0.012); k.paint(0x3a4628, 0.6, 0.2); k.box(0, 0.19, 0, 0.31, 0.025, 0.18, 0.008); k.paint(0xe2b32c, 0.5); k.box(0, 0.1, 0.0865, 0.2, 0.05, 0.002); k.paint(0xd9a93a, 0.25, 0.9); for (let i = 0; i < 5; i++) { k.cyl(-0.08 + i * 0.04, 0.235, 0, 0.011, 0.07, 10, 0.011); k.cyl(-0.08 + i * 0.04, 0.285, 0, 0.011, 0.03, 10, 0.002); } }),
  health: () => shape("health", k => { k.paint(0xf4f4f0, 0.4); k.box(0, 0.13, 0, 0.34, 0.24, 0.14, 0.03); k.paint(0xc8102e, 0.45, 0, 0.6); for (const s of [-1, 1]) { k.box(0, 0.13, s * 0.0715, 0.05, 0.15, 0.002); k.box(0, 0.13, s * 0.0715, 0.15, 0.05, 0.002); } k.paint(0x2b2d31, 0.5); k.tube([[-0.06, 0.25, 0], [-0.05, 0.29, 0], [0.05, 0.29, 0], [0.06, 0.25, 0]], 0.009, 7); }),
  star: () => shape("star", k => { k.paint(0xffc53d, 0.25, 0.85, -0.7); const pts: [number, number][] = []; for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, r = i % 2 ? 0.1 : 0.24; pts.push([Math.sin(a) * r, 0.28 + Math.cos(a) * r]); } k.slab(pts, 0.05, [], -0.025); }),
};
function take(kind: PickupKind, amount: number) {
  const s = useStore.getState(); if (!s.profile) return; if (kind === "cash") { s.set({ profile: { ...s.profile, coins: s.profile.coins + amount } }); sfx.cash(); } else if (kind === "health") { if (s.health >= 100) return; s.set({ health: Math.min(100, s.health + amount) }); sfx.checkpoint(); } else if (kind === "ammo") { const g = s.game; s.set({ game: { ...g, items: { ...g.items, a_9mm: Math.min(480, (g.items.a_9mm ?? 0) + amount) } } }); s.toast(tl(`पिस्टल की ${amount} गोलियाँ`, `${amount} pistol rounds`)); sfx.reload("pistol"); }
}
function Pickups() {
  const [version, setVersion] = useState(-1), root = useRef<THREE.Group>(null);
  useFrame(({ clock }) => { const now = performance.now(), list = pickups.list; for (let i = list.length - 1; i >= 0; i--) { const p = list[i], d = Math.hypot(p.x - playerPos.x, p.z - playerPos.z), old = p.life > 0 && now - p.born > p.life * 1000; if (old || (d < 1.35 && Math.abs(p.y - playerPos.y) < 1.8 && now - p.born > 500 && !(p.kind === "health" && useStore.getState().health >= 100) && !useStore.getState().inVehicle)) { list.splice(i, 1); pickups.version++; if (!old) take(p.kind, p.amount); } } if (pickups.version !== version) setVersion(pickups.version); const t = clock.elapsedTime; root.current?.children.forEach((c, i) => { c.rotation.y = t * 1.6 + i; c.position.y = (list[i]?.y ?? 0) + 0.2 + Math.sin(t * 2.4 + i) * 0.05; }); });
  return <group ref={root}>{pickups.list.map(p => <mesh key={p.id} geometry={ITEM[p.kind]()} material={modelMaterial(true)} position={[p.x, p.y + 0.2, p.z]} castShadow />)}</group>;
}
const _w = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
function Rockets() {
  const { world, rapier } = useRapier(), pool = useRef<(THREE.Mesh | null)[]>([]), lamp = useLamp(() => ({ x: 0, y: 0, z: 0, color: "#ffb060", power: 0, reach: 20 }), []);
  useBeforePhysicsStep(() => {
    const dt = world.timestep; for (let i = rockets.length - 1; i >= 0; i--) { const r = rockets[i]; r.age += dt; const far = r.v.length() * dt, way = _w.copy(r.v).normalize(), hit = world.castRay(new rapier.Ray(r.p, way), far, true, rapier.QueryFilterFlags.ONLY_FIXED), wall = hit ? hit.timeOfImpact : far, who = alongLine(r.p, way, far, wall, 0.5), car = shellAlong(r.p, way, wall), end = Math.min(wall, who?.dist ?? Infinity, car?.dist ?? Infinity); r.p.addScaledVector(way, Math.min(far, end)); if (hit || who || (car && !(car.s.mine && r.age < 0.3)) || r.p.y < 0.05 || r.age > 3.4) { rockets.splice(i, 1); blast(r.p.x, Math.max(0.2, r.p.y), r.p.z, r.r, r.damage, r.by); continue; } r.v.y -= 1.2 * dt; mark({ kind: "fumes", x: r.p.x, y: r.p.y, z: r.p.z, dx: 0, dy: 0, dz: 0, power: 0.4 }); if (Math.random() < 0.6) mark({ kind: "burn", x: r.p.x - way.x * 0.35, y: r.p.y, z: r.p.z - way.z * 0.35, dx: 0, dy: 0, dz: 0, power: 0.05 }); }
  });
  useFrame(() => { pool.current.forEach((m, i) => { if (!m) return; const r = rockets[i]; m.visible = !!r; if (r) { m.position.copy(r.p); m.quaternion.setFromUnitVectors(Z, _w.copy(r.v).normalize()); } }); const r = rockets[0]; lamp.power = r ? 60 : 0; if (r) { lamp.x = r.p.x; lamp.y = r.p.y; lamp.z = r.p.z; } });
  return <>{Array.from({ length: 6 }, (_, i) => <mesh key={i} ref={m => { pool.current[i] = m; }} visible={false} geometry={rocketShape()} material={modelMaterial(true)} />)}</>;
}
export function Carnage() {
  const [list, setList] = useState<Wreck[]>([]), at = useRef(0); useEffect(() => () => resetCarnage(), []);
  useBeforePhysicsStep(world => { const s = useStore.getState(); if (s.paused || s.dialogue || s.cutscene || s.shop || s.metro) return; stepShells(world.timestep); });
  useFrame(({ clock }) => { if (clock.elapsedTime < at.current && wrecks.list.length === list.length) return; at.current = clock.elapsedTime + 0.3; const now = performance.now(), few = graphicsNow().effects === "low" ? 3 : 8, keep = wrecks.list.filter(w => { const d = Math.hypot(w.x - playerPos.x, w.z - playerPos.z), age = (now - w.at) / 1000; return !(age > 75 && d > 45) && !(d > 190); }).slice(-few); if (keep.length !== wrecks.list.length) wrecks.list = keep; if (keep.length !== list.length || keep.some((w, i) => w !== list[i])) setList(keep); });
  // the burnt look is built with the rest of the picture, not in the middle of the first explosion
  return <>{list.map(w => <Remains key={w.id} w={w} />)}<mesh visible={false} geometry={rocketShape()} material={ash()} /><Rockets /><Pickups /></>;
}
