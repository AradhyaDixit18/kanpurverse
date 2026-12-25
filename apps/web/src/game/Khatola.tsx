"use client";
/**
 * The flying cot. It lifts off its four legs on brass fans, leans the way it goes, bobs when left alone in the air, and settles gently on
 * whatever is under it. W and S fly it forward and back, A and D turn it, Space climbs and Shift comes down.
 */
import { memo, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, RigidBody, useBeforePhysicsStep, useRapier, type RapierRigidBody } from "@react-three/rapier";
import * as THREE from "three";
import { VEHICLE_INFO, VEHICLE_SPECS, type VehicleSnapshot } from "@kanpurverse/shared";
import { VehicleModel, type VehicleVisualState } from "./vehicleModels";
import { fanGeometry, FANS } from "./vehicleKit";
import { VehicleOccupants } from "./Vehicles";
import { modelMaterial } from "./mesher";
import { drivenRender, playerYaw, vehicleRuntime, vehicleTelemetry } from "./refs";
import { yawFromQuaternion } from "./driving";
import { camYaw, gaze, input, once, pollKeys } from "./input";
import { net } from "../net/client";
import { shells, toughness, type Shell } from "./damage";
import { knockOut } from "./combatRuntime";
import { useLamp } from "./lampPool";
import { updateFuelTelemetry } from "./fuelRuntime";
import { puff } from "./Dust";
import { useStore } from "../state/store";
import { sfx } from "../audio/sfx";

const S = VEHICLE_SPECS.khatola, H = S.size[1], CEILING = 190, _q = new THREE.Quaternion(), _w = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
export const Khatola = memo(OneKhatola, (a, b) => a.snap === b.snap || (a.snap.id === b.snap.id && a.snap.driver === b.snap.driver && !!b.snap.driver));
function OneKhatola({ snap }: { snap: VehicleSnapshot }) {
  const { world, rapier } = useRapier(), mine = useStore(s => s.selfId === snap.driver), body = useRef<RapierRigidBody>(null), tilt = useRef<THREE.Group>(null), fans = useRef<(THREE.Mesh | null)[]>([]), start = useRef(snap.p), f = useRef({ yaw: yawFromQuaternion(snap.q), v: 0, up: 0, turn: 0, side: 0, t: Math.random() * 9, spin: 0, power: 0 }), state = useRef<VehicleVisualState>({ speed: 0, steer: 0, brake: false }), box = useMemo(() => new rapier.Cuboid(S.size[0] / 2, H / 2 - 0.06, S.size[2] / 2), [rapier]), lamp = useLamp(() => ({ x: 0, y: 0, z: 0, color: "#ffc070", power: 0, reach: 13 }), []);
  useEffect(() => { const full = toughness("khatola"), c: Shell = { id: snap.id, kind: "khatola", color: snap.color ?? 0xffffff, x: snap.p[0], y: 0, z: snap.p[2], yaw: 0, halfW: S.size[0] / 2, halfL: S.size[2] / 2, tall: H, hp: full, full, fuse: null, mine, by: "them", gone: () => { const s = useStore.getState(), vehicles = { ...s.vehicles }; delete vehicles[snap.id]; if (s.inVehicle === snap.id) knockOut(); useStore.getState().set({ vehicles }); } }; shells.set(snap.id, c); return () => { shells.delete(snap.id); vehicleRuntime.delete(snap.id); }; }, [mine, snap.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!mine) return; return () => { sfx.engine(false); vehicleTelemetry.kind = ""; }; }, [mine]);
  useBeforePhysicsStep(() => {
    const rb = body.current, q = f.current; if (!rb) return; const dt = world.timestep, s = useStore.getState(), p = rb.translation(); q.t += dt; let fwd = 0, turn = 0, lift = 0;
    if (mine) { pollKeys(); if (!(s.paused || s.dialogue || s.cutscene || s.credits)) { fwd = input.fwd; turn = input.right; lift = (input.jump ? 1 : 0) - (input.sprint ? 1 : 0); if (input.horn || once("KeyH")) sfx.horn(); } }
    const ground = world.castRay(new rapier.Ray({ x: p.x, y: p.y - H / 2 + 0.12, z: p.z }, { x: 0, y: -1, z: 0 }), 260, true, rapier.QueryFilterFlags.ONLY_FIXED, undefined, undefined, rb), gap = Math.max(0, ground ? ground.timeOfImpact - 0.12 : p.y - H / 2), k = (r: number) => 1 - Math.exp(-dt * r);
    q.power += ((mine ? 1 : gap > 0.05 ? 0.4 : 0) - q.power) * k(1.6); const hover = mine && gap < 0.9 && lift >= 0 ? (0.9 - gap) * 1.6 : 0; q.v += (fwd * S.max * (fwd < 0 ? 0.4 : 1) - q.v) * k(fwd ? 1.05 : 0.8); q.turn += (-turn * 1.55 - q.turn) * k(5); q.yaw += q.turn * dt; q.up += ((mine ? lift * 13 + hover + Math.sin(q.t * 1.7) * 0.12 : -4) - q.up) * k(2.6); q.side *= Math.exp(-dt * 2);
    const go = { x: Math.sin(q.yaw) * q.v * dt, y: q.up * dt, z: Math.cos(q.yaw) * q.v * dt }, len = Math.hypot(go.x, go.y, go.z), rot = { x: 0, y: Math.sin(q.yaw / 2), z: 0, w: Math.cos(q.yaw / 2) }; let share = 1;
    if (len > 1e-5) { const hit = world.castShape(p, rot, go, box, 0.02, 1, true, undefined, undefined, undefined, rb, c => !c.isSensor()); if (hit) { share = Math.max(0, hit.time_of_impact - 0.02); const n = hit.normal1, wall = Math.abs(n.y) < 0.5; if (wall) { if (Math.abs(q.v) > 9) { sfx.crash(Math.min(1, Math.abs(q.v) / 26)); const c = shells.get(snap.id); if (c) { c.hp -= Math.abs(q.v) * 1.1; if (c.hp <= 0 && c.fuse === null) c.fuse = 4; } } q.v *= -0.22; } else if (q.up < 0) q.up = 0; } }
    const y = Math.min(CEILING, Math.max(H / 2 + 0.02, p.y + go.y * share)); if (y >= CEILING) q.up = Math.min(0, q.up); const x = p.x + go.x * share, z = p.z + go.z * share; rb.setNextKinematicTranslation({ x, y, z }); rb.setNextKinematicRotation(_q.setFromAxisAngle(UP, q.yaw)); vehicleRuntime.set(snap.id, { x, y, z, handle: rb.handle }); const c = shells.get(snap.id); if (c) { c.x = x; c.y = y - H / 2; c.z = z; c.yaw = q.yaw; }
    if (gap < 2.4 && q.power > 0.5 && Math.random() < dt * 14) puff(x + (Math.random() - 0.5) * 2.6, y - H / 2 - gap, z + (Math.random() - 0.5) * 3.2, 1.8); const hour = s.worldTime; state.current.lights = hour < 0.25 || hour > 0.75; state.current.speed = q.v; lamp.power = q.power * (state.current.lights ? 16 : 0); lamp.x = x; lamp.y = y - 0.5; lamp.z = z;
    if (!mine) return; updateFuelTelemetry("khatola", 1, x, z); sfx.engine(true, Math.abs(q.v) + Math.abs(q.up), "air", "fans", Math.min(1, Math.abs(fwd) + Math.abs(lift))); vehicleTelemetry.speed = Math.hypot(q.v, q.up); vehicleTelemetry.kind = "khatola"; vehicleTelemetry.reverse = q.v < -0.4; vehicleTelemetry.indicator = 0; vehicleTelemetry.name = VEHICLE_INFO.khatola.name; playerYaw.v = q.yaw; net.sendVehicle(snap.id, [x, y, z], [0, Math.sin(q.yaw / 2), 0, Math.cos(q.yaw / 2)], Math.abs(q.v) < 0.6 && gap < 1.4 ? 0 : q.v);
    if (!s.settings.reduceMotion && Math.abs(q.v) > 2 && performance.now() - gaze.last > 1100) { let d = q.yaw + Math.PI - camYaw.v; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; camYaw.v += d * (1 - Math.exp(-dt * 1.7)); }
  });
  useFrame((_, dt) => { const g = tilt.current, q = f.current; if (!g) return; if (mine) { g.getWorldPosition(_w); drivenRender.id = snap.id; drivenRender.x = _w.x; drivenRender.y = _w.y; drivenRender.z = _w.z; drivenRender.at = performance.now(); } const k = 1 - Math.exp(-dt * 5); g.rotation.x += (THREE.MathUtils.clamp(q.v / S.max, -0.5, 1) * 0.3 - THREE.MathUtils.clamp(q.up / 14, -1, 1) * 0.12 - g.rotation.x) * k; g.rotation.z += (q.turn * 0.17 * Math.min(1, 0.35 + Math.abs(q.v) / 14) - g.rotation.z) * k; q.spin += dt * q.power * 46; fans.current.forEach((m, i) => { if (m) m.rotation.y = (i % 2 ? -1 : 1) * q.spin; }); });
  return <RigidBody ref={body} type="kinematicPosition" colliders={false} position={start.current} quaternion={snap.q}><CuboidCollider args={[S.size[0] / 2, H / 2 - 0.25, S.size[2] / 2]} position={[0, -0.2, 0]} /><group ref={tilt} rotation={[0, 0, 0, "YXZ"]}><VehicleModel kind="khatola" color={snap.color ?? 0xffffff} state={state} />{FANS.map((p, i) => <mesh key={i} ref={m => { fans.current[i] = m; }} geometry={fanGeometry()} material={modelMaterial(true)} position={[p[0], p[1] - H / 2, p[2]]} />)}<VehicleOccupants vehicle={snap} /></group></RigidBody>;
}
