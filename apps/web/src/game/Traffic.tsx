"use client";
/**
 * The traffic around the player: e-rickshaws, autos, scooters, bikes, cars, buses and lorries with people in and on them, driven by
 * trafficSim.ts over the real street map. Vehicles are solid, stop for whoever is in the way, honk when they are held up, use their
 * indicators and brake lights, and switch their headlamps on after dark.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, RigidBody, useBeforePhysicsStep, type RapierRigidBody } from "@react-three/rapier";
import * as THREE from "three";
import type { VehicleKind } from "@kanpurverse/shared";
import { SPECS } from "./vehicleSpecs";
import { VehicleModel, type VehicleVisualState } from "./vehicleModels";
import { vehicleCullDistance } from "./graphics";
import { getGeo, onRoadsChange, roadsVersion } from "./roads";
import { modelMaterial } from "./mesher";
import { crew, rider, RIDER_REACH, type Rider } from "./riders";
import { RoadNet, signalJunctions, TrafficSim, type Body, type Mover, type Obstacle } from "./trafficSim";
import { Signals } from "./Signals";
import type { BodyPose } from "./suspension";
import { crossingGates, npcPositions, playerPos, playerYaw, trafficSignals, vehicleRuntime, vehicleTelemetry } from "./refs";
import { yawFromQuaternion } from "./driving";
import { graphicsNow, useGraphics, useStore } from "../state/store";
import { sfx } from "../audio/sfx";
import { stage } from "./stage";

/** Who is on Kanpur's roads, in the order they join as the traffic setting goes up. */
const FLEET: VehicleKind[] = ["erickshaw", "bike", "hatchback", "scooter", "auto", "bike", "sedan", "erickshaw", "scooter", "bus", "cruiser", "compactsuv", "auto", "bike", "van", "scooter", "erickshaw", "suv", "bike", "cyclerickshaw", "hatchback", "auto", "sportbike", "truck", "bike", "erickshaw", "muv", "scooter", "cruiser", "taxi", "bike", "auto", "schoolbus", "hatchback", "offroader", "erickshaw"];
const CARS = [0xe9e9e6, 0xb9bcc0, 0x5d6166, 0xf2f1ec, 0x8c1a1a, 0x24406e, 0x15161a, 0x7a5a3a], TWO = [0x15161a, 0x8c1a1a, 0x20407a, 0xd9d9d6, 0x5d6166, 0x1f6f78], EASY = [0x1f5fa8, 0xb3231d, 0x1f7a4a, 0x1f5fa8, 0xd08a1d];
const PAINT: Partial<Record<VehicleKind, number[]>> = { auto: [0x1f7a3d, 0x1f7a3d, 0x23653a], erickshaw: EASY, cyclerickshaw: EASY, taxi: [0x15161a], bus: [0x1d6fa8, 0xc8571f, 0x2f8a57], schoolbus: [0xf2b705], truck: [0xc8571f, 0x8c1a1a], van: [0xf2f0ea, 0xd9d6cc] };
const TOP: Partial<Record<VehicleKind, number>> = { erickshaw: 5.6, auto: 9.5, cyclerickshaw: 3, bus: 9.5, schoolbus: 9, truck: 9, van: 10.5, scooter: 11, taxi: 11.5 };
const bodyOf = (kind: VehicleKind): Body => { const s = SPECS[kind], slim = s.cls === "two" || s.cls === "pedal"; return { halfW: s.cls === "two" ? 0.42 : s.size[0] / 2, halfL: s.size[2] / 2, top: TOP[kind] ?? 13, accel: s.cls === "heavy" ? 1.2 : slim ? 2.6 : 2, heavy: s.cls === "heavy" && kind !== "van", slim }; };
const paintOf = (kind: VehicleKind, i: number) => { const list = PAINT[kind] ?? (SPECS[kind].cls === "two" ? TWO : CARS); return list[(i * 7 + (i >> 2)) % list.length]; };
/** Dressing a rider takes a few milliseconds, so at most one is done per frame. */
const waiting: (() => void)[] = [];
/** Riders still to be dressed. */
export const ridersWaiting = () => waiting.length;

export function Traffic() {
  const count = useGraphics().traffic, [version, setVersion] = useState(roadsVersion()); useEffect(() => onRoadsChange(() => setVersion(roadsVersion())), []);
  const sim = useMemo(() => { const geo = getGeo(); if (!geo) return null; const net = new RoadNet(geo.roads), s = new TrafficSim(net, FLEET.slice(0, count).map(bodyOf)); s.signals = signalJunctions(geo.signals ?? [], net); trafficSignals.list = s.signals; return s; }, [count, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const things = useRef<Obstacle[]>([]), honk = useRef(0), look = useRef<[number, number]>([0, 1]);
  useFrame(({ camera }) => { if (useStore.getState().worldReady) waiting.shift()?.(); else { const until = performance.now() + 14; while (waiting.length && performance.now() < until) waiting.shift()!(); } const e = camera.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1; look.current = [-e[8] / l, -e[10] / l]; });
  useBeforePhysicsStep(world => {
    if (!sim) return; const s = useStore.getState(); if (s.paused) return; const list = things.current; list.length = 0;
    if (!s.inVehicle) list.push({ x: playerPos.x, z: playerPos.z, r: 0.45, v: 0 });
    for (const v of Object.values(s.vehicles)) {
      const own = v.id === s.inVehicle, live = vehicleRuntime.get(v.id), x = live?.x ?? v.p[0], z = live?.z ?? v.p[2]; if (Math.hypot(x - playerPos.x, z - playerPos.z) > 320) continue;
      const size = SPECS[v.kind].size, yaw = own ? playerYaw.v : yawFromQuaternion(v.q), n = Math.max(1, Math.round(size[2] / size[0])), speed = own ? vehicleTelemetry.speed * (vehicleTelemetry.reverse ? -1 : 1) : undefined;
      for (let i = 0; i < n; i++) { const d = ((i + 0.5) / n - 0.5) * (size[2] - size[0] * 0.6); list.push({ x: x + Math.sin(yaw) * d, z: z + Math.cos(yaw) * d, r: size[0] / 2, v: speed }); }
    }
    for (const p of npcPositions.values()) if (Math.hypot(p.x - playerPos.x, p.z - playerPos.z) < 200) list.push({ x: p.x, z: p.z, r: 0.4, v: 0 });
    sim.gates = [...crossingGates.values()]; sim.look = look.current; sim.rush = stage.rush; if (stage.rush) { const q = stage.rush; for (const d of [1.6, -1.6]) list.push({ x: q.x + Math.sin(q.yaw) * d, z: q.z + Math.cos(q.yaw) * d, r: 1, v: q.v }); } sim.step(world.timestep, playerPos.x, playerPos.z, list); trafficSignals.time = sim.time;
    // whoever has been held up for a couple of seconds leans on the horn, most of all behind the player
    if (sim.time > honk.current) { honk.current = sim.time + 0.7 + Math.random() * 2.6; const held = sim.movers.filter(m => m.live && m.stuck > 1.6 && Math.hypot(m.x - playerPos.x, m.z - playerPos.z) < 70), m = held[Math.floor(Math.random() * held.length)]; if (m) { const dx = m.x - playerPos.x, dz = m.z - playerPos.z, d = Math.hypot(dx, dz), f = look.current; sfx.hornAt(d, (dz * f[0] - dx * f[1]) / Math.max(4, d), m.body.heavy ? 0.55 : m.body.slim ? 1.35 : 1); } }
  });
  if (!sim) return null; return <><Signals list={sim.signals} />{sim.movers.map((m, i) => <Vehicle key={count + ":" + version + ":" + i} mover={m} kind={FLEET[i]} index={i} />)}</>;
}

let pool: { geo: THREE.PlaneGeometry; mat: THREE.MeshBasicMaterial } | null = null;
/** The patch of road a pair of headlamps lights up. */
function beam() {
  if (!pool) { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d")!, g = x.createRadialGradient(64, 104, 4, 64, 60, 62); g.addColorStop(0, "rgba(255,238,200,0.85)"); g.addColorStop(0.45, "rgba(255,226,170,0.3)"); g.addColorStop(1, "rgba(255,220,160,0)"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2); geo.rotateY(Math.PI); pool = { geo, mat: new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7, toneMapped: false }) }; }
  pool.mat.opacity = graphicsNow().post ? 0.05 : 0.16; return pool; // with post-processing the camera's exposure comes on top
}
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, "YXZ");
/** Metres to which riders are drawn, on two wheels and behind glass. */
const SEE = { far: 130, cabin: 42 };
function Vehicle({ mover: m, kind, index }: { mover: Mover; kind: VehicleKind; index: number }) {
  const body = useRef<RapierRigidBody>(null), all = useRef<THREE.Group>(null), people = useRef<THREE.Group>(null), light = useRef<THREE.Mesh>(null), spec = SPECS[kind], H = spec.size[1], color = paintOf(kind, index), fresh = useRef(-1), before = useRef({ v: 0, yaw: 0, steer: 0 });
  const state = useRef<VehicleVisualState>({ speed: 0, steer: 0, brake: false }), pose = useRef<BodyPose>({ pitch: 0, roll: 0, x: 0, y: 0 }), [riders, setRiders] = useState<Rider[]>([]);
  useEffect(() => { let alive = true; for (const who of crew(kind, index * 3 + 1)) waiting.push(() => { if (alive) { const r = rider(kind, who); setRiders(list => [...list, r]); } }); return () => { alive = false; }; }, [kind, index]);
  useBeforePhysicsStep(world => {
    const rb = body.current; if (!rb) return; const dt = world.timestep, near = m.live && Math.hypot(playerPos.x - m.x, playerPos.z - m.z) < 110; if (rb.collider(0).isEnabled() !== near) rb.collider(0).setEnabled(near);
    const y = (m.live ? m.y : -60) + H / 2 + 0.02; _q.setFromEuler(_e.set(m.pitch, m.yaw, 0)); if (fresh.current !== m.fresh || !m.live) { fresh.current = m.fresh; rb.setTranslation({ x: m.x, y, z: m.z }, false); rb.setRotation(_q, false); before.current = { v: m.v, yaw: m.yaw, steer: 0 }; }
    rb.setNextKinematicTranslation({ x: m.x, y, z: m.z }); rb.setNextKinematicRotation(_q);
    const b = before.current; let turn = m.yaw - b.yaw; while (turn > Math.PI) turn -= 2 * Math.PI; while (turn < -Math.PI) turn += 2 * Math.PI; const rate = turn / dt, k = 1 - Math.exp(-dt * 8), want = Math.max(-1, Math.min(1, (-rate * spec.wheelBase) / Math.max(1.5, m.v) / spec.steerLock)); b.steer += (want - b.steer) * k;
    const st = state.current, hour = useStore.getState().worldTime; st.accel = (st.accel ?? 0) + ((m.v - b.v) / dt - (st.accel ?? 0)) * k; st.lat = (st.lat ?? 0) + (-rate * m.v - (st.lat ?? 0)) * k; st.speed = m.v; st.steer = b.steer; st.brake = m.brake; st.indicator = m.turn > 0 ? 1 : m.turn < 0 ? -1 : 0; st.lights = hour < 0.25 || hour > 0.75; b.v = m.v; b.yaw = m.yaw;
  });
  useFrame(({ camera }) => {
    const g = all.current, p = people.current; if (!g || !p) return; g.visible = m.live; g.getWorldPosition(_p); const d = _p.distanceTo(camera.position), cull = Math.min(SEE.far, vehicleCullDistance(graphicsNow().viewDistance)), limit = spec.cls === "car" ? SEE.cabin : cull;
    p.position.set(pose.current.x, pose.current.y, 0); p.rotation.set(pose.current.pitch, 0, pose.current.roll); p.visible = d < limit; if (p.visible) { const far = d / graphicsNow().near, k = far < RIDER_REACH[0] ? 0 : far < RIDER_REACH[1] ? 1 : 2; p.children.forEach((c, i) => { const m = c as THREE.Mesh, want = riders[i]?.levels[k]; if (want && m.geometry !== want) m.geometry = want; }); }
    if (light.current) light.current.visible = !!state.current.lights && d < 110;
  });
  const glow = beam(), wide = spec.cls === "two" ? 2.6 : 4.4;
  return <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[m.x, H / 2 + 0.02, m.z]}><CuboidCollider args={[spec.size[0] / 2, H / 2, spec.size[2] / 2]} restitution={0} />
    <group ref={all} position={[0, -0.02, 0]}><VehicleModel kind={kind} color={color} state={state} poseRef={pose} /><mesh ref={light} visible={false} geometry={glow.geo} material={glow.mat} position={[0, 0.03 - H / 2, spec.size[2] / 2 + 4.4]} scale={[wide, 1, 9]} renderOrder={3} />
      <group ref={people}>{riders.map((r, i) => <mesh key={i} name="rider" position={r.p} rotation={[0, r.turn, 0]} geometry={r.levels[2]} material={modelMaterial(true)} castShadow receiveShadow />)}</group>
    </group></RigidBody>;
}
