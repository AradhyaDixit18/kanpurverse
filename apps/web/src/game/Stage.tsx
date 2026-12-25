"use client";
/**
 * Plays out what a mission asks for at each checkpoint (packages/shared/src/steps.ts): a key held over a glass of chai, posters torn off
 * poles, a word with somebody, a photograph, a train let by, a passenger picked up. Chases and watchmen are in StageChase.tsx, the fair
 * and the cricket in StageFair.tsx. Each part puts what it needs into `stage` and calls `done` when the task is finished.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { stepOf, vehicleSeats, VEHICLE_SPECS, type Act, type Step } from "@kanpurverse/shared";
import { useStore, tl } from "../state/store";
import { net } from "../net/client";
import { sfx } from "../audio/sfx";
import { crossingGates, npcPositions, playerPos, playerYaw, vehicleRuntime, vehicleTelemetry } from "./refs";
import { insideBuilding, roadsNear } from "./roads";
import { clearOfParkedVehicles, distToRoad, streetPoles } from "./propPlacement";
import { waterAt } from "./waterMap";
import { WATER_Y } from "./water";
import { callTrain } from "./RailwayOsm";
import { puff } from "./Dust";
import { clearStage, stage } from "./stage";
import { gapTo, halted, lookOf, nameOf, Person, Thing, useHeight, type P2 } from "./stageKit";
import { Boundary } from "./Boundary";
import { Runaway, Runner, Sneak, Remains } from "./StageChase";
import { Balloons, Cricket, Fairground } from "./StageFair";
import { riverFlag } from "./goods";
import { modelMaterial } from "./mesher";
import { boatModel } from "./Boats";

export type Doing<K extends Act["do"]> = { act: Extract<Step, { do: K }>; at: P2; r: number; done: () => void; id: string };

export function Stage() {
  const mission = useStore(s => s.mission), def = mission?.def, index = mission?.index ?? 0, key = def ? `${def.id}:${index}:${mission!.status}` : "";
  const done = useCallback(() => { if (def) net.finish(def.id, index); }, [def, index]); useLayoutEffect(() => { clearStage(); return clearStage; }, [key]); // before the new part's own effects
  const step = def ? stepOf(def, index) : null, at = def?.checkpoints[index], p = step && at && def ? { at, r: def.radius, done, id: `${def.id}:${index}` } : null;
  return <><Boundary name="fair"><Fairground /></Boundary><Remains /><PassengerGuard />{step && p && <Boundary key={key} name="stage">{pick(step, p)}</Boundary>}</>;
}
function pick(a: Step, p: { at: P2; r: number; done: () => void; id: string }) {
  switch (a.do) {
    case "hold": return <Hold act={a} {...p} />; case "gather": return <Gather act={a} {...p} />; case "talk": return <Talk act={a} {...p} />; case "snap": return <Snap act={a} {...p} />; case "train": return <TrainBy act={a} {...p} />; case "boat": return <ByBoat act={a} {...p} />;
    case "pickup": return <PickUp act={a} {...p} />; case "dropoff": return <DropOff act={a} {...p} />; case "runner": return <Runner act={a} {...p} />; case "runaway": return <Runaway act={a} {...p} />; case "sneak": return <Sneak act={a} {...p} />; case "balloons": return <Balloons act={a} {...p} />; case "cricket": return <Cricket act={a} {...p} />; default: return null;
  }
}

function Hold({ act, at, done }: Doing<"hold">) {
  const [x, z] = act.at ?? at, height = useHeight(), [y, setY] = useState<number | null>(null), [gone, setGone] = useState(false);
  useEffect(() => { stage.offer = { key: `hold:${x},${z}`, label: act.verb, x, z, r: act.goods === "press" || act.goods === "crate" || act.goods === "console" ? 2.8 : act.goods ? 2.3 : 3.4, secs: act.secs ?? 1.2, pose: act.pose ?? "take", done: () => { setGone(true); done(); } }; stage.mark = { x, y: act.goods ? 1.7 : 1.3, z }; return () => { stage.offer = null; }; }, [act, x, z, done]);
  useFrame(() => { if (y === null && gapTo(x, z) < 40) setY(height(x, z)); if (act.pose === "drink" && !gone && stage.held > 0.12) setGone(true); else if (act.pose === "drink" && gone && stage.held === 0 && stage.offer) setGone(false); });
  return act.goods && y !== null && !(gone && act.goods !== "press" && act.goods !== "console" && act.goods !== "crate") ? <Thing goods={act.goods} p={[x, y, z]} yaw={act.yaw ?? 0} /> : null;
}

/** Open ground near a point: not in a house, on a carriageway, under a parked car or in the water. */
function openSpots([cx, cz]: P2, n: number, within: number, apart: number): P2[] {
  const out: P2[] = []; for (const keep of [0.8, -1.2]) for (let i = 2; i < 260 && out.length < n; i++) { const a = i * 2.39996 + cx * 0.7, r = Math.sqrt(i / 260) * within + 1.5, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; if (insideBuilding(x, z, 0.9) || waterAt(x, z) || !clearOfParkedVehicles(x, z, 0.4) || roadsNear(x, z, 30).some(q => distToRoad(x, z, q) < q.w / 2 + keep) || out.some(o => Math.hypot(o[0] - x, o[1] - z) < apart)) continue; out.push([x, z]); } return out;
}
interface Lying { x: number; y: number; z: number; yaw: number }
function Gather({ act, at, done }: Doing<"gather">) {
  const height = useHeight(), [spots, setSpots] = useState<Lying[] | null>(null), [taken, setTaken] = useState<boolean[]>([]), wait = useRef(0), all = useRef(false);
  useFrame(({ clock }) => {
    if (halted()) return; const t = clock.elapsedTime;
    if (!spots) {
      if (t < wait.current || gapTo(at[0], at[1]) > act.within + 45) return; wait.current = t + 0.6; let list: Lying[] = [];
      if (act.on === "poles") { const near = streetPoles.list.map(p => ({ p, d: Math.hypot(p.p[0] - at[0], p.p[1] - at[1]) })).filter(o => o.d < act.within).sort((a, b) => a.d - b.d); for (const { p } of near) { if (list.length >= act.n) break; if (list.some(q => Math.hypot(q.x - p.p[0], q.z - p.p[1]) < 9)) continue; list.push({ x: p.p[0], y: 1.5, z: p.p[1], yaw: p.rot + (list.length % 2 ? Math.PI / 2 : -Math.PI / 2) }); } if (list.length < 2 && t < 40) return; }
      if (list.length < 2 && act.n > 1) list = []; if (!list.length) list = openSpots(at, act.n, act.within, Math.min(5, act.within / 3)).map(([x, z], i) => ({ x, y: act.goods === "poster" ? 1.2 : height(x, z), z, yaw: i * 1.7 })); if (!list.length) return; setSpots(list); setTaken(list.map(() => false)); return;
    }
    const left = spots.map((s, i) => ({ s, i, d: gapTo(s.x, s.z) })).filter(o => !taken[o.i]).sort((a, b) => a.d - b.d), n = left[0]; stage.tally = { n: spots.length - left.length, of: spots.length }; if (!n) { if (!all.current) { all.current = true; stage.offer = null; done(); } return; }
    stage.mark = { x: n.s.x, y: n.s.y + 0.9, z: n.s.z }; const key = `gather:${n.i}`; if (stage.offer?.key !== key) { stage.held = 0; stage.offer = { key, label: act.verb, x: n.s.x, z: n.s.z, r: 1.9, secs: act.secs ?? 0.6, pose: "take", done: () => { stage.offer = null; if (act.goods === "poster") { sfx.tear(); for (let i = 0; i < 5; i++) puff(n.s.x + (Math.random() - 0.5) * 0.5, n.s.y, n.s.z + (Math.random() - 0.5) * 0.5, 0.5); } else sfx.pick(); setTaken(l => l.map((v, i) => v || i === n.i)); } }; }
  });
  return <>{spots?.map((s, i) => !taken[i] && <Thing key={i} goods={act.goods} p={[s.x, s.y, s.z]} yaw={s.yaw} scale={act.goods === "diya" ? 1.5 : 1} />)}</>;
}

function Talk({ act, done }: Doing<"talk">) {
  const name = useMemo(() => nameOf(act.who), [act.who]);
  useFrame(() => { const p = act.stand ? { x: act.stand[0], z: act.stand[1] } : npcPositions.get(act.who); if (!p) return; stage.mark = { x: p.x, y: 2.5, z: p.z }; if (stage.offer) { stage.offer.x = p.x; stage.offer.z = p.z; } else stage.offer = { key: "talk:" + act.who, label: [`${name.hi} से बात करो`, `Talk to ${name.en}`], x: p.x, z: p.z, r: 2.8, secs: 0, done }; });
  return act.stand ? <Person who={act.who} p={act.stand} /> : null;
}

const _v = new THREE.Vector3();
function Snap({ act, at, r, done }: Doing<"snap">) {
  const height = useHeight(), { camera } = useThree(), [y, setY] = useState<number | null>(null), said = useRef(0), [x, ty, z] = act.target;
  useEffect(() => { stage.finder = { target: act.target, what: act.what, far: act.far ?? 45, on: false, ok: false, shoot: false, done }; stage.offer = { key: "snap", label: ["कैमरा उठाओ", "Raise the camera"], x: at[0], z: at[1], r: Math.max(8, r), secs: 0, done: () => { if (stage.finder) stage.finder.on = true; } }; stage.mark = { x, y: ty + 1.4, z }; return () => { stage.finder = null; stage.offer = null; }; }, [act, at, r, done, x, ty, z]);
  useFrame(({ clock }) => {
    if (y === null && gapTo(x, z) < 45) setY(height(x, z)); const f = stage.finder; if (!f) return; if (f.on && gapTo(at[0], at[1]) > Math.max(8, r) * 1.6) f.on = false; if (!f.on) return;
    _v.set(x, ty, z); const d = _v.distanceTo(camera.position); _v.project(camera); f.ok = _v.z < 1 && Math.abs(_v.x) < 0.34 && Math.abs(_v.y) < 0.42 && d < f.far; if (!f.shoot) return; f.shoot = false; sfx.camera(); window.dispatchEvent(new CustomEvent("kv:photo", { detail: { ok: f.ok } }));
    if (f.ok) { f.on = false; done(); } else if (clock.elapsedTime - said.current > 2) { said.current = clock.elapsedTime; useStore.getState().toast(d >= f.far ? tl("थोड़ा पास आओ।", "Come a little closer.") : tl(f.what[0], f.what[1])); }
  });
  return act.goods && y !== null ? <Thing goods={act.goods} p={[x, y, z]} yaw={Math.atan2(at[0] - x, at[1] - z)} shine={false} /> : null;
}

function TrainBy({ at, done }: Doing<"train">) {
  const run = useRef({ called: false, shut: false, since: 0, warned: false, over: false, side: 0 });
  useFrame((_, dt) => {
    const q = run.current; if (halted() || q.over) return; let gate: { x: number; z: number; yaw: number; w: number; closed: boolean } | null = null, gd = 60; for (const g of crossingGates.values()) { const d = Math.hypot(g.x - at[0], g.z - at[1]); if (d < gd) { gd = d; gate = g; } } if (!gate) return; const d = gapTo(gate.x, gate.z), sx = Math.sin(gate.yaw), sz = Math.cos(gate.yaw);
    // wait in the left lane, a car's length short of the barrier, on whichever side she comes from
    if (d > 11 || !q.side) q.side = (playerPos.x - gate.x) * sx + (playerPos.z - gate.z) * sz < 0 ? -1 : 1; stage.mark = { x: gate.x + q.side * (sx * 11 - sz * gate.w * 0.22), z: gate.z + q.side * (sz * 11 + sx * gate.w * 0.22) };
    if (!q.called) { if (d < 85) { q.called = true; callTrain([gate.x, gate.z], 9); } return; } if (gate.closed) { q.shut = true; q.since += dt; stage.board = { line: ["फाटक बंद है, रुको", "The gate is shut, wait"], sub: ["ट्रेन आ रही है", "A train is coming"] }; if (d < 4.5 && !q.warned) { q.warned = true; const s = useStore.getState(); s.toast(tl("फाटक मत फाँदो! नागरिक स्कोर −5", "Never jump the gate! Civic score −5"), "error"); if (s.profile) s.set({ profile: { ...s.profile, civic: Math.max(0, (s.profile.civic ?? 100) - 5) } }); } }
    else { stage.board = null; if (q.shut && d < 75) { q.over = true; done(); } else if (!q.shut && (q.since += dt) > 25) { q.since = 0; q.called = false; } }
  });
  return null;
}

/** The nearest boat nobody is in, for whoever is still ashore. */
function nearestBoat(x: number, z: number) { let best: { x: number; z: number } | null = null, bd = Infinity; for (const v of Object.values(useStore.getState().vehicles)) { if (VEHICLE_SPECS[v.kind].cls !== "boat") continue; const d = Math.hypot(v.p[0] - x, v.p[2] - z); if (d < bd) { bd = d; best = { x: v.p[0], z: v.p[2] }; } } return best; }
function ByBoat({ act, at, r, done }: Doing<"boat">) {
  const over = useRef(false), bob = useRef<THREE.Group>(null), afloat = act.who ? 9 : r;
  useFrame(({ clock }) => {
    if (bob.current) { bob.current.position.y = WATER_Y + Math.sin(clock.elapsedTime * 1.2) * 0.04; bob.current.rotation.z = Math.sin(clock.elapsedTime * 0.9) * 0.04; } if (halted() || over.current) return; stage.offRoad = true; const s = useStore.getState(), v = s.inVehicle ? s.vehicles[s.inVehicle] : null, boat = v && VEHICLE_SPECS[v.kind].cls === "boat";
    if (!boat) { const b = nearestBoat(at[0], at[1]); stage.mark = b ? { ...b, y: 2 } : null; stage.board = { line: ["पहले नाव लो", "Take a boat first"] }; return; } stage.board = null; stage.mark = { x: at[0], y: act.who ? 2.2 : 4.6, z: at[1] }; if (gapTo(at[0], at[1]) < afloat) { over.current = true; if (!act.who) sfx.pick(); done(); }
  });
  return <group ref={bob} position={[at[0], WATER_Y, at[1]]}>{act.who ? <><mesh geometry={boatModel("rowboat", 0x2f8a57)} material={modelMaterial(true)} castShadow receiveShadow /><group position={[0, 0.12, -0.4]}><Person who={act.who} p={[0, 0]} watch={false} anim="wave" /></group></> : <mesh geometry={riverFlag()} material={modelMaterial(true)} castShadow />}</group>;
}

/** A passenger at the kerb: stop close by in something with a free seat. */
function PickUp({ act, at, done }: Doing<"pickup">) {
  const over = useRef(false), spot = useMemo<P2>(() => openSpots(at, 1, 9, 1)[0] ?? at, [at]);
  useFrame(() => { if (halted() || over.current) return; const s = useStore.getState(), v = s.inVehicle ? s.vehicles[s.inVehicle] : null, room = v ? vehicleSeats(v.kind).rest.length > 0 && VEHICLE_SPECS[v.kind].cls !== "boat" : false, d = gapTo(spot[0], spot[1]); stage.mark = { x: spot[0], y: 2.4, z: spot[1] }; stage.board = d > 26 ? null : !v ? { line: ["सवारी के लिए गाड़ी चाहिए", "You need a vehicle for the passenger"] } : !room ? { line: ["इसमें पीछे सीट नहीं है", "There is no seat for a passenger here"], warn: true } : { line: ["पास आकर गाड़ी रोको", "Pull up close and stop"] };
    if (v && room && d < 7.5 && Math.abs(vehicleTelemetry.speed) < 0.7) { over.current = true; stage.board = null; sfx.doorOpen(); seat(act.who, v.id); done(); } });
  return <Person who={act.who} p={spot} anim="wave" yaw={Math.atan2(at[0] - spot[0], at[1] - spot[1])} />;
}
const RIDING = "fare";
/** Sit somebody beside her, or let them out again. */
function seat(who: string, vehicle: string) { const s = useStore.getState(), look = lookOf(who), v = s.vehicles[vehicle]; if (!v) return; s.set({ players: { ...s.players, [RIDING]: { id: RIDING, name: nameOf(who).en, p: v.p, ry: 0, anim: "sit", appearance: look.app, level: 1 } }, vehicles: { ...s.vehicles, [vehicle]: { ...v, passenger: RIDING } } }); }
function unseat() { const s = useStore.getState(), players = { ...s.players }, vehicles = { ...s.vehicles }; if (!players[RIDING]) return null; delete players[RIDING]; let from: string | null = null; for (const [k, v] of Object.entries(vehicles)) if (v.passenger === RIDING) { from = k; vehicles[k] = { ...v, passenger: undefined }; } s.set({ players, vehicles }); return from; }
/** Nobody stays in the car once the job is over or given up. */
function PassengerGuard() { const riding = useStore(s => !!s.players[RIDING]), step = useStore(s => (s.mission ? stepOf(s.mission.def, s.mission.index).do : "")), id = useStore(s => s.mission?.def.id ?? ""); useEffect(() => { if (riding && step !== "dropoff" && step !== "pickup" && !(id === "story_08_finale" && step === "fight")) unseat(); }, [riding, step, id]); return null; }
function DropOff({ act, at, r, done }: Doing<"dropoff">) {
  const over = useRef(false), [out, setOut] = useState<P2 | null>(null), sour = useRef(0);
  useEffect(() => { const bump = () => { sour.current++; if (sour.current % 2 === 1) useStore.getState().toast(tl("सवारी: अरे आराम से चलाओ!", "Passenger: Easy, easy!"), "error"); }; window.addEventListener("kv:hurt", bump); return () => window.removeEventListener("kv:hurt", bump); }, []);
  useFrame(() => { if (halted() || over.current) return; const s = useStore.getState(), v = s.inVehicle ? s.vehicles[s.inVehicle] : null, d = gapTo(at[0], at[1]); if (!s.players[RIDING]) { const own = v ?? s.vehicles[s.lastVehicle ?? ""]; if (own && vehicleSeats(own.kind).rest.length) seat(act.who, own.id); return; } stage.board = !v ? { line: ["सवारी गाड़ी में इंतज़ार कर रही है", "Your passenger is waiting in the car"], warn: true } : d < r * 2 ? { line: ["यहीं रोक दो", "Stop here"] } : null;
    if (v && v.passenger === RIDING && d < r && Math.abs(vehicleTelemetry.speed) < 0.7) { over.current = true; stage.board = null; const live = vehicleRuntime.get(v.id), wide = VEHICLE_SPECS[v.kind].size[0] / 2 + 0.9, x = (live?.x ?? v.p[0]) + Math.cos(playerYaw.v) * wide, z = (live?.z ?? v.p[2]) - Math.sin(playerYaw.v) * wide; unseat(); sfx.doorOpen(); setOut([x, z]); setTimeout(done, 350); } });
  return out ? <Person who={act.who} p={out} anim="wave" /> : null;
}
