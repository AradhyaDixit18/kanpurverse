"use client";
/**
 * Kanpur Metro in the street: the viaduct, piers and stations of the Orange Line where they really stand, trains gliding along both
 * tracks and stopping at every platform, and ways down to the underground stations. Walk up to an entrance to travel (ui/MetroPanel.tsx).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, CylinderCollider, RigidBody } from "@react-three/rapier";
import * as THREE from "three";
import { insideBuilding, roadsNear, type GeoData } from "./roads";
import { modelMaterial } from "./mesher";
import { LEVEL, metroEntrance, metroRoute, metroStation, pier, tunnelMouth, viaduct, type Route } from "./metroModels";
import { along, consist, lineOf, nearestOn, trainAt, type P2, type Service } from "./railTraffic";
import { trainMaterial, trainModel, METRO_CAR } from "./trainModels";
import { metroStops, playerPos, type MetroStop } from "./refs";
import { railClock } from "./RailwayOsm";
import { SignText } from "./SignText";

const HINDI: Record<string, string> = { "Geeta Nagar": "गीता नगर", Rawatpur: "रावतपुर", "LLR Hospital": "एलएलआर अस्पताल", "Moti Jheel": "मोती झील", Chunniganj: "चुन्नीगंज", "Naveen Market": "नवीन मार्केट", "Bada Chauraha": "बड़ा चौराहा", Nayaganj: "नयागंज", "Kanpur Central": "कानपुर सेंट्रल" };
const ORDER = Object.keys(HINDI), SIZE = { L: 80, W: 27 }, SPAN = 28, CHUNK = 210;
interface Stop extends MetroStop { s: number; at: P2; turn: number; raised: boolean }
interface Plan { route: Route; from: number; stops: Stop[]; piers: { x: number; z: number; y: number; yaw: number }[]; services: Service[] }
const toRoad = (x: number, z: number, r: number) => { let best = { d: Infinity, w: 0, dx: 1, dz: 0, side: 1 }; for (const q of roadsNear(x, z, r)) { const dx = q.b[0] - q.a[0], dz = q.b[1] - q.a[1], l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - q.a[0]) * dx + (z - q.a[1]) * dz) / l)), ox = x - q.a[0] - dx * t, oz = z - q.a[1] - dz * t, d = Math.hypot(ox, oz) - q.w / 2; if (d < best.d) best = { d, w: q.w, dx: q.dx, dz: q.dz, side: Math.sign(ox * -q.dz + oz * q.dx) || 1 }; } return best; };
/** A clear piece of pavement for an entrance: beside a street, away from walls, as near the station as possible. */
function findSpot(p: P2, taken: (x: number, z: number) => boolean): { x: number; z: number; yaw: number } | null {
  for (let r = 14; r < 130; r += 5) for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2 + r, x = p[0] + Math.cos(a) * r, z = p[1] + Math.sin(a) * r, q = toRoad(x, z, 40); if (q.d < 3.2 || q.d > 8 || q.w < 7 || taken(x, z)) continue; let free = true; for (const u of [-6, -3, 0, 3, 6]) for (const v of [-1.5, 1.5]) { const cx = x + q.dx * u - q.dz * v, cz = z + q.dz * u + q.dx * v; if (insideBuilding(cx, cz, 1.2) || toRoad(cx, cz, 30).d < 1.2) free = false; } if (free) return { x, z, yaw: Math.atan2(q.dx, q.dz) }; } return null;
}
const plans = new WeakMap<GeoData, Plan | null>();
export function metroPlan(geo: GeoData, taken: (x: number, z: number) => boolean = () => false): Plan | null {
  const hit = plans.get(geo); if (hit !== undefined) return hit; const route = metroRoute(geo.metro ?? []); if (!route) { plans.set(geo, null); return null; }
  let from = 0; while (from < route.line.length && along(route.line, from).x < -5750) from += 20; const stops: Stop[] = [];
  for (const name of ORDER) { const st = geo.stations.filter(s => s.name === name).map(s => ({ s, n: nearestOn(route.line, s.p[0], s.p[1]) })).sort((a, b) => a.n.d - b.n.d), under = ["Chunniganj", "Naveen Market", "Bada Chauraha", "Nayaganj", "Kanpur Central"].includes(name), pick = under ? geo.stations.filter(s => s.name === name).pop() : st[0]?.s; if (!pick) continue;
    if (!under && st[0].n.d < 40) { const s = st[0].n.s, q = along(route.line, s), turn = Math.atan2(-q.tz, q.tx), foot = (side: 1 | -1): P2 => { const x = SIZE.L / 2 - 6.8, z = side * (SIZE.W / 2 + 1.7); return [q.x + q.tx * x - q.tz * z, q.z + q.tz * x + q.tx * z]; }, a = foot(1), b = foot(-1), door = insideBuilding(a[0], a[1], 0.4) ? b : a; stops.push({ id: name, name, nameHi: HINDI[name], p: door, s, at: [q.x, q.z], turn, raised: true }); }
    else { const spot = findSpot(pick.p, taken); if (spot) stops.push({ id: name, name, nameHi: HINDI[name], p: [spot.x + Math.sin(spot.yaw) * 2.2, spot.z + Math.cos(spot.yaw) * 2.2], s: -1, at: [spot.x, spot.z], turn: spot.yaw, raised: false }); } }
  const piers: Plan["piers"] = [], raised = stops.filter(s => s.raised); for (let s = from; s < route.portal - 170; s += SPAN) { if (raised.some(q => Math.abs(q.s - s) < SIZE.L / 2 + 3)) continue; let best = s; for (const d of [0, 5, -5, 9, -9]) { const q = along(route.line, s + d); if (toRoad(q.x, q.z, 30).d > 0.9) { best = s + d; break; } } const q = along(route.line, best); piers.push({ x: q.x, z: q.z, y: route.height(best) - 2.35, yaw: Math.atan2(q.tx, q.tz) }); }
  // the running line starts where the drawn viaduct does and carries on a little way into the tunnel
  const pts: P2[] = [], end = route.line.length; for (let s = from; s <= end; s += 15) { const q = along(route.line, s); pts.push([q.x, q.z]); } const tip = along(route.line, end); pts.push([tip.x + tip.tx * 90, tip.z + tip.tz * 90]); const line = lineOf(pts), at = raised.map(s => s.s - from), base = { line, stops: at, speed: 16.5, halt: 20, lengths: [METRO_CAR, METRO_CAR, METRO_CAR] }, services: Service[] = []; for (const back of [false, true]) for (const start of [0, 190]) services.push({ ...base, back, gap: 40, start: start + (back ? 95 : 0) });
  const plan = { route, from, stops, piers, services }; plans.set(geo, plan); return plan;
}

const CARS = ["metro+", "metro0", "metro-"] as const;
function MetroTrain({ plan, service }: { plan: Plan; service: Service }) {
  const cars = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(() => { const q = trainAt(service, railClock.s), list = q ? consist(service, q.s) : []; cars.current.forEach((m, i) => { if (!m) return; const p = list[i]; if (!p) { m.visible = false; return; } const s = nearestS(service, q!.s, i) + plan.from, f = [Math.sin(p.yaw), Math.cos(p.yaw)], x = p.x + f[1] * 1.95, z = p.z - f[0] * 1.95, d = Math.hypot(x - playerPos.x, z - playerPos.z); m.visible = d < 560 && s < plan.route.portal + 16; if (!m.visible) return; const h = plan.route.height(s), rise = (plan.route.height(s + 6) - plan.route.height(s - 6)) / 12; m.position.set(x, h - 0.02, z); m.rotation.set(-Math.atan(service.back ? -rise : rise), p.yaw, 0, "YXZ"); m.castShadow = d < 150; }); });
  return <>{CARS.map((k, i) => <mesh key={k} ref={m => { cars.current[i] = m; }} geometry={trainModel(k)} material={trainMaterial()} visible={false} receiveShadow />)}</>;
}
const nearestS = (sv: Service, s: number, i: number) => { const c = s + METRO_CAR * (1 - i); return sv.back ? sv.line.length - c : c; };

export function Metro({ geo, taken }: { geo: GeoData; taken?: (x: number, z: number) => boolean }) {
  const plan = useMemo(() => metroPlan(geo, taken), [geo, taken]), root = useRef<THREE.Group>(null), drawn = useRef(new Map<number, THREE.Mesh>()), [at, setAt] = useState<P2>([playerPos.x, playerPos.z]), models = useRef<{ station?: THREE.BufferGeometry; door?: THREE.BufferGeometry; pier?: THREE.BufferGeometry; mouth?: THREE.BufferGeometry }>({});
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
    {plan.stops.filter(s => near(s.at, s.raised ? 640 : 260)).map(s => s.raised ? <group key={s.id} position={[s.at[0], 0, s.at[1]]} rotation={[0, s.turn, 0]}><mesh geometry={(G.station ??= metroStation(SIZE.L, SIZE.W))} material={modelMaterial()} castShadow receiveShadow />{[1, -1].map(q => <SignText key={q} position={[0, LEVEL.concourse + 3.76, q * (SIZE.W / 2 + 0.17)]} rotation={[0, q > 0 ? 0 : Math.PI, 0]} fontSize={0.52} color="#ffffff">{s.nameHi + "  " + s.name.toUpperCase()}</SignText>)}<RigidBody type="fixed" colliders={false}>{Array.from({ length: 6 }, (_, i) => <CylinderCollider key={i} args={[2.6, 1.12]} position={[-SIZE.L / 2 + ((i + 0.5) * SIZE.L) / 6, 2.6, 0]} />)}{[1, -1].map(q => <CuboidCollider key={q} args={[4.4, 1.6, 1.3]} position={[SIZE.L / 2 - 16.5, 1.6, q * (SIZE.W / 2 + 1.7)]} />)}{[1, -1].map(q => <CuboidCollider key={"l" + q} args={[1.05, 3, 1.05]} position={[SIZE.L / 2 - 5.6, 3, q * (SIZE.W / 2 + 1.7)]} />)}</RigidBody></group>
      : <group key={s.id} position={[s.at[0], 0, s.at[1]]} rotation={[0, s.turn, 0]}><mesh geometry={(G.door ??= metroEntrance())} material={modelMaterial(true)} castShadow receiveShadow /><SignText position={[0, 3.98, 1.25]} rotation={[0, 0, 0]} fontSize={0.34} color="#ffffff" outlineWidth={0.02} outlineColor="#b04a0c">{s.nameHi}</SignText><SignText position={[2.95, 3.35, 0.75]} rotation={[0, 0, 0]} fontSize={0.17} color="#1d1d1f">मेट्रो</SignText><RigidBody type="fixed" colliders={false}>{[1, -1].map(q => <CuboidCollider key={q} args={[0.14, 1.2, 5.5]} position={[q * 2.2, 1.2, -5.5]} />)}<CuboidCollider args={[2.2, 1.2, 0.2]} position={[0, 1.2, -1.2]} /></RigidBody></group>)}
    {near([mouth.x, mouth.z], 640) && <group position={[mouth.x, 0, mouth.z]} rotation={[0, Math.atan2(mouth.tx, mouth.tz), 0]}><mesh geometry={(G.mouth ??= tunnelMouth())} material={modelMaterial(true)} castShadow receiveShadow /><RigidBody type="fixed" colliders={false}>{[1, -1].map(q => <CuboidCollider key={q} args={[0.5, 3, 51]} position={[q * 5.3, 3, 11]} />)}</RigidBody></group>}
    {plan.services.map((s, i) => <MetroTrain key={i} plan={plan} service={s} />)}
  </group>;
}
