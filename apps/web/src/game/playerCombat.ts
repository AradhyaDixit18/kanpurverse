/**
 * How the player fights. Clicks chain into the combination of whatever she holds; each blow has a wind-up, a moment when it lands and a
 * step that carries her to her mark. Holding aim puts up a guard, or the sights of anything that shoots. A guard raised just in time turns
 * the attacker's blow back on him. This decides; motionClips.ts moves the body and combatRuntime.ts keeps the score.
 */
import * as THREE from "three";
import { alongLine, defence, enemies, equippedWeapon, landBlow, mark, reload, spendRound, wound, type EnemyState } from "./combatRuntime";
import { lunge, STRIKES, type Strike } from "./motionClips";
import { shoulderCamera } from "./playerCamera";
import { stage } from "./stage";
import { wrap } from "./footwork";
import type { BodyCues } from "./bodyCues";
import { carryGrip, gripOf } from "./weaponModels";
import { sfx } from "../audio/sfx";

type Style = "fists" | "stick" | "bat" | "club" | "gun" | "spray" | "sling" | "throw";
const STYLE: Record<string, Style> = { w_lathi: "stick", w_bat: "bat", w_baton: "club", w_spray: "spray", w_pellet: "gun", w_gulel: "sling", w_sutli: "throw" };
export const styleOf = (id?: string): Style => (id ? STYLE[id] ?? "club" : "fists");
const COMBO: Partial<Record<Style, string[]>> = { fists: ["Jab", "Cross", "Hook", "Kick"], stick: ["Stick_Sweep", "Stick_Back", "Stick_Over"], bat: ["Bat_Sweep", "Bat_Back", "Bat_Over"], club: ["Club_Fore", "Club_Back", "Club_Over"], gun: ["Cross", "Kick"], spray: ["Kick"], sling: ["Cross", "Kick"], throw: ["Cross", "Kick"] };
const GUARD: Record<Style, string> = { fists: "Guard_Loop", stick: "Stick_Guard_Loop", bat: "Bat_Guard_Loop", club: "Club_Guard_Loop", gun: "Guard_Loop", spray: "Guard_Loop", sling: "Guard_Loop", throw: "Guard_Loop" };
/** How much each blow counts against the weapon's own strength. */
const WEIGHT: Record<string, number> = { Jab: 0.7, Cross: 1, Hook: 1.15, Upper: 1.4, Kick: 1.5, Stick_Over: 1.35, Bat_Over: 1.35, Club_Over: 1.3 };
export const RANGED = new Set<Style>(["gun", "spray", "sling", "throw"]);
/** Sights and marks for the screen, read by the HUD. */
export const sights = { on: false, spread: 0, hit: 0, target: false, charge: 0, style: "fists" as Style };
export interface CombatInput { attack: boolean; aim: boolean; moving: { x: number; z: number } | null; speed: number; grounded: boolean; camera: THREE.Vector3; look: THREE.Vector3; camYaw: number; pitch: number; blocked: boolean; /** Metres of clear line from a point along a direction. */ clear: (from: THREE.Vector3, way: THREE.Vector3, far: number) => number; throwIt: (from: THREE.Vector3, v: THREE.Vector3) => void }
export interface CombatOrder { /** Face this way. */ face?: number; /** Drive her along the way she faces at this speed (m/s). */ drive?: number; /** Share of her usual speed. */ slow: number }

export class PlayerCombat {
  private move: { name: string; s: Strike; t: number; landed: boolean; yaw: number; stretch: number; run: boolean } | null = null; private queued = false; private step = 0; private restAt = -9; private ids = 1; private t = 0; private shotAt = -9; private readyUntil = -9; private aiming = 0; private holdId = 0; private holding = ""; private charge = 0; private armed = false;
  get busy() { return !!this.move; }
  private nearest(x: number, z: number, yaw: number, far: number, wide = 0.1): EnemyState | null { let best: EnemyState | null = null, score = -1; for (const e of enemies.values()) { if (e.knockedAt) continue; const dx = e.pos.x - x, dz = e.pos.z - z, d = Math.hypot(dx, dz); if (d > far) continue; const c = (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / Math.max(d, 0.01), s = (c + 1) * 0.5 + (1 - d / far); if (c > wide && s > score) { best = e; score = s; } } return best; }
  /** Drop everything: she was hit hard, fell, or got into a car. */
  cancel(body: BodyCues) { this.move = null; this.queued = false; this.holding = ""; body.act = null; this.charge = 0; defence.up = false; sights.on = false; }
  update(dt: number, body: BodyCues, me: { x: number; y: number; z: number; yaw: number }, i: CombatInput): CombatOrder {
    const { id, def } = equippedWeapon(), style = styleOf(id), frozen = (body.freeze ?? 0) > 0; this.t += dt; sights.style = style; sights.spread += ((i.speed > 0.5 ? 1 : 0) - sights.spread) * Math.min(1, dt * 7); sights.hit = Math.max(0, sights.hit - dt * 4); const order: CombatOrder = { slow: 1 };
    const foe = this.nearest(me.x, me.z, i.moving ? Math.atan2(i.moving.x, i.moving.z) : me.yaw, 9, -1), close = !!foe && Math.hypot(foe.pos.x - me.x, foe.pos.z - me.z) < 7; if (close) this.readyUntil = this.t + 1.4;
    // what the hands and wrist do when nothing is happening
    const ready = this.t < this.readyUntil; body.guard = ready && i.grounded ? GUARD[style] : undefined; body.idle = !ready && style === "stick" ? "Staff_Idle_Loop" : undefined; const calm = !ready || i.speed > 0.5; body.grip = id ? (calm && !this.move && !defence.up && style === "stick" ? (i.speed > 0.5 ? 0.78 : carryGrip(id)) : gripOf(id)) : undefined;
    body.carry = style === "stick" && i.speed > 0.35 && !this.move ? { along: [0.06, 0.12, 1], weight: 1 } : (style === "bat" || style === "club") && calm && !this.move ? { along: [0.1, -0.5, 0.86], weight: 1 } : style === "throw" || style === "spray" || style === "gun" ? { along: [0.1, 0.35, 1], fingers: [0, -1, 0.15], weight: i.speed > 0.35 || calm ? 0.8 : 0 } : null;
    if (i.blocked) { if (this.move || this.holding) this.cancel(body); return order; }

    const ranged = RANGED.has(style), aim = i.aim && i.grounded; if (i.attack) { if (this.move) { if (this.move.t > this.move.s.contact * 0.55) this.queued = true; } else if (!ranged || (!aim && foe && close && Math.hypot(foe.pos.x - me.x, foe.pos.z - me.z) < 1.7)) this.begin(style, me, i); }
    if (this.move) this.strike(dt * (frozen ? 0.06 : 1), body, me, i, def?.damage ?? 9, def?.range ?? 1.5, def?.stun, style, order);
    // guard, or sights
    const want = !this.move && aim ? (ranged ? (style === "gun" ? "Pistol_Idle_Loop" : style === "sling" ? "Sling_Hold" : style === "spray" ? "Spray_Loop" : "Club_Guard_Loop") : style === "stick" || style === "bat" ? "Stick_Block_Loop" : "Block_Loop") : "";
    if (want !== this.holding && !this.move) { this.holding = want; if (want) { this.holdId = ++this.ids; body.act = { id: this.holdId, clip: want, rate: want === "Sling_Hold" ? 1.1 : 1, hold: want !== "Sling_Hold", full: true, blend: 0.12 }; if (style === "sling") this.charge = 0; } else if (body.act?.id === this.holdId) body.act = null; }
    const up = !!want && !ranged; if (up && !defence.up) defence.since = performance.now(); defence.up = up; sights.on = !!want && ranged; this.aiming += ((want && ranged ? 1 : 0) - this.aiming) * Math.min(1, dt * 9); body.pitch = -i.pitch * this.aiming;
    if (want) { order.face = ranged || !foe ? i.camYaw + Math.PI : Math.atan2(foe.pos.x - me.x, foe.pos.z - me.z); order.slow = 0.36; }
    if (ranged) this.shoot(dt, body, me, i, style, def, order, aim); else sights.charge = 0; if (!this.move && this.t - this.restAt > 0.75) this.step = 0; return order;
  }
  private begin(style: Style, me: { x: number; z: number; yaw: number }, i: CombatInput) {
    const list = COMBO[style] ?? COMBO.fists!, name = list[this.step % list.length], s = STRIKES[name]; this.step++; const heading = i.moving ? Math.atan2(i.moving.x, i.moving.z) : me.yaw, foe = this.nearest(me.x, me.z, heading, 3.6, -0.3) ?? this.nearest(me.x, me.z, me.yaw, 2.2, -1), yaw = foe ? Math.atan2(foe.pos.x - me.x, foe.pos.z - me.z) : heading;
    const gap = foe ? Math.hypot(foe.pos.x - me.x, foe.pos.z - me.z) - (style === "stick" ? 1.55 : style === "bat" ? 1.15 : 0.85) : s.step; this.move = { name, s, t: 0, landed: false, yaw, stretch: Math.min(4.2, Math.max(0, gap / Math.max(0.1, s.step))), run: i.speed > 3.2 && !foe }; this.queued = false; this.holding = ""; this.armed = false; this.readyUntil = this.t + 2.2; sfx.swing();
  }
  private strike(dt: number, body: BodyCues, me: { x: number; y: number; z: number; yaw: number }, i: CombatInput, damage: number, range: number, stun: number | undefined, style: Style, order: CombatOrder) {
    const m = this.move!; if (m.t === 0) body.act = { id: ++this.ids, clip: m.name, rate: 1, full: true, blend: 0.055 }; const before = m.t; m.t += dt; if (Math.abs(wrap(m.yaw - me.yaw)) > 0.03 && m.t < m.s.contact) order.face = m.yaw; else order.face = m.yaw; order.slow = m.run ? 0.6 : 0.12; if (!m.run && m.t < m.s.contact * 1.1) order.drive = ((lunge(m.s, m.t) - lunge(m.s, before)) / Math.max(dt, 1e-4)) * m.stretch;
    if (!m.landed && m.t >= m.s.contact) {
      m.landed = true; const bare = m.name === "Kick" || style === "fists" || RANGED.has(style), w = WEIGHT[m.name] ?? 1, hurt = (bare ? 11 : damage) * w, heavy = /Over|Kick|Upper/.test(m.name), r = landBlow({ x: me.x, z: me.z, yaw: m.yaw, reach: bare ? 1.35 : range, arc: /Sweep|Back|Fore|Hook/.test(m.name) ? 0.15 : 0.5, damage: Math.round(hurt), stun: bare ? undefined : stun, shove: 1.6 + w * 1.9, heavy, spark: !!stun && !bare });
      if (r.felt) { body.freeze = heavy ? 0.085 : 0.055; shoulderCamera.jolt(heavy ? 0.42 : 0.26); sights.hit = 1; if (stun && !bare) sfx.zap(); } else if (r.blocked) { body.freeze = 0.04; shoulderCamera.jolt(0.16); }
    }
    if (m.t >= m.s.time * (this.queued ? 0.66 : 1)) { this.move = null; this.restAt = this.t; if (this.queued) this.begin(style, me, i); else if (body.act) body.act = null; }
  }
  /** Everything that works at a distance. */
  private shoot(dt: number, body: BodyCues, me: { x: number; y: number; z: number; yaw: number }, i: CombatInput, style: Style, def: ReturnType<typeof equippedWeapon>["def"], order: CombatOrder, aim: boolean) {
    if (!def || this.move) return; const hand = new THREE.Vector3(me.x + Math.sin(me.yaw) * 0.55 - Math.cos(me.yaw) * 0.05, me.y + 1.42, me.z + Math.cos(me.yaw) * 0.55 + Math.sin(me.yaw) * 0.05); if (style === "sling" && aim) this.charge = Math.min(1, this.charge + dt * 1.7); sights.charge = style === "sling" ? this.charge : 0;
    const wall = i.clear(i.camera, i.look, def.range + 12), on = aim ? alongLine(i.camera, i.look, def.range + 6, wall) : null; sights.target = !!on; if (!i.attack || this.t - this.shotAt < def.cooldown) return; if (!aim) { this.readyUntil = this.t + 1; order.face = i.camYaw + Math.PI; } // from the hip: she turns first
    const round = spendRound(); if (round !== "ok") { this.shotAt = this.t; if (round === "reload" && style === "gun") { this.shotAt = this.t + 0.8; body.act = { id: ++this.ids, clip: "Reload", rate: 1, blend: 0.1 }; this.holding = ""; } return; } this.shotAt = this.t; const from = hand.clone(), aimAt = i.camera.clone().addScaledVector(i.look, on ? on.dist : Math.min(wall, def.range)), way = aimAt.sub(from).normalize(), wobble = (0.006 + sights.spread * 0.03) * (aim ? 1 : 2.4); way.x += (Math.random() - 0.5) * wobble; way.y += (Math.random() - 0.5) * wobble; way.z += (Math.random() - 0.5) * wobble; way.normalize();
    if (style === "gun") { sfx.shot(); body.act = { id: ++this.ids, clip: "Pistol_Shoot", rate: 1, blend: 0.02, full: true }; this.holding = ""; shoulderCamera.jolt(0.24); this.fly(from, way, def.range, def.damage, 1.4, i, "shot"); }
    else if (style === "sling") { sfx.twang(); body.act = { id: ++this.ids, clip: "Sling_Shoot", rate: 1, blend: 0.03, full: true }; this.holding = ""; this.fly(from, way, def.range * (0.5 + 0.5 * this.charge), Math.round(def.damage * (0.45 + 0.75 * this.charge)), 2.2 * this.charge + 0.6, i, "shot"); this.charge = 0; }
    else if (style === "spray") { sfx.spray(); if (!aim) body.act = { id: ++this.ids, clip: "Spray_Loop", rate: 1, blend: 0.08 }; mark({ kind: "mist", x: from.x, y: from.y + 0.06, z: from.z, dx: way.x, dy: way.y, dz: way.z, power: 1 }); const r = landBlow({ x: me.x, z: me.z, yaw: Math.atan2(way.x, way.z), reach: def.range, arc: 0.72, damage: 0, stun: def.stun ?? 4, shove: 0.4, heavy: true }); if (r.felt) sights.hit = 1; }
    else { sfx.swing(); body.act = { id: ++this.ids, clip: "Throw_Over", rate: 1.15, blend: 0.05, full: true }; this.holding = ""; const v = way.clone().multiplyScalar(13.5); v.y += 3.4; setTimeout(() => i.throwIt(new THREE.Vector3(me.x + Math.sin(me.yaw) * 0.5, me.y + 1.75, me.z + Math.cos(me.yaw) * 0.5), v), 330); }
  }
  private fly(from: THREE.Vector3, way: THREE.Vector3, range: number, damage: number, shove: number, i: CombatInput, kind: "shot") {
    const wall = i.clear(from, way, range), on = alongLine(from, way, range, wall, 0.5), far = on ? on.dist : wall; if (stage.listening) stage.shots.push({ x: from.x, y: from.y, z: from.z, dx: way.x, dy: way.y, dz: way.z, far }); mark({ kind, x: from.x, y: from.y, z: from.z, dx: way.x, dy: way.y, dz: way.z, power: far }); if (on) { wound(on.e, damage, 0, way.x, way.z, shove); sights.hit = 1; mark({ kind: "hit", x: from.x + way.x * far, y: from.y + way.y * far, z: from.z + way.z * far, dx: way.x, dy: way.y, dz: way.z, power: 0.5 }); } else if (wall < range) mark({ kind: "wall", x: from.x + way.x * wall, y: from.y + way.y * wall, z: from.z + way.z * wall, dx: -way.x, dy: -way.y, dz: -way.z, power: 0.5 });
  }
  reloadNow(body: BodyCues) { const { id } = equippedWeapon(); if (this.move || !reload()) return; if (styleOf(id) === "gun") { this.shotAt = this.t + 0.6; body.act = { id: ++this.ids, clip: "Reload", rate: 1, blend: 0.1 }; this.holding = ""; } }
  /** A gesture on the arms, such as a wave. */
  gesture(body: BodyCues, clip: string, rate = 1) { if (this.move || this.holding) return; body.act = { id: ++this.ids, clip, rate, blend: 0.15 }; }
  /** Staggered by a blow from the left (1), right (-1) or front (0). */
  flinch(body: BodyCues, side: number) { if (this.move && this.move.t > this.move.s.contact * 0.5) return; this.move = null; this.queued = false; this.holding = ""; body.act = { id: ++this.ids, clip: side > 0 ? "Hit_Left" : side < 0 ? "Hit_Right" : "Hit_Chest", rate: 1.15, full: true, blend: 0.03 }; }
}
