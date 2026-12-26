"use client";
/** Vehicles: procedural Indian-city vehicle meshes (auto, hatchback, sedan, SUV, bike, scooter) with spinning wheels, steering,
 * brake/head lights. Driver runs an arcade model on a Rapier dynamic body and streams state; others interpolate. */
import { VehicleModel, type VehicleVisualState } from "./vehicleModels";
import { VEHICLE_INFO, TWO_WHEELERS, DEFAULT_FUEL_LEVEL, fuelUses, fuelBurn } from "@kanpurverse/shared";
import { weatherNow } from "./weather";
import { fuelLevels, updateFuelTelemetry, fuelWarnings, refuelHere } from "./fuelRuntime";
import { memo, useRef, useMemo, useEffect } from "react";
import { useFrame } from "@react-three/fiber";
import { RigidBody, RoundCuboidCollider, type RapierRigidBody, useBeforePhysicsStep, useRapier, interactionGroups } from "@react-three/rapier";
import { vehicleImpulse, shunt, slowCar, PEOPLE_GROUP } from "./vehicleHits";
import { bumpAt } from "./humps";
/** Vehicles collide with everything except people on foot, who react to the car instead (vehicleHits.ts). */
const VEHICLE_GROUPS = interactionGroups(0, Array.from({ length: 16 }, (_, i) => i).filter(i => i !== PEOPLE_GROUP));
import * as THREE from "three";
import { VEHICLE_HEIGHT, VEHICLE_SPAWNS, type VehicleKind, type VehicleSnapshot, vehicleSeatPose, vehicleSeats, type Hold } from "@kanpurverse/shared";
import { useStore, tl } from "../state/store";
import { net, vehicleBuf, vehicleCorrections } from "../net/client";
import { input, pollKeys, once, camYaw } from "./input";
import { sfx } from "../audio/sfx";
import { puff, spray, tyre } from "./Dust";
import { Avatar } from "./Avatar";

import { SPECS } from "./vehicleSpecs";
export { SPECS } from "./vehicleSpecs";
import { stepDriving, applyVehicleMotion, EDGE, scrape, yawFromQuaternion } from "./driving";
import { hurtPlayer, knockOut, mark, tally } from "./combatRuntime";
import { ram, shells, toughness, type Shell } from "./damage";
import { beat } from "./vehicleKit";
import { Khatola } from "./Khatola";
import { stunt } from "./stunts";
import { runtime } from "./playerStatus";
import { skid, endSkid } from "./SkidMarks";
import { isDrifting, slipAngle } from "./driving";
import { roadsNear, type Seg } from "./roads";
import { crashDamage } from "./playerStatus";
import { vehicleTelemetry, vehicleRuntime, playerYaw, drivenRender, readDriven } from "./refs";
import type { BodyPose } from "./suspension";
import { BoatVehicle } from "./Boats";
import { headlamps } from "./lampPool";
import { shoulderCamera } from "./playerCamera";
import { swallowed } from "./nearFade";
export { vehicleTelemetry };

export function Vehicles() { const vehicles = useStore(s => s.vehicles); const selfId = useStore(s => s.selfId); useFrame((_, dt) => { beat.value = (beat.value + Math.min(dt, 0.1)) % 1000; }); return <>{Object.values(vehicles).map(v => SPECS[v.kind].cls === "boat" ? <BoatVehicle key={v.id} snap={v} /> : SPECS[v.kind].cls === "air" ? <Khatola key={v.id} snap={v} /> : <Vehicle key={v.id + ":" + (v.driver === selfId)} snap={v} />)}</>; }
/** What is left of a vehicle, kept in the save as a share of new. */
const partsOf = (id: string) => useStore.getState().game.vehicleHealth[id] ?? { engine: 100, body: 100 };
/** One of the city's own vehicles, or one she bought, turns up again where it belongs once she has gone. */
function comeBackLater(snap: VehicleSnapshot, home: { p: VehicleSnapshot["p"]; q: VehicleSnapshot["q"] }) { const wait = () => { const s = useStore.getState(), me = s.players.solo?.p; if (!s.connected) return; if (!me || Math.hypot(me[0] - home.p[0], me[2] - home.p[2]) < 70) { setTimeout(wait, 8000); return; } const vehicleHealth = { ...s.game.vehicleHealth }; delete vehicleHealth[snap.id]; s.set({ game: { ...s.game, vehicleHealth }, vehicles: { ...s.vehicles, [snap.id]: { ...snap, p: home.p, q: home.q, v: 0, driver: undefined } } }); }; setTimeout(wait, 35000); }

/** The driven vehicle steers itself from the live state, so a new position in the store is no reason to draw it all again. */
const Vehicle = memo(OneVehicle, (a, b) => a.snap === b.snap || (a.snap.id === b.snap.id && a.snap.driver === b.snap.driver && !!b.snap.driver));
function OneVehicle({ snap }: { snap: VehicleSnapshot }) {
  const body = useRef<RapierRigidBody>(null); const vis = useRef<THREE.Group>(null); const selfId = useStore(s => s.selfId); const isDriver = snap.driver === selfId;
  const initialPose = useRef({ p: snap.p, q: snap.q });
  const { world, rapier } = useRapier();
  const speed = useRef(0); const steer = useRef(0); const yaw = useRef(yawFromQuaternion(snap.q)); const spec = SPECS[snap.kind]; const color = snap.color ?? VEHICLE_SPAWNS.find(s => s.id === snap.id)?.color ?? 0xffffff;
  const pose = useRef<BodyPose>({ pitch: 0, roll: 0, x: 0, y: 0 }); const riders = useRef<THREE.Group>(null);
  const lastHorn = useRef(0), over = useRef(false); const q = useMemo(() => new THREE.Quaternion(), []); const state = useRef<VehicleVisualState>({ speed: 0, steer: 0, brake: false }); const slip = useRef(0); const yawRate = useRef(0); const indicator = useRef<-1 | 0 | 1 | 2>(0); const lastSkid = useRef(0); const surfaceRef = useRef(1); const drift = useRef({ score: 0, until: 0 });
  const siren = useRef(false), odo = useRef(0), roll = useRef({ v: isDriver ? 0 : snap.v, yaw: yawFromQuaternion(snap.q) }), shell = useRef<Shell | null>(null), told = useRef(0);
  // known to shots, blasts and other cars for as long as it stands
  useEffect(() => {
    const full = toughness(snap.kind), at = snap.p, home = VEHICLE_SPAWNS.find(v => v.id === snap.id); const c: Shell = { id: snap.id, kind: snap.kind, color, x: at[0], y: at[1] - spec.size[1] / 2, z: at[2], yaw: yaw.current, halfW: spec.size[0] / 2, halfL: spec.size[2] / 2, tall: spec.size[1], hp: (full * partsOf(snap.id).engine) / 100 + 0.01, full, fuse: null, mine: isDriver, by: "them",
      knock: (_d, dx, dz, shove) => { const s = useStore.getState(), h = s.game.vehicleHealth[snap.id] ?? { engine: 100, body: 100 }, engine = Math.max(0, Math.min(100, (c.hp / full) * 100)); s.set({ game: { ...s.game, vehicleHealth: { ...s.game.vehicleHealth, [snap.id]: { engine, body: Math.max(0, Math.min(h.body, h.body - (_d / full) * 60)) } } } }); if (isDriver && shove > 1.5) { shunt.slip += (dx * Math.cos(yaw.current) - dz * Math.sin(yaw.current)) * shove; shunt.speed += (dx * Math.sin(yaw.current) + dz * Math.cos(yaw.current)) * shove * 0.6; shunt.turn += (Math.random() - 0.5) * shove * 0.12; } if (isDriver && c.fuse !== null && performance.now() - told.current > 6000) { told.current = performance.now(); s.toast(tl("गाड़ी में आग! कूद जाओ! (F)", "It's on fire! Jump out! (F)"), "error"); } },
      gone: () => { const s = useStore.getState(), vehicles = { ...s.vehicles }, was = vehicles[snap.id]; delete vehicles[snap.id]; const inside = s.inVehicle === snap.id; if (inside && !runtime.god) knockOut(); useStore.getState().set({ vehicles, ...(inside ? { inVehicle: undefined, seat: undefined, vehicleTransition: undefined } : {}), lastVehicle: s.lastVehicle === snap.id ? undefined : s.lastVehicle }); if (was && !was.taken) comeBackLater({ ...was, driver: undefined }, home ? { p: [home.p[0], VEHICLE_HEIGHT[home.kind] / 2 + 0.08, home.p[1]], q: [0, Math.sin(home.ry / 2), 0, Math.cos(home.ry / 2)] } : initialPose.current); } };
    shell.current = c; shells.set(snap.id, c); return () => { if (shells.get(snap.id) === c) shells.delete(snap.id); };
  }, [isDriver, snap.id, snap.kind]); // eslint-disable-line react-hooks/exhaustive-deps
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
      const lv = rb.linvel(), up = runtime.moon ? 11 : 6.5; if (lv.y > up) { lv.y = up; rb.setLinvel(lv, true); } // no knock sends her into the sky
      const actual = lv.x * Math.sin(yaw.current) + lv.z * Math.cos(yaw.current);
      const impact = Math.abs(speed.current) - Math.abs(actual);
      if (impact > 3.5 && Math.abs(speed.current) > 4) {
        const t0 = rb.translation(), giant = snap.kind === "monster", other = ram(snap.id, t0.x, t0.z, yaw.current, speed.current, spec.size[2] / 2, giant); sfx.crash(Math.min(1, impact / 12)); const c = shell.current; if (c && !runtime.god) { const vh = partsOf(snap.id), lost = Math.max(0, impact - 6) * (other ? 0.9 : 1.2) * (giant ? 0.05 : 1); c.hp -= (lost / 100) * c.full; if (c.hp <= 0 && c.fuse === null) { c.fuse = 5.5; s.toast(tl("इंजन में आग! कूद जाओ! (F)", "The engine is on fire! Jump out! (F)"), "error"); } const g = useStore.getState().game; /* the blow may have been counted in it just now */ s.set({ game: { ...g, vehicleHealth: { ...g.vehicleHealth, [snap.id]: { body: Math.max(0, vh.body - Math.round(impact * 1.8)), engine: Math.max(0, Math.min(100, (c.hp / c.full) * 100)) } } } }); }
        shoulderCamera.jolt(Math.min(1, 0.25 + impact * 0.05)); if (!giant) hurtPlayer(crashDamage(impact), "crash"); if (giant && other) speed.current = lv.x * Math.sin(yaw.current) + lv.z * Math.cos(yaw.current) + impact * 0.55; if (Math.abs(impact) > 7) for (let i = 0; i < 3; i++) mark({ kind: "metal", x: t0.x + Math.sin(yaw.current) * spec.size[2] * 0.5, y: 0.7, z: t0.z + Math.cos(yaw.current) * spec.size[2] * 0.5, dx: -Math.sin(yaw.current), dy: 0.5, dz: -Math.cos(yaw.current), power: 1 }); }
      const p0 = rb.translation(); const onRoad = roadsNear(p0.x, p0.z, 30).some(r => distToSeg(p0.x, p0.z, r) < r.w / 2 + 2.6); surfaceRef.current = onRoad ? 1 : 0.72;
      const vh = s.game.vehicleHealth[snap.id]; const engineK = vh ? 0.55 + 0.45 * vh.engine / 100 : 1; const hot = input.sprint && !paused && fwd > 0 && (snap.kind === "rocketauto" || snap.kind === "supercar"), base = engineK < 1 ? { ...spec, max: spec.max * engineK, accel: spec.accel * (0.6 + 0.4 * engineK) } : spec, effSpec = hot ? { ...base, max: base.max * (snap.kind === "rocketauto" ? 1.6 : 1.25), accel: base.accel * 1.8 } : base;
      if (hot) { const back = -spec.size[2] / 2 - 0.05, sn = Math.sin(yaw.current), cs = Math.cos(yaw.current), t1 = rb.translation(); for (const side of [-1, 1]) if (Math.random() < 0.7) mark({ kind: "burn", x: t1.x + sn * back + cs * side * (snap.kind === "rocketauto" ? 0.86 : 0.2), y: t1.y - spec.size[1] / 2 + (snap.kind === "rocketauto" ? 0.78 : 0.42), z: t1.z + cs * back - sn * side * (snap.kind === "rocketauto" ? 0.86 : 0.2), dx: 0, dy: 0, dz: 0, power: snap.kind === "rocketauto" ? 0.35 : 0.02 }); }
      const turn = scrape({ speed: speed.current, slip: slip.current }, actual, lv.x * Math.cos(yaw.current) - lv.z * Math.sin(yaw.current), dt); if (turn) yaw.current += turn; const left = turn ? lv.x * Math.sin(yaw.current) + lv.z * Math.cos(yaw.current) : actual;
      if (turn && Math.abs(actual) > 5) { // sparks and a screech where metal runs along stone
        const c1 = rb.translation(), sn = Math.sin(yaw.current), cs = Math.cos(yaw.current), way = Math.sign(actual), wall = Math.sign(turn) * way; if (Math.random() < 0.4) mark({ kind: "metal", x: c1.x + sn * way * spec.size[2] * 0.42 - cs * wall * spec.size[0] * 0.5, y: c1.y - spec.size[1] * 0.1, z: c1.z + cs * way * spec.size[2] * 0.42 + sn * wall * spec.size[0] * 0.5, dx: -sn * way, dy: 0.5, dz: -cs * way, power: 0.5 }); if (performance.now() - lastSkid.current > 260) { lastSkid.current = performance.now(); sfx.skid(Math.min(0.7, Math.abs(actual) / 26)); } }
      const next = stepDriving({ speed: speed.current, steer: steer.current, yaw: yaw.current, slip: slip.current, yawRate: yawRate.current }, effSpec, { throttle: fwd, steer: st, brake: false, handbrake, surface: surfaceRef.current * weatherNow.grip, noSlide: spec.cls === "two" || spec.cls === "pedal" }, left, dt);
      if (vehicleImpulse.scale !== 1) { next.speed *= vehicleImpulse.scale; vehicleImpulse.scale = 1; } // hit a person or a sapling
      if (shunt.slip || shunt.speed || shunt.turn) { next.slip = Math.max(-8, Math.min(8, (next.slip ?? 0) + shunt.slip)); next.speed += shunt.speed; next.yawRate = (next.yawRate ?? 0) + shunt.turn; shunt.slip = shunt.speed = shunt.turn = 0; } // rammed by somebody else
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
      if (sliding) { const c = Math.cos(yaw.current), n = Math.sin(yaw.current), rz = -spec.wheelBase / 2, hw = spec.size[0] / 2 - 0.15; for (const side of spec.cls === "two" ? [0] : [-1, 1]) skid(`${snap.id}:${side}`, p0.x + side * hw * c + rz * n, p0.z - side * hw * n + rz * c, spec.cls === "heavy" ? 0.32 : 0.2); const hard = Math.min(1.6, 0.5 + Math.abs(slip.current) * 0.16 + Math.abs(speed.current) * 0.02); for (const side of spec.cls === "two" ? [0] : [-1, 1]) if (Math.random() < 0.62) (weatherNow.wet > 0.4 ? spray : surfaceRef.current < 1 ? puff : tyre)(p0.x + side * hw * c + rz * n, p0.y - spec.size[1] / 2 + 0.03, p0.z - side * hw * n + rz * c, hard); }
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
      { const e = Math.sin(yaw.current), q = Math.cos(yaw.current), at = body.current?.translation(), h = at ? bumpAt(at.x + e * spec.wheelBase * 0.5, at.z + q * spec.wheelBase * 0.5) : 0; if (h > 0.03 && !over.current) { over.current = true; if (Math.abs(speed.current) > 5) { sfx.thud(Math.min(1, Math.abs(speed.current) / 22)); if (Math.abs(speed.current) > 11) slowCar(0.93); } } else if (h === 0) over.current = false; }
      sfx.engine(true, Math.abs(speed.current), spec.cls, kindEngine(snap.kind), Math.max(0, fwd)); vehicleTelemetry.speed = Math.abs(speed.current); vehicleTelemetry.kind = snap.kind; vehicleTelemetry.reverse = speed.current < -0.2; vehicleTelemetry.lat = next.lat ?? 0; vehicleTelemetry.indicator = indicator.current; vehicleTelemetry.name = VEHICLE_INFO[snap.kind].name;
      if ((handbrake && Math.abs(speed.current) > 6) || Math.abs(slip.current) > 1.2) { if (Math.random() < 0.3) puff(p.x - Math.sin(yaw.current) * spec.size[2] * 0.35, p.y - spec.size[1] / 2, p.z - Math.cos(yaw.current) * spec.size[2] * 0.35, 1.2); }
      // the wheels throw up what lies on a wet road
      if (weatherNow.wet > 0.35 && Math.abs(speed.current) > 6 && spec.cls !== "boat" && Math.random() < 0.4 * weatherNow.wet) { const c = Math.cos(yaw.current), n = Math.sin(yaw.current), side = spec.cls === "two" ? 0 : Math.random() < 0.5 ? -1 : 1, b = -spec.wheelBase / 2 - 0.35, hw = spec.size[0] / 2 - 0.15; spray(p.x + side * hw * c + b * n, p.y - spec.size[1] / 2 + 0.12, p.z - side * hw * n + b * c, 0.5 + Math.min(1.5, Math.abs(speed.current) / 14)); }
      if (surfaceRef.current < 1 && Math.abs(speed.current) > 4 && Math.random() < 0.25) puff(p.x - Math.sin(yaw.current) * spec.size[2] * 0.42 + (Math.random() - 0.5) * spec.size[0], p.y - spec.size[1] / 2, p.z - Math.cos(yaw.current) * spec.size[2] * 0.42, 1.6);
      if ((input.horn || once("KeyH")) && performance.now() - lastHorn.current > 600) { lastHorn.current = performance.now(); if (snap.kind === "policejeep") { siren.current = !siren.current; sfx.siren(siren.current); } else sfx.horn(); }
      stunt(dt, { x: p.x, z: p.z, y: p.y - spec.size[1] / 2, speed: speed.current, kind: snap.kind }); const mine = shell.current; if (mine) { mine.x = p.x; mine.y = p.y - spec.size[1] / 2; mine.z = p.z; mine.yaw = yaw.current; }
      odo.current += Math.abs(speed.current) * dt; if (odo.current > 200) { tally({ driven: Math.round(odo.current) }); odo.current = 0; }
      if (once("KeyR")) { const p0 = rb.translation(); rb.setTranslation({ x: p0.x, y: spec.size[1] / 2 + 0.6, z: p0.z }, true); rb.setLinvel({ x: 0, y: 0, z: 0 }, true); speed.current = 0; s.toast(tl("गाड़ी सीधी कर दी", "Vehicle reset")); }
      playerYaw.v = yaw.current; // Final QA: the minimap/full-map arrow froze at the last on-foot heading while driving
      void grip; void TWO_WHEELERS;
      const hl = s.settings.headlights ?? "auto"; const t = s.worldTime;
      state.current = { speed: speed.current, steer: steer.current, brake, accel: next.accel, lat: next.lat, siren: siren.current, indicator: indicator.current, lights: hl === "on" || (hl === "auto" && (t < 0.26 || t > 0.74)) };
    } else {
      // left while still rolling: it runs on until something stops it
      const q0 = roll.current; if (Math.abs(q0.v) > 0.3) { const t0 = rb.translation(), sn = Math.sin(q0.yaw), cs = Math.cos(q0.yaw), way = Math.sign(q0.v), hit = world.castRay(new rapier.Ray({ x: t0.x, y: t0.y - spec.size[1] * 0.15, z: t0.z }, { x: sn * way, y: 0, z: cs * way }), spec.size[2] / 2 + Math.abs(q0.v) * dt + 0.25, true, undefined, undefined, undefined, rb, k => !k.isSensor()); if (hit) { const v = Math.abs(q0.v); sfx.crash(Math.min(1, v / 14)); ram(snap.id, t0.x, t0.z, q0.yaw, q0.v, spec.size[2] / 2, false); const c = shell.current; if (c) { c.hp -= Math.max(0, v - 5) * 0.03 * c.full; if (c.hp <= 0 && c.fuse === null) c.fuse = 1.5; } q0.v = 0; } else q0.v -= Math.sign(q0.v) * Math.min(Math.abs(q0.v), 3.6 * dt); const nx = t0.x + sn * q0.v * dt, nz = t0.z + cs * q0.v * dt; rb.setNextKinematicTranslation({ x: nx, y: t0.y, z: nz }); state.current = { speed: q0.v, steer: 0, brake: false }; if (Math.abs(q0.v) <= 0.3) { const st0 = useStore.getState(), a = st0.vehicles[snap.id]; if (a) st0.set({ vehicles: { ...st0.vehicles, [snap.id]: { ...a, p: [nx, t0.y, nz], v: 0 } } }); initialPose.current = { p: [nx, t0.y, nz], q: snap.q }; } vehicleRuntime.set(snap.id, { x: nx, y: t0.y, z: nz, handle: rb.handle }); const c = shell.current; if (c) { c.x = nx; c.z = nz; } return; }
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
  useFrame(({ camera }) => {
    if (vis.current) vis.current.visible = isDriver || !swallowed(camera.position, snap.p[0], snap.p[1], snap.p[2], 2 * Math.atan2(snap.q[1], snap.q[3]), spec.size, 0.12);
    const r = riders.current; if (r) { r.position.set(pose.current.x, pose.current.y, 0); r.rotation.set(pose.current.pitch, 0, pose.current.roll); }
    if (isDriver && vis.current) { drivenRender.id = snap.id; drivenRender.o = vis.current; drivenRender.turn = 2.2; readDriven(snap.id); }
  });

  return (
    <>
      <RigidBody ref={body} key={isDriver ? "dyn" : "kin"} type={isDriver ? "dynamic" : "kinematicPosition"} colliders={false} position={[initialPose.current.p[0], Math.max(initialPose.current.p[1], spec.size[1] / 2 + 0.05), initialPose.current.p[2]]} quaternion={initialPose.current.q} mass={900} linearDamping={0} angularDamping={5} enabledRotations={[false, true, false]} ccd>
        {/* Arcade traction is controlled by driving.ts. Chassis-ground friction must not act as a brake;
            use Min so the road's default friction does not restore sliding drag. */}
        <RoundCuboidCollider args={[spec.size[0] / 2 - EDGE, spec.size[1] / 2 - EDGE, spec.size[2] / 2 - EDGE, EDGE]} collisionGroups={VEHICLE_GROUPS} friction={0} frictionCombineRule={rapier.CoefficientCombineRule.Min} restitution={0} />
        {/* The model is a child of the body, so the physics provider draws it at the pose interpolated between fixed
            60 Hz steps. Positioning it by hand inside the step (as before) moved it in whole-step jumps: on any frame
            that ran zero or two steps the car visibly stuttered against the smoothed camera. */}
        <group ref={vis}><VehicleMesh kind={snap.kind} color={color} state={state} poseRef={pose} />{isDriver && <Headlamps kind={snap.kind} state={state} />}<group ref={riders}><VehicleOccupants vehicle={snap} /></group></group>
      </RigidBody>
    </>
  );
}

/** Procedural vehicle mesh (original models in vehicleModels.tsx). Kept as the public name used by traffic and QA pages. */
export function VehicleMesh({ kind, color, state, wheelSpin, stoppedRef, poseRef }: { kind: VehicleKind; color: number; state?: React.RefObject<VehicleVisualState>; wheelSpin?: boolean; stoppedRef?: React.RefObject<boolean>; poseRef?: React.RefObject<BodyPose> }) {
  const night = useRef(false); useFrame(() => { const t = useStore.getState().worldTime; night.current = t < 0.24 || t > 0.76; });
  return <VehicleModel kind={kind} color={color} state={state} wheelSpin={wheelSpin} stoppedRef={stoppedRef} lightsRef={state ? undefined : night} poseRef={poseRef} />;
}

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

function kindEngine(kind: VehicleKind) { return kind === "supercar" ? "exotic" : kind === "monster" ? "monster" : kind === "rocketauto" ? "jet" : kind === "erickshaw" ? "electric" : kind === "cruiser" ? "thump" : kind === "sportbike" ? "rev" : kind === "auto" ? "putt" : "std"; }
/** Real light for the player's own vehicle only, thrown by the two beams of lampPool.tsx. */
const beam = new THREE.Vector3();
function Headlamps({ kind, state }: { kind: VehicleKind; state: React.RefObject<VehicleVisualState> }) {
  const at = useRef<THREE.Group>(null), [w, h, l] = SPECS[kind].size, two = SPECS[kind].cls === "two"; useEffect(() => () => { headlamps.power = 0; }, []);
  useFrame(() => { const g = at.current; if (!g) return; headlamps.power = state.current?.lights ? (two ? 38 : 56) : 0; if (!headlamps.power) return; g.updateWorldMatrix(true, false); for (const i of [0, 1]) { const x = two ? 0 : (i ? 1 : -1) * w * 0.3; headlamps.from[i].copy(beam.set(x, -h * 0.1, l / 2).applyMatrix4(g.matrixWorld)); headlamps.to[i].copy(beam.set(x * 1.4, -h / 2, l / 2 + 14).applyMatrix4(g.matrixWorld)); } });
  return <group ref={at} />;
}

/** Live drift score for the HUD (mutated in the physics step, read on an interval). */
export const driftHud = { score: 0, active: false };
function distToSeg(x: number, z: number, r: Seg) { const dx = r.b[0] - r.a[0], dz = r.b[1] - r.a[1]; const l2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - r.a[0]) * dx + (z - r.a[1]) * dz) / l2)); return Math.hypot(x - r.a[0] - t * dx, z - r.a[1] - t * dz); }
