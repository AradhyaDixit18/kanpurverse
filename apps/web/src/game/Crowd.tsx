"use client";
/**
 * People going about their day on the pavements near the player. The same faces keep moving on: whoever is left far behind turns up again
 * further along the street, out of sight. They walk, stop to talk or look at a shop, glance at passers-by, make way, and jump clear of
 * cars. They follow the footpath and never need the physics to find their way, so a full street costs little.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { RigidBody, CapsuleCollider, useBeforePhysicsStep, useRapier, interactionGroups, type RapierRigidBody } from "@react-three/rapier";
import * as THREE from "three";
import type { AnimState, Appearance } from "@kanpurverse/shared";
import { HitReaction, drivenCar, slowCar, PEOPLE_GROUP } from "./vehicleHits";
import { CHARACTER } from "./characterPhysics";
import { roadsNear, segPoint, insideBuilding, roadsVersion, onRoadsChange, type Seg } from "./roads";
import { clearOfReserved, kerbDistance } from "./propPlacement";
import { Avatar } from "./Avatar";
import { playerPos } from "./refs";
import { enemies } from "./combatRuntime";
import { newWalker, stepWalker, wrap, type Walker } from "./footwork";
import type { BodyCues } from "./bodyCues";
import type { PersonKit } from "./peopleKit";
import { useStore } from "../state/store";
import { sfx } from "../audio/sfx";

const GROUPS = interactionGroups(PEOPLE_GROUP);
let lastStruck = 0;
/** The player's vehicle hit someone: a thud, the car loses some speed, and at most every few seconds a warning. */
export function personStruck() { sfx.crash(0.3); slowCar(0.82); const now = performance.now(); if (now - lastStruck > 5000) { lastStruck = now; const s = useStore.getState(); s.toast(s.settings.lang === "english" ? "Watch out! You hit someone." : "अरे भइया, देख के चलाओ! किसी को टक्कर लग गई।", "error"); } }
export interface Passer { app: Appearance; kit: PersonKit; pace: number }
interface Way { seg: Seg; side: number; d: number; dir: 1 | -1 }
const offOf = (w: Way) => (w.seg.w / 2 + Math.min(1.9, Math.max(1, (w.seg.pw ?? 2.2) * 0.62))) * w.side;
/** A footpath spot between two distances from the player, out of the camera's sight if possible. */
function spot(from: number, to: number, look: [number, number], hide: boolean): Way | null {
  const pool = roadsNear(playerPos.x, playerPos.z, to + 30).filter(s => s.len > 14 && s.cls !== "service"); if (!pool.length) return null;
  for (let i = 0; i < 26; i++) { const seg = pool[Math.floor(Math.random() * pool.length)], w: Way = { seg, side: Math.random() < 0.5 ? 1 : -1, d: 3 + Math.random() * (seg.len - 6), dir: Math.random() < 0.5 ? 1 : -1 }, [x, z] = segPoint(seg, w.d, offOf(w)), dx = x - playerPos.x, dz = z - playerPos.z, r = Math.hypot(dx, dz); if (r < from || r > to || insideBuilding(x, z, 0.5) || !clearOfReserved(x, z, 0.5)) continue; if (hide && r < 70 && (dx * look[0] + dz * look[1]) / r > 0.35) continue; if (roadsNear(x, z, 26).some(s => s !== seg && kerbDistance(x, z, [s]) < 0.3)) continue; return w; } return null;
}
/** Where the footpath goes on from the end of a street: the nearest beginning of another one. */
function onward(w: Way): Way { const e = w.dir > 0 ? w.seg.len : 0, [x, z] = segPoint(w.seg, e, offOf(w)); let best: Way | null = null, bd = 13; for (const seg of roadsNear(x, z, 26)) { if (seg === w.seg || seg.len < 8 || seg.cls === "service") continue; for (const side of [1, -1]) for (const end of [0, 1]) { const n: Way = { seg, side, d: end ? seg.len - 0.5 : 0.5, dir: end ? -1 : 1 }, [a, b] = segPoint(seg, n.d, offOf(n)), q = Math.hypot(a - x, b - z) * (0.7 + Math.random() * 0.6); if (q < bd) { bd = q; best = n; } } } return best ?? { ...w, dir: w.dir > 0 ? -1 : 1, d: w.dir > 0 ? w.seg.len - 0.5 : 0.5 }; }

const IDLE: AnimState[] = ["idle", "talk", "idle", "idle"];
function Walking({ who, index }: { who: Passer; index: number }) {
  const { world } = useRapier(), camera = useThree(s => s.camera), body = useRef<RapierRigidBody>(null), vis = useRef<THREE.Group>(null), [anim, setAnim] = useState<AnimState>("idle"), cues = useMemo<BodyCues>(() => ({ speed: 0 }), []), hit = useRef(new HitReaction());
  const m = useRef({ way: null as Way | null, w: newWalker(), x: 0, z: -9000, from: new THREE.Vector3(0, 0, -9000), to: new THREE.Vector3(0, 0, -9000), yaw0: 0, yaw1: 0, debt: 0, stop: 0, t: Math.random() * 9, lie: 0, wait: index * 0.13, show: 0, glance: 0, act: 0 });
  useBeforePhysicsStep(() => {
    const dt = world.timestep, q = m.current, rb = body.current; q.debt -= dt; q.t += dt; if (!rb) return; const e = camera.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1, look: [number, number] = [-e[8] / l, -e[10] / l], dx = q.x - playerPos.x, dz = q.z - playerPos.z, d = Math.hypot(dx, dz);
    if (!q.way || d > 135 || (d > 75 && (dx * look[0] + dz * look[1]) / d < -0.3)) { q.wait -= dt; if (q.wait > 0) return; q.wait = 0.25 + Math.random() * 0.3; const first = !q.way, way = spot(first ? 8 : 45, first ? 95 : 118, look, !first); if (!way) return; q.way = way; const [x, z] = segPoint(way.seg, way.d, offOf(way)); q.x = x; q.z = z; q.w = newWalker(Math.atan2(way.seg.dx * way.dir, way.seg.dz * way.dir)); q.from.set(x, 0, z); q.to.set(x, 0, z); q.yaw0 = q.yaw1 = q.w.yaw; q.stop = Math.random() < 0.3 ? 4 + Math.random() * 14 : 0; q.lie = 0; rb.setTranslation({ x, y: CHARACTER.feetOffset, z }, false); return; }
    const near = d < 40, car = near ? drivenCar() : null, r = hit.current.step(q.x, q.z, dt, car); if (r.struck) personStruck(); q.lie = r.lie; const w = q.way; let goal: { x: number; z: number; speed: number; face?: number } = { x: 0, z: 0, speed: 0 }, next: AnimState = "idle"; const W: Walker = q.w;
    const fright = [...enemies.values()].some(o => !o.knockedAt && Math.hypot(o.pos.x - q.x, o.pos.z - q.z) < 13);
    if (r.busy) { q.x += r.dx; q.z += r.dz; if (r.facing !== null) W.yaw = r.facing; W.x = W.z = 0; }
    else {
      if (q.stop > 0 && !fright) { q.stop -= dt; next = IDLE[(index * 7 + Math.floor(q.t / 13)) % IDLE.length]; const shop = w.side > 0 ? 1 : -1, facing = (index + Math.floor(q.t / 21)) % 3 === 0 ? Math.atan2(w.seg.nx * shop, w.seg.nz * shop) : W.yaw; goal = { x: 0, z: 0, speed: 0, face: facing }; }
      else { const ahead = Math.min(w.seg.len, Math.max(0, w.d + w.dir * 2.2)), [tx, tz] = segPoint(w.seg, ahead, offOf(w)); let vx = tx - q.x, vz = tz - q.z; const L = Math.hypot(vx, vz) || 1; vx /= L; vz /= L; if (near && d < 1.7 && playerPos.y < 1) { const s = Math.sign(dx * vz - dz * vx) || 1; vx += vz * s * (1.7 - d) * 1.2; vz -= vx * s * (1.7 - d) * 1.2; } goal = { x: vx, z: vz, speed: fright ? 4.6 : who.pace }; const g = Math.hypot(goal.x, goal.z) || 1; goal.x /= g; goal.z /= g; w.d += w.dir * dt * goal.speed * 0.98; const [hx, hz] = segPoint(w.seg, Math.min(w.seg.len, Math.max(0, w.d)), offOf(w)); if (Math.hypot(hx - q.x, hz - q.z) > 3.5) w.d -= w.dir * dt * goal.speed; if (w.d < 0 || w.d > w.seg.len) q.way = onward(w); if (Math.random() < dt * 0.012) q.stop = 5 + Math.random() * 16; }
      q.w = stepWalker(W, goal, true, dt); q.x += q.w.x * dt; q.z += q.w.z * dt;
    }
    if (near) { rb.setNextKinematicTranslation({ x: q.x, y: CHARACTER.feetOffset, z: q.z }); if (!rb.collider(0).isEnabled()) rb.collider(0).setEnabled(true); } else if (rb.collider(0).isEnabled()) rb.collider(0).setEnabled(false);
    cues.speed = Math.hypot(q.w.x, q.w.z); cues.turning = q.w.turn; cues.push = q.w.push; cues.lean = -q.w.lean * 0.5; if (q.t > q.glance) { q.glance = q.t + 1.2 + Math.random() * 3.5; const off = wrap(Math.atan2(-dx, -dz) - q.w.yaw); cues.look = d < 5 && Math.abs(off) < 1.9 ? { yaw: off, pitch: 0, weight: 0.85 } : { yaw: (Math.random() - 0.5) * 1.1, pitch: (Math.random() - 0.4) * 0.2, weight: 0.7 }; }
    q.from.copy(q.to); q.to.set(q.x, 0, q.z); q.yaw0 = q.yaw1; q.yaw1 = q.w.yaw; if (next !== anim) setAnim(next);
  });
  useFrame((_, raw) => { const q = m.current, v = vis.current, step = world.timestep; if (!v) return; q.debt = Math.min(step, q.debt + Math.min(raw, 0.1)); const k = THREE.MathUtils.clamp(q.debt / step, 0, 1); v.visible = !!q.way; v.position.lerpVectors(q.from, q.to, k); v.rotation.set((-Math.PI / 2) * 0.97 * q.lie, q.yaw0 + wrap(q.yaw1 - q.yaw0) * k, 0, "YXZ"); });
  return <><RigidBody ref={body} type="kinematicPosition" colliders={false} position={[index * 2, CHARACTER.feetOffset, -9000]}><CapsuleCollider args={[CHARACTER.halfHeight, CHARACTER.radius * 0.85]} collisionGroups={GROUPS} /></RigidBody><group ref={vis} visible={false}><Avatar appearance={who.app} anim={anim} kit={who.kit} motion={cues} /></group></>;
}
export function Crowd({ people }: { people: Passer[] }) {
  const [ready, setReady] = useState(roadsVersion()); useEffect(() => onRoadsChange(() => setReady(roadsVersion())), []); if (!ready) return null; return <>{people.map((p, i) => <Walking key={i} who={p} index={i} />)}</>;
}
