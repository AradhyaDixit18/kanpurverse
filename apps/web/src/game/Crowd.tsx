"use client";
/**
 * People going about their day on the pavements close to the player. Everyone further off is only a place and a pose (streetFolk.ts); as one of
 * them comes near, the person here with the same face takes over from him, and hands him back when she has gone by. They walk, stop to
 * talk or look at a shop, glance at passers-by, make way, and jump clear of cars. They follow the footpath and never need the physics to
 * find their way, so a full street costs little.
 *
 * They can be hurt. A blow makes most of them run and some of them hit back; a shot or a body on the road empties the pavement; whoever
 * sees a crime takes out a phone. Somebody with no health left falls where he stands and stays there until nobody is looking.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { RigidBody, CapsuleCollider, useBeforePhysicsStep, useRapier, interactionGroups, type RapierRigidBody } from "@react-three/rapier";
import * as THREE from "three";
import type { AnimState, Appearance } from "@kanpurverse/shared";
import { drivenCar, relation, roadDamage, slowCar, throwDir, PEOPLE_GROUP, type CarPose } from "./vehicleHits";
import { CHARACTER } from "./characterPhysics";
import { segPoint, roadsVersion, onRoadsChange } from "./roads";
import { about, hasBrolly, nearestWay, offOf, oneOf, onward, type Extra, type Way } from "./streetFolk";
import { STANCE, type Move } from "./crowdMoves";
import { weatherNow } from "./weather";
import { Avatar } from "./Avatar";
import { DANCE, danceAt, runtime } from "./playerStatus";
import { ANSWERS, hello, playerMotion, playerPos, playerYaw } from "./refs";
import { enemies, hurtPlayer, mark, wound, type EnemyState } from "./combatRuntime";
import { folk, frightAt } from "./folk";
import { calling, law } from "./law";
import { Ragdoll } from "./ragdoll";
import { newWalker, stepWalker, wrap, type Walker } from "./footwork";
import { parkedBoxes, roundCars, type Round } from "./parked";
import { STRIKES } from "./motionClips";
import type { BodyCues } from "./bodyCues";
import { habitOf } from "./habits";
import type { PersonKit } from "./peopleKit";
import { useStore } from "../state/store";
import { sfx } from "../audio/sfx";

const GROUPS = interactionGroups(PEOPLE_GROUP);
let lastStruck = 0;
/** The player's vehicle hit someone: a thud, the car loses some speed, and at most every few seconds a warning. */
export function personStruck(gentle = true) { sfx.crash(gentle ? 0.3 : 0.55); slowCar(gentle ? 0.82 : 0.72); const now = performance.now(); if (now - lastStruck > 5000) { lastStruck = now; const s = useStore.getState(); s.toast(s.settings.lang === "english" ? "Watch out! You hit someone." : "अरे भइया, देख के चलाओ! किसी को टक्कर लग गई।", "error"); } }
export interface Passer { app: Appearance; kit: PersonKit; pace: number }
export const FOLK = { health: 42, /** Metres to which somebody is solid and can be hit. */ near: 60, /** Seconds a body stays. */ lie: 26 };
type Mood = "calm" | "flee" | "cower" | "fight" | "surrender" | "phone" | "down" | "rise" | "dead";
/** Somebody who starts out in the road instead of on the pavement: thrown out of a vehicle that is no longer his. */
export interface Born { x: number; z: number; yaw: number; push: { x: number; y: number; z: number }; hurt: number }
let acts = 400000;
/** How near two people can be to each other, middle to middle (m). */
const BODIES = 0.62;
/** What people stop for on the way: a message, a breather, a look about. */
const PAUSES: Move[] = ["text", "text", "hips", "back", "idle", "idle", "phone"];

export function Walking({ who, index, id, born, onGone }: { who: Passer; index: number; id: string; born?: Born; onGone?: () => void }) {
  const { world } = useRapier(), camera = useThree(s => s.camera), body = useRef<RapierRigidBody>(null), vis = useRef<THREE.Group>(null), [anim, setAnim] = useState<AnimState>("idle"), [held, setHeld] = useState<string>(), cues = useMemo<BodyCues>(() => ({ speed: 0, habit: habitOf(who, index) }), [who, index]), female = who.app.body === "f";
  const me = useMemo<EnemyState>(() => ({ id, mission: "", pos: new THREE.Vector3(0, 0, -9000), health: FOLK.health, stunUntil: 0, knockedAt: 0, hitAt: 0, attackAt: 0, yaw: 0, blows: 0, side: "folk", tall: who.kit.height }), [id, who]);
  const m = useRef({ way: null as Way | null, /** Whom in the crowd he is, and how he stood there. */ extra: null as Extra | null, face: null as number | null, how: "idle" as Move, hi: 0, reply: null as [string, number?] | null, replyIn: 0, claps: 0, clapping: "", busy: 0, cross: 0, w: newWalker(), x: 0, z: -9000, from: new THREE.Vector3(0, 0, -9000), to: new THREE.Vector3(0, 0, -9000), yaw0: 0, yaw1: 0, debt: 0, stop: 0, t: Math.random() * 9, glance: 0, mood: "calm" as Mood, moodFor: 0, seen: 0, dodged: 0, strike: 0, struck: false, brave: false, cry: 0, carAt: -9, first: true, bumped: -9, round: { box: null, turn: 1, free: 0 } as Round });
  useEffect(() => { const q = m.current; cues.off = !born; return () => { folk.delete(id); if (q.extra) about.now?.drop(q.extra); q.extra = null; }; }, [id, cues, born]);
  const act = (clip: string | null, rate = 1, hold = false, full = true, blend = 0.1, from = 0) => { cues.act = clip ? { id: ++acts, clip, rate, hold, full, blend, from } : null; };
  /** Limp, with whatever threw him behind him. */
  const limp = (x: number, y: number, z: number, tumble: number, at = 1.2, hit = 0) => { act(null); cues.guard = undefined; const push = { x, y, z, tumble, at, hit }; if (cues.rag && !cues.rag.rising) cues.rag.kick(push); else cues.rag = new Ragdoll(push); cues.speed = 0; };
  const feel = (mood: Mood, seconds: number) => { const q = m.current; q.mood = mood; q.moodFor = seconds; };

  useBeforePhysicsStep(() => {
    const dt = world.timestep, q = m.current, rb = body.current; q.debt -= dt; q.t += dt; if (!rb) return; const e = camera.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1, look: [number, number] = [-e[8] / l, -e[10] / l], dx = q.x - playerPos.x, dz = q.z - playerPos.z, d = Math.hypot(dx, dz), s = useStore.getState(), now = performance.now(), hidden = (dx * look[0] + dz * look[1]) / (d || 1) < -0.1;
    const place = (x: number, z: number, yaw: number) => { q.x = x; q.z = z; q.w = newWalker(yaw); q.from.set(x, 0, z); q.to.set(x, 0, z); q.yaw0 = q.yaw1 = yaw; rb.setTranslation({ x, y: CHARACTER.feetOffset, z }, false); me.pos.set(x, 0, z); };
    if (born && q.first) { q.first = false; place(born.x, born.z, born.yaw); me.health = FOLK.health - born.hurt; folk.set(id, me); q.way = nearestWay(born.x, born.z) ?? nearestWay(born.x, born.z, 400); if (!born.push.x && !born.push.z) { run(playerPos.x, playerPos.z); return; } limp(born.push.x, born.push.y, born.push.z, 1.5, 1.3, 0.6); q.brave = !female && Math.random() < 0.3; feel("down", 1.5 + Math.random() * 0.8); q.seen = me.blows ?? 0; if (Math.random() < 0.8) sfx.shout(born.x, born.z); return; }
    const streets = about.now, ring = streets?.ring ?? 34, gone = q.mood === "dead" ? q.moodFor <= 0 && (d > 34 && hidden || d > 95) : born ? d > 135 || (d > 75 && (dx * look[0] + dz * look[1]) / d < -0.3) : d > ring + 9 && (q.mood === "calm" || d > ring + 60); if (q.mood === "dead") q.moodFor -= dt;
    if (born) { if (gone) { folk.delete(id); onGone?.(); } if (gone || !q.way) return; }
    else if (!q.extra) { // nobody just now: is anyone with this face coming near?
      const e = streets?.claim(index); if (!e) return; q.extra = e; q.way = { ...e.way }; place(e.x, e.z, e.yaw); q.stop = e.stop; q.face = e.stop > 0 ? e.yaw : null; q.how = e.move === "walk" || e.move === "run" ? "idle" : e.move; q.reply = null; q.claps = 0; q.busy = 0; q.hi = hello.at; if (!e.stop) { const v = e.flee ? 4.5 : who.pace; q.w.x = Math.sin(e.yaw) * v; q.w.z = Math.cos(e.yaw) * v; } cues.start = e.phase; cues.off = false;
      cues.rag = null; cues.gone = false; act(null); feel(e.flee ? "flee" : "calm", e.flee); Object.assign(me, { health: FOLK.health, knockedAt: 0, stunUntil: 0, purse: 20 + Math.floor(Math.random() * 240), shove: 0 }); q.seen = me.blows ?? 0; q.brave = !female && Math.random() < 0.28; folk.delete(id); return;
    } else if (gone || !q.way) { // she has gone by, or he has lain there long enough
      if (q.mood === "dead" || !q.way) streets?.drop(q.extra); else streets?.giveBack(q.extra, q.x, q.z, q.w.yaw, q.way, cues.phase ?? 0, q.stop, q.how); q.extra = null; q.way = null; cues.off = true; cues.rag = null; folk.delete(id); rb.collider(0).setEnabled(false); return;
    } else { q.extra.x = q.x; q.extra.z = q.z; q.extra.yaw = q.w.yaw; q.extra.flee = q.mood === "calm" ? 0 : 1; }
    const near = d < FOLK.near, car = near ? drivenCar() : null, W: Walker = q.w; if (near !== folk.has(id)) { if (near) folk.set(id, me); else folk.delete(id); } let goal: { x: number; z: number; speed: number; face?: number } = { x: 0, z: 0, speed: 0 }, next: AnimState = "idle", hand: string | undefined; cues.guard = undefined; cues.idle = undefined;
    // what has just been done to him
    if (car && q.mood !== "dead") { const rel = relation(q.x, q.z, car); if (rel.hit && q.t - q.carAt > 0.6) { q.carAt = q.t; byCar(car, rel); } }
    if ((me.blows ?? 0) !== q.seen) {
      q.seen = me.blows ?? 0; const [hx, hz] = me.from ?? [0, 1], how = me.how ?? {}; if (me.knockedAt) die(hx, hz);
      else if (how.kind === "blast" || (me.thrown ?? 0) > 5.5) { limp(hx * (me.thrown ?? 4) * 0.7, how.lift ?? 2, hz * (me.thrown ?? 4) * 0.7, 2.5); feel("down", 1.8 + Math.random()); }
      else if (q.mood !== "down" && q.mood !== "rise") { const side = wrap(Math.atan2(-hx, -hz) - W.yaw); cues.freeze = 0.05; act(Math.abs(side) < 0.75 ? "Hit_Chest" : side > 0 ? "Hit_Left" : "Hit_Right", 1.05, false, true, 0.03); if (Math.random() < 0.6) sfx.shout(q.x, q.z); if (q.brave && how.kind !== "shot" && !s.inVehicle && me.health > 12) feel("fight", 14); else if (q.mood !== "fight") run(playerPos.x, playerPos.z); }
    }
    if (q.mood !== "dead" && q.mood !== "down" && q.mood !== "rise" && q.mood !== "fight") {
      const fright = frightAt(q.x, q.z), goons = [...enemies.values()].some(o => !o.knockedAt && Math.hypot(o.pos.x - q.x, o.pos.z - q.z) < 13); if (fright && (q.mood === "calm" || q.mood === "phone") && Math.hypot(fright.x - q.x, fright.z - q.z) < fright.r * (0.6 + ((index * 0.37) % 0.4))) { if (calling(id) && d > 9) { if (q.mood !== "phone") { act("Phone_Loop", 1, true, false, 0.25); feel("phone", 6); sfx.phone(q.x, q.z); } } else run(fright.x, fright.z); } else if (goons && q.mood === "calm") run(playerPos.x, playerPos.z);
      else if (q.mood === "calm" && near && calling(id)) { act("Phone_Loop", 1, true, false, 0.25); feel("phone", 6); }
    }
    // and what he does about it
    if (q.mood === "dead" || q.mood === "down") { cues.speed = 0; if (q.mood === "down") { q.moodFor -= dt; if (q.moodFor <= 0 && (!cues.rag || cues.rag.t > 1.1 || !cues.rag.live)) { const r = cues.rag; if (r?.live) { const at = r.stand(); r.release(); place(at.x, at.z, at.yaw); act(at.back ? "Get_Up" : "Get_Up_Front", 1.05, false, true, 0.01); } else cues.rag = null; feel("rise", 1.5); } } }
    else if (q.mood === "rise") { q.moodFor -= dt; if (q.moodFor <= 0) { act(null); if (!q.way || Math.hypot(...off(q.way)) > 6) q.way = nearestWay(q.x, q.z) ?? q.way; if (born && q.brave && !s.inVehicle && d < 7) feel("fight", 12); else run(playerPos.x, playerPos.z); } }
    else if (q.mood === "fight") {
      q.moodFor -= dt; const to = Math.atan2(-dx, -dz), gap = d; cues.guard = "Guard_Loop"; if (q.moodFor <= 0 || s.inVehicle || s.dead || gap > 16 || me.health < 10 || law.w.stars > 1) { act(null); run(playerPos.x, playerPos.z); }
      else if (q.strike > 0) { const k = STRIKES.Cross; q.strike += dt; goal = { x: 0, z: 0, speed: 0, face: to }; if (!q.struck && q.strike >= k.contact) { q.struck = true; if (gap < 1.7 && Math.abs(wrap(to - W.yaw)) < 0.8) { mark({ kind: "hit", x: playerPos.x + dx / gap * 0.25, y: playerPos.y + 1.35, z: playerPos.z + dz / gap * 0.25, dx: -dx / gap, dy: 0.2, dz: -dz / gap, power: 0.5 }); sfx.hit(); hurtPlayer(5, "enemy", { x: q.x, z: q.z }); } } if (q.strike > k.time + 0.75) q.strike = 0; }
      else if (gap < 1.45) { q.strike = 0.001; q.struck = false; act(Math.random() < 0.5 ? "Cross" : "Hook", 0.9, false, true, 0.08); } else goal = { x: -dx / gap, z: -dz / gap, speed: gap > 4 ? 4.6 : 2.2, face: gap < 5 ? to : undefined };
    }
    else if (q.mood === "cower" || q.mood === "surrender") { q.moodFor -= dt; if (q.moodFor <= 0 || (q.mood === "surrender" && d > 14)) { act(null); run(playerPos.x, playerPos.z); } }
    else if (q.mood === "phone") { q.moodFor -= dt; if (q.moodFor <= 0) { act(null); feel("calm", 0); run(playerPos.x, playerPos.z); } }
    else {
      const w = q.way, fleeing = q.mood === "flee", dances = runtime.party && !fleeing; if (fleeing) { q.moodFor -= dt; if (q.moodFor <= 0) feel("calm", 0); }
      // she greets him, and he greets her back
      if (hello.at !== q.hi) { q.hi = hello.at; if (hello.kind && !fleeing && !dances && d < 7.5 && now - hello.at < 900 && (d < 2.2 || Math.abs(wrap(Math.atan2(dx, dz) - playerYaw.v)) < 1.2)) { q.reply = oneOf(ANSWERS[hello.kind], Math.random()); q.replyIn = 0.3 + Math.random() * 0.7; q.stop = Math.max(q.stop, 3.4 + (q.reply[1] ?? 0)); q.face = Math.atan2(-dx, -dz); q.how = "idle"; } }
      if (q.reply && (q.replyIn -= dt) <= 0) { const [clip, long] = q.reply; q.reply = null; if (long) { q.claps = long; q.clapping = clip; } else { act(clip, 1, false, false, 0.18); q.busy = q.t + 2.3; } } if (q.claps > 0) q.claps -= dt;
      const wet = weatherNow.rain > 0.3 && !fleeing, want = dances ? "Dance_Loop" : fleeing ? null : q.claps > 0 ? q.clapping : wet ? (hasBrolly(index) ? "Umbrella_Loop" : q.stop > 0 ? null : "Cover_Head_Loop") : null, has = cues.act?.hold ? cues.act.clip : null; if (want !== has && (q.t > q.busy || dances)) { if (want) act(want, want === "Dance_Loop" ? DANCE.rate : 1, true, want === "Dance_Loop" || want === "Laugh_Loop", 0.3, want === "Dance_Loop" ? danceAt(now) : 0); else act(null); }
      const threat = car ? relation(q.x, q.z, car) : null; if (threat?.threat && q.dodged < 3) { const rx = Math.cos(car!.yaw), rz = -Math.sin(car!.yaw); goal = { x: rx * threat.side, z: rz * threat.side, speed: 3.6 }; q.dodged += dt * 3.4; }
      else if (dances) goal = { x: 0, z: 0, speed: 0, face: Math.atan2(-dx, -dz) };
      else {
        if (!threat?.threat) { if (q.dodged > 0.7 && now - q.cross > 9000 && !fleeing) { q.cross = now; q.stop = 2.2; q.how = "idle"; q.face = Math.atan2(car ? car.x - q.x : -dx, car ? car.z - q.z : -dz); act("Arre", 1, false, false, 0.12); q.busy = q.t + 1.8; if (Math.random() < 0.7) sfx.shout(q.x, q.z); } q.dodged = Math.max(0, q.dodged - dt * 0.5); }
        if (q.stop > 0 && !fleeing) { q.stop -= dt; const st = STANCE[q.how]; next = q.how === "talk" ? "talk" : "idle"; if (q.how === "phone") cues.idle = "Phone_Loop"; else if (st) { cues.idle = st.clip; hand = st.held; } const shop = w.side > 0 ? 1 : -1, facing = q.face ?? ((index + Math.floor(q.t / 21)) % 3 === 0 ? Math.atan2(w.seg.nx * shop, w.seg.nz * shop) : W.yaw); goal = { x: 0, z: 0, speed: 0, face: facing }; }
        else { q.face = null; const ahead = Math.min(w.seg.len, Math.max(0, w.d + w.dir * 2.2)), [tx, tz] = segPoint(w.seg, ahead, offOf(w)); let vx = tx - q.x, vz = tz - q.z; const L = Math.hypot(vx, vz) || 1; vx /= L; vz /= L; if (near && d < 1.7 && playerPos.y < 1) { const side = Math.sign(dx * vz - dz * vx) || 1; vx += vz * side * (1.7 - d) * 1.2; vz -= vx * side * (1.7 - d) * 1.2; } goal = { x: vx, z: vz, speed: fleeing ? 4.7 + (index % 5) * 0.22 : who.pace * (wet && !hasBrolly(index) ? 1.7 : 1) }; const g = Math.hypot(goal.x, goal.z) || 1; goal.x /= g; goal.z /= g; w.d += w.dir * dt * goal.speed * 0.98; const [hx, hz] = segPoint(w.seg, Math.min(w.seg.len, Math.max(0, w.d)), offOf(w)); if (Math.hypot(hx - q.x, hz - q.z) > 3.5) w.d -= w.dir * dt * goal.speed; if (w.d < 0 || w.d > w.seg.len) q.way = onward(w); if (!wet && Math.random() < dt * 0.014) { q.stop = 5 + Math.random() * 16; q.how = oneOf(PAUSES, Math.random()); } }
      }
    }
    const idle = q.mood === "dead" || q.mood === "down" || q.mood === "rise"; if (idle) { q.w = { ...newWalker(q.w.yaw) }; } else { const go = goal.speed > 0, by = d < 80 ? roundCars(parkedBoxes(s.vehicles), q.x, q.z, go ? goal.x : 0, go ? goal.z : 0, q.round) : null; if (by) goal = { x: by.x, z: by.z, speed: by.out ? Math.max(1.6, goal.speed) : goal.speed, face: go ? undefined : goal.face };
      q.w = stepWalker(W, goal, true, dt); const push = me.shove ?? 0; if (push > 0.05) { q.w.x = q.w.x * 0.4 + (me.from?.[0] ?? 0) * push; q.w.z = q.w.z * 0.4 + (me.from?.[1] ?? 0) * push; me.shove = push * Math.exp(-dt * 7); } q.x += q.w.x * dt; q.z += q.w.z * dt;
      // two people do not stand in one place: she shoulders past him, and he staggers if she came at a run
      if (d < 3 && !s.inVehicle && Math.abs(playerPos.y) < 1.3) { const ex = q.x - playerPos.x, ez = q.z - playerPos.z, gap = Math.hypot(ex, ez) || 0.01; if (gap < BODIES) { const k = Math.min(BODIES - gap, 3.2 * dt) / gap; q.x += (ex || 0.01) * k; q.z += ez * k; } if (gap < BODIES + 0.24 && playerMotion.speed > 3.6 && q.t - q.bumped > 2.5 && q.mood !== "fight") { q.bumped = q.t; const side = wrap(Math.atan2(-ex, -ez) - q.w.yaw); act(Math.abs(side) < 0.75 ? "Hit_Chest" : side > 0 ? "Hit_Left" : "Hit_Right", 1.1, false, false, 0.06); q.busy = q.t + 0.9; me.from = [ex / gap, ez / gap]; me.shove = Math.min(2.6, playerMotion.speed * 0.4); sfx.step(); if (Math.random() < 0.7) sfx.shout(q.x, q.z); } } }
    const solid = near && !idle; if (solid) rb.setNextKinematicTranslation({ x: q.x, y: CHARACTER.feetOffset, z: q.z }); if (rb.collider(0).isEnabled() !== solid) { rb.collider(0).setEnabled(solid); if (solid) rb.wakeUp(); else rb.sleep(); }
    if (idle && cues.rag?.live) { cues.rag.where(_v); me.pos.set(_v.x, Math.max(0, _v.y - 0.9), _v.z); } else me.pos.set(q.x, 0, q.z); me.yaw = q.w.yaw;
    if (!idle) { cues.speed = Math.hypot(q.w.x, q.w.z); cues.turning = q.w.turn; cues.push = q.w.push; cues.lean = -q.w.lean * 0.5; if (q.t > q.glance) { q.glance = q.t + 1.2 + Math.random() * 3.5; const off = wrap(Math.atan2(-dx, -dz) - q.w.yaw); cues.look = d < 5 && Math.abs(off) < 1.9 ? { yaw: off, pitch: 0, weight: 0.85 } : { yaw: (Math.random() - 0.5) * 1.1, pitch: (Math.random() - 0.4) * 0.2, weight: 0.7 }; } }
    q.from.copy(q.to); q.to.set(q.x, 0, q.z); q.yaw0 = q.yaw1; q.yaw1 = q.w.yaw; if (next !== anim) setAnim(next); if (hand !== held) setHeld(hand);

    function off(w: Way): [number, number] { const [x, z] = segPoint(w.seg, Math.min(w.seg.len, Math.max(0, w.d)), offOf(w)); return [x - q.x, z - q.z]; }
    /** Away from there, along the footpath; one in six cannot move for fear. */
    function run(x: number, z: number) {
      if (now - q.cry > 4000 && Math.random() < 0.45) { q.cry = now; sfx.scream(q.x, q.z, female); } if (q.mood === "calm" && Math.random() < 0.16) { act("Cower_Loop", 1, true, true, 0.25); feel("cower", 5 + Math.random() * 4); return; } if (q.mood === "phone") act(null);
      if (q.way) { const w = q.way, along = (q.x - x) * w.seg.dx + (q.z - z) * w.seg.dz; w.dir = along >= 0 ? 1 : -1; } q.stop = 0; feel("flee", 8 + Math.random() * 6);
    }
    function die(hx: number, hz: number) { const how = me.how ?? {}, v = Math.min(12, me.thrown ?? 2.5), shot = how.kind === "shot"; limp(hx * v * (shot ? 0.55 : 0.75), how.lift ?? (how.kind === "car" ? 2.4 + v * 0.22 : 0.4), hz * v * (shot ? 0.55 : 0.75), how.kind === "car" || how.kind === "blast" ? 2 + v * 0.5 : 0.8, how.head ? 1.6 : 1.25, shot ? 1.8 : 0.5); cues.gone = true; feel("dead", FOLK.lie); if (Math.random() < 0.7) sfx.scream(q.x, q.z, female); }
    function byCar(c: CarPose, rel: ReturnType<typeof relation>) { const [tx, tz] = throwDir(rel, c), v = Math.abs(c.speed), hurt = roadDamage(v); personStruck(v < 8); wound(me, hurt, 0, tx, tz, Math.max(3, v * 0.85), { kind: "car", lift: 1.6 + v * 0.2 }); q.seen = me.blows ?? 0; if (me.knockedAt) die(tx, tz); else { limp(tx * Math.max(3, v * 0.7), 1.4 + v * 0.16, tz * Math.max(3, v * 0.7), 1.5 + v * 0.3); feel("down", 1.9 + Math.random() * 0.8); } }
  });
  useFrame((_, raw) => { const q = m.current, v = vis.current, step = world.timestep; if (!v) return; q.debt = Math.min(step, q.debt + Math.min(raw, 0.1)); const k = THREE.MathUtils.clamp(q.debt / step, 0, 1); v.visible = !!q.way; if (cues.off) { v.position.set(playerPos.x, 0, playerPos.z); return; } v.position.lerpVectors(q.from, q.to, k); v.rotation.set(0, q.yaw0 + wrap(q.yaw1 - q.yaw0) * k, 0, "YXZ"); });
  return <><RigidBody ref={body} type="kinematicPosition" colliders={false} position={[index * 2, CHARACTER.feetOffset, -9000]}><CapsuleCollider args={[CHARACTER.halfHeight, CHARACTER.radius * 0.85]} collisionGroups={GROUPS} /></RigidBody><group ref={vis} visible={false}><Avatar appearance={who.app} anim={anim} kit={who.kit} motion={cues} weapon={held} /></group></>;
}
const _v = new THREE.Vector3();
export function Crowd({ people }: { people: Passer[] }) {
  const [ready, setReady] = useState(roadsVersion()); useEffect(() => onRoadsChange(() => setReady(roadsVersion())), []); if (!ready) return null; return <>{people.map((p, i) => <Walking key={i} who={p} index={i} id={"walk" + i} />)}</>;
}

/** Drivers and passengers put out on the road, until they have gone. */
export const thrownOut: { list: { id: string; who: Passer; born: Born }[]; n: number; changed: () => void } = { list: [], n: 0, changed: () => undefined };
export function throwOut(who: Passer, born: Born) { const id = "out" + ++thrownOut.n; thrownOut.list = [...thrownOut.list.slice(-5), { id, who, born }]; thrownOut.changed(); return id; }
export function ThrownOut() { const [list, setList] = useState(thrownOut.list); useEffect(() => { thrownOut.changed = () => setList(thrownOut.list); return () => { thrownOut.changed = () => undefined; }; }, []); return <>{list.map((p, i) => <Walking key={p.id} who={p.who} index={50 + i} id={p.id} born={p.born} onGone={() => { thrownOut.list = thrownOut.list.filter(q => q.id !== p.id); thrownOut.changed(); }} />)}</>; }
