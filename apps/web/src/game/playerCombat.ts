/**
 * How the player fights. Clicks chain into the combination of whatever she holds; each blow has a wind-up, a moment when it lands and a
 * step that carries her to her mark. Holding aim puts up a guard, or the sights of anything that shoots. A guard raised just in time turns
 * the attacker's blow back on him. This decides; motionClips.ts moves the body and combatRuntime.ts keeps the score.
 */
import * as THREE from "three";
import { alongLine, defence, equippedWeapon, hostile, landBlow, mark, reload, spendRound, standing, wound, type EnemyState } from "./combatRuntime";
import { blast, dent, shellAlong } from "./damage";
import { runtime } from "./playerStatus";
import { launch } from "./rockets";
import { law, offence } from "./law";
import { camYaw } from "./input";
import { halfClips, lunge, STRIKES, type Strike } from "./motionClips";
import { shoulderCamera } from "./playerCamera";
import { stage } from "./stage";
import { wrap } from "./footwork";
import type { BodyCues } from "./bodyCues";
import { carryGrip, gripOf } from "./weaponModels";
import { sfx } from "../audio/sfx";

type Style = "fists" | "stick" | "bat" | "club" | "gun" | "long" | "tube" | "spray" | "sling" | "throw";
const STYLE: Record<string, Style> = { w_lathi: "stick", w_bat: "bat", w_baton: "club", w_spray: "spray", w_pellet: "gun", w_katta: "gun", w_pistol: "gun", w_smg: "long", w_rifle: "long", w_shotgun: "long", w_rocket: "tube", w_gulel: "sling", w_sutli: "throw" };
/** What each gun sounds like. */
const VOICE: Record<string, string> = { w_pellet: "pellet", w_katta: "katta", w_pistol: "pistol", w_smg: "smg", w_rifle: "rifle", w_shotgun: "shotgun", w_rocket: "rocket" };
export const styleOf = (id?: string): Style => (id ? STYLE[id] ?? "club" : "fists");
const COMBO: Partial<Record<Style, string[]>> = { fists: ["Jab", "Cross", "Hook", "Kick"], stick: ["Stick_Sweep", "Stick_Back", "Stick_Over"], bat: ["Bat_Sweep", "Bat_Back", "Bat_Over"], club: ["Club_Fore", "Club_Back", "Club_Over"], gun: ["Cross", "Kick"], long: ["Kick"], tube: ["Kick"], spray: ["Kick"], sling: ["Cross", "Kick"], throw: ["Cross", "Kick"] };
const GUARD: Record<Style, string> = { fists: "Guard_Loop", stick: "Stick_Guard_Loop", bat: "Bat_Guard_Loop", club: "Club_Guard_Loop", gun: "Guard_Loop", long: "Rifle_Low_Loop", tube: "Rocket_Hold", spray: "Guard_Loop", sling: "Guard_Loop", throw: "Guard_Loop" };
/** How much each blow counts against the weapon's own strength. */
const WEIGHT: Record<string, number> = { Jab: 0.7, Cross: 1, Hook: 1.15, Upper: 1.4, Kick: 1.5, Stick_Over: 1.35, Bat_Over: 1.35, Club_Over: 1.3 };
export const RANGED = new Set<Style>(["gun", "long", "tube", "spray", "sling", "throw"]);
/** Things with a barrel: one shot or many, and a kick. */
const FIREARM = new Set<Style>(["gun", "long", "tube"]);
/** Sights and marks for the screen, read by the HUD. */
export const sights = { on: false, spread: 0, hit: 0, /** The last hit was to the head, or the last one needed. */ fatal: false, target: false, charge: 0, style: "fists" as Style, /** Raised from the hip, or fired out of a window: a mark without closing in. */ loose: false };
export interface CombatInput { attack: boolean; /** The trigger is still held. */ fire?: boolean; aim: boolean; moving: { x: number; z: number } | null; speed: number; grounded: boolean; camera: THREE.Vector3; look: THREE.Vector3; camYaw: number; pitch: number; blocked: boolean; /** Metres of clear line from a point along a direction. */ clear: (from: THREE.Vector3, way: THREE.Vector3, far: number) => number; throwIt: (from: THREE.Vector3, v: THREE.Vector3) => void }
export interface CombatOrder { /** Face this way. */ face?: number; /** Drive her along the way she faces at this speed (m/s). */ drive?: number; /** Share of her usual speed. */ slow: number }

export class PlayerCombat {
  private move: { name: string; s: Strike; t: number; landed: boolean; yaw: number; stretch: number; run: boolean } | null = null; private queued = false; private step = 0; private restAt = -9; private ids = 1; private t = 0; private shotAt = -9; private readyUntil = -9; private aiming = 0; private holdId = 0; private holding = ""; private charge = 0; private armed = false; private hot = 0; private hipUntil = -9; private low = 0; private stare = 0; private actId = 0; private actAt = 0; private round = 0; private roundOff = 0;
  get busy() { return !!this.move; }
  private nearest(x: number, z: number, yaw: number, far: number, wide = 0.1): EnemyState | null { let best: EnemyState | null = null, score = -1; for (const e of standing()) { const foe = hostile(e); if (!foe && (far > 6 || e.safe && far > 3)) continue; const dx = e.pos.x - x, dz = e.pos.z - z, d = Math.hypot(dx, dz); if (d > far) continue; const c = (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / Math.max(d, 0.01), s = (c + 1) * 0.5 + (1 - d / far) + (foe ? 0.6 : 0); if (c > (foe ? wide : Math.max(wide, 0.55)) && (foe || d < 2.1) && s > score) { best = e; score = s; } } return best; }
  /** Drop everything: she was hit hard, fell, or got into a car. */
  cancel(body: BodyCues) { this.move = null; this.queued = false; this.holding = ""; body.act = null; this.charge = 0; this.low = 0; this.hipUntil = -9; defence.up = false; sights.on = sights.loose = false; }
  update(dt: number, body: BodyCues, me: { x: number; y: number; z: number; yaw: number }, i: CombatInput): CombatOrder {
    const { id, def } = equippedWeapon(), style = styleOf(id), frozen = (body.freeze ?? 0) > 0; this.t += dt; sights.style = style; sights.spread += ((i.speed > 0.5 ? 1 : 0) - sights.spread) * Math.min(1, dt * 7); sights.hit = Math.max(0, sights.hit - dt * 4); this.hot = Math.max(0, this.hot - dt * 2.6); const order: CombatOrder = { slow: 1 };
    const foe = this.nearest(me.x, me.z, i.moving ? Math.atan2(i.moving.x, i.moving.z) : me.yaw, 9, -1), close = !!foe && Math.hypot(foe.pos.x - me.x, foe.pos.z - me.z) < 7; if (close) this.readyUntil = this.t + 1.4;
    // a gesture, a shot or a reload that has run its course no longer counts
    const done = body.act; if (done && !done.hold && !this.move) { if (done.id !== this.actId) { this.actId = done.id; this.actAt = this.t; } else if (this.t - this.actAt > (halfClips().get(done.clip)?.time ?? 1) / done.rate) body.act = null; }
    if (this.round && this.t > this.roundOff) { if (body.act?.id === this.round) body.act = null; this.round = 0; }
    // what the hands and wrist do when nothing is happening
    const ready = this.t < this.readyUntil; body.guard = ready && i.grounded ? GUARD[style] : undefined; body.idle = !ready && style === "stick" ? "Staff_Idle_Loop" : undefined; const calm = !ready || i.speed > 0.5; body.grip = id ? (calm && !this.move && !defence.up && style === "stick" ? (i.speed > 0.5 ? 0.78 : carryGrip(id)) : gripOf(id)) : undefined;
    body.carry = style === "stick" && i.speed > 0.35 && !this.move ? { along: [0.06, 0.12, 1], weight: 1 } : (style === "bat" || style === "club") && calm && !this.move ? { along: [0.1, -0.5, 0.86], weight: 1 } : style === "throw" || style === "spray" || style === "gun" ? { along: [0.1, 0.35, 1], fingers: [0, -1, 0.15], weight: i.speed > 0.35 || calm ? 0.8 : 0 } : null;
    if (i.blocked) { if (this.move || this.holding) this.cancel(body); return order; }

    const ranged = RANGED.has(style), barrel = FIREARM.has(style), far = !foe || Math.hypot(foe.pos.x - me.x, foe.pos.z - me.z) >= 1.7; if (barrel && !this.move && i.grounded && far && (i.attack || (i.fire && def?.auto && this.t < this.hipUntil + 0.2))) this.hipUntil = this.t + 1.15; const hip = barrel && this.t < this.hipUntil && !i.aim && !this.move, aim = (i.aim || hip) && i.grounded; if (i.attack) { if (this.move) { if (this.move.t > this.move.s.contact * 0.55) this.queued = true; } else if (!ranged || (!aim && foe && close && Math.hypot(foe.pos.x - me.x, foe.pos.z - me.z) < 1.7)) this.begin(style, me, i); }
    if (this.move) this.strike(dt * (frozen ? 0.06 : 1), body, me, i, def?.damage ?? 9, def?.range ?? 1.5, def?.stun, style, order);
    // guard, or sights
    const want = !this.move && aim ? (ranged ? (style === "gun" ? "Pistol_Idle_Loop" : style === "long" ? "Rifle_Idle_Loop" : style === "tube" ? "Rocket_Hold" : style === "sling" ? "Sling_Hold" : style === "spray" ? "Spray_Loop" : "Club_Guard_Loop") : style === "stick" || style === "bat" ? "Stick_Block_Loop" : "Block_Loop") : "";
    if (want !== this.holding && !this.move) { this.holding = want; if (want) { this.holdId = ++this.ids; body.act = { id: this.holdId, clip: want, rate: want === "Sling_Hold" ? 1.1 : 1, hold: want !== "Sling_Hold", full: true, blend: 0.12 }; if (style === "sling") this.charge = 0; } else if (body.act?.id === this.holdId) body.act = null; }
    // a long gun is carried across the body in both hands
    if ((style === "long" || style === "tube") && !want && !this.move) { if (!body.act) { this.low = ++this.ids; body.act = { id: this.low, clip: style === "long" ? "Rifle_Low_Loop" : "Rocket_Hold", rate: 1, hold: true, blend: 0.22 }; } } else if (this.low) { if (body.act?.id === this.low) body.act = null; this.low = 0; }
    const up = !!want && !ranged; if (up && !defence.up) defence.since = performance.now(); defence.up = up; sights.on = !!want && ranged && !hip; sights.loose = hip; this.aiming += ((want && ranged ? 1 : 0) - this.aiming) * Math.min(1, dt * 9); body.pitch = -i.pitch * this.aiming;
    if (want) { order.face = ranged || !foe ? i.camYaw + Math.PI : Math.atan2(foe.pos.x - me.x, foe.pos.z - me.z); order.slow = hip ? 0.62 : style === "tube" ? 0.26 : 0.4; }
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
      if (runtime.fists && bare) { const sx = Math.sin(m.yaw), sz = Math.cos(m.yaw); runtime.invulnerableUntil = performance.now() + 80; blast(me.x + sx * 1.5, me.y + 1, me.z + sz * 1.5, 2.7, 85, "you"); }
      if (r.felt) { body.freeze = heavy ? 0.085 : 0.055; shoulderCamera.jolt(heavy ? 0.42 : 0.26); sights.hit = 1; if (stun && !bare) sfx.zap(); } else if (r.blocked) { body.freeze = 0.04; shoulderCamera.jolt(0.16); }
    }
    if (m.t >= m.s.time * (this.queued ? 0.66 : 1)) { this.move = null; this.restAt = this.t; if (this.queued) this.begin(style, me, i); else if (body.act) body.act = null; }
  }
  /** Everything that works at a distance. */
  private shoot(dt: number, body: BodyCues, me: { x: number; y: number; z: number; yaw: number }, i: CombatInput, style: Style, def: ReturnType<typeof equippedWeapon>["def"], order: CombatOrder, aim: boolean) {
    if (!def || this.move) return; const id = equippedWeapon().id!, barrel = FIREARM.has(style), out = style === "long" ? 0.86 : style === "tube" ? 0.8 : 0.55, hand = new THREE.Vector3(me.x + Math.sin(me.yaw) * out - Math.cos(me.yaw) * 0.08, me.y + 1.43, me.z + Math.cos(me.yaw) * out + Math.sin(me.yaw) * 0.08); if (style === "sling" && aim) this.charge = Math.min(1, this.charge + dt * 1.7); sights.charge = style === "sling" ? this.charge : 0;
    const wall = i.clear(i.camera, i.look, def.range + 12), on = aim ? alongLine(i.camera, i.look, def.range + 6, wall, barrel ? 0.36 : 0.55) : null, car = barrel && !on ? shellAlong(i.camera, i.look, Math.min(wall + 1, def.range + 6)) : null; sights.target = !!on;
    if (on?.e.side === "police" && i.aim && on.dist < 26) { this.stare += dt; if (this.stare > 0.9) { this.stare = -6; if (!law.w.stars) offence("officer", on.e.pos.x, on.e.pos.z); } } else this.stare = Math.max(0, this.stare - dt);
    if (!(i.attack || (def.auto && i.fire)) || this.t - this.shotAt < def.cooldown) return; if (barrel && Math.abs(wrap(i.camYaw + Math.PI - me.yaw)) > 0.5) { order.face = i.camYaw + Math.PI; if (i.attack) this.shotAt = this.t - def.cooldown + 0.1; return; } if (!aim) { this.readyUntil = this.t + 1; order.face = i.camYaw + Math.PI; } // she turns first
    const round = spendRound(); if (round !== "ok") { this.shotAt = this.t; if (round === "reload" && barrel) this.loading(body, style, id, def.reload ?? 0.8); return; } this.shotAt = this.t; const from = hand.clone(), aimAt = i.camera.clone().addScaledVector(i.look, on ? on.dist : car ? car.dist : Math.min(wall, def.range)), way = aimAt.sub(from).normalize(), loose = (def.spread ?? 0.006) * (i.aim ? 1 : 2.1) + sights.spread * 0.02 + this.hot * 0.02, stray = (w: THREE.Vector3, k: number) => { w.x += (Math.random() - 0.5) * k; w.y += (Math.random() - 0.5) * k; w.z += (Math.random() - 0.5) * k; return w.normalize(); };
    if (barrel) {
      const kick = def.kick ?? 0.24; if (id === "w_pellet") sfx.shot(); else sfx.gun(VOICE[id] ?? "pistol", me.x, me.z); this.hot = Math.min(1.6, this.hot + 0.3 * kick + 0.08); body.act = { id: ++this.ids, clip: style === "gun" ? "Pistol_Shoot" : style === "tube" ? "Rocket_Shoot" : id === "w_shotgun" ? "Shotgun_Shoot" : "Rifle_Shoot", rate: 1, blend: 0.015, full: true }; this.holding = ""; this.low = 0; shoulderCamera.jolt(0.12 + kick * 0.42); camYaw.pitch -= kick * 0.026; camYaw.v += (Math.random() - 0.5) * kick * 0.022; if (i.aim || !on) sights.spread = Math.min(1.4, sights.spread + kick * 0.5); if (id !== "w_pellet") offence("shots", me.x, me.z);
      if (def.blast) { launch(from.addScaledVector(way, 0.4), stray(way, loose), def.damage, def.blast, "you"); mark({ kind: "shot", x: hand.x, y: hand.y, z: hand.z, dx: way.x, dy: way.y, dz: way.z, power: 0 }); return; }
      if (style !== "tube" && id !== "w_pellet") mark({ kind: "shell", x: me.x + Math.sin(me.yaw) * 0.3 - Math.cos(me.yaw) * 0.1, y: me.y + 1.45, z: me.z + Math.cos(me.yaw) * 0.3 + Math.sin(me.yaw) * 0.1, dx: -Math.cos(me.yaw), dy: 0.7, dz: Math.sin(me.yaw), power: id === "w_shotgun" ? 1.6 : id === "w_rifle" ? 1.2 : 0.8 });
      const n = def.pellets ?? 1; for (let k = 0; k < n; k++) this.fly(from, stray(way.clone(), n > 1 ? (def.spread ?? 0.05) * 2 : loose), def.range, def.damage, id === "w_shotgun" ? 0.9 : 1 + kick * 1.6, i, "shot", k > 0); }
    else if (style === "sling") { stray(way, (0.006 + sights.spread * 0.03) * (aim ? 1 : 2.4)); sfx.twang(); body.act = { id: ++this.ids, clip: "Sling_Shoot", rate: 1, blend: 0.03, full: true }; this.holding = ""; this.fly(from, way, def.range * (0.5 + 0.5 * this.charge), Math.round(def.damage * (0.45 + 0.75 * this.charge)), 2.2 * this.charge + 0.6, i, "shot"); this.charge = 0; }
    else if (style === "spray") { sfx.spray(); if (!aim) body.act = { id: ++this.ids, clip: "Spray_Loop", rate: 1, blend: 0.08 }; mark({ kind: "mist", x: from.x, y: from.y + 0.06, z: from.z, dx: way.x, dy: way.y, dz: way.z, power: 1 }); const r = landBlow({ x: me.x, z: me.z, yaw: Math.atan2(way.x, way.z), reach: def.range, arc: 0.72, damage: 0, stun: def.stun ?? 4, shove: 0.4, heavy: true }); if (r.felt) sights.hit = 1; }
    else { sfx.swing(); body.act = { id: ++this.ids, clip: "Throw_Over", rate: 1.15, blend: 0.05, full: true }; this.holding = ""; const v = way.clone().multiplyScalar(13.5); v.y += 3.4; setTimeout(() => i.throwIt(new THREE.Vector3(me.x + Math.sin(me.yaw) * 0.5, me.y + 1.75, me.z + Math.cos(me.yaw) * 0.5), v), 330); }
  }
  private loading(body: BodyCues, style: Style, id: string, seconds: number) { this.shotAt = this.t + seconds; this.hipUntil = this.t + seconds + 0.2; body.act = { id: ++this.ids, clip: style === "gun" ? "Reload" : "Rifle_Reload", rate: (style === "gun" ? 1.25 : 1.6) / Math.max(0.5, seconds), blend: 0.1 }; this.holding = ""; this.low = 0; sfx.reload(VOICE[id]); }
  private fly(from: THREE.Vector3, way: THREE.Vector3, range: number, damage: number, shove: number, i: Pick<CombatInput, "clear">, kind: "shot", quiet = false, not?: string) {
    const wall = i.clear(from, way, range), on = alongLine(from, way, range, wall, 0.4), car = shellAlong(from, way, Math.min(range, wall + 1), not), first = car && (!on || car.dist < on.dist - 0.6), far = first ? car.dist : on ? on.dist : wall; if (stage.listening) stage.shots.push({ x: from.x, y: from.y, z: from.z, dx: way.x, dy: way.y, dz: way.z, far }); mark({ kind, x: from.x, y: from.y, z: from.z, dx: way.x, dy: way.y, dz: way.z, power: quiet ? -far : far });
    const at = { x: from.x + way.x * far, y: from.y + way.y * far, z: from.z + way.z * far }; if (first) { dent(car.s, damage * 1.1, "you", way.x, way.z); sights.hit = Math.max(sights.hit, 0.7); sights.fatal = car.s.hp <= 0; if (!quiet) sfx.metal(at.x, at.z); mark({ kind: "metal", ...at, dx: -way.x, dy: -way.y, dz: -way.z, power: 0.7 }); return; }
    if (on) { const fall = Math.max(0.35, 1 - Math.max(0, on.dist - range * 0.45) / (range * 0.8)), was = on.e.health; wound(on.e, Math.round(damage * fall * (on.head ? 2.7 : 1)), 0, way.x, way.z, shove, { kind: "shot", head: on.head }); sights.hit = 1; sights.fatal = on.head || (was > 0 && on.e.health <= 0); mark({ kind: "hit", ...at, dx: way.x, dy: way.y, dz: way.z, power: 0.5 }); } else if (wall < range) mark({ kind: "wall", ...at, dx: -way.x, dy: -way.y, dz: -way.z, power: 0.5 });
  }
  /** Out of the window while driving: anything light enough for one hand. */
  window(dt: number, i: { attack: boolean; fire: boolean; aim: boolean; camera: THREE.Vector3; look: THREE.Vector3; from: THREE.Vector3; ride: string; clear: CombatInput["clear"] }) {
    const { id, def } = equippedWeapon(); this.t += dt; this.hot = Math.max(0, this.hot - dt * 2.6); sights.hit = Math.max(0, sights.hit - dt * 4); sights.on = false; if (!id || !def?.drive) { sights.loose = false; return; } if (i.aim || i.attack || (i.fire && def.auto)) this.hipUntil = this.t + 1.2; sights.loose = this.t < this.hipUntil; sights.style = styleOf(id); const wall = i.clear(i.camera, i.look, def.range + 12), on = alongLine(i.camera, i.look, def.range + 10, wall, 0.5), car = on ? null : shellAlong(i.camera, i.look, Math.min(wall + 1, def.range + 10), i.ride); sights.target = !!on; if (!(i.attack || (def.auto && i.fire)) || this.t - this.shotAt < def.cooldown) return;
    const round = spendRound(); this.shotAt = this.t; if (round !== "ok") { if (round === "reload") { this.shotAt = this.t + (def.reload ?? 0.8); sfx.reload(VOICE[id]); } return; } sfx.gun(VOICE[id] ?? "pistol", i.from.x, i.from.z); offence("shots", i.from.x, i.from.z); const kick = def.kick ?? 0.24, aimAt = i.camera.clone().addScaledVector(i.look, on ? on.dist : car ? car.dist : Math.min(wall, def.range)), way = aimAt.sub(i.from).normalize(), k = (def.spread ?? 0.006) * 1.6 + this.hot * 0.02; way.x += (Math.random() - 0.5) * k; way.y += (Math.random() - 0.5) * k; way.z += (Math.random() - 0.5) * k; way.normalize(); this.hot = Math.min(1.6, this.hot + 0.3 * kick + 0.08); sights.spread = Math.min(1.4, sights.spread + kick * 0.4); this.fly(i.from.clone().addScaledVector(way, 0.7), way, def.range, def.damage, 1 + kick, i, "shot", false, i.ride);
  }
  reloadNow(body: BodyCues) { const { id, def } = equippedWeapon(); if (this.move || !id || !reload()) return; const style = styleOf(id); if (FIREARM.has(style)) this.loading(body, style, id, def?.reload ?? 0.7); }
  /** A gesture on the arms, such as a wave; with `secs` it goes round until then. */
  gesture(body: BodyCues, clip: string, rate = 1, secs = 0) { if (this.move || this.holding) return; body.act = { id: ++this.ids, clip, rate, blend: 0.18, hold: secs > 0 }; if (secs) { this.round = body.act.id; this.roundOff = this.t + secs; } }
  /** Staggered by a blow from the left (1), right (-1) or front (0). */
  flinch(body: BodyCues, side: number) { if (this.move && this.move.t > this.move.s.contact * 0.5) return; this.move = null; this.queued = false; this.holding = ""; body.act = { id: ++this.ids, clip: side > 0 ? "Hit_Left" : side < 0 ? "Hit_Right" : "Hit_Chest", rate: 1.15, full: true, blend: 0.03 }; }
}
