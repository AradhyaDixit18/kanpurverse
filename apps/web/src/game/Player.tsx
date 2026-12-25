"use client";
/** Local player: Rapier kinematic character controller + third-person camera with collision + interaction probe + network send. */
import { useEffect, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { RigidBody, CapsuleCollider, useRapier, useBeforePhysicsStep, type RapierRigidBody } from "@react-three/rapier";
import * as THREE from "three";
import { SPAWN_POINT, SETS, NPCS, LANDMARKS, MISSIONS, VEHICLE_SPECS, VEHICLE_INFO, vehicleSeatPose, vehicleLocalToWorld, vehicleYaw, STREET, type AnimState } from "@kanpurverse/shared";
import { Avatar } from "./Avatar";
import { locomotion } from "./HumanAvatar";
import { input, pollKeys, once, consumeLook, consumeZoom, clearOnce, camYaw } from "./input";
export { camYaw };
import { useStore, tl } from "../state/store";
import { stepStamina, runtime, fallDamage, FALL } from "./playerStatus";
import { hurtPlayer, attack, cycleWeapon, reload, equippedWeapon, enemies } from "./combatRuntime";
import { SHOPS, shopCounterPoint } from "@kanpurverse/shared";
import { net, correction } from "../net/client";
import { sfx } from "../audio/sfx";
import { puff } from "./Dust";
import { findClearVehicleExit } from "./vehicleExit";
import { CHARACTER, createCharacterController, moveCharacter, turnLean, placeCharacter, cameraClampDistance, embeddedLift, stepVelocity, EMBED_PROBE } from "./characterPhysics";
import { npcPositions, vehicleRuntime, playerPhysicsTelemetry, drivenRender, vehicleTelemetry, playerMotion, metroStops } from "./refs";
import { stepBoom, newBoom, chaseTarget } from "./chaseCamera";

/** Metres per second: a stroll (Alt or a light stick), out of breath, the normal jog, and a sprint. */
const WALK = 1.7, TIRED = 3, RUN = 4.8, SPRINT = 7.8, JUMP_V = 6.2, GRAV = -18;
import { playerPos as refPos, playerYaw, vehicleTelemetry as _vt } from "./refs";
void _vt;
/** Live player position as a Vector3 for 3D code; mirrored into refs.playerPos for UI code. */
export const playerPos = new THREE.Vector3(...SPAWN_POINT);
export { playerYaw };

export function Player() {
  const body = useRef<RapierRigidBody>(null); const vis = useRef<THREE.Group>(null);
  const { rapier, world } = useRapier(); const camScale = useRef(1); const { camera, gl, scene } = useThree();
  const anim = useRef<AnimState>("idle"); const vel = useRef({ x: 0, z: 0 }); const wasGrounded = useRef(true); const [animState, setAnimState] = useState<AnimState>("idle"); const seat = useStore(s => s.seat); const vy = useRef(0); const grounded = useRef(true); const emoteUntil = useRef(0); const stepT = useRef(0);
  const lastStreet = useRef(useStore.getState().streetAction?.at ?? -1);
  const controller = useRef<ReturnType<typeof world.createCharacterController> | null>(null);
  const appearance = useStore(s => s.appearance); const outfit = useStore(s => s.previewOutfit ?? s.game.outfit); const weapon = useStore(s => s.game.equipped); const inVehicle = useStore(s => s.inVehicle);
  const camTarget = useRef(new THREE.Vector3()); const rayDir = useRef(new THREE.Vector3()); const boom = useRef(newBoom());

  useEffect(() => { const c = createCharacterController(world); controller.current = c; return () => { world.removeCharacterController(c); }; }, [world]);

  useBeforePhysicsStep(() => {
    const dt = world.timestep; const s = useStore.getState(); const rb = body.current; const c = controller.current; if (!rb || !c) return;
    pollKeys();
    const consumePressed = once("KeyG"), spitPressed = once("KeyV");
    const action = s.streetAction; const elapsed = action ? performance.now() - action.at : Infinity;
    const consuming = action?.action === "consume" && elapsed < STREET.consumeMs;
    const spitting = action?.action === "spit" && elapsed < 450;
    if (action?.action === "spit" && lastStreet.current !== action.at) { lastStreet.current = action.at; window.dispatchEvent(new CustomEvent("kv:spit")); }
    if (consuming && lastStreet.current !== action?.at) { lastStreet.current = action!.at; sfx.packet(); vel.current = { x: 0, z: 0 }; }
    const paused = s.paused || !!s.dialogue || !!s.cutscene || !!s.credits || !!s.shop || !!s.metro || !!s.dead || consuming || spitting; const sens = s.settings.sensitivity * (s.settings.invertY ? -1 : 1);
    // camera orbit
    const look = consumeLook(); if (!paused) { camYaw.v -= look.dx * 0.0025 * s.settings.sensitivity; camYaw.pitch = THREE.MathUtils.clamp(camYaw.pitch + look.dy * 0.0025 * sens, -0.6, 1.1); }
    camYaw.dist = THREE.MathUtils.clamp(camYaw.dist + consumeZoom() * 0.6, 2.5, 12);
    if (once("KeyC") && !paused) { camYaw.mode = ((camYaw.mode + 1) % 4) as 0 | 1 | 2 | 3; camYaw.dist = [6, 3.5, 11, 0.3][camYaw.mode]; camYaw.pitch = [0.25, 0.15, 0.45, 0.05][camYaw.mode]; s.toast(["Camera: normal", "Camera: close", "Camera: far", "Camera: first person"][camYaw.mode]); }
    camYaw.lookBack = input.lookBackHeld;

    // Occupants are represented by the vehicle, never by a colliding capsule inside its chassis.
    rb.collider(0).setEnabled(!s.inVehicle);
    if (s.inVehicle) { // vehicle handles position; keep avatar hidden/in car
      const v = s.vehicles[s.inVehicle]; const live = vehicleRuntime.get(s.inVehicle);
      if (v) { const p = live ?? { x: v.p[0], y: v.p[1], z: v.p[2] }; playerPos.set(p.x, p.y, p.z); refPos.set(p.x, p.y, p.z); rb.setNextKinematicTranslation({ x: p.x, y: p.y + 0.3, z: p.z }); }
      if ((once("KeyF") || once("KeyE")) && !paused && !s.vehicleTransition && v) {
        const vehicleBody = live ? world.getRigidBody(live.handle) : null;
        const pos = vehicleBody?.translation(), rot = vehicleBody?.rotation();
        const actual = pos && rot ? { ...v, p: [pos.x, pos.y, pos.z] as [number, number, number], q: [rot.x, rot.y, rot.z, rot.w] as [number, number, number, number] } : v;
        if (v.v > 1) s.toast(tl("पहिले गाड़ी रोको, फिर उतरो।", "Stop the vehicle before getting out."), "error");
        else {
          const p = findClearVehicleExit(world, rapier, actual, s.seat ?? "driver", rb, vehicleBody ?? undefined);
          if (p) { s.set({ vehicleTransition: "exiting" }); net.send({ t: "vehicle.exit", p }); }
          else s.toast(tl("इहाँ से उतरने की जगह नहीं है। गाड़ी खुली जगह ले चलो।", "No clear exit. Move the vehicle to an open space."), "error");
        }
      }
      if (animState !== (seat === "driver" ? "drive" : "sit")) setAnimState(seat === "driver" ? "drive" : "sit");
      if (vis.current) vis.current.visible = false;
      return;
    }

    // Apply authoritative exits/corrections before solving movement from the capsule's position.
    if (correction.p) {
      const p = correction.p; correction.p = null;
      placeCharacter(world, rb, p);
      vel.current.x = 0; vel.current.z = 0; vy.current = 0;
    }
    if (!paused && grounded.current) { if (consumePressed) net.send({ t: "street.consume" }); else if (spitPressed) net.send({ t: "street.spit" }); }
    // movement relative to camera yaw
    let mx = 0, mz = 0; const fwd = paused ? 0 : input.fwd, right = paused ? 0 : input.right;
    if (fwd || right) { const len = Math.hypot(fwd, right) || 1; const f = fwd / len, r = right / len; const cy = camYaw.v; mx = -Math.sin(cy) * f + Math.cos(cy) * r; mz = -Math.cos(cy) * f - Math.sin(cy) * r; }
    const moving = !!(mx || mz); const st = stepStamina(runtime, input.sprint, moving, dt); runtime.stamina = st.stamina; runtime.exhausted = st.exhausted; runtime.sinceSprint = st.sinceSprint;
    const speed = st.sprinting ? SPRINT : (Math.hypot(fwd, right) > 0.75 ? (input.walk ? WALK : runtime.exhausted ? TIRED : RUN) : WALK);
    if (moving) { playerYaw.v = Math.atan2(mx, mz); emoteUntil.current = 0; }
    // gravity / jump
    if (grounded.current && once("Space") && !paused) { vy.current = JUMP_V; grounded.current = false; sfx.step(); }
    vy.current += GRAV * dt;
    // smooth acceleration/deceleration so starts, stops and turns don't snap
    const from = rb.translation(); vel.current = stepVelocity(vel.current, { x: mx * speed, z: mz * speed }, grounded.current, dt);
    const desired = { x: vel.current.x * dt, y: vy.current * dt, z: vel.current.z * dt };
    const impactVy = vy.current; const result = moveCharacter(rb, c, desired); const np = result.next;
    if (result.grounded && !grounded.current && impactVy < -FALL.safeSpeed) hurtPlayer(fallDamage(-impactVy), "fall");
    grounded.current = result.grounded; if (grounded.current && vy.current < 0) vy.current = -0.5;
    if (np.y < 0.3) { np.y = 2.2; vy.current = 0; } // never let the capsule sink below the ground plane (e.g. after a world reload)
    { // Release QA: city colliders stream in after a load, so she could already be standing at y≈0 when a 0.4 m platform's collider
      // appeared around her (knee-deep). Probe down from just above her feet and step up onto any walkable top within reach.
      const feet = np.y - CHARACTER.feetOffset; const hit = world.castRay(new rapier.Ray({ x: np.x, y: feet + EMBED_PROBE, z: np.z }, { x: 0, y: -1, z: 0 }), EMBED_PROBE, true, undefined, undefined, undefined, rb);
      const lifted = embeddedLift(feet, hit ? hit.timeOfImpact : null); if (lifted !== null) { np.y = lifted + CHARACTER.feetOffset; if (vy.current < 0) vy.current = 0; }
    }
    rb.setNextKinematicTranslation(np); playerPos.set(np.x, np.y - 0.95, np.z);
    { // a wall takes the speed away, so she never runs on the spot
      const gone = Math.hypot(np.x - from.x, np.z - from.z) / dt; playerMotion.speed = Math.min(gone, SPRINT * 1.1);
      if (gone < Math.hypot(vel.current.x, vel.current.z) * 0.7) vel.current = { x: (np.x - from.x) / dt, z: (np.z - from.z) / dt };
    }
    if (process.env.NODE_ENV === "development") {
      const col = rb.collider(0); const shape = col.shape as { halfHeight?: number; radius?: number };
      Object.assign(playerPhysicsTelemetry, { bodyY: np.y, colliderY: col.translation().y, halfHeight: shape.halfHeight, radius: shape.radius, grounded: grounded.current });
    }
    // animation state
    const now = performance.now();
    const movingVis = Math.hypot(vel.current.x, vel.current.z) > 0.4;
    if (consuming) anim.current = elapsed < 650 ? "packet" : elapsed < 1250 ? "openpacket" : "consume"; else if (spitting) anim.current = "spit"; else if (emoteUntil.current > now) { /* keep emote */ } else if (!grounded.current) anim.current = vy.current > 0 ? "jump" : "fall"; else if (movingVis) anim.current = st.sprinting && moving ? "sprint" : Math.hypot(vel.current.x, vel.current.z) > WALK + 0.5 ? "run" : "walk"; else anim.current = "idle";
    if (moving && grounded.current) { stepT.current += dt * locomotion(playerMotion.speed).cadence * 2; if (stepT.current > 1) { stepT.current -= 1; sfx.step(); if (speed >= RUN) puff(playerPos.x, playerPos.y, playerPos.z, speed === SPRINT ? 1 : 0.6); } }
    if (grounded.current && !wasGrounded.current) { puff(playerPos.x, playerPos.y, playerPos.z, 1.4); sfx.step(); } wasGrounded.current = grounded.current;
    if (vis.current) { vis.current.position.copy(playerPos); const prev = vis.current.rotation.y; vis.current.rotation.y = lerpAngle(prev, playerYaw.v, 1 - Math.exp(-dt * 12)); let dyaw = vis.current.rotation.y - prev; while (dyaw > Math.PI) dyaw -= 2 * Math.PI; while (dyaw < -Math.PI) dyaw += 2 * Math.PI; vis.current.rotation.z = THREE.MathUtils.lerp(vis.current.rotation.z, turnLean(dyaw, dt, Math.hypot(vel.current.x, vel.current.z)), 1 - Math.exp(-dt * 12)); }
    const cam = camera as THREE.PerspectiveCamera; const wantFov = input.sprint && moving ? 68 : 60; if (Math.abs(cam.fov - wantFov) > 0.05) { cam.fov = THREE.MathUtils.lerp(cam.fov, wantFov, 1 - Math.exp(-dt * 4)); cam.updateProjectionMatrix(); }
    // emotes
    const em: [string, AnimState][] = [["Digit1", "wave"], ["Digit2", "dance"], ["Digit3", "laugh"], ["Digit4", "celebrate"], ["Digit5", "highfive"], ["Digit6", "sit"]];
    for (const [k, a] of em) if (once(k) && !paused) { anim.current = a; emoteUntil.current = now + 2500; net.send({ t: "emote", anim: a }); }
    // interaction probe
    probe(s, np);
    if ((once("KeyE") || once("KeyF")) && !paused) interact(s);
    if (!paused && once("KeyT")) cycleWeapon();
    if (!paused && once("KeyR")) reload();
    if (!paused && (once("Mouse0") || once("KeyK"))) {
      const w = equippedWeapon().def; const ranged = w?.cls === "ranged";
      const camDir = new THREE.Vector3(); camera.getWorldDirection(camDir);
      if (ranged) playerYaw.v = Math.atan2(camDir.x, camDir.z);
      else { // melee soft-lock: turn to the nearest standing enemy within reach + 1.5 m
        let best: { x: number; z: number; d: number } | null = null; const reachMax = (w?.range ?? 1.5) + 1.5;
        for (const e of enemies.values()) { if (e.knockedAt) continue; const d = Math.hypot(e.pos.x - playerPos.x, e.pos.z - playerPos.z); if (d < reachMax && (!best || d < best.d)) best = { x: e.pos.x, z: e.pos.z, d }; }
        if (best) playerYaw.v = Math.atan2(best.x - playerPos.x, best.z - playerPos.z);
      }
      const facing = new THREE.Vector3(Math.sin(playerYaw.v), 0, Math.cos(playerYaw.v));
      const origin = ranged ? camera.position.clone() : new THREE.Vector3(playerPos.x, playerPos.y + 1, playerPos.z);
      attack(origin, ranged ? camDir : facing, target => { const d = target.clone().setY(target.y + 1.2).sub(origin); const len = d.length(); const hit = world.castRay(new rapier.Ray(origin, d.normalize()), len, true, undefined, undefined, undefined, rb); return !!hit && hit.timeOfImpact < len - 0.8; });
      anim.current = ranged ? "shoot" : w ? "swing" : "punch"; emoteUntil.current = performance.now() + (ranged ? 260 : 480);
    }
    const self = s.selfId ? s.players[s.selfId] : undefined;
    if (s.selfId !== "solo" && self && Math.hypot(self.p[0] - np.x, self.p[2] - np.z) > 6) { rb.setNextKinematicTranslation({ x: self.p[0], y: self.p[1] + 0.95, z: self.p[2] }); playerPos.set(self.p[0], self.p[1], self.p[2]); }
    if (anim.current !== animState) setAnimState(anim.current);
    refPos.set(playerPos.x, playerPos.y, playerPos.z);
    net.sendState([playerPos.x, playerPos.y, playerPos.z], playerYaw.v, anim.current);

    if (s.settings.touch) clearOnce();
  });

  useFrame((_, dt) => {
    const s = useStore.getState();
    const vk = s.inVehicle ? s.vehicles[s.inVehicle]?.kind : undefined; const vs = vk ? VEHICLE_SPECS[vk].size : undefined;
    camScale.current += ((vs ? THREE.MathUtils.clamp(vs[2] / 3.6, 0.85, 2.6) : 1) - camScale.current) * (1 - Math.exp(-dt * 3));
    // Driving: follow the car where it is drawn (interpolated between physics steps), not the raw step position.
    placeCamera(camera, world, rapier, chaseTarget(playerPos, drivenRender, s.inVehicle, performance.now()), s.settings.reduceMotion ? 1 : 1 - Math.exp(-dt * (vs ? 7 : 12)), vs ? vs[1] * 0.75 + 0.55 : 1.6, dt);
  });

  function placeCamera(cam: THREE.Camera, w: typeof world, r: typeof rapier, target: { x: number; y: number; z: number }, smooth: number, h: number, dt: number) {
    camTarget.current.set(target.x, target.y + h, target.z);
    const store = useStore.getState(); const occupiedVehicle = store.inVehicle ? store.vehicles[store.inVehicle] : undefined;
    if (camYaw.mode === 3 && occupiedVehicle) {
      const live = vehicleRuntime.get(occupiedVehicle.id); const rb = live ? w.getRigidBody(live.handle) : null;
      const p = rb?.translation(), q = rb?.rotation(); const pose = vehicleSeatPose(occupiedVehicle.kind, store.seat ?? "driver");
      const position = p ? [p.x, p.y, p.z] : occupiedVehicle.p; const rotation = q ? [q.x, q.y, q.z, q.w] : occupiedVehicle.q;
      const eye = vehicleLocalToWorld(position, vehicleYaw(rotation), pose.eye);
      camTarget.current.set(...eye);
    }
    const yawEff = camYaw.v + (camYaw.lookBack ? Math.PI : 0);
    const dir = rayDir.current.set(Math.sin(yawEff) * Math.cos(camYaw.pitch), Math.sin(camYaw.pitch), Math.cos(yawEff) * Math.cos(camYaw.pitch));
    let dist = camYaw.mode === 3 ? camYaw.dist : camYaw.dist * camScale.current;
    const occupied = useStore.getState().inVehicle; const vehicleHandle = occupied ? vehicleRuntime.get(occupied)?.handle : undefined;
    const ray = new r.Ray(camTarget.current, dir); const hit = w.castRay(ray, dist, true, undefined, undefined, undefined, body.current ?? undefined, collider => collider.parent()?.handle !== vehicleHandle);
    // Final QA: a 0.8 m floor pushed the camera through a wall right behind her (the view showed only the wall).
    // Chase camera: a continuous boom (no teleport, brief roadside obstructions ignored while moving). See chaseCamera.ts.
    if (occupied && camYaw.mode !== 3) {
      const before = boom.current.dist; boom.current = stepBoom(boom.current, dist, hit ? hit.timeOfImpact : null, dt, Math.abs(vehicleTelemetry.speed));
      const closing = boom.current.dist < before - 1e-4; const wantV = camTarget.current.clone().addScaledVector(dir, boom.current.dist);
      cam.position.lerp(wantV, closing ? Math.max(smooth, 1 - Math.exp(-dt * 14)) : smooth); cam.lookAt(camTarget.current); return;
    }
    boom.current.dist = dist; boom.current.blockedFor = 0;
    const blocked = !!hit && hit.timeOfImpact < dist; if (blocked) dist = cameraClampDistance(hit!.timeOfImpact);
    const want = camTarget.current.clone().addScaledVector(dir, dist);
    if (camYaw.mode === 3) { cam.position.copy(camTarget.current).addScaledVector(dir, 0.0001); cam.lookAt(camTarget.current.clone().addScaledVector(dir, -10)); if (vis.current) vis.current.visible = false; return; } else if (vis.current && !inVehicle) vis.current.visible = dist > 0.75; // camera clamped right against her by a wall: hide her rather than render the inside of her head
    if (blocked && want.distanceToSquared(camTarget.current) < cam.position.distanceToSquared(camTarget.current)) cam.position.copy(want); else cam.position.lerp(want, smooth); cam.lookAt(camTarget.current);
  }
  function probe(s: ReturnType<typeof useStore.getState>, p: { x: number; z: number }) {
    let best: typeof s.nearby | undefined; let bd = 3.2;
    for (const n of NPCS) { const q = npcPositions.get(n.id) ?? { x: n.path[0][0], z: n.path[0][1] }; const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; best = { kind: "npc", id: n.id, label: s.settings.lang === "english" ? `Talk to ${n.name}` : `${n.nameHi} से बात करो` }; } }
    for (const v of Object.values(s.vehicles)) { const d = Math.hypot(v.p[0] - p.x, v.p[2] - p.z); if (d < (VEHICLE_SPECS[v.kind].cls === "boat" ? 5.9 : Math.max(bd, 4.5)) && !best) { bd = d; best = { kind: "vehicle", id: v.id, label: v.driver ? (s.settings.lang === "english" ? "Ride along" : "सवारी बनो") : (s.settings.lang === "english" ? `${VEHICLE_SPECS[v.kind].cls === "boat" ? "Take out" : "Drive"} the ${VEHICLE_INFO[v.kind].name} (${VEHICLE_INFO[v.kind].cls})` : `${VEHICLE_INFO[v.kind].nameHi} चलाओ (${VEHICLE_INFO[v.kind].clsHi})`) }; } }
    const m = s.mission; if (m && (m.def.kind === "photo" || m.def.kind === "social")) { const cp = m.def.checkpoints[m.index]; if (cp && Math.hypot(cp[0] - p.x, cp[1] - p.z) < m.def.radius) best = { kind: "checkpoint", id: m.def.id, label: m.def.id === "laddoo_chakkar" ? (s.settings.lang === "english" ? "Story action" : "कहानी आगे बढ़ाओ") : m.def.kind === "photo" ? (s.settings.lang === "english" ? "Take photo" : "फ़ोटो लो") : (s.settings.lang === "english" ? "Sit together" : "साथ बैठो") }; }
    if (!best) { for (const l of LANDMARKS) if (l.kind !== "park" && l.kind !== "ghat" && Math.hypot(l.p[0] - p.x, l.p[1] - p.z) < Math.min(l.r, 12) + 2) { best = { kind: "landmark", id: l.id, label: s.settings.lang === "english" ? l.name : l.nameHi }; break; } }
    for (const sh of SHOPS) { const [cx, cz] = shopCounterPoint(sh); if (Math.hypot(cx - p.x, cz - p.z) < 2.2) best = { kind: "shop", id: sh.id, label: s.settings.lang === "english" ? `Talk to ${sh.keeper.name}` : `${sh.keeper.nameHi} से बात करो` }; }
    for (const st of metroStops) if (Math.hypot(st.p[0] - p.x, st.p[1] - p.z) < 3.6) best = { kind: "metro", id: st.id, label: s.settings.lang === "english" ? `Take the metro from ${st.name}` : `${st.nameHi} से मेट्रो पकड़ो` };
    if (Math.hypot(p.x - SETS.rest.x - 1, p.z - SETS.rest.z + 2.7) < 3) best = {kind:"checkpoint",id:"safehouse",label:"विश्राम / Save & heal"};
    if (best?.id !== s.nearby?.id || best?.label !== s.nearby?.label) s.set({ nearby: best });
  }
  function interact(s: ReturnType<typeof useStore.getState>) {
    const n = s.nearby; if (!n) return;
    if(n.id === "safehouse") { s.set({health:100}); if(net.save()) s.toast("सुरक्षित · Game saved", "reward"); return; }
    if (n.kind === "metro") { s.set({ metro: n.id }); sfx.ui(); if (document.pointerLockElement) document.exitPointerLock(); return; }
    if (n.kind === "shop") { s.set({ shop: n.id }); if (document.pointerLockElement) document.exitPointerLock(); return; }
    if (n.kind === "npc") { s.set({ dialogue: { npc: n.id, lineId: "" } }); if (document.pointerLockElement) document.exitPointerLock(); }
    else if (n.kind === "vehicle") { if (s.vehicleTransition) return; s.set({ vehicleTransition: "entering" }); const v = s.vehicles[n.id]; net.send({ t: "vehicle.enter", id: n.id, seat: v?.driver ? "passenger" : "driver" }); sfx.doorOpen(); }
    else if (n.kind === "checkpoint" && s.mission) { net.send({ t: "mission.checkpoint", id: s.mission.def.id, index: s.mission.index, p: [playerPos.x, playerPos.y, playerPos.z] }); if (s.mission.def.kind === "photo") { sfx.camera(); s.set({ toasts: s.toasts }); flash(); } }
    else if (n.kind === "landmark") { const l = LANDMARKS.find(x => x.id === n.id)!; s.toast(s.settings.lang === "english" ? l.blurb : l.blurbHi); if (n.id === "naveen_market" || n.id === "garage") s.set({ paused: true, screen: "play" }); if (n.id === "naveen_market") window.dispatchEvent(new CustomEvent("kv:shop")); if (n.id === "garage") window.dispatchEvent(new CustomEvent("kv:garage")); }
    void MISSIONS;
  }
  useEffect(() => { gl.domElement.tabIndex = 0; }, [gl]);
  // QA hook (only when NEXT_PUBLIC_QA=1): lets automated browser tests teleport and read state. Server still validates speed, so
  // a teleport is followed by a server snap unless the test moves gradually; tests use small hops.
  useEffect(() => { if (process.env.NEXT_PUBLIC_QA !== "1") return; (window as unknown as { __kv?: unknown }).__kv = {
    pos: () => [playerPos.x, playerPos.y, playerPos.z], hop: (x: number, z: number) => { const rb = body.current; if (rb && world.getRigidBody(rb.handle) === rb) { /* never touch a body the world has already freed */ rb.setTranslation({ x, y: 1.95, z }, true); if (rb.isKinematic()) rb.setNextKinematicTranslation({ x, y: 1.95, z }); else { rb.setTranslation({ x, y: 1.95, z }, true); rb.setLinvel({ x: 0, y: 0, z: 0 }, true); } playerPos.set(x, 1, z); } }, // a dynamic body ignores kinematic targets
    state: () => { const s = useStore.getState(); return { screen: s.screen, players: Object.keys(s.players).length, nearby: s.nearby, mission: s.mission?.def.id, coins: s.profile?.coins, inVehicle: s.inVehicle, dialogue: s.dialogue, fps: s.fps }; },
    raw: () => scene, face: (yaw: number) => { camYaw.v = yaw; }, net: () => ({ ...net.status(), connected: useStore.getState().connected }),
    scene: () => { const by: Record<string, number> = {}; let meshes = 0, tris = 0; scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { meshes++; const n = m.name || m.geometry?.type || "?"; by[n] = (by[n] || 0) + 1; const idx = m.geometry?.getIndex(); tris += idx ? idx.count / 3 : (m.geometry?.getAttribute("position")?.count || 0) / 3; } }); return { meshes, tris: Math.round(tris), by, calls: gl.info.render.calls, groups: scene.children.map(c => c.name || c.type) }; } }; }, [scene, world, gl]);

  return (
    <>
      <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[SPAWN_POINT[0], SPAWN_POINT[1] + 1, SPAWN_POINT[2]]} enabledRotations={[false, false, false]}>
        <CapsuleCollider args={[CHARACTER.halfHeight, CHARACTER.radius]} />
      </RigidBody>
      <group ref={vis} visible={!inVehicle}><Avatar appearance={appearance} anim={animState} protagonist outfit={outfit} weapon={weapon} motion={playerMotion} /></group>
    </>
  );
}
function lerpAngle(a: number, b: number, t: number) { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * t; }
function flash() { const el = document.createElement("div"); el.style.cssText = "position:fixed;inset:0;background:#fff;opacity:.9;z-index:50;pointer-events:none;transition:opacity .35s"; document.body.appendChild(el); requestAnimationFrame(() => { el.style.opacity = "0"; setTimeout(() => el.remove(), 400); }); }
