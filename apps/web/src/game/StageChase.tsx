"use client";
/**
 * Missions that are about somebody else moving: a lad who runs for it, a van or a launch that has to be run down, watchmen to slip past
 * or take from behind. The rules are in chase.ts; here they get bodies, routes and something to say.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, RigidBody, useBeforePhysicsStep, useRapier, type RapierRigidBody } from "@react-three/rapier";
import * as THREE from "three";
import { vehicleSeats, VEHICLE_SPECS, type AnimState, type VehicleKind } from "@kanpurverse/shared";
import { useStore, tl } from "../state/store";
import { sfx } from "../audio/sfx";
import { chatter } from "../audio/chatter";
import { behind, newQuarry, newWatch, notice, onTrail, SIGHT, stepRunaway, stepRunner, stepWatch, trail, type Watch } from "./chase";
import { route } from "./gps";
import { roadGraph } from "./GpsRuntime";
import { playerMotion, playerPos, vehicleTelemetry } from "./refs";
import { VehicleModel, type VehicleVisualState } from "./vehicleModels";
import { modelMaterial } from "./mesher";
import { rider } from "./riders";
import { boatModel } from "./Boats";
import { Wake } from "./wake";
import { WATER_Y } from "./water";
import { puff, spray } from "./Dust";
import { stage } from "./stage";
import { gapTo, halted, Person, useHeight, type P2 } from "./stageKit";
import type { BodyCues } from "./bodyCues";
import { Squad } from "./Enemies";
import { mark } from "./combatRuntime";
import { shoulderCamera } from "./playerCamera";
import type { Doing } from "./Stage";
import type { Line as Rail } from "./railTraffic";

/** The way they go: along the streets between the given points. */
function plan(path: P2[], how: "foot" | "wheels" | "water"): Rail { if (how === "water") return trail(path); const all: P2[] = []; for (let i = 0; i + 1 < path.length; i++) { const r = route(roadGraph(), path[i], path[i + 1], how === "wheels"); all.push(...(r.pts.length > 3 ? r.pts.slice(1) : r.pts)); } return trail(all); }

// ---- what is left standing when a chase is over ----
interface Rest { id: number; x: number; y: number; z: number; yaw: number; kind?: VehicleKind; color?: number; who?: string }
const heap: { list: Rest[]; n: number } = { list: [], n: 0 };
const leave = (r: Omit<Rest, "id">) => { heap.list = [...heap.list.slice(-3), { ...r, id: ++heap.n }]; };
/** The van he gave up and the lad catching his breath stay until she has gone. */
export function Remains() {
  const [list, setList] = useState<Rest[]>([]), at = useRef(0);
  useFrame(({ clock }) => { if (clock.elapsedTime < at.current) return; at.current = clock.elapsedTime + 0.25; const keep = heap.list.filter(r => gapTo(r.x, r.z) < 150); if (keep.length !== heap.list.length) heap.list = keep; if (heap.list !== list) setList(heap.list); });
  return <>{list.map(r => r.kind ? <group key={r.id} position={[r.x, r.y, r.z]} rotation={[0, r.yaw, 0]}>{VEHICLE_SPECS[r.kind].cls === "boat" ? <mesh geometry={boatModel(r.kind, r.color ?? 0xffffff)} material={modelMaterial(true)} castShadow receiveShadow /> : <><group position={[0, VEHICLE_SPECS[r.kind].size[1] / 2, 0]}><VehicleModel kind={r.kind} color={r.color ?? 0xffffff} /></group><Block r={r} kind={r.kind} /></>}</group> : <Person key={r.id} who={r.who ?? "boy"} p={[r.x, r.z]} y={r.y} yaw={r.yaw} anim="sit" watch={false} />)}</>;
}
/** Solid once she and her car are clear of it: a block that appeared around her bumper would throw the car. */
function Block({ r, kind }: { r: Rest; kind: VehicleKind }) {
  const [solid, setSolid] = useState(false), [w, , l] = VEHICLE_SPECS[kind].size;
  useFrame(() => { if (solid) return; const s = useStore.getState(), own = s.inVehicle ? VEHICLE_SPECS[s.vehicles[s.inVehicle].kind].size : [0.7, 0, 0.7]; if (gapTo(r.x, r.z) > Math.hypot(w, l) / 2 + Math.hypot(own[0], own[2]) / 2 + 0.2) setSolid(true); });
  return solid ? <RigidBody type="fixed" colliders={false}><CuboidCollider args={[w / 2, 0.8, l / 2]} position={[0, 0.8, 0]} /></RigidBody> : null;
}

export function Runner({ act, at, done }: Doing<"runner">) {
  const line = useMemo(() => plan(act.path, "foot"), [act]), q = useRef(newQuarry()), pose = useRef({ x: 0, z: 0, yaw: 0, y: 0 }), g = useRef<THREE.Group>(null), cues = useMemo<BodyCues>(() => ({ speed: 0 }), []), [anim, setAnim] = useState<AnimState>("idle"), height = useHeight(), over = useRef(0), tease = useRef(6);
  useEffect(() => { stage.offRoad = true; }, []);
  useFrame(({ clock }, raw) => {
    const dt = Math.min(raw, 0.1), k = q.current, o = g.current; if (!o) return; const p = onTrail(line, k.s, 3, 2.2), side = p; pose.current = { ...pose.current, x: side.x, z: side.z, yaw: side.yaw }; const d = gapTo(p.x, p.z); if (d < 60) pose.current.y += (height(p.x, p.z, 3) - pose.current.y) * Math.min(1, dt * 10);
    o.position.set(p.x, pose.current.y, p.z); const face = k.state === "waiting" ? p.yaw + Math.PI * 0.5 : p.yaw; let turn = face - o.rotation.y; while (turn > Math.PI) turn -= 2 * Math.PI; while (turn < -Math.PI) turn += 2 * Math.PI; o.rotation.y += turn * Math.min(1, dt * 9); cues.speed = k.v; cues.turning = 0; stage.mark = { x: p.x, y: 2.3, z: p.z }; if (halted()) return;
    if (over.current) { if (clock.elapsedTime - over.current > 1.1) { over.current = Infinity; leave({ who: act.who, x: p.x, y: pose.current.y, z: p.z, yaw: o.rotation.y }); done(); } return; }
    const was = k.state; stepRunner(k, line, d, dt); if (was === "waiting" && k.state === "away") { sfx.swing(); if (act.who === "thief") chatter([["thief", "पकड़ सको तो पकड़ लो!", "Catch me if you can!"]]); }
    if (k.state === "away") { stage.bar = { label: ["उसकी साँस", "His breath"], v: Math.max(0, 1 - k.t / 34) }; if (k.v > 4 && Math.random() < dt * 5) puff(p.x, pose.current.y, p.z, 0.7); if (k.t > tease.current && d < 20) { tease.current = k.t + 9; if (act.who === "boy") chatter([["boy", "दीदी, पीछा छोड़ दो!", "Didi, stop following me!"]]); } }
    if (k.state === "caught") { over.current = clock.elapsedTime; stage.bar = null; k.v = 0; cues.speed = 0; setAnim("stunned"); sfx.hit(); shoulderCamera.jolt(0.35); mark({ kind: "hit", x: p.x, y: 1.2, z: p.z, dx: Math.sin(p.yaw), dy: 0.2, dz: Math.cos(p.yaw), power: 0.7 }); }
    if (k.state === "lost") { useStore.getState().toast(tl("निकल गया! वहीं से फिर शुरू करो।", "He got away! Try again from where he was."), "error"); q.current = newQuarry(); stage.bar = null; tease.current = 6; }
  });
  void at; return <group ref={g}><Person who={act.who} p={[0, 0]} watch={false} anim={anim} motion={cues} /></group>;
}

const _q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
export function Runaway({ act, done }: Doing<"runaway">) {
  const line = useMemo(() => plan(act.path, act.water ? "water" : "wheels"), [act]), spec = VEHICLE_SPECS[act.kind], H = spec.size[1], q = useRef(newQuarry()), body = useRef<RapierRigidBody>(null), state = useRef<VehicleVisualState>({ speed: 0, steer: 0, brake: false }), height = useHeight(), y = useRef(act.water ? WATER_Y : 0), yaw = useRef(onTrail(line, 0).yaw), over = useRef(0), clock = useRef(0), rammed = useRef(-9), seen = useRef(0);
  const driver = useMemo(() => rider(act.kind, { place: vehicleSeats(act.kind).driver, seed: 2, female: false, role: "pedestrian", helmet: false }), [act.kind]), wake = useMemo(() => (act.water ? new Wake(spec.size[2], spec.size[0]) : null), [act.water, spec]), hull = useRef<THREE.Group>(null); useEffect(() => () => wake?.dispose(), [wake]);
  useEffect(() => { stage.offRoad = true; return () => { stage.rush = null; }; }, []);
  useBeforePhysicsStep(world => {
    const rb = body.current, k = q.current; if (!rb) return; const dt = world.timestep, p = onTrail(line, k.s, act.water ? 14 : 7, act.water ? 0 : 1.5), d = gapTo(p.x, p.z); stage.mark = { x: p.x, y: act.water ? 2.6 : H + 1.2, z: p.z }; const s = useStore.getState(), stop = halted(); if (!stop) clock.current += dt;
    if (!act.water && d < 70) y.current += (height(p.x, p.z, y.current + 3) - y.current) * Math.min(1, dt * 8); let turn = p.yaw - yaw.current; while (turn > Math.PI) turn -= 2 * Math.PI; while (turn < -Math.PI) turn += 2 * Math.PI; const rate = Math.max(-1.6, Math.min(1.6, turn * 5)); if (k.v > 0.3) yaw.current += rate * dt;
    if (!stop && !over.current) {
      const boat = s.inVehicle ? VEHICLE_SPECS[s.vehicles[s.inVehicle].kind].cls === "boat" : false, able = act.water ? boat : !!s.inVehicle && !boat, was = k.state; if (was !== "waiting" || able) stepRunaway(k, line, d, dt, act.water ? 9.6 : 15.5, act.water ? 20 : 16); if (was === "waiting" && k.state === "away") { sfx.skid(0.7); if (!act.water) for (let i = 0; i < 6; i++) puff(p.x - Math.sin(p.yaw) * 2, 0.1, p.z - Math.cos(p.yaw) * 2, 1.6); }
      stage.board = k.state === "waiting" && !able ? { line: act.water ? ["मोटर बोट लो, जल्दी!", "Take the motor boat, quick!"] : ["कोई भी गाड़ी लो, जल्दी!", "Take any vehicle, quick!"], warn: true } : null; if (k.state === "away") { stage.bar = { label: d < (act.water ? 20 : 16) ? ["पीछे लगे रहो", "Stay on him"] : ["पास जाओ", "Get closer"], v: k.hold, warn: d > 60 }; const now = clock.current; if (d < (act.water ? 4.4 : 4.1) && now - rammed.current > 1.4 && vehicleTelemetry.speed > 4) { rammed.current = now; k.hold = Math.min(1, k.hold + 0.16); k.v *= 0.72; sfx.crash(0.6); shoulderCamera.jolt(0.4); } }
      if (k.state === "caught") { over.current = clock.current; stage.bar = null; stage.rush = null; sfx.skid(1); sfx.cheer(0.5); } if (k.state === "lost") { s.toast(tl("निकल गया! वहीं से फिर शुरू करो।", "He got away! Try again from where he started."), "error"); q.current = newQuarry(); yaw.current = onTrail(line, 0).yaw; y.current = act.water ? WATER_Y : 0; stage.bar = null; }
    }
    if (over.current) { k.v = Math.max(0, k.v - (act.water ? 5 : 9) * dt); k.s += k.v * dt; if (clock.current - over.current > 1.8 && over.current !== Infinity) { over.current = Infinity; leave({ kind: act.kind, color: act.color, x: p.x, y: y.current, z: p.z, yaw: yaw.current }); done(); } }
    stage.rush = !act.water && k.state === "away" ? { x: p.x, z: p.z, yaw: yaw.current, v: k.v } : null; const st = state.current; st.speed = k.v; st.steer = Math.max(-1, Math.min(1, -rate / 1.4)); st.brake = !!over.current; st.lat = -rate * k.v; const hour = s.worldTime; st.lights = hour < 0.25 || hour > 0.75;
    rb.setNextKinematicTranslation({ x: p.x, y: y.current + H / 2 + (act.water ? 0 : 0.02), z: p.z }); rb.setNextKinematicRotation(_q.setFromAxisAngle(UP, yaw.current)); if (act.water && k.v > 3 && Math.random() < dt * 24) spray(p.x - Math.sin(yaw.current) * spec.size[2] * 0.4 + (Math.random() - 0.5) * 1.6, WATER_Y + 0.15, p.z - Math.cos(yaw.current) * spec.size[2] * 0.4 + (Math.random() - 0.5) * 1.6, 1);
  });
  useFrame((_, dt) => { const h = hull.current; if (!h) return; const v = q.current.v; h.position.y = -H / 2 + Math.sin(clock.current * 1.7) * 0.03; h.rotation.x += (-Math.min(0.1, v * 0.009) - h.rotation.x) * Math.min(1, dt * 3); seen.current += dt; const b = body.current; if (wake && b) { const t = b.translation(); wake.update(Math.min(dt, 0.1), t.x, t.z, yaw.current, v, 9.6); } });
  const start = onTrail(line, 0, 4, act.water ? 0 : 1.5);
  return <>{wake && <primitive object={wake.mesh} />}<RigidBody ref={body} type="kinematicPosition" colliders={false} position={[start.x, y.current + H / 2, start.z]} rotation={[0, start.yaw, 0]}><CuboidCollider args={[spec.size[0] / 2, H / 2, spec.size[2] / 2]} />
    {act.water ? <group ref={hull} position={[0, -H / 2, 0]}><mesh geometry={boatModel(act.kind, act.color)} material={modelMaterial(true)} castShadow receiveShadow /></group> : <group position={[0, -0.02, 0]}><VehicleModel kind={act.kind} color={act.color} state={state} /></group>}
    <mesh position={driver.p} rotation={[0, driver.turn, 0]} geometry={driver.levels[1]} material={modelMaterial(true)} castShadow />
  </RigidBody></>;
}

// ---- watchmen ----
const fan = { geo: null as THREE.CircleGeometry | null };
const cone = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, uniforms: { uAlarm: { value: 0 }, uReach: { value: 1 } }, vertexShader: "varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: "varying vec2 vP; uniform float uAlarm, uReach; void main() { float d = length(vP), a = abs(atan(vP.x, vP.y)), edge = smoothstep(0.92, 0.8, a), k = (1.0 - smoothstep(0.0, uReach, d)) * edge * 0.42 + smoothstep(0.03, 0.0, abs(d - uReach)) * edge * 0.35; vec3 c = mix(vec3(1.0, 0.93, 0.7), vec3(1.0, 0.16, 0.08), smoothstep(0.15, 0.9, uAlarm)); if (k < 0.01) discard; gl_FragColor = vec4(c, k * (0.45 + uAlarm * 0.4)); }" });
function Guard({ w, armed, cues, alarm }: { w: Watch; armed: boolean; cues: BodyCues; alarm: React.RefObject<number> }) {
  const g = useRef<THREE.Group>(null), light = useMemo(cone, []), [anim, setAnim] = useState<AnimState>("idle"); fan.geo ??= new THREE.CircleGeometry(SIGHT.far, 40, Math.PI / 2 - SIGHT.wide, SIGHT.wide * 2); useEffect(() => () => light.dispose(), [light]);
  useFrame(() => { const o = g.current; if (!o) return; o.position.set(w.x, 0, w.z); o.rotation.y = w.yaw; light.uniforms.uAlarm.value = alarm.current; light.uniforms.uReach.value = SIGHT.far - (SIGHT.far - SIGHT.low) * (playerMotion.low ?? 0); const want: AnimState = w.down ? "knockdown" : "idle"; if (want !== anim) setAnim(want); });
  return <group ref={g}><Person who="guard" p={[0, 0]} watch={false} anim={anim} motion={cues} weapon={armed ? "w_lathi" : undefined} tag={false} />{!w.down && <mesh geometry={fan.geo} material={light} rotation={[-Math.PI / 2, 0, Math.PI]} position={[0, 0.05, 0]} renderOrder={4} />}</group>;
}
export function Sneak({ act, at, done, id }: Doing<"sneak">) {
  const { world, rapier } = useRapier(), men = useMemo(() => act.beats.map(([a, b], i) => ({ w: newWatch(a, b, i * 0.4), cues: { speed: 0 } as BodyCues })), [act]), alarm = useRef(0), [caught, setCaught] = useState(false), beaten = useStore(s => s.cleared.includes(id)), told = useRef(false), [, redraw] = useState(0), last = useRef("");
  useEffect(() => () => { stage.alarm = 0; }, []);
  useFrame((_, raw) => {
    if (halted()) return; const dt = Math.min(raw, 0.1); if (gapTo(at[0], at[1]) > 130) return; const x = playerPos.x, z = playerPos.z, low = (playerMotion.low ?? 0) > 0.5; let gain = 0;
    if (!caught) { if (!told.current && gapTo(at[0], at[1]) < 45) { told.current = true; useStore.getState().toast(tl("X दबाकर झुको। पीछे से चौकीदार को चुपचाप दबोच सकती हो।", "Press X to crouch. From behind you can take a watchman down quietly.")); }
      for (const m of men) { m.cues.speed = stepWatch(m.w, dt); const dx = x - m.w.x, dz = z - m.w.z, d = Math.hypot(dx, dz) || 1, hit = d < SIGHT.far && !m.w.down ? world.castRay(new rapier.Ray({ x: m.w.x, y: 1.6, z: m.w.z }, { x: dx / d, y: (low ? -0.8 : -0.35) / d, z: dz / d }), d - 0.5, true, rapier.QueryFilterFlags.ONLY_FIXED) : null; gain = Math.max(gain, notice(m.w, x, z, low, playerMotion.speed, !hit)); }
      const was = alarm.current; alarm.current = Math.max(0, Math.min(1, alarm.current + (gain > 0 ? gain : -0.34) * dt)); if (was < 0.35 && alarm.current >= 0.35) chatter([["guard", "कौन है उधर?", "Who's there?"]]); if (alarm.current >= 1) { setCaught(true); alarm.current = 0; chatter([["guard", "पकड़ो इसको! सेठ को ख़बर करो!", "Grab her! Tell the Seth!"]]); } }
    stage.alarm = alarm.current; const goal = gapTo(at[0], at[1]) < 3.2, prey = men.find(m => behind(m.w, x, z) && alarm.current < 0.6), key = prey ? "down:" + men.indexOf(prey) : goal && (!caught || beaten) ? "goal" : ""; if (key === last.current) return; last.current = key; stage.held = 0;
    stage.offer = prey ? { key, label: ["पीछे से दबोचो", "Take him down"], x: prey.w.x, z: prey.w.z, r: 2.6, secs: 0.35, pose: "take", done: () => { prey.w.down = true; prey.cues.speed = 0; sfx.hit(); shoulderCamera.jolt(0.25); stage.offer = null; last.current = ""; redraw(n => n + 1); } } : key ? { key, label: act.verb, x: at[0], z: at[1], r: 3, secs: act.secs ?? 2, pose: "take", done } : null;
  });
  const up = men.filter(m => !m.w.down);
  return <>{caught && !beaten ? up.length > 0 && <Squad id={id} at={[(up[0].w.x + up[up.length - 1].w.x) / 2, (up[0].w.z + up[up.length - 1].w.z) / 2]} count={up.length} /> : men.map((m, i) => (caught && !m.w.down ? null : <Guard key={i} w={m.w} cues={m.cues} armed={i % 2 === 0} alarm={alarm} />))}</>;
}
