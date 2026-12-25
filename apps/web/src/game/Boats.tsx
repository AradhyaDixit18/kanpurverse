"use client";
/**
 * Boats you can take out: a rowing boat with working oars and a motor boat with a real wake, on the Ganga and on Moti Jheel. They are
 * entered, left, saved and filmed like any other vehicle; boating.ts moves them, and they cannot leave the water.
 */
import { memo, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, interactionGroups, RigidBody, useBeforePhysicsStep, useRapier, type RapierRigidBody } from "@react-three/rapier";
import * as THREE from "three";
import { DEFAULT_FUEL_LEVEL, fuelBurn, fuelUses, VEHICLE_INFO, VEHICLE_SPAWNS, VEHICLE_SPECS, type Hold, type VehicleKind, type VehicleSnapshot } from "@kanpurverse/shared";
import { SHORE_GROUP } from "./Ganga";
import { WATER_Y } from "./water";
import { waterAt } from "./waterMap";
import { Mesher, modelMaterial } from "./mesher";
import { launch, rowBoat } from "./riverModels";
import { afloat, newBoat, oarPose, ride, stepBoat, type BoatSpec } from "./boating";
import { drivenRender, playerYaw, vehicleRuntime, vehicleTelemetry } from "./refs";
import { fuelLevels, fuelWarnings, updateFuelTelemetry } from "./fuelRuntime";
import { yawFromQuaternion } from "./driving";
import { VehicleOccupants } from "./Vehicles";
import { camYaw, gaze, input, once, pollKeys } from "./input";
import { net, vehicleCorrections } from "../net/client";
import { useStore } from "../state/store";
import { sfx } from "../audio/sfx";
import { sunNow } from "./skyTexture";
import { spray } from "./Dust";
import { Wake } from "./wake";
import { nightFactor } from "./NightLights";

export const BOATS: Partial<Record<VehicleKind, BoatSpec>> = { rowboat: { length: 6.2, beam: 1.7, top: VEHICLE_SPECS.rowboat.max, push: VEHICLE_SPECS.rowboat.accel, turn: 0.5, oars: true }, motorboat: { length: 5.2, beam: 2, top: VEHICLE_SPECS.motorboat.max, push: VEHICLE_SPECS.motorboat.accel, turn: 0.75, oars: false } };
/** The Ganga slides south-east past the city; the lake stands still. */
const STREAM: [number, number] = [0.13, 0.08];
/** Everything solid except the unseen walls that keep walkers out of the water. */
const SOLID = interactionGroups(0, Array.from({ length: 16 }, (_, i) => i).filter(i => i !== SHORE_GROUP));
const LOCK = { x: 0.84, y: 0.6, z: -0.36, inside: 0.7, outside: 2.25 };
const models = new Map<string, THREE.BufferGeometry>();
export const boatModel = (kind: VehicleKind, colour: number) => model(kind, colour);
function model(kind: VehicleKind, colour: number) { const key = kind + colour; let g = models.get(key); if (!g) { const k = new Mesher(); if (kind === "rowboat") { rowBoat(k, colour, 0xe8b52a, false); k.paint(0x6d6a63, 0.5, 0.6); for (const s of [-1, 1]) { k.cyl(s * LOCK.x, LOCK.y - 0.16, LOCK.z, 0.026, 0.2, 8); k.box(s * 0.5, 0.02, -0.6, 0.5, 0.05, 0.1, 0.01); } } else launch(k, colour); g = k.geometry(); models.set(key, g); } return g; }
let oarModel: THREE.BufferGeometry | null = null;
/** Loom towards -x (in the boat), blade towards +x, pivot at the rowlock. */
function oar() { if (oarModel) return oarModel; const k = new Mesher(); k.paint(0xa07a4c, 0.6); k.at([0, 0, 0], () => k.cyl(0, 0, 0, 0.027, LOCK.inside + LOCK.outside - 0.5, 10, 0.022, "x"), [0, 0, 0]); k.pos.forEach((_, i) => { if (i % 3 === 0) k.pos[i] += (LOCK.outside - 0.5 - LOCK.inside) / 2; }); k.paint(0x3a2c20, 0.8); k.cyl(-LOCK.inside + 0.1, 0, 0, 0.03, 0.2, 10, 0.03, "x"); k.paint(0xb3231d, 0.5); k.box(LOCK.outside - 0.32, 0, 0, 0.66, 0.02, 0.16, 0.008); k.paint(0xe9e4d6, 0.5); k.box(LOCK.outside - 0.12, 0, 0, 0.1, 0.024, 0.162, 0.008); return (oarModel = k.geometry()); }

const _w = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, "YXZ"), _q = new THREE.Quaternion();

export const BoatVehicle = memo(OneBoat, (a, b) => a.snap === b.snap || (a.snap.id === b.snap.id && a.snap.driver === b.snap.driver && !!b.snap.driver));
function OneBoat({ snap }: { snap: VehicleSnapshot }) {
  const { world, rapier } = useRapier(), kind = snap.kind, spec = BOATS[kind]!, H = VEHICLE_SPECS[kind].size[1], mine = useStore(s => s.selfId === snap.driver), colour = VEHICLE_SPAWNS.find(s => s.id === snap.id)?.color ?? 0x2f5f86;
  const body = useRef<RapierRigidBody>(null), hull = useRef<THREE.Group>(null), oars = useRef<(THREE.Mesh | null)[]>([]), boat = useRef(newBoat(snap.p[0], snap.p[2], yawFromQuaternion(snap.q))), clock = useRef(Math.random() * 60), told = useRef(0);
  const wake = useMemo(() => new Wake(spec.length, spec.beam), [spec]), box = useMemo(() => new rapier.Cuboid(spec.beam / 2 - 0.05, 0.12, spec.length * 0.46), [rapier, spec]); useEffect(() => () => wake.dispose(), [wake]);
  // the rower's hands follow the looms; one object, changed in place every frame
  const hold = useMemo<Hold>(() => ({ lean: 0, hands: [[0, 0, 0], [0, 0, 0]], feet: [[0, 0, 0], [0, 0, 0]] }), []);
  useEffect(() => { if (!mine) return; return () => { sfx.engine(false); vehicleTelemetry.kind = ""; }; }, [mine]); useEffect(() => () => { vehicleRuntime.delete(snap.id); }, [snap.id]);
  useBeforePhysicsStep(() => {
    const rb = body.current, b = boat.current; if (!rb) return; const dt = world.timestep, s = useStore.getState(); clock.current += dt;
    const fix = vehicleCorrections.get(snap.id); if (fix) { vehicleCorrections.delete(snap.id); Object.assign(b, newBoat(fix.p[0], fix.p[2], yawFromQuaternion(fix.q))); }
    if (mine) {
      pollKeys(); const halted = s.paused || !!s.dialogue || !!s.cutscene || !!s.credits, level = fuelLevels.get(snap.id) ?? DEFAULT_FUEL_LEVEL, dry = fuelUses(kind) && level <= 0, throttle = halted || dry ? 0 : input.fwd, steer = halted ? 0 : input.right, pool = waterAt(b.x, b.z);
      const clear = (x: number, z: number, yaw: number) => { if (!afloat(spec, x, z, yaw, (px, pz) => !!waterAt(px, pz))) return false; let hit = false; world.intersectionsWithShape({ x, y: 0.42, z }, { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, box, () => { hit = true; return false; }, undefined, SOLID, undefined, rb, c => !c.isSensor()); return !hit; }, afloatNow = clear(b.x, b.z, b.yaw);
      const bump = stepBoat(b, spec, { throttle, steer }, dt, (x, z, yaw) => (afloatNow ? clear(x, z, yaw) : !!waterAt(x, z)), pool?.river ? STREAM : undefined); if (bump > 1.2) sfx.crash(Math.min(0.7, bump / 9));
      if (fuelUses(kind)) { const left = halted ? level : Math.max(0, level - fuelBurn(kind, Math.abs(b.u) * dt, throttle, Math.abs(b.u) < 0.5 ? dt : 0)); fuelLevels.set(snap.id, left); fuelWarnings(snap.id, kind, left); updateFuelTelemetry(kind, left, b.x, b.z); } else updateFuelTelemetry(kind, level, b.x, b.z);
      sfx.engine(!spec.oars, Math.abs(b.u) * 1.6, "boat", "putt", Math.max(0, throttle)); if (spec.oars && b.effort > 0.3) { const pull = b.stroke < 0.1; if (pull && told.current === 0) { told.current = 1; sfx.oar(); } else if (!pull) told.current = 0; }
      vehicleTelemetry.speed = Math.abs(b.u); vehicleTelemetry.kind = kind; vehicleTelemetry.reverse = b.u < -0.2; vehicleTelemetry.indicator = 0; vehicleTelemetry.name = VEHICLE_INFO[kind].name; playerYaw.v = b.yaw; if (input.horn || once("KeyH")) { if (!spec.oars) sfx.horn(); }
      if (!s.settings.reduceMotion && Math.abs(b.u) > 1 && performance.now() - gaze.last > 1100) { let d = b.yaw + Math.PI - camYaw.v; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; camYaw.v += d * (1 - Math.exp(-dt * 1.3)); } net.sendVehicle(snap.id, [b.x, H / 2 + 0.05, b.z], [0, Math.sin(b.yaw / 2), 0, Math.cos(b.yaw / 2)], b.u);
    } else { b.effort *= 1 - Math.min(1, dt * 3); b.u *= 1 - Math.min(1, dt); }
    const r = ride(b, spec, clock.current); _q.setFromEuler(_e.set(r.pitch, b.yaw, r.roll)); rb.setNextKinematicTranslation({ x: b.x, y: WATER_Y + H / 2 + r.y, z: b.z }); rb.setNextKinematicRotation(_q); vehicleRuntime.set(snap.id, { x: b.x, y: WATER_Y + H / 2 + r.y, z: b.z, handle: rb.handle });
  });
  useFrame((_, dt) => {
    const b = boat.current, g = hull.current; if (!g) return; if (mine) { g.getWorldPosition(_w); drivenRender.id = snap.id; drivenRender.x = _w.x; drivenRender.y = _w.y; drivenRender.z = _w.z; drivenRender.at = performance.now(); }
    const step = Math.min(dt, 0.1), k = nightFactor(); wake.light.copy(sunNow.value).multiplyScalar(0.24).addScalar(0.13 * (1 - k) + 0.012); wake.update(step, b.x, b.z, b.yaw, b.u, spec.oars ? 11 : 8);
    if (!spec.oars && b.u > 5.5 && (told.current -= step * b.u) < 0) { told.current = 1.1; const s = Math.sin(b.yaw), c = Math.cos(b.yaw), side = Math.random() < 0.5 ? 1 : -1; spray(b.x + s * 1.3 + c * side * 0.95, WATER_Y + 0.1, b.z + c * 1.3 - s * side * 0.95, b.u / 9); spray(b.x - s * 3 + (Math.random() - 0.5) * 0.8, WATER_Y + 0.05, b.z - c * 3 + (Math.random() - 0.5) * 0.8, b.u / 7); }
    if (!spec.oars) return; const o = oarPose(b.stroke, b.effort), working = !!snap.driver; for (const [i, side] of [1, -1].entries()) { const m = oars.current[i]; if (!m) continue; const sweep = working ? o.sweep : -1.32, dip = working ? o.dip : 0.02; m.rotation.set(0, side > 0 ? -sweep : Math.PI + sweep, -dip, "YXZ"); }
    // handle ends, seen from the rower, who faces the stern
    const p = 0.94, seat = [0, 0.24 - 0.42 * p, 0.02], cd = Math.cos(o.dip), reach = LOCK.inside - 0.08; [-1, 1].forEach((side, i) => { const hx = side * (LOCK.x - Math.cos(o.sweep) * cd * reach), hy = LOCK.y + Math.sin(o.dip) * reach, hz = LOCK.z - Math.sin(o.sweep) * cd * reach; hold.hands![i] = [-(hx - seat[0]) / p, (hy - seat[1]) / p, -(hz - seat[2]) / p]; hold.feet[i] = [(i ? -1 : 1) * 0.17, (0.08 - seat[1]) / p, 0.62 / p]; }); hold.lean = 0.12 + 0.42 * o.sweep;
  });
  return <><primitive object={wake.mesh} /><RigidBody ref={body} type="kinematicPosition" colliders={false} position={[snap.p[0], WATER_Y + H / 2, snap.p[2]]} quaternion={snap.q}><CuboidCollider args={[spec.beam / 2 - 0.08, 0.34, spec.length * 0.44]} position={[0, -0.05, 0]} />
    <group ref={hull}><group position={[0, -H / 2, 0]}><mesh geometry={model(kind, colour)} material={modelMaterial(true)} castShadow receiveShadow />{spec.oars && [1, -1].map((side, i) => <mesh key={side} ref={m => { oars.current[i] = m; }} geometry={oar()} material={modelMaterial(true)} position={[side * LOCK.x, LOCK.y, LOCK.z]} castShadow />)}</group>
      <VehicleOccupants vehicle={snap} hold={spec.oars ? hold : undefined} /></group></RigidBody></>;
}
