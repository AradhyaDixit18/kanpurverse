"use client";
/**
 * Kanpur Metro in the street: the viaduct, piers and stations of the Orange Line where they really stand, trains gliding along both
 * tracks and stopping at every platform, and ways down to the underground stations. Walk up to an entrance to travel (ui/MetroPanel.tsx).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, CylinderCollider, RigidBody } from "@react-three/rapier";
import * as THREE from "three";
import type { GeoData } from "./roads";
import { modelMaterial } from "./mesher";
import { metroEntrance, metroHouse, metroStation, pier, tunnelMouth, viaduct } from "./metroModels";
import { LEVEL } from "./metroRoute";
import { metroPlan, SIZE, type Plan } from "./metroPlan";
import { along, consist, METRO_CAR, trainAt, type P2, type Service } from "./railTraffic";
import { trainMaterial, trainModel } from "./trainModels";
import { metroStops, playerPos } from "./refs";
import { railClock } from "./RailwayOsm";
import { SignText } from "./SignText";

const CHUNK = 210, CARS = ["metro+", "metro0", "metro-"] as const;
function MetroTrain({ plan, service }: { plan: Plan; service: Service }) {
  const cars = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(() => { const q = trainAt(service, railClock.s), list = q ? consist(service, q.s) : []; cars.current.forEach((m, i) => { if (!m) return; const p = list[i]; if (!p) { m.visible = false; return; } const s = nearestS(service, q!.s, i) + plan.from, f = [Math.sin(p.yaw), Math.cos(p.yaw)], x = p.x + f[1] * 1.95, z = p.z - f[0] * 1.95, d = Math.hypot(x - playerPos.x, z - playerPos.z); m.visible = d < 560 && s < plan.route.portal + 16; if (!m.visible) return; const h = plan.route.height(s), rise = (plan.route.height(s + 6) - plan.route.height(s - 6)) / 12; m.position.set(x, h - 0.02, z); m.rotation.set(-Math.atan(service.back ? -rise : rise), p.yaw, 0, "YXZ"); m.castShadow = d < 150; }); });
  return <>{CARS.map((k, i) => <mesh key={k} ref={m => { cars.current[i] = m; }} geometry={trainModel(k)} material={trainMaterial()} visible={false} receiveShadow />)}</>;
}
const nearestS = (sv: Service, s: number, i: number) => { const c = s + METRO_CAR * (1 - i); return sv.back ? sv.line.length - c : c; };

/** Forecourt, steps, hall floor, handrails and ticket gates of the station house: half sizes and middles, in its own frame (metroModels.ts). */
const HOUSE_FLOOR: [[number, number, number], [number, number, number]][] = [[[10, 0.05, 4.85], [0, 0.05, 4.85]], [[3.7, 0.1, 0.5], [4.7, 0.1, 0.9]], [[3.5, 0.15, 0.45], [4.7, 0.15, 0.35]], [[3.3, 0.15, 3.1], [4.7, 0.15, -3.1]], ...[1.6, 4.7, 7.8].map((x): [[number, number, number], [number, number, number]] => [[0.03, 0.5, 1.2], [x, 0.65, 0.35]]), ...[2.9, 3.8, 5.6, 6.5].map((x): [[number, number, number], [number, number, number]] => [[0.11, 0.5, 0.65], [x, 0.78, -4.6]])];
export function Metro({ geo, taken }: { geo: GeoData; taken?: (x: number, z: number) => boolean }) {
  const plan = useMemo(() => metroPlan(geo, taken), [geo, taken]), root = useRef<THREE.Group>(null), drawn = useRef(new Map<number, THREE.Mesh>()), [at, setAt] = useState<P2>([playerPos.x, playerPos.z]), models = useRef<{ station?: THREE.BufferGeometry; door?: THREE.BufferGeometry; house?: THREE.BufferGeometry; pier?: THREE.BufferGeometry; mouth?: THREE.BufferGeometry }>({});
  useEffect(() => { metroStops.length = 0; if (plan) metroStops.push(...plan.stops.map(({ id, name, nameHi, p }) => ({ id, name, nameHi, p }))); }, [plan]);
  useEffect(() => { const d = drawn.current; return () => { for (const m of d.values()) m.geometry.dispose(); d.clear(); }; }, []);
  useFrame(() => {
    if (!plan || !root.current) return; if (Math.hypot(playerPos.x - at[0], playerPos.z - at[1]) > 90) setAt([playerPos.x, playerPos.z]); const { route, from } = plan, n = Math.ceil((route.portal - from) / CHUNK); let made = false;
    for (let i = 0; i < n; i++) { const a = from + i * CHUNK, b = Math.min(route.portal, a + CHUNK), q = along(route.line, (a + b) / 2), d = Math.hypot(q.x - playerPos.x, q.z - playerPos.z), have = drawn.current.get(i); if (d > 800 && have) { root.current.remove(have); have.geometry.dispose(); drawn.current.delete(i); } if (d < 620 && !have && !made) { made = true; const m = new THREE.Mesh(viaduct(route, a, b, [q.x, q.z]), modelMaterial()); m.position.set(q.x, 0, q.z); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); drawn.current.set(i, m); root.current.add(m); } }
  });
  if (!plan) return null; const near = (p: P2, r: number) => Math.hypot(p[0] - at[0], p[1] - at[1]) < r, G = models.current, close = plan.piers.filter(p => near([p.x, p.z], 640)), solid = close.filter(p => near([p.x, p.z], 150)), mouth = along(plan.route.line, plan.route.portal);
  return <group ref={root} name="metro">
    {close.length > 0 && <instancedMesh key={"p" + close.length + at.join()} args={[(G.pier ??= pier()), modelMaterial(), close.length]} castShadow receiveShadow ref={m => { if (!m) return; const o = new THREE.Object3D(); close.forEach((p, i) => { o.position.set(p.x, p.y, p.z); o.rotation.y = p.yaw; o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); }} />}
    {solid.map(p => <RigidBody key={p.x} type="fixed" colliders={false} position={[p.x, 3, p.z]}><CylinderCollider args={[3, 1.08]} /></RigidBody>)}
    {plan.stops.filter(s => near(s.at, s.raised ? 640 : s.house ? 480 : 260)).map(s => s.raised ? <group key={s.id} position={[s.at[0], 0, s.at[1]]} rotation={[0, s.turn, 0]}><mesh geometry={(G.station ??= metroStation(SIZE.L, SIZE.W))} material={modelMaterial()} castShadow receiveShadow />{[1, -1].map(q => <SignText key={q} position={[0, LEVEL.concourse + 3.76, q * (SIZE.W / 2 + 0.17)]} rotation={[0, q > 0 ? 0 : Math.PI, 0]} fontSize={0.52} color="#ffffff">{s.nameHi + " " + s.name.toUpperCase()}</SignText>)}<RigidBody type="fixed" colliders={false}>{Array.from({ length: 6 }, (_, i) => <CylinderCollider key={i} args={[2.6, 1.12]} position={[-SIZE.L / 2 + ((i + 0.5) * SIZE.L) / 6, 2.6, 0]} />)}{[1, -1].map(q => <CuboidCollider key={q} args={[4.4, 1.6, 1.3]} position={[SIZE.L / 2 - 16.5, 1.6, q * (SIZE.W / 2 + 1.7)]} />)}{[1, -1].map(q => <CuboidCollider key={"l" + q} args={[1.05, 3, 1.05]} position={[SIZE.L / 2 - 5.6, 3, q * (SIZE.W / 2 + 1.7)]} />)}</RigidBody></group>
      : s.house ? <group key={s.id} position={[s.at[0], 0, s.at[1]]} rotation={[0, s.turn, 0]} name="metro-house"><mesh geometry={(G.house ??= metroHouse())} material={modelMaterial()} castShadow receiveShadow /><SignText position={[0.7, 6.36, 0.3]} fontSize={0.92} color="#c81f2a">{s.nameHi + " मेट्रो स्टेशन"}</SignText><SignText position={[0.7, 5.42, 0.3]} fontSize={0.66} color="#c81f2a">{s.name.toUpperCase() + " METRO STATION"}</SignText><SignText position={[4.7, 3.45, -6.03]} fontSize={0.34} color="#ffffff">प्रवेश  •  ENTRY</SignText><RigidBody type="fixed" colliders={false}><CuboidCollider args={[4.85, 8.5, 6]} position={[-3.65, 8.5, -6]} /><CuboidCollider args={[3.65, 8.5, 2.9]} position={[4.85, 8.5, -9.1]} /><CuboidCollider args={[0.3, 2.5, 3]} position={[8.25, 2.5, -3]} />{HOUSE_FLOOR.map(([a, p], i) => <CuboidCollider key={"f" + i} args={a} position={p} />)}<CuboidCollider args={[2.6, 3.4, 2.2]} position={[-12.8, 3.4, 3.2]} />{[-7.9, -6.45, -5, -3.55, -2.1, -0.65].map(x => <CuboidCollider key={x} args={[0.36, 0.4, 0.36]} position={[x, 0.5, 1.1]} />)}</RigidBody></group>
      : <group key={s.id} position={[s.at[0], 0, s.at[1]]} rotation={[0, s.turn, 0]}><mesh geometry={(G.door ??= metroEntrance())} material={modelMaterial(true)} castShadow receiveShadow /><SignText position={[0, 3.98, 1.25]} rotation={[0, 0, 0]} fontSize={0.34} color="#ffffff" outlineWidth={0.02} outlineColor="#b04a0c">{s.nameHi}</SignText><SignText position={[2.95, 3.35, 0.75]} rotation={[0, 0, 0]} fontSize={0.17} color="#1d1d1f">मेट्रो</SignText><RigidBody type="fixed" colliders={false}>{[1, -1].map(q => <CuboidCollider key={q} args={[0.14, 1.2, 5.5]} position={[q * 2.2, 1.2, -5.5]} />)}<CuboidCollider args={[2.2, 1.2, 0.2]} position={[0, 1.2, -1.2]} /></RigidBody></group>)}
    {near([mouth.x, mouth.z], 640) && <group position={[mouth.x, 0, mouth.z]} rotation={[0, Math.atan2(mouth.tx, mouth.tz), 0]}><mesh geometry={(G.mouth ??= tunnelMouth())} material={modelMaterial(true)} castShadow receiveShadow /><RigidBody type="fixed" colliders={false}>{[1, -1].map(q => <CuboidCollider key={q} args={[0.5, 3, 51]} position={[q * 5.3, 3, 11]} />)}</RigidBody></group>}
    {plan.services.map((s, i) => <MetroTrain key={i} plan={plan} service={s} />)}
  </group>;
}
