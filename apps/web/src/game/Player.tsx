"use client";
/**
 * The player on foot. Physics runs in fixed steps: footwork (footwork.ts), jumps, climbing over walls, blows (playerCombat.ts) and the
 * capsule that keeps her out of things. Drawing happens between those steps, so she and the camera glide at any frame rate. Whatever
 * her body should do is written to `playerMotion`, which her model reads every frame.
 */
import { alight, board, boardLabel, clearOfTrain, doorNear, perch, ride as ride_ } from "./trainRide";
import { homeSpot, atHome } from "./homeLife";
import { useEffect, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { RigidBody, CapsuleCollider, useRapier, useBeforePhysicsStep, type RapierRigidBody } from "@react-three/rapier";
import * as THREE from "three";
import { SPAWN_POINT, NPCS, LANDMARKS, VEHICLE_SPECS, VEHICLE_INFO, vehicleSeatPose, vehicleLocalToWorld, vehicleYaw, STREET, SETS, SHOPS, STEPS, shopCounterPoint, type AnimState } from "@kanpurverse/shared";
import { Avatar } from "./Avatar";
import { locomotion } from "./HumanAvatar";
import { input, gaze, pollKeys, once, consumeLook, consumeZoom, clearOnce, camYaw, START_YAW } from "./input";
import { drawTo } from "./thumbs";
import { useStore, tl } from "../state/store";
import { stepStamina, runtime, fallDamage, FALL } from "./playerStatus";
import { blowsTaken, hostile, hurtPlayer, cycleWeapon, defence, enemies, standing, tally } from "./combatRuntime";
import { folk } from "./folk";
import { Ragdoll } from "./ragdoll";
import { begin, haulOut, keep, rideOff, takeable, takeLabel, type Jack } from "./carjack";
import { parking } from "./parking";
import { business, tillNear } from "./business";
import { jobAt, startJob } from "./jobRules";
import { net, correction } from "../net/client";
import { sfx } from "../audio/sfx";
import { puff } from "./Dust";
import { findClearVehicleExit } from "./vehicleExit";
import { CHARACTER, createCharacterController, moveCharacter, placeCharacter, embeddedLift, EMBED_PROBE } from "./characterPhysics";
import { drawnPos, npcPositions, vehicleRuntime, playerPhysicsTelemetry, drivenRender, vehicleTelemetry, playerMotion, metroStops, playerPos as refPos, playerYaw } from "./refs";
import { stepBoom, newBoom, chaseTarget } from "./chaseCamera";
import { newWalker, stepWalker, wrap, type Walker } from "./footwork";
import { shoulderCamera, type Probe } from "./playerCamera";
import { PlayerCombat, sights, styleOf, type CombatOrder } from "./playerCombat";
import { inReach, stage } from "./stage";
import { throwCracker } from "./CombatFx";
import { stepSurface } from "./surfaces";

export { camYaw, playerYaw };
/** Live player position as a Vector3 for 3D code; mirrored into refs.playerPos for UI code. */
export const playerPos = new THREE.Vector3(...SPAWN_POINT);
const STROLL = 1.7, TIRED = 3, RUN = 4.8, SPRINT = 7.8, SNEAK = 1.6, JUMP_V = 6.2, GRAV = -18;
/** Camera arm, sideways offset and starting tilt of each view: near, close, wide, through her eyes. */
const VIEWS = [{ dist: 3.7, side: 0.42, pitch: 0.16 }, { dist: 2.35, side: 0.5, pitch: 0.1 }, { dist: 7.2, side: 0.2, pitch: 0.34 }, { dist: 0.3, side: 0, pitch: 0.05 }] as const;
interface Climb { t: number; long: number; from: THREE.Vector3; up: THREE.Vector3; to: THREE.Vector3; yaw: number }
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _head = new THREE.Vector3();

export function Player() {
  const body = useRef<RapierRigidBody>(null), vis = useRef<THREE.Group>(null), { rapier, world } = useRapier(), { camera, gl, scene } = useThree();
  const appearance = useStore(s => s.appearance), outfit = useStore(s => s.previewOutfit ?? s.game.outfit), weapon = useStore(s => (s.cutscene ? undefined : s.prop ?? s.game.equipped)), inVehicle = useStore(s => s.inVehicle), seat = useStore(s => s.seat);
  const [animState, setAnimState] = useState<AnimState>("idle"), anim = useRef<AnimState>("idle"), walker = useRef<Walker>(newWalker(START_YAW)), vy = useRef(0), grounded = useRef(true), was = useRef(true), airFor = useRef(0), climb = useRef<Climb | null>(null), emote = useRef<{ until: number } | null>(null), foot = useRef(0), low = useRef(false), landings = useRef(0), idleAt = useRef(0);
  const controller = useRef<ReturnType<typeof world.createCharacterController> | null>(null), lastStreet = useRef(useStore.getState().streetAction?.at ?? -1), fight = useRef(new PlayerCombat());
  const drawn = useRef({ from: new THREE.Vector3(...SPAWN_POINT), to: new THREE.Vector3(...SPAWN_POINT), at: new THREE.Vector3(...SPAWN_POINT), yaw0: START_YAW, yaw1: START_YAW, lean: 0, debt: 0 }), boom = useRef(newBoom()), camScale = useRef(1), target = useRef(new THREE.Vector3()), ball = useRef<InstanceType<typeof rapier.Ball> | null>(null), arrival = useRef<{ until: number; next: number; faced: boolean } | null>(null), fitting = useRef<{ shop: string; yaw: number; far: number } | null>(null), jack = useRef<Jack | null>(null), fallen = useRef<{ x: number; y: number; z: number; yaw: number; t: number; rise: boolean } | null>(null), paces = useRef(0), helped = useRef({ back: 0, up: 0 }), pendingFall = useRef<{ x: number; y: number; z: number } | null>(null);
  useEffect(() => { const c = createCharacterController(world); controller.current = c; return () => { world.removeCharacterController(c); }; }, [world]);

  useBeforePhysicsStep(() => {
    const dt = world.timestep, s = useStore.getState(), rb = body.current, c = controller.current; if (!rb || !c) return; drawn.current.debt -= dt; pollKeys();
    const consumePressed = once("KeyG"), spitPressed = once("KeyV"), action = s.streetAction, elapsed = action ? performance.now() - action.at : Infinity, consuming = action?.action === "consume" && elapsed < STREET.consumeMs, spitting = action?.action === "spit" && elapsed < 450;
    if (action?.action === "spit" && lastStreet.current !== action.at) { lastStreet.current = action.at; window.dispatchEvent(new CustomEvent("kv:spit")); } if (consuming && lastStreet.current !== action?.at) { lastStreet.current = action!.at; sfx.packet(); walker.current.x = walker.current.z = 0; }
    const halted = s.paused || !!s.dialogue || !!s.cutscene || !!s.credits || !!s.shop || !!s.metro || !!s.dead || !!s.arrest || consuming || spitting;
    if (once("KeyC") && !halted) { camYaw.mode = ((camYaw.mode + 1) % 4) as 0 | 1 | 2 | 3; camYaw.dist = VIEWS[camYaw.mode].dist; camYaw.pitch = VIEWS[camYaw.mode].pitch; s.toast(tl(["कैमरा: सामान्य", "कैमरा: पास", "कैमरा: दूर", "कैमरा: आँखों से"][camYaw.mode], ["Camera: normal", "Camera: close", "Camera: wide", "Camera: first person"][camYaw.mode])); } camYaw.lookBack = input.lookBackHeld;

    rb.collider(0).setEnabled(!s.inVehicle); // riders are part of the vehicle, never a capsule inside its chassis
    if (s.inVehicle) { ride(s, rb, halted); return; }
    if (correction.p) { fallen.current = null; jack.current = null; playerMotion.rag = null; playerMotion.gone = false; playerMotion.act = null; const p = correction.p; correction.p = null; placeCharacter(world, rb, p); walker.current = newWalker(walker.current.yaw); vy.current = 0; climb.current = null; playerPos.set(p[0], p[1], p[2]); drawn.current.from.copy(playerPos); drawn.current.to.copy(playerPos); shoulderCamera.reset(); if (correction.open) { correction.open = false; arrival.current = { until: performance.now() + 7000, next: 0, faced: false }; } }
    if (!halted && grounded.current) { if (consumePressed) net.send({ t: "street.consume" }); else if (spitPressed) net.send({ t: "street.spit" }); }
    const now = performance.now(), W = walker.current, me = playerMotion; if (pendingFall.current) { const p = pendingFall.current; pendingFall.current = null; topple(p); }
    if (climb.current) { climbOn(rb, dt); return; }
    // knocked flat by a blast or a car, or down for good; a hand on somebody's door; hands up
    for (const b of blowsTaken) if ((b.cause === "blast" || b.cause === "crash") && b.amount > 14 && !s.dead && b.from) { const dx = playerPos.x - b.from.x, dz = playerPos.z - b.from.z, n = Math.hypot(dx, dz) || 1, v = Math.min(11, 2 + b.amount * 0.12); topple({ x: (dx / n) * v, y: 1.5 + v * 0.35, z: (dz / n) * v }); }
    if (s.dead && !fallen.current) { const b = blowsTaken[blowsTaken.length - 1], dx = b?.from ? playerPos.x - b.from.x : -Math.sin(W.yaw), dz = b?.from ? playerPos.z - b.from.z : -Math.cos(W.yaw), n = Math.hypot(dx, dz) || 1; topple({ x: (dx / n) * 2.4 + W.x, y: 0.6, z: (dz / n) * 2.4 + W.z }); } if (fallen.current) { blowsTaken.length = 0; lie(rb, dt, !!s.dead); return; }
    if (ride_.on) { onTrain(s, rb, dt, halted); return; }
    if (jack.current) { hijack(s, rb, dt); return; } if (s.arrest && me.act?.clip !== "Hands_Up_Loop") { fight.current.cancel(me); me.act = { id: 60000 + ++landings.current, clip: "Hands_Up_Loop", rate: 1, hold: true, full: true, blend: 0.25 }; }

    // a camera at her eye, a borrowed bat or a mark to stand on take over some of the keys
    const pin = stage.pin, lens = stage.finder?.on ? stage.finder : null; if ((lens || s.prop) && !halted) { if (once("Mouse0") || once("KeyK") || (s.prop && once("Space"))) { if (lens) lens.shoot = true; else stage.tap = true; } if (lens && (once("KeyF") || once("KeyE"))) lens.on = false; }
    // what she is asked to do
    const fwd = halted || pin ? 0 : input.fwd, right = halted || pin ? 0 : input.right, size = Math.min(1, Math.hypot(fwd, right)), cy = camYaw.v; let mx = 0, mz = 0; if (size > 0.05) { const f = fwd / Math.hypot(fwd, right), r = right / Math.hypot(fwd, right); mx = -Math.sin(cy) * f + Math.cos(cy) * r; mz = -Math.cos(cy) * f - Math.sin(cy) * r; }
    const moving = size > 0.05, st = stepStamina(runtime, input.sprint && !input.aim && !low.current, moving, dt); runtime.stamina = st.stamina; runtime.exhausted = st.exhausted; runtime.sinceSprint = st.sinceSprint; if (once("KeyX") && !halted) { low.current = !low.current; } if (st.sprinting || !grounded.current) low.current = false; if (moving) emote.current = null;
    let speed = !moving ? 0 : st.sprinting ? SPRINT * (runtime.wind ? 1.95 : 1) : low.current ? SNEAK : input.analog ? Math.min(runtime.exhausted ? TIRED : RUN, STROLL * Math.min(1, 0.55 + size) + (RUN - STROLL) * Math.max(0, Math.min(1, (size - 0.45) / 0.5))) : size > 0.75 ? (input.walk ? STROLL : runtime.exhausted ? TIRED : RUN) : STROLL;
    // blows, guard and sights
    camera.getWorldDirection(_head); const order: CombatOrder = s.prop ? { slow: 1 } : fight.current.update(dt, me, { x: playerPos.x, y: playerPos.y, z: playerPos.z, yaw: W.yaw }, { attack: !halted && !lens && (once("Mouse0") || once("KeyK")), fire: input.fire && !halted && !lens, aim: input.aim && !halted && !lens, moving: moving ? { x: mx, z: mz } : null, speed: Math.hypot(W.x, W.z), grounded: grounded.current, camera: camera.position, look: _head, camYaw: cy, pitch: camYaw.pitch - VIEWS[camYaw.mode].pitch * 0.4, blocked: halted || !!lens || !!emote.current || stage.held > 0, clear, throwIt: throwCracker }); speed *= order.slow;
    for (const b of blowsTaken.splice(0)) { shoulderCamera.jolt(Math.min(0.7, 0.2 + b.amount * 0.02)); if (b.from) { const side = wrap(Math.atan2(b.from.x - playerPos.x, b.from.z - playerPos.z) - W.yaw); if (!defence.up) { fight.current.flinch(me, Math.abs(side) < 0.7 ? 0 : Math.sign(side)); W.x -= Math.sin(W.yaw + side) * 1.6; W.z -= Math.cos(W.yaw + side) * 1.6; } } }
    if (!halted && !pin && grounded.current && once("Space") && !fight.current.busy) { if (!tryClimb(W, moving)) { vy.current = JUMP_V * (runtime.wind ? 2.1 : 1); grounded.current = false; low.current = false; sfx.step(); } }
    // feet, then the capsule
    const from = rb.translation(); let next = stepWalker(W, { x: mx, z: mz, speed, face: order.face ?? pin?.yaw ?? (s.cutscene && stage.face !== null ? stage.face : fitting.current?.yaw) }, grounded.current, dt); if (order.drive !== undefined) next = { ...next, x: Math.sin(next.yaw) * order.drive, z: Math.cos(next.yaw) * order.drive }; vy.current += GRAV * dt; if (!grounded.current && !halted && vy.current < -7 && !runtime.glide && once("Space")) { runtime.glide = true; me.act = { id: 95000 + ++landings.current, clip: "Hands_Up_Loop", rate: 1, hold: true, full: true, blend: 0.2 }; sfx.tear(); } if (runtime.glide) vy.current += (Math.max(vy.current, -3.3) - vy.current) * Math.min(1, dt * 5); const fallV = vy.current, result = moveCharacter(rb, c, { x: next.x * dt, y: vy.current * dt, z: next.z * dt }), np = result.next;
    if (result.grounded && runtime.glide) { runtime.glide = false; me.act = null; } if (result.grounded && !grounded.current) { if (fallV < -FALL.safeSpeed && !runtime.wind) { hurtPlayer(fallDamage(-fallV), "fall"); if (fallV < -15) topple({ x: next.x * 0.6, y: 0, z: next.z * 0.6 }); } if (fallV < -2.5) { me.landed = { id: ++landings.current, speed: -fallV }; shoulderCamera.jolt(Math.min(0.5, -fallV * 0.022)); puff(playerPos.x, playerPos.y, playerPos.z, 1.4); sfx.step(); } }
    grounded.current = result.grounded; airFor.current = grounded.current ? 0 : airFor.current + dt; if (grounded.current && vy.current < 0) vy.current = -0.5; if (np.y < 0.3) { np.y = 2.2; vy.current = 0; } // never let the capsule sink below the ground plane (after a world reload)
    { // City walls stream in after a load, so a 0.4 m platform can appear round her knees: step up on to any walkable top within reach.
      const feet = np.y - CHARACTER.feetOffset, hit = world.castRay(new rapier.Ray({ x: np.x, y: feet + EMBED_PROBE, z: np.z }, { x: 0, y: -1, z: 0 }), EMBED_PROBE, true, undefined, undefined, undefined, rb), lifted = embeddedLift(feet, hit ? hit.timeOfImpact : null); if (lifted !== null) { np.y = lifted + CHARACTER.feetOffset; if (vy.current < 0) vy.current = 0; } }
    if (pin) { np.x += (pin.x - np.x) * Math.min(1, dt * 6); np.z += (pin.z - np.z) * Math.min(1, dt * 6); }
    rb.setNextKinematicTranslation(np); playerPos.set(np.x, np.y - CHARACTER.feetOffset, np.z);
    const gone = Math.hypot(np.x - from.x, np.z - from.z) / dt; if (gone < Math.hypot(next.x, next.z) * 0.7) { next.x = (np.x - from.x) / dt; next.z = (np.z - from.z) / dt; } walker.current = next; playerYaw.v = next.yaw; // a wall takes the speed away, so she never runs on the spot
    if (process.env.NODE_ENV === "development") { const col = rb.collider(0), shape = col.shape as { halfHeight?: number; radius?: number }; Object.assign(playerPhysicsTelemetry, { bodyY: np.y, colliderY: col.translation().y, halfHeight: shape.halfHeight, radius: shape.radius, grounded: grounded.current }); }

    // what her body should show
    paces.current += gone * dt; if (paces.current > 100) { tally({ walked: Math.round(paces.current) }); paces.current = 0; } me.speed = Math.min(gone, SPRINT * (runtime.wind ? 1.9 : 1.1)); me.turning = next.turn; me.push = grounded.current ? next.push : 0; me.lean = -next.lean * 0.5; me.legs = next.legs; me.back = next.back; me.low = (me.low ?? 0) + ((low.current ? 1 : 0) - (me.low ?? 0)) * Math.min(1, dt * 8); me.breath = Math.max(0, 1 - runtime.stamina / 70);
    if (consuming || spitting) anim.current = "consume"; else if (emote.current && now < emote.current.until) { /* keep it */ } else if (!grounded.current && airFor.current > 0.09) anim.current = vy.current > 0.5 ? "jump" : "fall"; else anim.current = "idle";
    if (grounded.current && me.speed > 0.5) { foot.current += dt * locomotion(me.speed).cadence * 2; if (foot.current > 1) { foot.current -= 1; stepSurface(playerPos.x, playerPos.y, playerPos.z, me.speed, low.current); if (me.speed > RUN * 0.9) puff(playerPos.x, playerPos.y, playerPos.z, st.sprinting ? 1 : 0.6); } } was.current = grounded.current;
    const poses: [string, AnimState | string, number][] = [["Digit1", "Interact", 0], ["Digit2", "dance", 6000], ["Digit3", "laugh", 3200], ["Digit4", "celebrate", 3000], ["Digit5", "Namaste", 0], ["Digit6", "sit", 9000]]; for (const [k, a, ms] of poses) if (once(k) && !halted && grounded.current) { if (ms) { anim.current = a as AnimState; emote.current = { until: now + ms }; } else fight.current.gesture(me, a); net.send({ t: "emote", anim: ms ? (a as AnimState) : a === "Interact" ? "wave" : "highfive" }); }
    if (moving || me.act || halted || enemies.size || s.wanted) idleAt.current = now + 9000 + Math.random() * 7000; else if (now > idleAt.current && anim.current === "idle" && !me.guard) { idleAt.current = now + 12000 + Math.random() * 9000; fight.current.gesture(me, Math.random() < 0.5 ? "Look_Far" : "Fix_Strap"); }

    holdOn(s, np, halted, dt); probe(s, np); if ((once("KeyE") || once("KeyF")) && !halted) interact(s); if (!halted && once("KeyT")) cycleWeapon(); if (!halted && once("KeyR")) fight.current.reloadNow(me);
    if (anim.current !== animState) setAnimState(anim.current); refPos.set(playerPos.x, playerPos.y, playerPos.z); net.sendState([playerPos.x, playerPos.y, playerPos.z], next.yaw, anim.current); remember(next.yaw, next.lean); if (s.settings.touch) clearOnce();
  });

  /** Off her feet, thrown this way. She gets up by herself once she has stopped sliding. */
  function topple(push: { x: number; y: number; z: number }) {
    if (fallen.current) return; const d = drawn.current, me = playerMotion; fight.current.cancel(me); me.guard = undefined; me.carry = null; low.current = false; climb.current = null; if (jack.current) { jack.current.m.held = false; jack.current = null; } fallen.current = { x: playerPos.x, y: playerPos.y, z: playerPos.z, yaw: walker.current.yaw, t: 0, rise: false }; d.from.copy(playerPos); d.to.copy(playerPos); d.yaw0 = d.yaw1 = walker.current.yaw; me.speed = 0; const rb = body.current!, floor = playerPos.y;
    me.rag = new Ragdoll({ ...push, tumble: Math.hypot(push.x, push.z) * 0.35, at: 1.2, hit: 0.4 }, { floor: (x, z) => { const hit = world.castRay(new rapier.Ray({ x, y: floor + 1.2, z }, { x: 0, y: -1, z: 0 }), 30, true, rapier.QueryFilterFlags.ONLY_FIXED, undefined, undefined, rb); return hit ? floor + 1.2 - hit.timeOfImpact : 0; }, wall: (x0, y, z0, x1, z1) => { const dx = x1 - x0, dz = z1 - z0, far = Math.hypot(dx, dz); return far > 1e-3 && !!world.castRay(new rapier.Ray({ x: x0, y, z: z0 }, { x: dx / far, y: 0, z: dz / far }), far + 0.12, true, rapier.QueryFilterFlags.ONLY_FIXED, undefined, undefined, rb); } });
  }
  /** On the ground: the capsule follows the body, then the body gets up where it lies. */
  function lie(rb: RapierRigidBody, dt: number, dead: boolean) {
    const f = fallen.current!, me = playerMotion, r = me.rag, d = drawn.current; f.t += dt; me.speed = 0; me.turning = 0; me.push = 0; me.ground = null; if (dead) me.gone = f.t > 1.2; if (r?.live && !f.rise) { r.where(_c); playerPos.set(_c.x, Math.max(0, _c.y - 0.16), _c.z); refPos.set(playerPos.x, playerPos.y, playerPos.z); rb.setNextKinematicTranslation({ x: playerPos.x, y: playerPos.y + CHARACTER.feetOffset + 0.05, z: playerPos.z }); d.from.copy(d.to); d.to.copy(playerPos); net.place([playerPos.x, playerPos.y, playerPos.z]); }
    if (dead) return; if (f.rise) { if (f.t > 1.2) { fallen.current = null; me.act = null; vy.current = -0.5; grounded.current = true; } return; } if ((r?.live && !r.asleep && f.t < 3.2) || (r && !r.live && f.t < 0.6)) return;
    const s = r?.live ? r.stand() : { x: playerPos.x, z: playerPos.z, yaw: f.yaw, back: true }; r?.release(); Object.assign(f, { rise: true, t: 0, x: s.x, y: playerPos.y, z: s.z, yaw: s.yaw }); placeCharacter(world, rb, [s.x, playerPos.y + 0.05, s.z]); walker.current = newWalker(s.yaw); playerPos.set(s.x, f.y, s.z); d.from.copy(playerPos); d.to.copy(playerPos); d.yaw0 = d.yaw1 = s.yaw; me.act = { id: 80000 + ++landings.current, clip: s.back ? "Get_Up" : "Get_Up_Front", rate: 1.25, full: true, blend: 0.01 }; refPos.set(s.x, f.y, s.z);
  }
  /** In the doorway of a coach, holding the rail, the city going by. */
  function onTrain(s: ReturnType<typeof useStore.getState>, rb: RapierRigidBody, dt: number, halted: boolean) {
    const q = perch(), me = playerMotion, ground = (x: number, z: number) => { const h = world.castRay(new rapier.Ray({ x, y: 3.2, z }, { x: 0, y: -1, z: 0 }), 3.2, true, rapier.QueryFilterFlags.ONLY_FIXED, undefined, undefined, rb); return h ? 3.2 - h.timeOfImpact : 0; };
    if (!q || s.dead || s.arrest) { const p = alight(ground); if (q) { placeCharacter(world, rb, [p.x, p.y + 0.05, p.z]); playerPos.set(p.x, p.y, p.z); drawn.current.from.copy(playerPos); drawn.current.to.copy(playerPos); } ride_.on = false; return; }
    me.speed = 0; me.turning = 0; me.push = 0; me.lean = 0; me.low = 0; me.ground = null; me.breath = 0; runtime.stamina = Math.min(100, runtime.stamina + dt * 14); playerPos.set(q.x, q.y, q.z); refPos.set(q.x, q.y, q.z); rb.setNextKinematicTranslation({ x: q.x, y: q.y + CHARACTER.feetOffset, z: q.z }); walker.current = newWalker(q.yaw + Math.sin(performance.now() / 900) * 0.05); if (anim.current !== "idle") { anim.current = "idle"; setAnimState("idle"); } net.place([q.x, q.y, q.z]); remember(walker.current.yaw, 0.02 * Math.sin(performance.now() / 260) * Math.min(1, q.v / 8));
    const fast = q.v > 3.4, label = fast ? tl("कूद जाओ (चोट लगेगी)", "Jump off (it will hurt)") : tl("उतर जाओ", "Get off"); if (s.nearby?.label !== label) s.set({ nearby: { kind: "train", id: "off", label } });
    if (halted || performance.now() - ride_.since < 700 || !(once("KeyE") || once("KeyF") || once("Space"))) return; const p = alight(ground); s.set({ nearby: undefined }); placeCharacter(world, rb, [p.x, p.y + 0.05, p.z]); playerPos.set(p.x, p.y, p.z); refPos.set(p.x, p.y, p.z); drawn.current.from.copy(playerPos); drawn.current.to.copy(playerPos); vy.current = 0; if (fast) { hurtPlayer(Math.min(80, Math.round(q.v * 3)), "fall"); topple({ x: Math.sin(q.dir) * q.v * 0.75 + (p.x - q.x), y: 1, z: Math.cos(q.dir) * q.v * 0.75 + (p.z - q.z) }); }
  }
  /** A hand on the door, the driver out on the road, and in. */
  function hijack(s: ReturnType<typeof useStore.getState>, rb: RapierRigidBody, dt: number) {
    const j = jack.current!, me = playerMotion; if (!j.m.live || s.dead || s.arrest) { j.m.held = false; jack.current = null; me.act = null; return; } const was = j.t; j.t += dt; const go = Math.min(1, j.t / 0.28), e = go * go * (3 - 2 * go), x = j.from.x + (j.x - j.from.x) * e, z = j.from.z + (j.z - j.from.z) * e; me.speed = go < 1 ? 2.6 : 0; me.turning = 0; me.push = 0; playerPos.set(x, playerPos.y, z); refPos.set(x, playerPos.y, z); rb.setNextKinematicTranslation({ x, y: playerPos.y + CHARACTER.feetOffset, z }); walker.current = newWalker(walker.current.yaw + wrap(j.yaw - walker.current.yaw) * Math.min(1, dt * 14)); if (anim.current !== "idle") { anim.current = "idle"; setAnimState("idle"); } remember(walker.current.yaw, 0);
    const empty = !!j.m.empty && !j.out, at = (t: number) => was < t && j.t >= t; if (!empty && at(0.2)) { fight.current.cancel(me); me.act = { id: 90000 + ++landings.current, clip: "Yank", rate: 1.15, full: true, blend: 0.08 }; } if (!empty && at(0.62)) { haulOut(j); shoulderCamera.jolt(0.2); } if (j.t < (empty ? 0.32 : 1.08)) return;
    jack.current = null; me.act = null; const id = keep(j); net.place([playerPos.x, playerPos.y, playerPos.z]); useStore.getState().set({ vehicleTransition: "entering", nearby: undefined }); net.send({ t: "vehicle.enter", id, seat: "driver" });
  }
  /** Set down at a station or a hospital: with the walls standing, look where there is room behind for the camera and the longest view ahead. */
  function lookRound(a: NonNullable<typeof arrival.current>, at: THREE.Vector3) {
    const now = performance.now(); if (now > a.until || input.fwd || input.right) { arrival.current = null; return; } if (now < a.next) return; a.next = now + 400; const from = _a.set(at.x, at.y + 1.5, at.z), free = (yaw: number, up: number, far: number) => feel(from, _b.set(Math.sin(yaw), up, Math.cos(yaw)), far) ?? far; if (a.faced && free(camYaw.v, 0.12, 4) > 3) return;
    let best = -1, turn = camYaw.v; for (let i = 0; i < 16; i++) { const yaw = (i / 16) * 2 * Math.PI, score = free(yaw, 0.12, 4) * 5 + free(yaw + Math.PI, 0, 24) * 0.4; if (score > best) { best = score; turn = yaw; } }
    a.faced = true; camYaw.v = turn; walker.current = newWalker(turn + Math.PI); const d = drawn.current; d.yaw0 = d.yaw1 = turn + Math.PI; shoulderCamera.reset();
  }
  /** At the clothes shop she turns from the counter to where there is room, and the camera stands there as the mirror would: all of her, beside the list of clothes. */
  function dressingRoom(cam: THREE.PerspectiveCamera, shop: string, at: THREE.Vector3) {
    let f = fitting.current; if (f?.shop !== shop) { const from = _a.set(at.x, at.y + 1.2, at.z); let best = -1, yaw = 0; for (let i = 0; i < 16; i++) { const a = (i / 16) * 2 * Math.PI, free = Math.min(3.1, feel(from, _b.set(Math.sin(a), 0, Math.cos(a)), 3.1) ?? 3.1); if (free > best + 0.05) { best = free; yaw = a; } } f = fitting.current = { shop, yaw, far: Math.max(1.3, best - 0.2) }; }
    const a = f.yaw + 0.2, tall = cam.aspect < 1, w = 1000 * cam.aspect; cam.fov = tall ? 70 : 42; cam.position.set(at.x + Math.sin(a) * f.far, at.y + 1.28, at.z + Math.cos(a) * f.far); cam.up.set(0, 1, 0); cam.lookAt(at.x, at.y + 0.86, at.z); cam.setViewOffset(w, 1000, tall ? 0 : -0.18 * w, tall ? 240 : 0, w, 1000);
  }
  /** Two poses per step, so the picture can be drawn anywhere between them. */
  function remember(yaw: number, lean: number) { const d = drawn.current; d.from.copy(d.to); d.to.copy(playerPos); d.yaw0 = d.yaw1; d.yaw1 = yaw; d.lean = lean; }
  function ride(s: ReturnType<typeof useStore.getState>, rb: RapierRigidBody, halted: boolean) {
    const v = s.vehicles[s.inVehicle!], live = vehicleRuntime.get(s.inVehicle!); fight.current.cancel(playerMotion); low.current = false; climb.current = null; if (s.nearby) s.set({ nearby: undefined }); if (v) { const p = live ?? { x: v.p[0], y: v.p[1], z: v.p[2] }; playerPos.set(p.x, p.y, p.z); refPos.set(p.x, p.y, p.z); rb.setNextKinematicTranslation({ x: p.x, y: p.y + 0.3, z: p.z }); drawn.current.from.copy(playerPos); drawn.current.to.copy(playerPos); }
    if ((once("KeyF") || once("KeyE")) && !halted && !s.vehicleTransition && v) {
      const vehicleBody = live ? world.getRigidBody(live.handle) : null, pos = vehicleBody?.translation(), rot = vehicleBody?.rotation(), actual = pos && rot ? { ...v, p: [pos.x, pos.y, pos.z] as [number, number, number], q: [rot.x, rot.y, rot.z, rot.w] as [number, number, number, number], v: vehicleTelemetry.speed } : v;
      const cls = VEHICLE_SPECS[v.kind].cls, air = cls === "air", speed = vehicleTelemetry.speed * (vehicleTelemetry.reverse ? -1 : 1), yaw = playerYaw.v; if (Math.abs(speed) > 1 && cls === "boat") s.toast(tl("पहिले नाव रोको, फिर उतरो।", "Stop the boat before getting out."), "error");
      else if (Math.abs(speed) > 1 || air) {
        // out while it is still moving, or out of the air: down she goes
        const side = VEHICLE_SPECS[v.kind].size[0] / 2 + 0.6, p = [-1, 1].map((q): [number, number, number] => [actual.p[0] + Math.cos(yaw) * side * q, Math.max(0.02, actual.p[1] - VEHICLE_SPECS[v.kind].size[1] / 2), actual.p[2] - Math.sin(yaw) * side * q]).find(q => { const dx = q[0] - actual.p[0], dz = q[2] - actual.p[2], far = Math.hypot(dx, dz); return !world.castRay(new rapier.Ray({ x: actual.p[0], y: q[1] + 0.7, z: actual.p[2] }, { x: dx / far, y: 0, z: dz / far }), far + 0.4, true, undefined, undefined, undefined, rb, k => !k.isSensor() && k.parent()?.handle !== vehicleBody?.handle); });
        if (!p) s.toast(tl("इहाँ से उतरने की जगह नहीं है।", "There is no room to get out here."), "error"); else { net.leave(p, air ? 0 : speed); shoulderCamera.reset(); if (air) { vy.current = 0; grounded.current = false; } else if (Math.abs(speed) > 4) { pendingFall.current = { x: Math.sin(yaw) * speed * 0.8 + (p[0] - actual.p[0]) * 1.4, y: 1.4, z: Math.cos(yaw) * speed * 0.8 + (p[2] - actual.p[2]) * 1.4 }; if (Math.abs(speed) > 7) hurtPlayer(Math.min(45, Math.round((Math.abs(speed) - 6) * 1.9)), "fall"); } }
      } else { const p = findClearVehicleExit(world, rapier, actual, s.seat ?? "driver", rb, vehicleBody ?? undefined); if (p) { s.set({ vehicleTransition: "exiting" }); net.send({ t: "vehicle.exit", p }); shoulderCamera.reset(); } else s.toast(tl("इहाँ से उतरने की जगह नहीं है। गाड़ी खुली जगह ले चलो।", "No clear exit. Move the vehicle to an open space."), "error"); }
    }
    // a gun out of the window
    if (v && live && !halted) { camera.getWorldDirection(_head); if (once("KeyT")) cycleWeapon(); fight.current.window(world.timestep, { attack: once("Mouse0") || once("KeyK"), fire: input.fire, aim: input.aim, camera: camera.position, look: _head, from: new THREE.Vector3(playerPos.x, playerPos.y + VEHICLE_SPECS[v.kind].size[1] * 0.32, playerPos.z), ride: v.id, clear: (from, way, far) => { const hit = world.castRay(new rapier.Ray(from, way), far, true, undefined, undefined, undefined, rb, k => !k.isSensor() && k.parent()?.handle !== live.handle); return hit ? hit.timeOfImpact : far; } }); }
    const a: AnimState = seat === "driver" ? "drive" : "sit"; anim.current = a; if (animState !== a) setAnimState(a); if (vis.current) vis.current.visible = false;
  }
  /** A wall, a parapet or a cart in front of her that she can get over or on to. */
  function tryClimb(W: Walker, moving: boolean): boolean {
    const f = [Math.sin(W.yaw), Math.cos(W.yaw)], x = playerPos.x, y = playerPos.y, z = playerPos.z, rb = body.current!, ray = (o: THREE.Vector3Like, d: THREE.Vector3Like, far: number) => world.castRay(new rapier.Ray(o, d), far, true, undefined, undefined, undefined, rb, k => !k.isSensor()); if (!moving && Math.hypot(W.x, W.z) < 0.3 && !ray({ x, y: y + 0.7, z }, { x: f[0], y: 0, z: f[1] }, 0.75)) return false;
    let near = 9; for (const h of [0.55, 0.9, 1.3]) { const hit = ray({ x, y: y + h, z }, { x: f[0], y: 0, z: f[1] }, 1.05); if (hit) near = Math.min(near, hit.timeOfImpact); } if (near > 1.05) return false; const topAt = (d: number) => { const hit = ray({ x: x + f[0] * d, y: y + 2.3, z: z + f[1] * d }, { x: 0, y: -1, z: 0 }, 2.6); return hit && hit.timeOfImpact > 0.02 ? y + 2.3 - hit.timeOfImpact : null; };
    const top = topAt(near + 0.12) ?? topAt(near + 0.05); if (top === null) return false; const h = top - y; if (h < 0.5 || h > 1.95) return false; const beyond = [0.55, 0.9, 1.25].map(d => topAt(near + d)), far = beyond.findIndex(b => b !== null && b < top - 0.35), thin = far >= 0 && far <= 1, land = near + (thin ? [0.85, 1.2, 1.5][far] : 0.42), ground = thin ? (topAt(land) ?? y) : top;
    if (!thin && beyond[0] === null) return false; const head = ray({ x: x + f[0] * land, y: ground + 0.3, z: z + f[1] * land }, { x: 0, y: 1, z: 0 }, 1.4); if (head) return false; const block = ray({ x: x + f[0] * near, y: top + 0.55, z: z + f[1] * near }, { x: f[0], y: 0, z: f[1] }, land - near + 0.2); if (block) return false;
    climb.current = { t: 0, long: thin ? 0.5 + h * 0.2 : 0.55 + h * 0.32, from: new THREE.Vector3(x, y, z), up: new THREE.Vector3(x + f[0] * (near - (thin ? 0.05 : 0.18)), top - (thin ? 0.12 : 0.25), z + f[1] * (near - (thin ? 0.05 : 0.18))), to: new THREE.Vector3(x + f[0] * land, ground + 0.02, z + f[1] * land), yaw: W.yaw }; playerMotion.act = { id: 100000 + ++landings.current, clip: thin ? "Vault" : "Climb", rate: (thin ? 0.72 : 1) / climb.current.long, full: true, blend: 0.08 }; playerMotion.speed = 0; low.current = false; sfx.step(); return true;
  }
  function climbOn(rb: RapierRigidBody, dt: number) {
    const k = climb.current!; k.t = Math.min(1, k.t + dt / k.long); const rise = Math.min(1, k.t / 0.62), e = rise * rise * (3 - 2 * rise), on = Math.max(0, (k.t - 0.5) / 0.5), o = on * on * (3 - 2 * on); _a.lerpVectors(k.from, k.up, e); _a.lerp(k.to, o); playerPos.copy(_a); rb.setNextKinematicTranslation({ x: _a.x, y: _a.y + CHARACTER.feetOffset, z: _a.z }); refPos.set(_a.x, _a.y, _a.z); playerMotion.speed = 0; playerMotion.turning = 0; playerMotion.push = 0; remember(k.yaw, 0); if (anim.current !== "idle") { anim.current = "idle"; setAnimState("idle"); }
    net.sendState([_a.x, _a.y, _a.z], k.yaw, "idle"); if (k.t >= 1) { climb.current = null; playerMotion.act = null; walker.current = { ...newWalker(k.yaw), x: Math.sin(k.yaw) * 1.6, z: Math.cos(k.yaw) * 1.6 }; vy.current = -0.5; grounded.current = true; }
  }
  /** Clear metres along a line before the city, not counting her or her vehicle. */
  function clear(from: THREE.Vector3, way: THREE.Vector3, far: number) { const hit = world.castRay(new rapier.Ray(from, way), far, true, undefined, undefined, undefined, body.current ?? undefined, k => !k.isSensor()); return hit ? hit.timeOfImpact : far; }
  /** The same for something the size of the camera. */
  const feel: Probe = (from, way, far) => { ball.current ??= new rapier.Ball(0.14); const hit = world.castShape(from, { x: 0, y: 0, z: 0, w: 1 }, way, ball.current, 0, far, true, undefined, undefined, undefined, body.current ?? undefined, k => !k.isSensor() && k.parent()?.isKinematic() !== true); return hit ? hit.time_of_impact : null; };
  const groundUnder = useRef((x: number, z: number) => { const y = drawn.current.at.y, hit = world.castRay(new rapier.Ray({ x, y: y + 0.5, z }, { x: 0, y: -1, z: 0 }), 1.0, true, rapier.QueryFilterFlags.ONLY_FIXED, undefined, undefined, body.current ?? undefined); return hit && hit.timeOfImpact > 0.06 ? y + 0.5 - hit.timeOfImpact : y; }); // a ray that starts inside something says nothing about the ground

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1), s = useStore.getState(), d = drawn.current, cam = camera as THREE.PerspectiveCamera, look = consumeLook(dt), halted = s.paused || !!s.dialogue || !!s.cutscene || !!s.credits || !!s.shop || !!s.metro; const zoomed = sights.on ? 0.55 : 1, sens = 0.0024 * s.settings.sensitivity * zoomed;
    if (!halted) { camYaw.v -= look.dx * sens; camYaw.pitch = THREE.MathUtils.clamp(camYaw.pitch + look.dy * sens * (s.settings.invertY ? -1 : 1), -0.75, 1.15); if (input.touch.on) thumbHelp(cam, s, dt); } camYaw.dist = THREE.MathUtils.clamp(camYaw.dist + consumeZoom() * 0.45, s.inVehicle ? 2.5 : 1.8, 12);
    // where she is right now, between the last two physics steps
    d.debt = Math.min(world.timestep, d.debt + dt); const k = THREE.MathUtils.clamp(d.debt / world.timestep, 0, 1); d.at.lerpVectors(d.from, d.to, k); drawnPos.x = d.at.x; drawnPos.y = d.at.y; drawnPos.z = d.at.z; const yaw = d.yaw0 + wrap(d.yaw1 - d.yaw0) * k, v = vis.current;
    const down = fallen.current; if (v && !s.inVehicle && down && !down.rise) { v.position.set(down.x, down.y, down.z); v.rotation.set(0, down.yaw, 0, "YXZ"); } else if (v && !s.inVehicle) { v.position.copy(d.at); v.rotation.set(0, yaw, 0, "YXZ"); v.rotation.z += (d.lean - v.rotation.z) * Math.min(1, dt * 9); const walls = d.at.y > 0.03 || playerPos.y > 0.03; playerMotion.ground = grounded.current && !climb.current && walls ? groundUnder.current : null; }
    // eyes go to whoever is close, otherwise where the camera looks
    { let best = 5.5, at: { x: number; y: number; z: number } | null = null; for (const e of enemies.size ? enemies.values() : s.wanted ? folk.values() : NOBODY) { if (!hostile(e)) continue; const q = Math.hypot(e.pos.x - d.at.x, e.pos.z - d.at.z); if (!e.knockedAt && q < best + 3) { best = q; at = { x: e.pos.x, y: e.pos.y + 1.6, z: e.pos.z }; } } if (!at) for (const p of npcPositions.values()) { const q = Math.hypot(p.x - d.at.x, p.z - d.at.z); if (q < best) { best = q; at = { x: p.x, y: 1.6, z: p.z }; } }
      const ahead = camYaw.v + Math.PI, wantYaw = at && playerMotion.speed < 3 ? Math.atan2(at.x - d.at.x, at.z - d.at.z) : ahead, off = wrap(wantYaw - yaw), reach = Math.abs(off) > 2.1 ? 0 : 1; playerMotion.look = { yaw: off, pitch: at ? Math.atan2(d.at.y + 1.58 - at.y, Math.max(0.6, best)) : THREE.MathUtils.clamp(camYaw.pitch - 0.16, -0.5, 0.5), weight: reach * (sights.on ? 0.35 : playerMotion.speed > 6 ? 0.35 : 0.8) }; }
    if (s.inVehicle) { driveCamera(cam, s, dt); return; }
    if (s.shop && (s.shop.startsWith("wardrobe:") || SHOPS.find(q => q.id === s.shop)?.type === "clothing")) { dressingRoom(cam, s.shop, d.at); if (v) v.visible = true; return; } if (fitting.current) { fitting.current = null; cam.clearViewOffset(); shoulderCamera.reset(); }
    if (arrival.current) lookRound(arrival.current, d.at);
    const view = VIEWS[down && camYaw.mode === 3 ? 0 : camYaw.mode], aiming = sights.on, back = clearOfTrain(camYaw.v + (camYaw.lookBack ? Math.PI : 0)), height = (down && !down.rise ? 0.8 : 1.5) - 0.42 * (playerMotion.low ?? 0) + (view.dist > 5 ? 0.15 : 0);
    if ((camYaw.mode === 3 && !down) || stage.finder?.on) { if (v) v.visible = false; const eye = 1.56 - 0.45 * (playerMotion.low ?? 0) + Math.sin((playerMotion.phase ?? 0) * Math.PI * 4) * 0.018 * Math.min(1, playerMotion.speed / 5) * (s.settings.reduceMotion ? 0 : 1); cam.position.set(d.at.x + Math.sin(yaw) * 0.1, d.at.y + eye, d.at.z + Math.cos(yaw) * 0.1); _c.set(-Math.sin(back) * Math.cos(camYaw.pitch), -Math.sin(camYaw.pitch), -Math.cos(back) * Math.cos(camYaw.pitch)); cam.lookAt(_b.copy(cam.position).add(_c)); fov(cam, stage.finder?.on ? 44 : aiming ? 50 : 68, dt); return; }
    const dist = aiming ? 1.5 : camYaw.dist + (playerMotion.speed > 6.2 ? 0.55 : 0), portrait = cam.aspect < 1 ? 1.35 : 1; shoulderCamera.update(cam, { x: d.at.x, y: d.at.y + height, z: d.at.z, yaw: back, pitch: camYaw.pitch, dist: dist * portrait, shoulder: aiming ? 0.52 : view.side * (camYaw.lookBack ? -1 : 1) / Math.max(1, portrait), fov: aiming ? (styleOf(s.game.equipped) === "spray" ? 56 : styleOf(s.game.equipped) === "long" ? 40 : 44) : playerMotion.speed > 6.2 && !s.settings.reduceMotion ? 67 : 58, speed: playerMotion.speed, phase: playerMotion.phase ?? 0, steady: s.settings.reduceMotion }, dt, feel);
    if (v) v.visible = shoulderCamera.gap > 0.62; // squeezed right against her by a wall: hide her rather than show the inside of her head
  });
  /** What a thumb cannot do as well as a mouse: the picture follows her round bends, comes back behind her at a double tap, and the sights find their mark. */
  function thumbHelp(cam: THREE.PerspectiveCamera, s: ReturnType<typeof useStore.getState>, dt: number) {
    const now = performance.now(), h = helped.current, T = input.touch; if (T.recentre) { T.recentre = false; h.back = 0.34; } if (now - gaze.last < 80) h.back = 0;
    if (h.back > 0) { h.back -= dt; const k = 1 - Math.exp(-dt * 13), yaw = s.inVehicle ? playerYaw.v : drawn.current.yaw1; camYaw.v += wrap(yaw + Math.PI - camYaw.v) * k; camYaw.pitch += (VIEWS[camYaw.mode].pitch - camYaw.pitch) * k; }
    const up = sights.on || sights.loose; if (!up) { h.up = 0; gaze.grip = 0; if (!s.inVehicle && s.settings.followCam !== false && now - gaze.last > 650 && playerMotion.speed > 0.8 && Math.abs(T.joy.x) > 0.16 && T.joy.y < 0.55 && !fallen.current && !climb.current) camYaw.v -= T.joy.x * Math.min(1, playerMotion.speed / RUN) * 1.05 * dt * Math.min(1, (now - gaze.last - 650) / 500); return; }
    h.up += dt; if (s.settings.aimHelp === false) return; const marks: { x: number; y: number; z: number }[] = [], look = _b.set(-Math.sin(camYaw.v) * Math.cos(camYaw.pitch), -Math.sin(camYaw.pitch), -Math.cos(camYaw.v) * Math.cos(camYaw.pitch));
    for (const e of standing()) { if (!hostile(e)) continue; const dx = e.pos.x - cam.position.x, dy = e.pos.y + 1.22 - cam.position.y, dz = e.pos.z - cam.position.z, d = Math.hypot(dx, dy, dz); if (d > 46 || (dx * look.x + dy * look.y + dz * look.z) / d < 0.86 || clear(cam.position, _c.set(dx / d, dy / d, dz / d), d) < d - 1.1) continue; marks.push({ x: e.pos.x, y: e.pos.y + 1.22, z: e.pos.z }); }
    const t = drawTo({ x: cam.position.x, y: cam.position.y, z: cam.position.z, yaw: camYaw.v, pitch: camYaw.pitch }, marks, dt, h.up); camYaw.v += t.yaw; camYaw.pitch += t.pitch; gaze.grip = t.grip;
  }
  const fov = (cam: THREE.PerspectiveCamera, want: number, dt: number) => { if (Math.abs(cam.fov - want) > 0.05) { cam.fov = THREE.MathUtils.lerp(cam.fov, want, 1 - Math.exp(-dt * 6)); cam.updateProjectionMatrix(); } };

  function driveCamera(cam: THREE.PerspectiveCamera, s: ReturnType<typeof useStore.getState>, dt: number) {
    const vehicle = s.vehicles[s.inVehicle!]; if (!vehicle) return; const size = VEHICLE_SPECS[vehicle.kind].size, fast = Math.min(1, Math.abs(vehicleTelemetry.speed) / 28), t = chaseTarget(playerPos, drivenRender, s.inVehicle, performance.now()); camScale.current += (THREE.MathUtils.clamp(size[2] / 3.6, 0.85, 2.6) - camScale.current) * (1 - Math.exp(-dt * 3)); fov(cam, camYaw.mode === 3 ? 66 : 58 + (s.settings.reduceMotion ? 0 : fast * 12), dt);
    const yawEff = camYaw.v + (camYaw.lookBack ? Math.PI : 0), dir = _a.set(Math.sin(yawEff) * Math.cos(camYaw.pitch), Math.sin(camYaw.pitch), Math.cos(yawEff) * Math.cos(camYaw.pitch));
    if (camYaw.mode === 3) { const live = vehicleRuntime.get(vehicle.id), rb = live ? world.getRigidBody(live.handle) : null, q = rb?.rotation(), pose = vehicleSeatPose(vehicle.kind, s.seat ?? "driver"), eye = vehicleLocalToWorld([t.x, rb?.translation().y ?? t.y, t.z], vehicleYaw(q ? [q.x, q.y, q.z, q.w] : vehicle.q), pose.eye); cam.position.set(...eye); cam.lookAt(_b.copy(cam.position).addScaledVector(dir, -10)); return; }
    target.current.set(t.x, t.y + size[1] * 0.62 + 0.45, t.z); const dist = Math.max(4.4, camYaw.dist * 1.1 + 3) * camScale.current * (cam.aspect < 1 ? 1.35 : 1), handle = vehicleRuntime.get(vehicle.id)?.handle, hit = world.castRay(new rapier.Ray(target.current, dir), dist, true, undefined, undefined, undefined, body.current ?? undefined, k => !k.isSensor() && k.parent()?.handle !== handle);
    const before = boom.current.dist; boom.current = stepBoom(boom.current, dist, hit ? hit.timeOfImpact : null, dt, Math.abs(vehicleTelemetry.speed)); const closing = boom.current.dist < before - 1e-4, smooth = s.settings.reduceMotion ? 1 : 1 - Math.exp(-dt * 11), want = _b.copy(target.current).addScaledVector(dir, boom.current.dist); cam.position.lerp(want, closing ? Math.max(smooth, 1 - Math.exp(-dt * 16)) : smooth); cam.up.set(0, 1, 0); cam.lookAt(target.current);
  }
  /** The action key held over whatever the mission wants done here. */
  function holdOn(s: ReturnType<typeof useStore.getState>, p: { x: number; z: number }, busy: boolean, dt: number) {
    const o = s.nearby?.id === "stage" ? inReach(p.x, p.z) : null, me = playerMotion; if (o && o.secs > 0 && input.use && !busy && me.speed < 1.2) {
      if (stage.held === 0) { me.act = o.pose === "sit" ? null : { id: 70000 + ++landings.current, clip: o.pose === "drink" ? "Sip" : "PickUp_Table", rate: o.pose === "drink" ? 0.9 : 1.15, hold: true, blend: 0.18 }; if (o.pose === "drink") s.set({ prop: "kulhad" }); }
      stage.held = Math.min(1, stage.held + dt / o.secs); if (o.pose === "sit") anim.current = "sit"; if (stage.held < 1) return; o.done(); stage.held = 0; me.act = null; if (o.pose === "drink") setTimeout(() => useStore.getState().set({ prop: undefined }), 500); return;
    }
    if (stage.held > 0) { stage.held = Math.max(0, stage.held - dt * 3); if (me.act && me.act.id > 70000) me.act = null; if (s.prop === "kulhad") s.set({ prop: undefined }); }
  }
  function probe(s: ReturnType<typeof useStore.getState>, p: { x: number; z: number }) {
    let best: typeof s.nearby | undefined, bd = 3.2; const en = s.settings.lang === "english", danger = [...enemies.values()].some(e => !e.knockedAt && Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < 9);
    if (!danger) for (const n of NPCS) { const q = npcPositions.get(n.id) ?? { x: n.path[0][0], z: n.path[0][1] }, d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; best = { kind: "npc", id: n.id, label: en ? `Talk to ${n.name}` : `${n.nameHi} से बात करो` }; } }
    for (const v of Object.values(s.vehicles)) { const live = vehicleRuntime.get(v.id), d = Math.hypot((live?.x ?? v.p[0]) - p.x, (live?.z ?? v.p[2]) - p.z); if (Math.abs((live?.y ?? v.p[1]) - playerPos.y) > 3.6) continue; const boat = VEHICLE_SPECS[v.kind].cls === "boat"; if (d < (boat ? 5.9 : Math.max(bd, 4.5)) && !best) { bd = d; best = { kind: "vehicle", id: v.id, label: v.driver ? (en ? "Ride along" : "सवारी बनो") : en ? `${boat ? "Take out" : "Drive"} the ${VEHICLE_INFO[v.kind].name} (${VEHICLE_INFO[v.kind].cls})` : `${VEHICLE_INFO[v.kind].nameHi} चलाओ (${VEHICLE_INFO[v.kind].clsHi})` }; } }
    const cab = takeable(p.x, p.z); if (cab && (!best || (best.kind === "npc" && (s.wanted || cab.d < 0.7)) || (best.kind === "vehicle" && cab.d < bd - 2))) { const t = takeLabel(cab.i); best = { kind: "traffic", id: String(cab.i), label: en ? t[1] : t[0] }; }
    const stood = parking.near(p.x, p.z); if (stood && (!best || (best.kind === "vehicle" && stood.d < bd - 1.6))) { const v = VEHICLE_INFO[stood.b.kind]; best = { kind: "traffic", id: stood.b.id, label: en ? `Take the ${v.name}` : `${v.nameHi} ले लो` }; }
    const m = s.mission; if (m && !STEPS[m.def.id] && (m.def.kind === "photo" || m.def.kind === "social")) { const cp = m.def.checkpoints[m.index]; if (cp && Math.hypot(cp[0] - p.x, cp[1] - p.z) < m.def.radius) best = { kind: "checkpoint", id: m.def.id, label: m.def.id === "laddoo_chakkar" ? (en ? "Story action" : "कहानी आगे बढ़ाओ") : m.def.kind === "photo" ? (en ? "Take photo" : "फ़ोटो लो") : en ? "Sit together" : "साथ बैठो" }; }
    if (!best) for (const l of LANDMARKS) if (l.kind !== "park" && l.kind !== "ghat" && Math.hypot(l.p[0] - p.x, l.p[1] - p.z) < Math.min(l.r, 12) + 2) { best = { kind: "landmark", id: l.id, label: en ? l.name : l.nameHi }; break; }
    for (const sh of SHOPS) { const [cx, cz] = shopCounterPoint(sh); if (Math.hypot(cx - p.x, cz - p.z) < 2.2) best = { kind: "shop", id: sh.id, label: en ? `Talk to ${sh.keeper.name}` : `${sh.keeper.nameHi} से बात करो` }; }
    for (const st of metroStops) if (Math.hypot(st.p[0] - p.x, st.p[1] - p.z) < 3.6) best = { kind: "metro", id: st.id, label: en ? `Take the metro from ${st.name}` : `${st.nameHi} से मेट्रो पकड़ो` };
    if (Math.hypot(p.x - SETS.rest.x - 1, p.z - SETS.rest.z + 2.7) < 3) best = { kind: "checkpoint", id: "safehouse", label: "विश्राम / Save & heal" };
    if (!best || best.kind === "landmark") { const till = tillNear(p.x, p.z), job = till ? null : jobAt(p.x, p.z); if (till) best = { kind: "biz", id: till.id, label: business.label(till) }; else if (job) best = { kind: "job", id: job.id, label: en ? job.label[1] : job.label[0] }; }
    const coach = doorNear(p.x, p.z); if (coach) best = { kind: "train", id: "on", label: boardLabel(coach.train) };
    const own = homeSpot(p.x, p.z); if (own) best = { kind: "home", ...own };
    const o = inReach(p.x, p.z); if (o) best = { kind: "checkpoint", id: "stage", label: en ? o.label[1] : o.label[0] }; if (stage.finder?.on || stage.pin) best = undefined;
    if (best?.id !== s.nearby?.id || best?.label !== s.nearby?.label) s.set({ nearby: best });
  }
  function interact(s: ReturnType<typeof useStore.getState>) {
    const n = s.nearby, free = () => { if (document.pointerLockElement) document.exitPointerLock(); }; if (!n) return; if (n.id === "stage") { const o = inReach(playerPos.x, playerPos.z); if (o && o.secs === 0) { sfx.ui(); o.done(); } return; }
    if (n.id === "safehouse") { s.set({ health: 100 }); if (net.save()) s.toast("सुरक्षित · Game saved", "reward"); return; }
    if (n.id.startsWith("park:")) { if (s.vehicleTransition) return; const id = rideOff(n.id); if (!id) return; sfx.doorOpen(); net.place([playerPos.x, playerPos.y, playerPos.z]); useStore.getState().set({ vehicleTransition: "entering", nearby: undefined }); net.send({ t: "vehicle.enter", id, seat: "driver" }); return; }
    if (n.kind === "traffic") { const j = begin(Number(n.id), playerPos.x, playerPos.z); if (j) { jack.current = j; s.set({ nearby: undefined }); } return; } if (n.kind === "train") { const d = doorNear(playerPos.x, playerPos.z); if (d) { fight.current.cancel(playerMotion); board(d); const q = perch(); if (q) camYaw.v = Math.atan2(Math.sin(q.yaw) * 0.75 - Math.sin(q.dir) * 0.8, Math.cos(q.yaw) * 0.75 - Math.cos(q.dir) * 0.8); sfx.tread("wood", 1.4); s.set({ nearby: undefined }); } return; } if (n.kind === "biz") { business.use(n.id); return; } if (n.kind === "home") { atHome(n.id); if (n.id.startsWith("clothes")) free(); return; } if (n.kind === "job") { startJob(n.id); return; }
    if (n.kind === "metro") { s.set({ metro: n.id }); sfx.ui(); free(); } else if (n.kind === "shop") { s.set({ shop: n.id }); free(); } else if (n.kind === "npc") { s.set({ dialogue: { npc: n.id, lineId: "" } }); free(); }
    else if (n.kind === "vehicle") { if (s.vehicleTransition) return; s.set({ vehicleTransition: "entering" }); const v = s.vehicles[n.id]; net.send({ t: "vehicle.enter", id: n.id, seat: v?.driver ? "passenger" : "driver" }); sfx.doorOpen(); }
    else if (n.kind === "checkpoint" && s.mission) { net.send({ t: "mission.checkpoint", id: s.mission.def.id, index: s.mission.index, p: [playerPos.x, playerPos.y, playerPos.z] }); if (s.mission.def.kind === "photo") { sfx.camera(); s.set({ toasts: s.toasts }); flash(); } }
    else if (n.kind === "landmark") { const l = LANDMARKS.find(x => x.id === n.id)!; s.toast(s.settings.lang === "english" ? l.blurb : l.blurbHi); if (n.id === "naveen_market" || n.id === "garage") s.set({ paused: true, screen: "play" }); if (n.id === "naveen_market") window.dispatchEvent(new CustomEvent("kv:shop")); if (n.id === "garage") window.dispatchEvent(new CustomEvent("kv:garage")); }
  }
  useEffect(() => { gl.domElement.tabIndex = 0; }, [gl]);
  // QA hook (only when NEXT_PUBLIC_QA=1): lets automated browser tests move her and read state.
  useEffect(() => { if (process.env.NEXT_PUBLIC_QA !== "1") return; (window as unknown as { __kv?: unknown }).__kv = {
    pos: () => [playerPos.x, playerPos.y, playerPos.z], hop: (x: number, z: number, y = 1) => { const rb = body.current; if (rb && world.getRigidBody(rb.handle) === rb) { rb.setTranslation({ x, y: y + 0.95, z }, true); if (rb.isKinematic()) rb.setNextKinematicTranslation({ x, y: y + 0.95, z }); playerPos.set(x, y, z); } },
    state: () => { const s = useStore.getState(); return { screen: s.screen, players: Object.keys(s.players).length, nearby: s.nearby, mission: s.mission?.def.id, coins: s.profile?.coins, inVehicle: s.inVehicle, dialogue: s.dialogue, fps: s.fps }; },
    raw: () => scene, world: () => world, face: (yaw: number) => { camYaw.v = yaw; }, motion: () => playerMotion, net: () => ({ ...net.status(), connected: useStore.getState().connected }),
    scene: () => { const by: Record<string, number> = {}; let meshes = 0, tris = 0; scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { meshes++; const n = m.name || m.geometry?.type || "?"; by[n] = (by[n] || 0) + 1; const idx = m.geometry?.getIndex(); tris += idx ? idx.count / 3 : (m.geometry?.getAttribute("position")?.count || 0) / 3; } }); return { meshes, tris: Math.round(tris), by, calls: gl.info.render.calls, groups: scene.children.map(c => c.name || c.type) }; } }; }, [scene, world, gl]);

  return <>
    <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[SPAWN_POINT[0], SPAWN_POINT[1] + 1, SPAWN_POINT[2]]} enabledRotations={[false, false, false]}><CapsuleCollider args={[CHARACTER.halfHeight, CHARACTER.radius]} /></RigidBody>
    <group ref={vis} visible={!inVehicle}><Avatar appearance={appearance} anim={animState} protagonist outfit={outfit} weapon={weapon} motion={playerMotion} /></group>
  </>;
}
const NOBODY: import("./combatRuntime").EnemyState[] = [];
function flash() { const el = document.createElement("div"); el.style.cssText = "position:fixed;inset:0;background:#fff;opacity:.9;z-index:50;pointer-events:none;transition:opacity .35s"; document.body.appendChild(el); requestAnimationFrame(() => { el.style.opacity = "0"; setTimeout(() => el.remove(), 400); }); }
