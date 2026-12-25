"use client";
/**
 * The Seth's men. They close in, then circle just out of reach and take turns: one or two attack while the rest wait their moment. Every
 * blow shows itself before it lands, so it can be blocked or stepped away from. They guard, stagger from the side they were hit on,
 * lose their feet to chilli spray, and end up out cold on the ground, never worse.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { RigidBody, CapsuleCollider, useBeforePhysicsStep, useRapier, type RapierRigidBody } from "@react-three/rapier";
import * as THREE from "three";
import { DEFAULT_APPEARANCE, type AnimState, type Appearance } from "@kanpurverse/shared";
import { Avatar } from "./Avatar";
import { CHARACTER, createCharacterController } from "./characterPhysics";
import { useStore, tl } from "../state/store";
import { playerPos } from "./refs";
import { defence, enemies, hurtPlayer, mark, wound, type EnemyState } from "./combatRuntime";
import { newWalker, stepWalker, wrap } from "./footwork";
import { lunge, STRIKES } from "./motionClips";
import type { BodyCues } from "./bodyCues";
import { shoulderCamera } from "./playerCamera";
import { gripOf } from "./weaponModels";
import { tempo } from "./Pace";
import { sfx } from "../audio/sfx";

/** `attackEvery` is the shortest rest between one man's blows; `turns` how many may attack at once. */
export const ENEMY = { health: 60, speed: 4.1, aggro: 26, reach: 1.45, damage: 6, attackEvery: 1500, turns: 2 };
const LOOKS: { top: number; bottom: number; hair: number; acc: number; arm?: string }[] = [{ top: 7, bottom: 1, hair: 0, acc: 1 }, { top: 0, bottom: 2, hair: 3, acc: 0, arm: "w_lathi" }, { top: 4, bottom: 0, hair: 1, acc: 3 }, { top: 5, bottom: 3, hair: 3, acc: 0, arm: "w_bat" }, { top: 3, bottom: 1, hair: 0, acc: 2 }];
/** Who is throwing a blow right now. */
const turns = new Set<string>();

export function Enemies() {
  const mission = useStore(s => s.mission), cleared = useStore(s => s.cleared), spec = mission?.def.enemies?.find(e => e.index === mission.index), key = mission && spec ? `${mission.def.id}:${mission.index}` : "";
  if (!mission || !spec || cleared.includes(key)) return null; return <Squad key={key + mission.def.id} id={key} at={spec.at} count={spec.count} />;
}
export function Squad({ id, at, count }: { id: string; at: [number, number]; count: number }) {
  const ids = useMemo(() => Array.from({ length: count }, (_, i) => `${id}#${i}`), [id, count]), starts = useMemo(() => ids.map((_, i): [number, number] => [at[0] + Math.cos(i * 2.1) * 2.6, at[1] + Math.sin(i * 2.1) * 2.6]), [ids, at]), [down, setDown] = useState(0);
  useEffect(() => { useStore.getState().toast(tl("सेठ के गुंडे सामने हैं!", "The Seth's goons!"), "error"); return () => { turns.clear(); for (const k of ids) enemies.delete(k); }; }, [ids]);
  useEffect(() => { if (down >= count) { tempo.dip(0.3, 1.1); const s = useStore.getState(); s.set({ cleared: [...s.cleared, id] }); s.toast(tl("सब बेहोश! आगे बढ़ो।", "All knocked out! Move on."), "reward"); } }, [down, count, id]);
  return <>{ids.map((k, i) => <Goon key={k} id={k} start={starts[i]} seed={i} onDown={() => setDown(d => d + 1)} />)}</>;
}
function Goon({ id, start, seed, onDown }: { id: string; start: [number, number]; seed: number; onDown: () => void }) {
  const { world } = useRapier(), body = useRef<RapierRigidBody>(null), vis = useRef<THREE.Group>(null), [anim, setAnim] = useState<AnimState>("idle"), who = LOOKS[seed % LOOKS.length], cues = useMemo<BodyCues>(() => ({ speed: 0, grip: who.arm ? gripOf(who.arm) : undefined }), [who]), controller = useRef<ReturnType<typeof createCharacterController> | null>(null);
  const me = useMemo<EnemyState>(() => { const e: EnemyState = { id, mission: id.split(":")[0], pos: new THREE.Vector3(start[0], 0, start[1]), health: ENEMY.health * (who.arm ? 1.15 : 1), stunUntil: 0, knockedAt: 0, hitAt: 0, attackAt: 0, yaw: 0, blows: 0 }; return e; }, [id, start, who]);
  const look: Appearance = useMemo(() => ({ ...DEFAULT_APPEARANCE, body: "m", skin: 2 + (seed % 3), hair: who.hair, hairColor: 0, top: who.top, bottom: who.bottom, shoes: 0, accessory: who.acc }), [seed, who]);
  const mind = useRef({ t: 0, walker: newWalker(), vy: 0, blow: null as null | { name: string; t: number; landed: boolean }, side: seed % 2 ? 1 : -1, swap: 2, nextAt: 1.2 + seed * 0.7, seen: 0, guard: 0, act: 1, told: false, from: new THREE.Vector3(start[0], 0, start[1]), to: new THREE.Vector3(start[0], 0, start[1]), yaw0: 0, yaw1: 0, debt: 0, stagger: 0 });
  useEffect(() => { enemies.set(id, me); const c = createCharacterController(world); c.disableAutostep(); controller.current = c; return () => { turns.delete(id); world.removeCharacterController(c); }; }, [world, id, me]);
  useBeforePhysicsStep(() => {
    const s = useStore.getState(), rb = body.current, c = controller.current, m = mind.current; if (!rb || !c) return; const dt = world.timestep; m.debt -= dt; if (s.paused || s.dialogue || s.cutscene || s.shop) return; m.t += dt; const now = performance.now(), dx = playerPos.x - me.pos.x, dz = playerPos.z - me.pos.z, d = Math.hypot(dx, dz) || 0.01, toYou = Math.atan2(dx, dz), W = m.walker; let want = { x: 0, z: 0, speed: 0, face: undefined as number | undefined }, next: AnimState = "idle", drive: number | null = null;
    const end = () => { m.blow = null; turns.delete(id); cues.act = null; };
    if ((me.blows ?? 0) !== m.seen) { m.seen = me.blows ?? 0; cues.freeze = 0.06; if (!me.knockedAt && (me.guardUntil ?? 0) <= now) { end(); m.stagger = 0.42; const side = wrap(Math.atan2(-(me.from?.[0] ?? 0), -(me.from?.[1] ?? 1)) - W.yaw); cues.act = { id: ++m.act + seed * 1000, clip: Math.abs(side) < 0.75 ? "Hit_Chest" : side > 0 ? "Hit_Left" : "Hit_Right", rate: 1.05, full: true, blend: 0.025 }; m.nextAt = m.t + 0.7 + Math.random() * 0.6; } }
    if (me.knockedAt) { if (!m.told) { m.told = true; end(); rb.collider(0).setEnabled(false); sfx.crash(0.25); onDown(); const back = (me.from?.[0] ?? 0) * Math.sin(W.yaw) + (me.from?.[1] ?? 0) * Math.cos(W.yaw) < 0.2; cues.act = back ? null : { id: ++m.act + seed * 1000, clip: "Fall_Front", rate: 1, hold: false, full: true, blend: 0.05 }; } next = "knockdown"; cues.speed = 0; }
    else if (now < me.stunUntil) { next = "stunned"; end(); if (Math.sin(m.t * 1.3 + seed) > 0.2) want = { x: Math.sin(m.t * 0.9 + seed * 2), z: Math.cos(m.t * 0.7 + seed), speed: 0.5, face: undefined }; }
    else if (m.stagger > 0) m.stagger -= dt;
    else if (m.blow) {
      const b = m.blow, k = STRIKES[b.name], before = b.t; b.t += dt * 0.86; want.face = b.t < k.contact * 0.8 ? toYou : W.yaw; const far = Math.max(0, d - (who.arm ? 1.25 : 0.85)); if (b.t < k.contact * 1.1) drive = ((lunge(k, b.t) - lunge(k, before)) / dt) * Math.min(2.4, far / k.step + 0.2);
      if (!b.landed && b.t >= k.contact) { b.landed = true; const off = Math.abs(wrap(toYou - W.yaw)), reach = who.arm === "w_lathi" ? 2.1 : who.arm ? 1.75 : ENEMY.reach; if (d < reach && off < 0.75 && playerPos.y < me.pos.y + 1.2) { const y = playerPos.y + 1.35; if (defence.up && now - defence.since < 260) { mark({ kind: "spark", x: playerPos.x - (dx / d) * 0.4, y, z: playerPos.z - (dz / d) * 0.4, dx: -dx / d, dy: 0.3, dz: -dz / d, power: 1 }); sfx.clack(); me.stunUntil = now + 1500; wound(me, 4, 1.5, -dx / d, -dz / d, 3.5); shoulderCamera.jolt(0.3); s.toast(tl("वाह! सही समय पर रोका।", "Perfect block!"), "reward"); } else if (defence.up) { mark({ kind: "block", x: playerPos.x - (dx / d) * 0.35, y, z: playerPos.z - (dz / d) * 0.35, dx: -dx / d, dy: 0.3, dz: -dz / d, power: 0.6 }); sfx.clack(); hurtPlayer(1, "enemy", { x: me.pos.x, z: me.pos.z }); } else { mark({ kind: "hit", x: playerPos.x - (dx / d) * 0.25, y, z: playerPos.z - (dz / d) * 0.25, dx: dx / d, dy: 0.2, dz: dz / d, power: 0.6 }); sfx.hit(); hurtPlayer(Math.round(ENEMY.damage * (who.arm ? 1.4 : 1)), "enemy", { x: me.pos.x, z: me.pos.z }); } } }
      if (b.t >= k.time) { end(); m.nextAt = m.t + (ENEMY.attackEvery + Math.random() * 1100) / 1000; m.guard = Math.random() < 0.55 ? 0.9 + Math.random() : 0; me.guardUntil = m.guard ? now + m.guard * 1000 : 0; }
    } else if (d < ENEMY.aggro && !s.inVehicle && !s.dead) {
      const ring = who.arm ? 2.5 : 2.15, myTurn = m.t > m.nextAt && turns.size < ENEMY.turns; m.swap -= dt; if (m.swap < 0) { m.swap = 1.6 + Math.random() * 2.4; m.side *= -1; }
      if (d > 5.5) want = { x: dx / d, z: dz / d, speed: ENEMY.speed, face: undefined };
      else { const close = d - (myTurn ? 1.5 : ring), sx = -dz / d * m.side, sz = dx / d * m.side; let vx = (dx / d) * Math.max(-1, Math.min(1, close * 1.3)) + sx * (myTurn ? 0 : 0.55), vz = (dz / d) * Math.max(-1, Math.min(1, close * 1.3)) + sz * (myTurn ? 0 : 0.55); for (const o of enemies.values()) { if (o === me || o.knockedAt) continue; const ox = me.pos.x - o.pos.x, oz = me.pos.z - o.pos.z, q = Math.hypot(ox, oz); if (q < 1.6 && q > 0.01) { vx += (ox / q) * (1.6 - q); vz += (oz / q) * (1.6 - q); } } const l = Math.hypot(vx, vz); want = { x: l > 0.05 ? vx / l : 0, z: l > 0.05 ? vz / l : 0, speed: Math.min(1, l) * (myTurn ? 2.9 : 1.35), face: toYou };
        if (myTurn && d < (who.arm ? 2.4 : 1.95)) { turns.add(id); const set = who.arm === "w_lathi" ? ["Stick_Over", "Stick_Sweep"] : who.arm ? ["Bat_Sweep", "Bat_Over"] : ["Cross", "Hook", "Jab", "Kick"], name = set[Math.floor(Math.random() * set.length)]; m.blow = { name, t: 0, landed: false }; me.guardUntil = 0; cues.act = { id: ++m.act + seed * 1000, clip: name, rate: 0.86, full: true, blend: 0.09 }; if (Math.random() < 0.5) sfx.swing(); } }
    }
    const guarding = (me.guardUntil ?? 0) > now && !m.blow && m.stagger <= 0; if (guarding && !cues.act) cues.act = { id: ++m.act + seed * 1000, clip: who.arm ? "Stick_Block_Loop" : "Block_Loop", rate: 1, hold: true, full: true, blend: 0.12 }; else if (!guarding && cues.act && /Block/.test(cues.act.clip)) cues.act = null; if (m.stagger <= 0 && cues.act && /^Hit_/.test(cues.act.clip)) cues.act = null;
    cues.guard = d < 9 && !me.knockedAt ? (who.arm === "w_lathi" ? "Stick_Guard_Loop" : who.arm ? "Bat_Guard_Loop" : "Guard_Loop") : undefined; cues.carry = who.arm && !cues.guard ? { along: [0.05, 0.1, 1], weight: 1 } : null; cues.look = { yaw: wrap(toYou - W.yaw), pitch: 0, weight: me.knockedAt ? 0 : 0.8 };
    if (!me.knockedAt) {
      let nx = stepWalker(W, want, true, dt); if (drive !== null) nx = { ...nx, x: Math.sin(nx.yaw) * drive, z: Math.cos(nx.yaw) * drive }; const shove = me.shove ?? 0; if (shove > 0.05) { nx = { ...nx, x: nx.x * 0.4 + (me.from?.[0] ?? 0) * shove, z: nx.z * 0.4 + (me.from?.[1] ?? 0) * shove }; me.shove = shove * Math.exp(-dt * 7); } m.walker = nx; m.vy = Math.max(-20, m.vy - 18 * dt);
      const p = rb.translation(), near = d < 45; let mx = nx.x * dt, my = m.vy * dt, mz = nx.z * dt; if (near) { c.computeColliderMovement(rb.collider(0), { x: mx, y: my, z: mz }); const q = c.computedMovement(); mx = q.x; my = q.y; mz = q.z; if (c.computedGrounded()) m.vy = -0.3; } else { my = 0; m.vy = -0.3; } my = Math.max(my, CHARACTER.feetOffset - p.y); /* the street is never lower than nought */ rb.setNextKinematicTranslation({ x: p.x + mx, y: p.y + my, z: p.z + mz }); me.pos.set(p.x + mx, p.y + my - CHARACTER.feetOffset, p.z + mz); const v = Math.hypot(mx, mz) / dt; cues.speed = shove > 1 ? 0 : v; cues.turning = nx.turn; cues.push = nx.push; cues.lean = -nx.lean * 0.5; cues.legs = nx.legs; cues.back = nx.back; me.yaw = nx.yaw;
    }
    m.from.copy(m.to); m.to.copy(me.pos); m.yaw0 = m.yaw1; m.yaw1 = m.walker.yaw; if (next !== anim) setAnim(next);
  });
  useFrame((_, raw) => { const m = mind.current, v = vis.current, step = world.timestep; if (!v) return; m.debt = Math.min(step, m.debt + Math.min(raw, 0.1)); const k = THREE.MathUtils.clamp(m.debt / step, 0, 1); v.position.lerpVectors(m.from, m.to, k); v.rotation.y = m.yaw0 + wrap(m.yaw1 - m.yaw0) * k; });
  return <><RigidBody ref={body} type="kinematicPosition" colliders={false} position={[start[0], CHARACTER.feetOffset, start[1]]} enabledRotations={[false, false, false]}><CapsuleCollider args={[CHARACTER.halfHeight, CHARACTER.radius * 0.9]} /></RigidBody>
    <group ref={vis} position={[start[0], 0, start[1]]}><Avatar appearance={look} anim={anim} weapon={who.arm} motion={cues} /><HealthBar e={me} full={ENEMY.health * (who.arm ? 1.15 : 1)} /></group></>;
}
/** A thin bar over his head, only once he has been hurt, always turned to the camera. */
function HealthBar({ e, full }: { e: EnemyState; full: number }) {
  const all = useRef<THREE.Group>(null), bar = useRef<THREE.Mesh>(null), ghost = useRef<THREE.Mesh>(null), lag = useRef(1);
  useFrame(({ camera }, dt) => { const g = all.current; if (!g) return; const k = Math.max(0, e.health / full); g.visible = !e.knockedAt && (k < 0.999 || performance.now() < e.stunUntil); if (!g.visible) return; g.quaternion.copy(camera.quaternion).premultiply(g.parent!.getWorldQuaternion(_q).invert()); lag.current += (k - lag.current) * Math.min(1, dt * 3); for (const [m, v] of [[bar.current, k], [ghost.current, lag.current]] as const) if (m) { m.scale.x = Math.max(0.001, v); m.position.x = -(1 - v) * 0.31; } });
  return <group ref={all} position={[0, 2.02, 0]} visible={false}><mesh><planeGeometry args={[0.65, 0.05]} /><meshBasicMaterial color="#0c0c0d" transparent opacity={0.75} toneMapped={false} depthWrite={false} /></mesh><mesh ref={ghost} position={[0, 0, 0.002]}><planeGeometry args={[0.62, 0.03]} /><meshBasicMaterial color="#8a6a4a" toneMapped={false} /></mesh><mesh ref={bar} position={[0, 0, 0.004]}><planeGeometry args={[0.62, 0.03]} /><meshBasicMaterial color="#b5342a" toneMapped={false} /></mesh></group>;
}
const _q = new THREE.Quaternion();
