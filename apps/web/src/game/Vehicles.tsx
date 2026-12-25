"use client";
/** Vehicles: procedural Indian-city vehicle meshes (auto, hatchback, sedan, SUV, bike, scooter) with spinning wheels, steering,
 * brake/head lights. Driver runs an arcade model on a Rapier dynamic body and streams state; others interpolate. */
import { VehicleModel, type VehicleVisualState } from "./vehicleModels";
import { VEHICLE_INFO, TWO_WHEELERS, DEFAULT_FUEL_LEVEL, fuelUses, fuelBurn } from "@kanpurverse/shared";
import { weatherNow } from "./weather";
import { fuelLevels, updateFuelTelemetry, fuelWarnings, refuelHere } from "./fuelRuntime";
import { memo, useRef, useMemo, useEffect } from "react";
import { useFrame } from "@react-three/fiber";
import { RigidBody, CuboidCollider, type RapierRigidBody, useBeforePhysicsStep, useRapier, interactionGroups } from "@react-three/rapier";
import { vehicleImpulse, PEOPLE_GROUP } from "./vehicleHits";
/** Vehicles collide with everything except people on foot, who react to the car instead (vehicleHits.ts). */
const VEHICLE_GROUPS = interactionGroups(0, Array.from({ length: 16 }, (_, i) => i).filter(i => i !== PEOPLE_GROUP));
import * as THREE from "three";
import { VEHICLE_SPAWNS, type VehicleKind, type VehicleSnapshot, vehicleSeatPose, vehicleSeats, type Hold } from "@kanpurverse/shared";
import { useStore, tl } from "../state/store";
import { net, vehicleBuf, vehicleCorrections } from "../net/client";
import { input, pollKeys, once, camYaw } from "./input";
import { sfx } from "../audio/sfx";
import { puff } from "./Dust";
import { Avatar } from "./Avatar";

import { SPECS } from "./vehicleSpecs";
export { SPECS } from "./vehicleSpecs";
import { stepDriving, applyVehicleMotion, yawFromQuaternion } from "./driving";
import { hurtPlayer } from "./combatRuntime";
import { skid, endSkid } from "./SkidMarks";
import { isDrifting, slipAngle } from "./driving";
import { roadsNear, type Seg } from "./roads";
import { crashDamage } from "./playerStatus";
import { vehicleTelemetry, vehicleRuntime, playerYaw, drivenRender } from "./refs";
import type { BodyPose } from "./suspension";
import { BoatVehicle } from "./Boats";
import { headlamps } from "./lampPool";
export { vehicleTelemetry };

export function Vehicles() { const vehicles = useStore(s => s.vehicles); const selfId = useStore(s => s.selfId); return <>{Object.values(vehicles).map(v => SPECS[v.kind].cls === "boat" ? <BoatVehicle key={v.id} snap={v} /> : <Vehicle key={v.id + ":" + (v.driver === selfId)} snap={v} />)}</>; }

/** The driven vehicle steers itself from the live state, so a new position in the store is no reason to draw it all again. */
const Vehicle = memo(OneVehicle, (a, b) => a.snap === b.snap || (a.snap.id === b.snap.id && a.snap.driver === b.snap.driver && !!b.snap.driver));
function OneVehicle({ snap }: { snap: VehicleSnapshot }) {
  const body = useRef<RapierRigidBody>(null); const vis = useRef<THREE.Group>(null); const selfId = useStore(s => s.selfId); const isDriver = snap.driver === selfId;
  const initialPose = useRef({ p: snap.p, q: snap.q });
  const { world, rapier } = useRapier();
  const speed = useRef(0); const steer = useRef(0); const yaw = useRef(yawFromQuaternion(snap.q)); const spec = SPECS[snap.kind]; const color = VEHICLE_SPAWNS.find(s => s.id === snap.id)?.color ?? 0xffffff;
  const pose = useRef<BodyPose>({ pitch: 0, roll: 0, x: 0, y: 0 }); const riders = useRef<THREE.Group>(null);
  const lastHorn = useRef(0); const q = useMemo(() => new THREE.Quaternion(), []); const state = useRef<VehicleVisualState>({ speed: 0, steer: 0, brake: false }); const slip = useRef(0); const yawRate = useRef(0); const indicator = useRef<-1 | 0 | 1 | 2>(0); const lastSkid = useRef(0); const surfaceRef = useRef(1); const drift = useRef({ score: 0, until: 0 });
  useEffect(() => {
    vehicleBuf.delete(snap.id);
    return () => {
      vehicleRuntime.delete(snap.id); vehicleCorrections.delete(snap.id);
      if (isDriver) { sfx.engine(false); vehicleTelemetry.kind = ""; }
    };
  }, [isDriver, snap.id]);

  useBeforePhysicsStep(() => {
    const dt = world.timestep; const rb = body.current; if (!rb) return; const s = useStore.getState();
    if (isDriver) {
      pollKeys(); const paused = s.paused || !!s.dialogue || !!s.cutscene || !!s.credits;
      const fuelLv = fuelLevels.get(snap.id) ?? DEFAULT_FUEL_LEVEL; const fuelOn = fuelUses(snap.kind); const fuelDead = fuelOn && fuelLv <= 0;
      const fwd = paused || fuelDead ? 0 : input.fwd, st = paused ? 0 : input.right; const handbrake = input.jump && !paused;
      const correction = vehicleCorrections.get(snap.id);
      if (correction) {
        vehicleCorrections.delete(snap.id);
        rb.setTranslation({ x: correction.p[0], y: correction.p[1], z: correction.p[2] }, true);
        rb.setRotation({ x: correction.q[0], y: correction.q[1], z: correction.q[2], w: correction.q[3] }, true);
        rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
        yaw.current = yawFromQuaternion(correction.q);
      }
      const lv = rb.linvel(); if (lv.y > 6.5) { lv.y = 6.5; rb.setLinvel(lv, true); } // no knock sends her into the sky
      const actual = lv.x * Math.sin(yaw.current) + lv.z * Math.cos(yaw.current);
      const impact = Math.abs(speed.current) - Math.abs(actual);
      if (impact > 3.5 && Math.abs(speed.current) > 4) { sfx.crash(Math.min(1, impact / 12)); const vh = s.game.vehicleHealth[snap.id] ?? { engine: 100, body: 100 }; s.set({ game: { ...s.game, vehicleHealth: { ...s.game.vehicleHealth, [snap.id]: { body: Math.max(0, vh.body - Math.round(impact * 1.8)), engine: Math.max(15, vh.engine - Math.round(Math.max(0, impact - 6) * 1.2)) } } } }); hurtPlayer(crashDamage(impact), "crash"); }
      const p0 = rb.translation(); const onRoad = roadsNear(p0.x, p0.z, 30).some(r => distToSeg(p0.x, p0.z, r) < r.w / 2 + 2.6); surfaceRef.current = onRoad ? 1 : 0.72;
      const vh = s.game.vehicleHealth[snap.id]; const engineK = vh ? 0.55 + 0.45 * vh.engine / 100 : 1; const effSpec = engineK < 1 ? { ...spec, max: spec.max * engineK, accel: spec.accel * (0.6 + 0.4 * engineK) } : spec;
      const next = stepDriving({ speed: speed.current, steer: steer.current, yaw: yaw.current, slip: slip.current, yawRate: yawRate.current }, effSpec, { throttle: fwd, steer: st, brake: false, handbrake, surface: surfaceRef.current * weatherNow.grip, noSlide: spec.cls === "two" || spec.cls === "pedal" }, actual, dt);
      if (vehicleImpulse.scale !== 1) { next.speed *= vehicleImpulse.scale; vehicleImpulse.scale = 1; } // hit a person or a sapling
      speed.current = next.speed; steer.current = next.steer; yaw.current = next.yaw; slip.current = next.slip ?? 0; yawRate.current = next.yawRate ?? 0;
      { // fuel: burn by distance and load, idle burn when standing, engine dead at zero; Y refuels inside a station
        const nl = fuelOn && !paused ? Math.max(0, fuelLv - fuelBurn(snap.kind, Math.abs(next.speed) * dt, fwd, Math.abs(next.speed) < 0.5 ? dt : 0)) : fuelLv;
        if (fuelOn) { fuelLevels.set(snap.id, nl); fuelWarnings(snap.id, snap.kind, nl); }
        const fp = rb.translation(); if (!paused && once("KeyY")) refuelHere(snap.id, snap.kind, fp.x, fp.z, speed.current);
        updateFuelTelemetry(snap.kind, fuelLevels.get(snap.id) ?? nl, fp.x, fp.z);
      }
      const brake = handbrake || (fwd < 0 && speed.current > 0.5) || (fwd > 0 && speed.current < -0.5);
      // tyre marks + drift score: from the simulated slide, not an animation
      const sliding = isDrifting(next) || (brake && Math.abs(speed.current) > 9 && spec.cls !== "pedal");
      if (sliding) { const c = Math.cos(yaw.current), n = Math.sin(yaw.current), rz = -spec.wheelBase / 2, hw = spec.size[0] / 2 - 0.15; for (const side of spec.cls === "two" ? [0] : [-1, 1]) skid(`${snap.id}:${side}`, p0.x + side * hw * c + rz * n, p0.z - side * hw * n + rz * c, spec.cls === "heavy" ? 0.32 : 0.2); if (Math.random() < 0.5) puff(p0.x - Math.sin(yaw.current) * spec.size[2] * 0.4, p0.y - spec.size[1] / 2, p0.z - Math.cos(yaw.current) * spec.size[2] * 0.4, 1.8); }
      else { endSkid(`${snap.id}:-1`); endSkid(`${snap.id}:1`); endSkid(`${snap.id}:0`); }
      if (isDrifting(next) && spec.cls === "car") { drift.current.score += Math.abs(next.speed) * Math.abs(slipAngle(next)) * dt * 40; drift.current.until = performance.now() + 900; driftHud.score = Math.round(drift.current.score); driftHud.active = true; }
      else if (drift.current.score > 0 && performance.now() > drift.current.until) { const best = Math.round(drift.current.score); if (best > 150) { s.toast(tl(`ड्रिफ्ट! +${best} अंक`, `Drift! +${best} points`), "reward"); if (best > s.game.stats.driftBest) s.set({ game: { ...s.game, stats: { ...s.game.stats, driftBest: best } } }); } drift.current.score = 0; driftHud.active = false; }
      if (!paused) { if (once("KeyL")) { const m = s.settings.headlights ?? "auto"; const nm = m === "auto" ? "on" : m === "on" ? "off" : "auto"; s.setSettings({ headlights: nm }); s.toast(tl(`हेडलाइट: ${nm === "auto" ? "अपने-आप" : nm === "on" ? "चालू" : "बंद"}`, `Headlights: ${nm}`)); }
        if (once("KeyZ")) indicator.current = indicator.current === -1 ? 0 : -1; if (once("KeyX")) indicator.current = indicator.current === 1 ? 0 : 1; if (once("KeyB")) indicator.current = indicator.current === 2 ? 0 : 2; }
      if (indicator.current === -1 && steer.current < -0.5 || indicator.current === 1 && steer.current > 0.5) indicator.current = 0;
      if ((Math.abs(slip.current) > 1.5 || handbrake && Math.abs(speed.current) > 6) && performance.now() - lastSkid.current > 260 && spec.cls !== "pedal") { lastSkid.current = performance.now(); sfx.skid(Math.min(1, Math.abs(speed.current) / 20)); }
      const grip = Math.min(1, Math.abs(speed.current) / 5);
      applyVehicleMotion(rb, next);
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw.current);
      const p = rb.translation(); net.sendVehicle(snap.id, [p.x, p.y, p.z], [q.x, q.y, q.z, q.w], speed.current);
      sfx.engine(true, Math.abs(speed.current), spec.cls, kindEngine(snap.kind), Math.max(0, fwd)); vehicleTelemetry.speed = Math.abs(speed.current); vehicleTelemetry.kind = snap.kind; vehicleTelemetry.reverse = speed.current < -0.2; vehicleTelemetry.indicator = indicator.current; vehicleTelemetry.name = VEHICLE_INFO[snap.kind].name;
      if ((handbrake && Math.abs(speed.current) > 6) || Math.abs(slip.current) > 1.2) { if (Math.random() < 0.3) puff(p.x - Math.sin(yaw.current) * spec.size[2] * 0.35, p.y - spec.size[1] / 2, p.z - Math.cos(yaw.current) * spec.size[2] * 0.35, 1.2); }
      if (surfaceRef.current < 1 && Math.abs(speed.current) > 4 && Math.random() < 0.25) puff(p.x - Math.sin(yaw.current) * spec.size[2] * 0.42 + (Math.random() - 0.5) * spec.size[0], p.y - spec.size[1] / 2, p.z - Math.cos(yaw.current) * spec.size[2] * 0.42, 1.6);
      if ((input.horn || once("KeyH")) && performance.now() - lastHorn.current > 600) { lastHorn.current = performance.now(); sfx.horn(); }
      if (once("KeyR")) { const p0 = rb.translation(); rb.setTranslation({ x: p0.x, y: spec.size[1] / 2 + 0.6, z: p0.z }, true); rb.setLinvel({ x: 0, y: 0, z: 0 }, true); speed.current = 0; s.toast(tl("गाड़ी सीधी कर दी", "Vehicle reset")); }
      playerYaw.v = yaw.current; // Final QA: the minimap/full-map arrow froze at the last on-foot heading while driving
      if (!s.settings.reduceMotion && Math.abs(speed.current) > 2) camYaw.v = lerpAngle(camYaw.v, yaw.current + Math.PI, 1 - Math.exp(-dt * 2.2));
      void grip; void TWO_WHEELERS;
      const hl = s.settings.headlights ?? "auto"; const t = s.worldTime;
      state.current = { speed: speed.current, steer: steer.current, brake, accel: next.accel, lat: next.lat, indicator: indicator.current, lights: hl === "on" || (hl === "auto" && (t < 0.26 || t > 0.74)) };
    } else {
      const buf = vehicleBuf.get(snap.id); const tgt = buf?.length ? buf[buf.length - 1] : { p: snap.p, q: snap.q, v: snap.v };
      const cur = rb.translation(); const t = 1 - Math.exp(-dt * 10);
      const nx = THREE.MathUtils.lerp(cur.x, tgt.p[0], t), ny = Math.max(spec.size[1] / 2 + 0.05, THREE.MathUtils.lerp(cur.y, tgt.p[1], t)), nz = THREE.MathUtils.lerp(cur.z, tgt.p[2], t);
      rb.setNextKinematicTranslation({ x: nx, y: ny, z: nz });
      const cq = rb.rotation(); const tq = new THREE.Quaternion(tgt.q[0], tgt.q[1], tgt.q[2], tgt.q[3]); const nq = new THREE.Quaternion(cq.x, cq.y, cq.z, cq.w).slerp(tq, t); rb.setNextKinematicRotation({ x: nq.x, y: nq.y, z: nq.z, w: nq.w });
      state.current = { speed: tgt.v, steer: 0, brake: false };
    }
    const p = isDriver ? rb.translation() : rb.nextTranslation();
    vehicleRuntime.set(snap.id, { x: p.x, y: p.y, z: p.z, handle: rb.handle });
  });

  // Riders follow the chassis pose (a bike's rider leans with the frame), and the driven vehicle publishes the pose it
  // is actually drawn at, so the chase camera tracks the interpolated car rather than the raw 60 Hz step position.
  useFrame(() => {
    const r = riders.current; if (r) { r.position.set(pose.current.x, pose.current.y, 0); r.rotation.set(pose.current.pitch, 0, pose.current.roll); }
    if (isDriver && vis.current) { vis.current.getWorldPosition(_wp); drivenRender.id = snap.id; drivenRender.x = _wp.x; drivenRender.y = _wp.y; drivenRender.z = _wp.z; drivenRender.at = performance.now(); }
  });

  return (
    <>
      <RigidBody ref={body} key={isDriver ? "dyn" : "kin"} type={isDriver ? "dynamic" : "kinematicPosition"} colliders={false} position={[initialPose.current.p[0], Math.max(initialPose.current.p[1], spec.size[1] / 2 + 0.05), initialPose.current.p[2]]} quaternion={initialPose.current.q} mass={900} linearDamping={0} angularDamping={5} enabledRotations={[false, true, false]} ccd>
        {/* Arcade traction is controlled by driving.ts. Chassis-ground friction must not act as a brake;
            use Min so the road's default friction does not restore sliding drag. */}
        <CuboidCollider args={[spec.size[0] / 2, spec.size[1] / 2, spec.size[2] / 2]} collisionGroups={VEHICLE_GROUPS} friction={0} frictionCombineRule={rapier.CoefficientCombineRule.Min} restitution={0} />
        {/* The model is a child of the body, so the physics provider draws it at the pose interpolated between fixed
            60 Hz steps. Positioning it by hand inside the step (as before) moved it in whole-step jumps: on any frame
            that ran zero or two steps the car visibly stuttered against the smoothed camera. */}
        <group ref={vis}><VehicleMesh kind={snap.kind} color={color} state={state} poseRef={pose} />{isDriver && <Headlamps kind={snap.kind} state={state} />}<group ref={riders}><VehicleOccupants vehicle={snap} /></group></group>
      </RigidBody>
    </>
  );
}

const _wp = new THREE.Vector3();
/** Procedural vehicle mesh (original models in vehicleModels.tsx). Kept as the public name used by traffic and QA pages. */
export function VehicleMesh({ kind, color, state, wheelSpin, stoppedRef, poseRef }: { kind: VehicleKind; color: number; state?: React.RefObject<VehicleVisualState>; wheelSpin?: boolean; stoppedRef?: React.RefObject<boolean>; poseRef?: React.RefObject<BodyPose> }) {
  const night = useRef(false); useFrame(() => { const t = useStore.getState().worldTime; night.current = t < 0.24 || t > 0.76; });
  return <VehicleModel kind={kind} color={color} state={state} wheelSpin={wheelSpin} stoppedRef={stoppedRef} lightsRef={state ? undefined : night} poseRef={poseRef} />;
}
function lerpAngle(a: number, b: number, t: number) { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * t; }

/** Occupants share the vehicle's predicted/interpolated parent transform; no duplicate body collider. */
export function VehicleOccupants({ vehicle, hold }: { vehicle: VehicleSnapshot; /** Overrides where a driver holds on, for controls that move. */ hold?: Hold }) {
  const players = useStore(s => s.players); const selfId = useStore(s => s.selfId);
  return <>{(["driver", "passenger"] as const).map(seat => {
    const id = vehicle[seat], player = id ? players[id] : undefined; if (!player || !id) return null;
    const pose = vehicleSeatPose(vehicle.kind, seat);
    return <SeatedOccupant key={id} id={id} self={id === selfId} seat={seat} pose={pose} appearance={player.appearance} ride={vehicle.kind === "rowboat" ? "oars" : TWO_WHEELERS.includes(vehicle.kind) || vehicle.kind === "cyclerickshaw" ? "bike" : "car"} hold={seat === "driver" && hold ? hold : pose.hold} turn={seatTurn(vehicle.kind, seat)} />;
  })}</>;
}
const seatTurn = (kind: VehicleKind, seat: "driver" | "passenger") => { const s = vehicleSeats(kind); return (seat === "driver" ? s.driver : s.rest[0]).turn ?? 0; };
function SeatedOccupant({ id, self, seat, pose, appearance, ride, hold, turn }: { hold: Hold; turn: number; id: string; self: boolean; seat: "driver" | "passenger"; pose: ReturnType<typeof vehicleSeatPose>; appearance: import("@kanpurverse/shared").Appearance; ride: import("./HumanAvatar").Ride }) {
  const outfit = useStore(s => s.game.outfit);
  const group = useRef<THREE.Group>(null);
  useFrame(() => { if (group.current) group.current.visible = !self || camYaw.mode !== 3; });
  return <group name={`occupant:${id}:${seat}`} ref={group} position={pose.p} rotation={[0, turn, 0]}><Avatar appearance={appearance} anim={seat === "driver" ? "drive" : "sit"} scale={pose.scale} protagonist={self} outfit={self ? outfit : undefined} ride={ride} hold={hold} /></group>;
}

function kindEngine(kind: VehicleKind) { return kind === "erickshaw" ? "electric" : kind === "cruiser" ? "thump" : kind === "sportbike" ? "rev" : kind === "auto" ? "putt" : "std"; }
/** Real light for the player's own vehicle only, thrown by the two beams of lampPool.tsx. */
const beam = new THREE.Vector3();
function Headlamps({ kind, state }: { kind: VehicleKind; state: React.RefObject<VehicleVisualState> }) {
  const at = useRef<THREE.Group>(null), [w, h, l] = SPECS[kind].size, two = SPECS[kind].cls === "two"; useEffect(() => () => { headlamps.power = 0; }, []);
  useFrame(() => { const g = at.current; if (!g) return; headlamps.power = state.current?.lights ? (two ? 60 : 90) : 0; if (!headlamps.power) return; g.updateWorldMatrix(true, false); for (const i of [0, 1]) { const x = two ? 0 : (i ? 1 : -1) * w * 0.3; headlamps.from[i].copy(beam.set(x, -h * 0.1, l / 2).applyMatrix4(g.matrixWorld)); headlamps.to[i].copy(beam.set(x * 1.4, -h / 2, l / 2 + 14).applyMatrix4(g.matrixWorld)); } });
  return <group ref={at} />;
}

/** Live drift score for the HUD (mutated in the physics step, read on an interval). */
export const driftHud = { score: 0, active: false };
function distToSeg(x: number, z: number, r: Seg) { const dx = r.b[0] - r.a[0], dz = r.b[1] - r.a[1]; const l2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - r.a[0]) * dx + (z - r.a[1]) * dz) / l2)); return Math.hypot(x - r.a[0] - t * dx, z - r.a[1] - t * dz); }
