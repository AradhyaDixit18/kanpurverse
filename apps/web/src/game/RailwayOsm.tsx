"use client";
/**
 * The railway on Kanpur's mapped tracks: an express that calls at Kanpur Central, a coal train the other way, rakes standing in the
 * yard, overhead wires on their masts, and level crossings whose barriers come down in good time. Timetable in railTraffic.ts, trains
 * in trainModels.ts.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, RigidBody, useBeforePhysicsStep, type RapierRigidBody } from "@react-three/rapier";
import * as THREE from "three";
import type { GeoData } from "./roads";
import { getGeo, insideBuilding, roadsNear } from "./roads";
import { Mesher, modelMaterial } from "./mesher";
import { trainMaterial, trainModel, COACH_LENGTH, LOCO_LENGTH, WAGON_LENGTH } from "./trainModels";
import { along, approaching, consist, lineOf, nearestOn, throughLines, trainAt, type Line, type P2, type Service } from "./railTraffic";
import { crossingGates, playerPos } from "./refs";
import { hurtPlayer } from "./combatRuntime";
import { levelsOf, Many, type Spot } from "./Many";
import { useGraphics, useStore } from "../state/store";
import { sfx } from "../audio/sfx";
import { ride, trains } from "./trainRide";

/** Seconds of railway time. It stops while the game is paused. */
export const railClock = { s: 34 };
type Kind = Parameters<typeof trainModel>[0];
interface Run { service: Service; cars: Kind[]; /** Stations it calls at: how far along its line, and their names. */ calls: { s: number; name: string; nameHi: string }[]; /** Its place in the list of trains she can catch. */ id: number }
const EXPRESS: Kind[] = ["loco", "general", "sleeper", "sleeper", "sleeper", "sleeper", "ac", "ac", "ac", "general"], GOODS: Kind[] = ["loco", ...Array.from({ length: 16 }, (): Kind => "wagon")], LOCAL: Kind[] = ["loco", "general", "general", "general", "sleeper", "general", "general", "general"], RAJ: Kind[] = ["loco", "ac", "ac", "ac", "ac", "ac", "ac", "ac", "ac"];
const HINDI: Record<string, string> = { "Kanpur Central": "कानपुर सेंट्रल", "Kanpur Anwarganj": "अनवरगंज", Govindpuri: "गोविंदपुरी", Rawatpur: "रावतपुर" };
const lengthOf = (k: Kind) => (k === "loco" ? LOCO_LENGTH : k === "wagon" ? WAGON_LENGTH : COACH_LENGTH);
const plans = new WeakMap<GeoData, { runs: Run[]; lines: Line[] }>();
/** The two through lines and what runs on them. */
export function railPlan(geo: GeoData) {
  let p = plans.get(geo); if (p) return p; const lines = throughLines(geo.rails, 5), runs: Run[] = [], calls = (l: Line) => { const out: Run["calls"] = []; for (const s of geo.stations) { const name = s.name ?? ""; if (!HINDI[name]) continue; const q = nearestOn(l, s.p[0], s.p[1]); if (q.d < 130 && !out.some(o => o.name === name)) out.push({ s: q.s, name, nameHi: HINDI[name] }); } return out; };
  /** What runs on each line, which way, how fast (m/s), how long it stands and how long until the next one. */
  const table: { cars: Kind[]; back: boolean; speed: number; halt: number; gap: number; start: number; through?: boolean }[] = [{ cars: EXPRESS, back: false, speed: 19, halt: 45, gap: 16, start: 0 }, { cars: GOODS, back: true, speed: 13, halt: 0, gap: 25, start: 90, through: true }, { cars: RAJ, back: false, speed: 24, halt: 40, gap: 30, start: 210 }, { cars: LOCAL, back: true, speed: 15, halt: 50, gap: 12, start: 60 }, { cars: LOCAL, back: true, speed: 12, halt: 40, gap: 14, start: 150 }];
  lines.forEach((line, i) => { const t = table[i]; if (!t) return; const at = calls(line); runs.push({ id: i, cars: t.cars, calls: at, service: { line, back: t.back, stops: t.through ? [] : at.map(c => c.s), speed: t.speed, halt: t.halt, gap: t.gap, lengths: t.cars.map(lengthOf), start: t.start } }); });
  p = { runs, lines }; plans.set(geo, p); return p;
}

/** Brings the next train to a level crossing: its gates start to close after about `soon` seconds. Only the railway's clock moves on. */
export function callTrain(p: P2, soon: number) {
  const geo = getGeo(); if (!geo) return; let wait = Infinity; for (const { service } of railPlan(geo).runs) { const at = nearestOn(service.line, p[0], p[1]); if (at.d > 16) continue; for (let t = 0; t < 1200; t++) if (approaching(service, at.s, railClock.s + t)) { wait = Math.min(wait, t); break; } } if (wait < Infinity && wait > soon) railClock.s += wait - soon;
}

function Train({ run }: { run: Run }) {
  useEffect(() => () => { delete trains[run.id]; if (ride.train === run.id) ride.on = false; }, [run]);
  const cars = useRef<(THREE.Mesh | null)[]>([]), blocks = useRef<(RapierRigidBody | null)[]>([]), horn = useRef(0), hit = useRef(0), now = useRef<{ x: number; z: number; yaw: number }[]>([]), v = useRef(0);
  useBeforePhysicsStep(world => {
    const q = trainAt(run.service, railClock.s), list = (now.current = q ? consist(run.service, q.s) : []); v.current = q?.v ?? 0; const t = (trains[run.id] ??= { kinds: run.cars, at: [], v: 0, to: [] }); t.at = list; t.v = v.current; if (q) { const L = run.service.line.length, next = run.calls.map(c => ({ c, d: (run.service.back ? L - c.s : c.s) - q.s })).filter(c => c.d > 30).sort((m, n) => m.d - n.d)[0]?.c; t.to = next ? [next.nameHi, next.name] : ["शहर के बाहर", "out of town"]; }
    // the few vehicles beside the player are solid
    const close = list.map((c, i) => ({ c, i, d: Math.hypot(c.x - playerPos.x, c.z - playerPos.z) })).filter(o => o.d < 45).sort((a, b) => a.d - b.d); blocks.current.forEach((rb, n) => { if (!rb) return; const o = close[n]; rb.collider(0).setEnabled(!!o); if (!o) return; const long = lengthOf(run.cars[o.i]) / 2; rb.setNextKinematicTranslation({ x: o.c.x, y: 2.2, z: o.c.z }); rb.setNextKinematicRotation({ x: 0, y: Math.sin(o.c.yaw / 2), z: 0, w: Math.cos(o.c.yaw / 2) }); (rb.collider(0) as unknown as { setHalfExtents: (e: { x: number; y: number; z: number }) => void }).setHalfExtents({ x: 1.6, y: 2.1, z: long }); });
    if (v.current > 2.5 && !ride.on && close[0] && performance.now() - hit.current > 1500 && playerPos.y < 2.5) { const { c, i } = close[0], dx = playerPos.x - c.x, dz = playerPos.z - c.z, f = dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw), s = Math.abs(dx * Math.cos(c.yaw) - dz * Math.sin(c.yaw)); if (s < 2 && Math.abs(f) < lengthOf(run.cars[i]) / 2 + 0.8) { hit.current = performance.now(); hurtPlayer(80, "crash"); sfx.crash(1); } } void world;
  });
  useFrame(() => { const list = now.current; let near = Infinity; cars.current.forEach((m, i) => { if (!m) return; const p = list[i]; m.visible = !!p; if (!p) return; const d = Math.hypot(p.x - playerPos.x, p.z - playerPos.z); near = Math.min(near, d); m.visible = d < 620; m.castShadow = d < 160; m.position.set(p.x, 0.19, p.z); m.rotation.y = p.yaw; }); if (near < 190 && v.current > 6 && performance.now() - horn.current > 21000) { horn.current = performance.now(); sfx.trainHorn(); } });
  return <>{run.cars.map((k, i) => <mesh key={i} ref={m => { cars.current[i] = m; }} geometry={trainModel(k)} material={trainMaterial()} castShadow receiveShadow visible={false} />)}{[0, 1, 2].map(i => <RigidBody key={"b" + i} ref={b => { blocks.current[i] = b; }} type="kinematicPosition" colliders={false} position={[0, -30 - i * 9, 0]}><CuboidCollider args={[1.6, 2.1, 11]} /></RigidBody>)}</>;
}

/** Rakes waiting in the yard beside the station, on tracks nothing else uses. */
function Standing({ geo, lines }: { geo: GeoData; lines: Line[] }) {
  const home = geo.stations.find(s => s.name === "Kanpur Central")?.p, [near, setNear] = useState(false); useFrame(() => { const n = !!home && Math.hypot(playerPos.x - home[0], playerPos.z - home[1]) < 900; if (n !== near) setNear(n); });
  const sets = useMemo(() => {
    if (!home) return []; const used = new Set(lines.flatMap(l => l.ids)), taken: Line[] = [...lines], out: { kind: Kind; at: { x: number; z: number; yaw: number }[] }[] = [];
    for (const [n, w] of geo.rails.filter(r => !used.has(r.id)).map(r => lineOf(r.pts as P2[], [r.id])).filter(l => l.length > 260 && nearestOn(l, home[0], home[1]).d < 95).sort((a, b) => b.length - a.length).entries()) { if (out.length >= 3) break; const mid = along(w, w.length / 2); if (taken.some(l => { for (let s = 20; s < w.length; s += 40) { const p = along(w, s), d = nearestOn(l, p.x, p.z).d; if (d < 3.6) return true; } return false; }) || insideBuilding(mid.x, mid.z)) continue; taken.push(w); const kind: Kind = n % 2 ? "wagon" : out.length ? "ac" : "sleeper", len = lengthOf(kind), count = Math.min(kind === "wagon" ? 18 : 11, Math.floor((w.length - 60) / len)); out.push({ kind, at: consist({ line: w, back: false, stops: [], speed: 1, halt: 0, gap: 0, lengths: Array.from({ length: count }, () => len), start: 0 }, w.length / 2) }); } return out;
  }, [geo, lines, home]);
  if (!near) return null; return <>{sets.map((s, i) => <group key={i}><instancedMesh args={[trainModel(s.kind), trainMaterial(), s.at.length]} castShadow receiveShadow ref={m => { if (!m) return; const o = new THREE.Object3D(); s.at.forEach((p, j) => { o.position.set(p.x, 0.19, p.z); o.rotation.y = p.yaw; o.updateMatrix(); m.setMatrixAt(j, o.matrix); }); m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); }} />{s.at.map((p, j) => <RigidBody key={j} type="fixed" colliders={false} position={[p.x, 2.2, p.z]} rotation={[0, p.yaw, 0]}><CuboidCollider args={[1.55, 2, lengthOf(s.kind) / 2 - 0.4]} /></RigidBody>)}</group>)}</>;
}

let mast: THREE.BufferGeometry | null = null;
/** A lattice mast with its cantilever: stands at x = 0 with the track centre 3 m along +x. */
function mastModel() { if (mast) return mast; const k = new Mesher(); k.paint(0x8f959a, 0.5, 0.7); for (const x of [-0.16, 0.16]) for (const z of [-0.11, 0.11]) k.box(x, 3.9, z, 0.05, 7.8, 0.05); for (let i = 0; i < 15; i++) for (const z of [-0.11, 0.11]) k.at([0, 0.45 + i * 0.5, z], () => k.box(0, 0, 0, 0.42, 0.03, 0.02), [0, 0, i % 2 ? 0.75 : -0.75]); k.paint(0x9a968c, 0.95); k.box(0, 0.15, 0, 0.8, 0.5, 0.8, 0.05); k.paint(0x8f959a, 0.5, 0.7); k.tube([[0.1, 7.1, 0], [3.0, 6.75, 0]], 0.03, 7, false, false); k.tube([[0.1, 5.6, 0], [2.9, 6.72, 0]], 0.03, 7, false, false); k.tube([[2.2, 6.45, 0], [2.4, 5.62, 0], [3.1, 5.6, 0]], 0.018, 6, false, false); k.paint(0x6e2f1c, 0.3); for (const y of [7.1, 5.6]) for (let i = 0; i < 4; i++) k.cyl(0.26 + i * 0.07, y - (y > 6 ? 0.02 : -0.06), 0, i % 2 ? 0.05 : 0.08, 0.06, 10, i % 2 ? 0.05 : 0.08, "x"); return (mast = k.geometry()); }
let mastLevels: THREE.BufferGeometry[] | null = null; const mastGrades = () => (mastLevels ??= levelsOf(mastModel()));
const SPAN = 48;
/** Masts and wires within sight, along the two through lines. */
function Wires({ lines }: { lines: Line[] }) {
  const [at, setAt] = useState<P2>([playerPos.x, playerPos.z]); useFrame(() => { if (Math.hypot(playerPos.x - at[0], playerPos.z - at[1]) > 120) setAt([playerPos.x, playerPos.z]); });
  const far = useGraphics().near < 0.5 ? 300 : 480, shadow = useGraphics().shadows !== "off", { spots, wire } = useMemo(() => {
    const spots: Spot[] = [], k = new Mesher(); k.paint(0x54483c, 0.5, 0.7); const strand = (a: [number, number, number], b: [number, number, number], sag: number) => { const d = Math.hypot(b[0] - a[0], b[2] - a[2]), yaw = Math.atan2(b[0] - a[0], b[2] - a[2]); let py = a[1]; for (let i = 1; i <= 6; i++) { const u = i / 6, y = a[1] + (b[1] - a[1]) * u - 4 * sag * u * (1 - u), m = (u - 1 / 12), len = d / 6; k.at([a[0] + (b[0] - a[0]) * m, (py + y) / 2, a[2] + (b[2] - a[2]) * m], () => k.box(0, 0, 0, 0.022, 0.022, len), [-Math.atan2(y - py, len), yaw, 0]); py = y; } };
    lines.forEach((l, n) => { let last: { x: number; z: number } | null = null; const c = nearestOn(l, at[0], at[1]); if (c.d > far + 40) return; for (let s = Math.max(20, Math.floor((c.s - far) / SPAN) * SPAN); s < Math.min(l.length - 20, c.s + far); s += SPAN) { const p = along(l, s), side = n % 2 ? -1 : 1, x = p.x - p.tz * 3 * side, z = p.z + p.tx * 3 * side, clear = !insideBuilding(x, z, 0.5) && !roadsNear(x, z, 14).some(r => { const dx = r.b[0] - r.a[0], dz = r.b[1] - r.a[1], t = Math.max(0, Math.min(1, ((x - r.a[0]) * dx + (z - r.a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - r.a[0] - dx * t, z - r.a[1] - dz * t) < r.w / 2 + 0.6; }); if (clear) spots.push({ x, z, yaw: Math.atan2(-(p.z - z), p.x - x) }); if (last) { strand([last.x, 6.75, last.z], [p.x, 6.75, p.z], 0.75); strand([last.x, 5.6, last.z], [p.x, 5.6, p.z], 0.02); } last = p; } });
    return { spots, wire: k.pos.length ? k.geometry() : null };
  }, [lines, at, far]);
  useEffect(() => () => { wire?.dispose(); }, [wire]);
  return <>{spots.length > 0 && <Many name="rail:mast" levels={mastGrades()} spots={spots} shadow={shadow} />}{wire && <mesh name="rail:wire" geometry={wire} material={modelMaterial()} />}</>;
}
export function OsmTrain({ geo }: { geo: GeoData }) { const plan = useMemo(() => railPlan(geo), [geo]); useFrame((_, dt) => { if (!useStore.getState().paused) railClock.s += Math.min(dt, 0.1); }, -150); return <>{plan.runs.map((r, i) => <Train key={i} run={r} />)}<Standing geo={geo} lines={plan.lines} /><Wires lines={plan.lines} /></>; }

let box: THREE.BufferGeometry | null = null; const arms = new Map<number, THREE.BufferGeometry>();
/** Gate post with its motor, lamps, bell and warning board. The road runs along z; the boom swings over +x. */
function gatePost() { if (box) return box; const k = new Mesher(); k.paint(0x9a968c, 0.95); k.box(0, 0.12, 0, 0.9, 0.24, 0.9, 0.04); k.paint(0xe9e4d4, 0.6); k.box(0, 0.7, 0, 0.42, 1.0, 0.5, 0.05); for (let i = 0; i < 7; i++) { k.paint(i % 2 ? 0x15161a : 0xe9e4d4, 0.6); k.cyl(0, 1.2 + i * 0.3, -0.05, 0.05, 0.3, 12); } k.paint(0x15161a, 0.6); k.box(0, 2.75, 0, 0.9, 0.36, 0.14, 0.03); k.paint(0x7b7e80, 0.4, 0.7); k.dome(0, 3.32, -0.05, 0.13, 0.11, 14); k.at([0, 2.2, 0.06], () => { k.paint(0xc8201a, 0.5); k.slab([[-0.42, -0.3], [0.42, -0.3], [0, 0.42]], 0.02); k.paint(0xf1efe6, 0.5); k.slab([[-0.3, -0.23], [0.3, -0.23], [0, 0.29]], 0.024); k.paint(0x15161a, 0.5); k.box(0, -0.08, 0.028, 0.26, 0.05, 0.01); k.box(0, 0.02, 0.028, 0.05, 0.2, 0.01); }); return (box = k.geometry()); }
/** Red and white boom with a hanging skirt and a counterweight. */
function boom(len: number) { const q = Math.round(len * 2) / 2; let g = arms.get(q); if (g) return g; const k = new Mesher(), n = Math.ceil(q / 0.6); for (let i = 0; i < n; i++) { k.paint(i % 2 ? 0xc8201a : 0xf1efe6, 0.5); k.box((i + 0.5) * (q / n), 0, 0, q / n, 0.11 - (i / n) * 0.04, 0.07); } k.paint(0x9a9da0, 0.5, 0.6); for (let i = 2; i < n; i++) k.box(i * (q / n), -0.33, 0, 0.012, 0.6, 0.012); k.box(q / 2 + 0.4, -0.6, 0, q - 1.4, 0.014, 0.014); k.paint(0x3a3d42, 0.7, 0.5); k.box(-0.5, 0, 0, 0.6, 0.34, 0.24, 0.04); k.box(-0.15, 0, 0, 0.5, 0.1, 0.08); g = k.geometry(); arms.set(q, g); return g; }
const lamp = { geo: new THREE.CircleGeometry(0.085, 16), on: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.16, 0.12), toneMapped: false }), off: new THREE.MeshStandardMaterial({ color: 0x3a0806, roughness: 0.3 }) };

export function Crossing({ p, yaw, w, geo }: { p: [number, number]; yaw: number; w: number; geo: GeoData }) {
  const runs = useMemo(() => railPlan(geo).runs.map(r => ({ service: r.service, at: nearestOn(r.service.line, p[0], p[1]) })).filter(r => r.at.d < 16), [geo, p]), key = p.join(), boomsRef = useRef<(THREE.Mesh | null)[]>([]), lamps = useRef<(THREE.Mesh | null)[]>([]), lift = useRef(1), bell = useRef(0), [shut, setShut] = useState(false);
  useEffect(() => { const g = { x: p[0], z: p[1], yaw, w, closed: false }; crossingGates.set(key, g); return () => { crossingGates.delete(key); }; }, [key, p, yaw, w]);
  useFrame(({ clock }, dt) => {
    const closed = runs.some(r => approaching(r.service, r.at.s, railClock.s)), g = crossingGates.get(key); if (g) g.closed = closed; const d = Math.hypot(playerPos.x - p[0], playerPos.z - p[1]); if (d > 260) return; if (closed !== shut) setShut(closed);
    lift.current += Math.max(-dt * 0.34, Math.min(dt * 0.34, (closed ? 0 : 1) - lift.current)); const e = lift.current, up = e * e * (3 - 2 * e) * 1.42; boomsRef.current.forEach(b => { if (b) b.rotation.z = up; }); const flash = Math.floor(clock.elapsedTime * 2.4) % 2; lamps.current.forEach((m, i) => { if (m) m.material = closed && i % 2 === flash ? lamp.on : lamp.off; });
    if (closed && d < 60 && clock.elapsedTime - bell.current > 1) { bell.current = clock.elapsedTime; sfx.crossingBell(); }
  });
  const reach = w / 2 + 0.9;
  return <group position={[p[0], 0, p[1]]} rotation={[0, yaw, 0]}>{([1, -1] as const).map((s, n) => <group key={s} position={[s * reach, 0, -s * 6]} rotation={[0, s > 0 ? Math.PI : 0, 0]}><mesh geometry={gatePost()} material={modelMaterial()} castShadow receiveShadow /><mesh ref={b => { boomsRef.current[n] = b; }} geometry={boom(reach * 1.02)} material={modelMaterial()} position={[0.05, 1.05, -0.32]} castShadow />{[-1, 1].flatMap((f, j) => [-0.27, 0.27].map((x, i) => <mesh key={f + ":" + x} ref={m => { lamps.current[n * 4 + j * 2 + i] = m; }} geometry={lamp.geo} material={lamp.off} position={[x, 2.75, f * 0.085]} rotation={[0, f < 0 ? Math.PI : 0, 0]} />))}<CuboidColliderFixed /></group>)}{shut && <RigidBody type="fixed" colliders={false}>{[-1, 1].map(s => <CuboidCollider key={s} args={[w / 2 + 0.8, 0.8, 0.12]} position={[0, 0.8, s * 6]} />)}</RigidBody>}</group>;
}
function CuboidColliderFixed() { return <RigidBody type="fixed" colliders={false}><CuboidCollider args={[0.3, 1.2, 0.3]} position={[0, 1.2, 0]} /></RigidBody>; }

/** Level crossings where a street really meets a running line, turned to face that street. Footways over sidings get no gates. */
export function Crossings({ geo }: { geo: GeoData }) {
  const list = useMemo(() => {
    const { lines } = railPlan(geo), out: { p: [number, number]; yaw: number; w: number }[] = [];
    for (const c of geo.crossings) { if (c.kind !== "level_crossing" || out.some(o => Math.hypot(o.p[0] - c.p[0], o.p[1] - c.p[1]) < 22) || !lines.some(l => nearestOn(l, c.p[0], c.p[1]).d < 16)) continue; let best: { d: number; yaw: number; w: number } | null = null; for (const r of geo.roads) { if (r.bridge || r.cls === "service" || r.w < 3.4) continue; for (let i = 0; i + 1 < r.pts.length; i++) { const a = r.pts[i], b = r.pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((c.p[0] - a[0]) * dx + (c.p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(c.p[0] - a[0] - dx * t, c.p[1] - a[1] - dz * t); if (d < 9 && (!best || d < best.d)) best = { d, yaw: Math.atan2(dx, dz), w: r.w }; } } if (best) out.push({ p: c.p, yaw: best.yaw, w: best.w }); } return out;
  }, [geo]);
  return <>{list.map((c, i) => <Crossing key={i} p={c.p} yaw={c.yaw} w={c.w} geo={geo} />)}</>;
}
