"use client";
/**
 * The player on foot. Physics runs in fixed steps: footwork (footwork.ts), jumps, climbing over walls, blows (playerCombat.ts) and the
 * capsule that keeps her out of things. Drawing happens between those steps, so she and the camera glide at any frame rate. Whatever
 * her body should do is written to `playerMotion`, which her model reads every frame.
 */
import { useEffect, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { RigidBody, CapsuleCollider, useRapier, useBeforePhysicsStep, type RapierRigidBody } from "@react-three/rapier";
import * as THREE from "three";
import { SPAWN_POINT, NPCS, LANDMARKS, VEHICLE_SPECS, VEHICLE_INFO, vehicleSeatPose, vehicleLocalToWorld, vehicleYaw, STREET, SETS, SHOPS, STEPS, shopCounterPoint, type AnimState } from "@kanpurverse/shared";
import { Avatar } from "./Avatar";
import { locomotion } from "./HumanAvatar";
import { input, pollKeys, once, consumeLook, consumeZoom, clearOnce, camYaw, START_YAW } from "./input";
import { useStore, tl } from "../state/store";
import { stepStamina, runtime, fallDamage, FALL } from "./playerStatus";
import { blowsTaken, hurtPlayer, cycleWeapon, defence, enemies } from "./combatRuntime";
import { net, correction } from "../net/client";
import { sfx } from "../audio/sfx";
import { puff } from "./Dust";
import { findClearVehicleExit } from "./vehicleExit";
import { CHARACTER, createCharacterController, moveCharacter, placeCharacter, embeddedLift, EMBED_PROBE } from "./characterPhysics";
import { npcPositions, vehicleRuntime, playerPhysicsTelemetry, drivenRender, vehicleTelemetry, playerMotion, metroStops, playerPos as refPos, playerYaw } from "./refs";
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
  const drawn = useRef({ from: new THREE.Vector3(...SPAWN_POINT), to: new THREE.Vector3(...SPAWN_POINT), at: new THREE.Vector3(...SPAWN_POINT), yaw0: START_YAW, yaw1: START_YAW, lean: 0, debt: 0 }), boom = useRef(newBoom()), camScale = useRef(1), target = useRef(new THREE.Vector3()), ball = useRef<InstanceType<typeof rapier.Ball> | null>(null), arrival = useRef<{ until: number; next: number; faced: boolean } | null>(null), fitting = useRef<{ shop: string; yaw: number; far: number } | null>(null);
  useEffect(() => { const c = createCharacterController(world); controller.current = c; return () => { world.removeCharacterController(c); }; }, [world]);

  useBeforePhysicsStep(() => {
    const dt = world.timestep, s = useStore.getState(), rb = body.current, c = controller.current; if (!rb || !c) return; drawn.current.debt -= dt; pollKeys();
    const consumePressed = once("KeyG"), spitPressed = once("KeyV"), action = s.streetAction, elapsed = action ? performance.now() - action.at : Infinity, consuming = action?.action === "consume" && elapsed < STREET.consumeMs, spitting = action?.action === "spit" && elapsed < 450;
    if (action?.action === "spit" && lastStreet.current !== action.at) { lastStreet.current = action.at; window.dispatchEvent(new CustomEvent("kv:spit")); } if (consuming && lastStreet.current !== action?.at) { lastStreet.current = action!.at; sfx.packet(); walker.current.x = walker.current.z = 0; }
    const halted = s.paused || !!s.dialogue || !!s.cutscene || !!s.credits || !!s.shop || !!s.metro || !!s.dead || consuming || spitting;
    if (once("KeyC") && !halted) { camYaw.mode = ((camYaw.mode + 1) % 4) as 0 | 1 | 2 | 3; camYaw.dist = VIEWS[camYaw.mode].dist; camYaw.pitch = VIEWS[camYaw.mode].pitch; s.toast(tl(["कैमरा: सामान्य", "कैमरा: पास", "कैमरा: दूर", "कैमरा: आँखों से"][camYaw.mode], ["Camera: normal", "Camera: close", "Camera: wide", "Camera: first person"][camYaw.mode])); } camYaw.lookBack = input.lookBackHeld;

    rb.collider(0).setEnabled(!s.inVehicle); // riders are part of the vehicle, never a capsule inside its chassis
    if (s.inVehicle) { ride(s, rb, halted); return; }
    if (correction.p) { const p = correction.p; correction.p = null; placeCharacter(world, rb, p); walker.current = newWalker(walker.current.yaw); vy.current = 0; climb.current = null; playerPos.set(p[0], p[1], p[2]); drawn.current.from.copy(playerPos); drawn.current.to.copy(playerPos); shoulderCamera.reset(); if (correction.open) { correction.open = false; arrival.current = { until: performance.now() + 7000, next: 0, faced: false }; } }
    if (!halted && grounded.current) { if (consumePressed) net.send({ t: "street.consume" }); else if (spitPressed) net.send({ t: "street.spit" }); }
    const now = performance.now(), W = walker.current, me = playerMotion;
    if (climb.current) { climbOn(rb, dt); return; }

    // a camera at her eye, a borrowed bat or a mark to stand on take over some of the keys
    const pin = stage.pin, lens = stage.finder?.on ? stage.finder : null; if ((lens || s.prop) && !halted) { if (once("Mouse0") || once("KeyK") || (s.prop && once("Space"))) { if (lens) lens.shoot = true; else stage.tap = true; } if (lens && (once("KeyF") || once("KeyE"))) lens.on = false; }
    // what she is asked to do
    const fwd = halted || pin ? 0 : input.fwd, right = halted || pin ? 0 : input.right, size = Math.min(1, Math.hypot(fwd, right)), cy = camYaw.v; let mx = 0, mz = 0; if (size > 0.05) { const f = fwd / Math.hypot(fwd, right), r = right / Math.hypot(fwd, right); mx = -Math.sin(cy) * f + Math.cos(cy) * r; mz = -Math.cos(cy) * f - Math.sin(cy) * r; }
    const moving = size > 0.05, st = stepStamina(runtime, input.sprint && !input.aim && !low.current, moving, dt); runtime.stamina = st.stamina; runtime.exhausted = st.exhausted; runtime.sinceSprint = st.sinceSprint; if (once("KeyX") && !halted) { low.current = !low.current; } if (st.sprinting || !grounded.current) low.current = false; if (moving) emote.current = null;
    let speed = !moving ? 0 : st.sprinting ? SPRINT : low.current ? SNEAK : size > 0.75 ? (input.walk ? STROLL : runtime.exhausted ? TIRED : RUN) : STROLL;
    // blows, guard and sights
    camera.getWorldDirection(_head); const order: CombatOrder = s.prop ? { slow: 1 } : fight.current.update(dt, me, { x: playerPos.x, y: playerPos.y, z: playerPos.z, yaw: W.yaw }, { attack: !halted && !lens && (once("Mouse0") || once("KeyK")), aim: input.aim && !halted && !lens, moving: moving ? { x: mx, z: mz } : null, speed: Math.hypot(W.x, W.z), grounded: grounded.current, camera: camera.position, look: _head, camYaw: cy, pitch: camYaw.pitch - VIEWS[camYaw.mode].pitch * 0.4, blocked: halted || !!lens || !!emote.current || stage.held > 0, clear, throwIt: throwCracker }); speed *= order.slow;
    for (const b of blowsTaken.splice(0)) { shoulderCamera.jolt(Math.min(0.7, 0.2 + b.amount * 0.02)); if (b.from) { const side = wrap(Math.atan2(b.from.x - playerPos.x, b.from.z - playerPos.z) - W.yaw); if (!defence.up) { fight.current.flinch(me, Math.abs(side) < 0.7 ? 0 : Math.sign(side)); W.x -= Math.sin(W.yaw + side) * 1.6; W.z -= Math.cos(W.yaw + side) * 1.6; } } }
    if (!halted && !pin && grounded.current && once("Space") && !fight.current.busy) { if (!tryClimb(W, moving)) { vy.current = JUMP_V; grounded.current = false; low.current = false; sfx.step(); } }
    // feet, then the capsule
    const from = rb.translation(); let next = stepWalker(W, { x: mx, z: mz, speed, face: order.face ?? pin?.yaw ?? (s.cutscene && stage.face !== null ? stage.face : fitting.current?.yaw) }, grounded.current, dt); if (order.drive !== undefined) next = { ...next, x: Math.sin(next.yaw) * order.drive, z: Math.cos(next.yaw) * order.drive }; vy.current += GRAV * dt; const fallV = vy.current, result = moveCharacter(rb, c, { x: next.x * dt, y: vy.current * dt, z: next.z * dt }), np = result.next;
    if (result.grounded && !grounded.current) { if (fallV < -FALL.safeSpeed) hurtPlayer(fallDamage(-fallV), "fall"); if (fallV < -2.5) { me.landed = { id: ++landings.current, speed: -fallV }; shoulderCamera.jolt(Math.min(0.5, -fallV * 0.022)); puff(playerPos.x, playerPos.y, playerPos.z, 1.4); sfx.step(); } }
    grounded.current = result.grounded; airFor.current = grounded.current ? 0 : airFor.current + dt; if (grounded.current && vy.current < 0) vy.current = -0.5; if (np.y < 0.3) { np.y = 2.2; vy.current = 0; } // never let the capsule sink below the ground plane (after a world reload)
    { // City walls stream in after a load, so a 0.4 m platform can appear round her knees: step up on to any walkable top within reach.
      const feet = np.y - CHARACTER.feetOffset, hit = world.castRay(new rapier.Ray({ x: np.x, y: feet + EMBED_PROBE, z: np.z }, { x: 0, y: -1, z: 0 }), EMBED_PROBE, true, undefined, undefined, undefined, rb), lifted = embeddedLift(feet, hit ? hit.timeOfImpact : null); if (lifted !== null) { np.y = lifted + CHARACTER.feetOffset; if (vy.current < 0) vy.current = 0; } }
    if (pin) { np.x += (pin.x - np.x) * Math.min(1, dt * 6); np.z += (pin.z - np.z) * Math.min(1, dt * 6); }
    rb.setNextKinematicTranslation(np); playerPos.set(np.x, np.y - CHARACTER.feetOffset, np.z);
    const gone = Math.hypot(np.x - from.x, np.z - from.z) / dt; if (gone < Math.hypot(next.x, next.z) * 0.7) { next.x = (np.x - from.x) / dt; next.z = (np.z - from.z) / dt; } walker.current = next; playerYaw.v = next.yaw; // a wall takes the speed away, so she never runs on the spot
    if (process.env.NODE_ENV === "development") { const col = rb.collider(0), shape = col.shape as { halfHeight?: number; radius?: number }; Object.assign(playerPhysicsTelemetry, { bodyY: np.y, colliderY: col.translation().y, halfHeight: shape.halfHeight, radius: shape.radius, grounded: grounded.current }); }

    // what her body should show
    me.speed = Math.min(gone, SPRINT * 1.1); me.turning = next.turn; me.push = grounded.current ? next.push : 0; me.lean = -next.lean * 0.5; me.legs = next.legs; me.back = next.back; me.low = (me.low ?? 0) + ((low.current ? 1 : 0) - (me.low ?? 0)) * Math.min(1, dt * 8); me.breath = Math.max(0, 1 - runtime.stamina / 70);
    if (consuming || spitting) anim.current = "consume"; else if (s.dead) anim.current = "knockdown"; else if (emote.current && now < emote.current.until) { /* keep it */ } else if (!grounded.current && airFor.current > 0.09) anim.current = vy.current > 0.5 ? "jump" : "fall"; else anim.current = "idle";
    if (grounded.current && me.speed > 0.5) { foot.current += dt * locomotion(me.speed).cadence * 2; if (foot.current > 1) { foot.current -= 1; stepSurface(playerPos.x, playerPos.y, playerPos.z, me.speed, low.current); if (me.speed > RUN * 0.9) puff(playerPos.x, playerPos.y, playerPos.z, st.sprinting ? 1 : 0.6); } } was.current = grounded.current;
    const poses: [string, AnimState | string, number][] = [["Digit1", "Interact", 0], ["Digit2", "dance", 6000], ["Digit3", "laugh", 3200], ["Digit4", "celebrate", 3000], ["Digit5", "Namaste", 0], ["Digit6", "sit", 9000]]; for (const [k, a, ms] of poses) if (once(k) && !halted && grounded.current) { if (ms) { anim.current = a as AnimState; emote.current = { until: now + ms }; } else fight.current.gesture(me, a); net.send({ t: "emote", anim: ms ? (a as AnimState) : a === "Interact" ? "wave" : "highfive" }); }
    if (moving || me.act || halted || enemies.size) idleAt.current = now + 9000 + Math.random() * 7000; else if (now > idleAt.current && anim.current === "idle" && !me.guard) { idleAt.current = now + 12000 + Math.random() * 9000; fight.current.gesture(me, Math.random() < 0.5 ? "Look_Far" : "Fix_Strap"); }

    holdOn(s, np, halted, dt); probe(s, np); if ((once("KeyE") || once("KeyF")) && !halted) interact(s); if (!halted && once("KeyT")) cycleWeapon(); if (!halted && once("KeyR")) fight.current.reloadNow(me);
    if (anim.current !== animState) setAnimState(anim.current); refPos.set(playerPos.x, playerPos.y, playerPos.z); net.sendState([playerPos.x, playerPos.y, playerPos.z], next.yaw, anim.current); remember(next.yaw, next.lean); if (s.settings.touch) clearOnce();
  });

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
      if (Math.abs(vehicleTelemetry.speed) > 1) s.toast(tl("पहिले गाड़ी रोको, फिर उतरो।", "Stop the vehicle before getting out."), "error");
      else { const p = findClearVehicleExit(world, rapier, actual, s.seat ?? "driver", rb, vehicleBody ?? undefined); if (p) { s.set({ vehicleTransition: "exiting" }); net.send({ t: "vehicle.exit", p }); shoulderCamera.reset(); } else s.toast(tl("इहाँ से उतरने की जगह नहीं है। गाड़ी खुली जगह ले चलो।", "No clear exit. Move the vehicle to an open space."), "error"); }
    }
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
    const dt = Math.min(raw, 0.1), s = useStore.getState(), d = drawn.current, cam = camera as THREE.PerspectiveCamera, look = consumeLook(), halted = s.paused || !!s.dialogue || !!s.cutscene || !!s.credits || !!s.shop || !!s.metro; const zoomed = sights.on ? 0.55 : 1, sens = 0.0024 * s.settings.sensitivity * zoomed;
    if (!halted) { camYaw.v -= look.dx * sens; camYaw.pitch = THREE.MathUtils.clamp(camYaw.pitch + look.dy * sens * (s.settings.invertY ? -1 : 1), -0.75, 1.15); } camYaw.dist = THREE.MathUtils.clamp(camYaw.dist + consumeZoom() * 0.45, s.inVehicle ? 2.5 : 1.8, 12);
    // where she is right now, between the last two physics steps
    d.debt = Math.min(world.timestep, d.debt + dt); const k = THREE.MathUtils.clamp(d.debt / world.timestep, 0, 1); d.at.lerpVectors(d.from, d.to, k); const yaw = d.yaw0 + wrap(d.yaw1 - d.yaw0) * k, v = vis.current;
    if (v && !s.inVehicle) { v.position.copy(d.at); v.rotation.set(0, yaw, 0, "YXZ"); v.rotation.z += (d.lean - v.rotation.z) * Math.min(1, dt * 9); const walls = d.at.y > 0.03 || playerPos.y > 0.03; playerMotion.ground = grounded.current && !climb.current && walls ? groundUnder.current : null; }
    // eyes go to whoever is close, otherwise where the camera looks
    { let best = 5.5, at: { x: number; y: number; z: number } | null = null; if (enemies.size) for (const e of enemies.values()) { const q = Math.hypot(e.pos.x - d.at.x, e.pos.z - d.at.z); if (!e.knockedAt && q < best + 3) { best = q; at = { x: e.pos.x, y: e.pos.y + 1.6, z: e.pos.z }; } } if (!at) for (const p of npcPositions.values()) { const q = Math.hypot(p.x - d.at.x, p.z - d.at.z); if (q < best) { best = q; at = { x: p.x, y: 1.6, z: p.z }; } }
      const ahead = camYaw.v + Math.PI, wantYaw = at && playerMotion.speed < 3 ? Math.atan2(at.x - d.at.x, at.z - d.at.z) : ahead, off = wrap(wantYaw - yaw), reach = Math.abs(off) > 2.1 ? 0 : 1; playerMotion.look = { yaw: off, pitch: at ? Math.atan2(d.at.y + 1.58 - at.y, Math.max(0.6, best)) : THREE.MathUtils.clamp(camYaw.pitch - 0.16, -0.5, 0.5), weight: reach * (sights.on ? 0.35 : playerMotion.speed > 6 ? 0.35 : 0.8) }; }
    if (s.inVehicle) { driveCamera(cam, s, dt); return; }
    if (s.shop && SHOPS.find(q => q.id === s.shop)?.type === "clothing") { dressingRoom(cam, s.shop, d.at); if (v) v.visible = true; return; } if (fitting.current) { fitting.current = null; cam.clearViewOffset(); shoulderCamera.reset(); }
    if (arrival.current) lookRound(arrival.current, d.at);
    const view = VIEWS[camYaw.mode], aiming = sights.on, back = camYaw.v + (camYaw.lookBack ? Math.PI : 0), height = 1.5 - 0.42 * (playerMotion.low ?? 0) + (view.dist > 5 ? 0.15 : 0);
    if (camYaw.mode === 3 || stage.finder?.on) { if (v) v.visible = false; const eye = 1.56 - 0.45 * (playerMotion.low ?? 0) + Math.sin((playerMotion.phase ?? 0) * Math.PI * 4) * 0.018 * Math.min(1, playerMotion.speed / 5) * (s.settings.reduceMotion ? 0 : 1); cam.position.set(d.at.x + Math.sin(yaw) * 0.1, d.at.y + eye, d.at.z + Math.cos(yaw) * 0.1); _c.set(-Math.sin(back) * Math.cos(camYaw.pitch), -Math.sin(camYaw.pitch), -Math.cos(back) * Math.cos(camYaw.pitch)); cam.lookAt(_b.copy(cam.position).add(_c)); fov(cam, stage.finder?.on ? 44 : aiming ? 50 : 68, dt); return; }
    const dist = aiming ? 1.5 : camYaw.dist + (playerMotion.speed > 6.2 ? 0.55 : 0), portrait = cam.aspect < 1 ? 1.35 : 1; shoulderCamera.update(cam, { x: d.at.x, y: d.at.y + height, z: d.at.z, yaw: back, pitch: camYaw.pitch, dist: dist * portrait, shoulder: aiming ? 0.52 : view.side * (camYaw.lookBack ? -1 : 1) / Math.max(1, portrait), fov: aiming ? (styleOf(s.game.equipped) === "spray" ? 56 : 44) : playerMotion.speed > 6.2 && !s.settings.reduceMotion ? 67 : 58, speed: playerMotion.speed, phase: playerMotion.phase ?? 0, steady: s.settings.reduceMotion }, dt, feel);
    if (v) v.visible = shoulderCamera.gap > 0.62; // squeezed right against her by a wall: hide her rather than show the inside of her head
  });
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
    for (const v of Object.values(s.vehicles)) { const d = Math.hypot(v.p[0] - p.x, v.p[2] - p.z), boat = VEHICLE_SPECS[v.kind].cls === "boat"; if (d < (boat ? 5.9 : Math.max(bd, 4.5)) && !best) { bd = d; best = { kind: "vehicle", id: v.id, label: v.driver ? (en ? "Ride along" : "सवारी बनो") : en ? `${boat ? "Take out" : "Drive"} the ${VEHICLE_INFO[v.kind].name} (${VEHICLE_INFO[v.kind].cls})` : `${VEHICLE_INFO[v.kind].nameHi} चलाओ (${VEHICLE_INFO[v.kind].clsHi})` }; } }
    const m = s.mission; if (m && !STEPS[m.def.id] && (m.def.kind === "photo" || m.def.kind === "social")) { const cp = m.def.checkpoints[m.index]; if (cp && Math.hypot(cp[0] - p.x, cp[1] - p.z) < m.def.radius) best = { kind: "checkpoint", id: m.def.id, label: m.def.id === "laddoo_chakkar" ? (en ? "Story action" : "कहानी आगे बढ़ाओ") : m.def.kind === "photo" ? (en ? "Take photo" : "फ़ोटो लो") : en ? "Sit together" : "साथ बैठो" }; }
    if (!best) for (const l of LANDMARKS) if (l.kind !== "park" && l.kind !== "ghat" && Math.hypot(l.p[0] - p.x, l.p[1] - p.z) < Math.min(l.r, 12) + 2) { best = { kind: "landmark", id: l.id, label: en ? l.name : l.nameHi }; break; }
    for (const sh of SHOPS) { const [cx, cz] = shopCounterPoint(sh); if (Math.hypot(cx - p.x, cz - p.z) < 2.2) best = { kind: "shop", id: sh.id, label: en ? `Talk to ${sh.keeper.name}` : `${sh.keeper.nameHi} से बात करो` }; }
    for (const st of metroStops) if (Math.hypot(st.p[0] - p.x, st.p[1] - p.z) < 3.6) best = { kind: "metro", id: st.id, label: en ? `Take the metro from ${st.name}` : `${st.nameHi} से मेट्रो पकड़ो` };
    if (Math.hypot(p.x - SETS.rest.x - 1, p.z - SETS.rest.z + 2.7) < 3) best = { kind: "checkpoint", id: "safehouse", label: "विश्राम / Save & heal" };
    const o = inReach(p.x, p.z); if (o) best = { kind: "checkpoint", id: "stage", label: en ? o.label[1] : o.label[0] }; if (stage.finder?.on || stage.pin) best = undefined;
    if (best?.id !== s.nearby?.id || best?.label !== s.nearby?.label) s.set({ nearby: best });
  }
  function interact(s: ReturnType<typeof useStore.getState>) {
    const n = s.nearby, free = () => { if (document.pointerLockElement) document.exitPointerLock(); }; if (!n) return; if (n.id === "stage") { const o = inReach(playerPos.x, playerPos.z); if (o && o.secs === 0) { sfx.ui(); o.done(); } return; }
    if (n.id === "safehouse") { s.set({ health: 100 }); if (net.save()) s.toast("सुरक्षित · Game saved", "reward"); return; }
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
function flash() { const el = document.createElement("div"); el.style.cssText = "position:fixed;inset:0;background:#fff;opacity:.9;z-index:50;pointer-events:none;transition:opacity .35s"; document.body.appendChild(el); requestAnimationFrame(() => { el.style.opacity = "0"; setTimeout(() => el.remove(), 400); }); }
