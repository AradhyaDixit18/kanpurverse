/**
 * Combat and damage authority (single source): damage to her, to the Seth's men and to everybody else in the street, being laid out and
 * coming round, weapon use. Everything is fictional and without gore: whoever is out of health falls and does not get up again.
 */
import * as THREE from "three";
import { item, knockoutBill, type Stats, type WeaponDef } from "@kanpurverse/shared";
import { useStore, tl } from "../state/store";
import { runtime } from "./playerStatus";
import { sfx } from "../audio/sfx";
import { alarm, folk } from "./folk";
import { offence } from "./law";
import { drop } from "./pickups";

/** What hurt somebody, and on whose account. */
export interface How { by?: "you" | "them"; kind?: "blow" | "shot" | "blast" | "car"; head?: boolean; /** Thrown upwards (m/s). */ lift?: number }
export interface EnemyState {
  id: string; mission: string; pos: THREE.Vector3; health: number; stunUntil: number; knockedAt: number; hitAt: number; attackAt: number;
  /** Where he faces; the world direction the last blow travelled; how hard it shoved him (m/s, dies away). */ yaw?: number; from?: [number, number]; shove?: number;
  /** Fists or stick up until this moment: most of a light blow is wasted on him. */ guardUntil?: number; /** How many blows he has taken: a new one restarts his flinch. */ blows?: number; heavy?: boolean;
  /** Not one of the Seth's men: somebody in the street, or the police. */ side?: "folk" | "police"; /** Named characters of the story cannot be harmed. */ safe?: boolean; /** What last hurt him. */ how?: How; /** Speed that threw him (m/s). */ thrown?: number; /** Rupees in his pocket. */ purse?: number; /** The top of his head above his feet (m). */ tall?: number;
}
export const enemies = new Map<string, EnemyState>();
/** Everyone still on their feet who can be hit. */
export function* standing(): Generator<EnemyState> { for (const e of enemies.values()) if (!e.knockedAt) yield e; for (const e of folk.values()) if (!e.knockedAt) yield e; }
/** Somebody who means her harm right now: the Seth's men, and the police once they are after her. */
export const hostile = (e: EnemyState) => !e.side || (e.side === "police" && !!useStore.getState().wanted);

/** Blows the player's body has yet to react to (Player.tsx empties this). */
export const blowsTaken: { amount: number; cause: string; from?: { x: number; z: number } }[] = [];
/** Things to draw where a blow or a shot landed (CombatFx.tsx empties this). */
export type Mark = { kind: "hit" | "block" | "spark" | "shot" | "wall" | "bang" | "mist" | "metal" | "boom" | "burn" | "fumes" | "shell" | "arc"; x: number; y: number; z: number; dx: number; dy: number; dz: number; power: number };
export const marks: Mark[] = [];
export const mark = (m: Mark) => { marks.push(m); if (marks.length > 60) marks.shift(); };
/** Hurt the player. Short invulnerability prevents one hazard from applying many times in one moment. */
export const defence = { /** Guard is up. */ up: false, /** When it went up; a blow met in the first moment is turned back on its owner. */ since: 0 };
export function hurtPlayer(amount: number, cause: "fall" | "crash" | "enemy" | "shot" | "blast", from?: { x: number; z: number }) {
  if (amount <= 0) return; const s = useStore.getState(); const now = performance.now();
  if (s.dead || s.arrest || runtime.god || now < runtime.invulnerableUntil) return; runtime.invulnerableUntil = now + (cause === "shot" ? 90 : cause === "enemy" ? 350 : 800); runtime.lastHit = now;
  const health = Math.max(0, s.health - amount); s.set({ health });
  if (cause === "fall" || cause === "crash" || (cause === "enemy" && enemies.size)) s.toast(tl(cause === "fall" ? `गिर गईं! −${amount} सेहत` : cause === "crash" ? `टक्कर! −${amount} सेहत` : `चोट लगी −${amount}`, cause === "fall" ? `Fall −${amount} health` : cause === "crash" ? `Crash −${amount} health` : `Hit −${amount}`), "error");
  window.dispatchEvent(new CustomEvent("kv:hurt", { detail: { amount, x: from?.x, z: from?.z } })); blowsTaken.push({ amount, cause, from }); if (blowsTaken.length > 4) blowsTaken.shift(); if (cause === "shot") sfx.bulletHit();
  if (health <= 0) knockOut();
}
/** Health reached zero: the world slows, the screen fades, the mission fails, and she wakes at City Hospital after a short delay. */
export function knockOut() {
  const s = useStore.getState(); if (s.dead) return; const bill = knockoutBill(s.profile?.coins ?? 0);
  const ride = s.inVehicle ? s.vehicles[s.inVehicle] : undefined; s.set({ dead: { at: Date.now(), bill }, inVehicle: undefined, seat: undefined, ...(ride ? { vehicles: { ...s.vehicles, [ride.id]: { ...ride, driver: undefined } } } : {}) }); window.dispatchEvent(new CustomEvent("kv:down")); sfx.wasted();
  if (s.mission) s.set({ mission: undefined, missionResult: { id: s.mission.def.id, success: false, coins: 0, xp: 0 } });
  setTimeout(() => window.dispatchEvent(new CustomEvent("kv:respawn")), 4200);
}

export function equippedWeapon(): { id?: string; def?: WeaponDef } { const id = useStore.getState().game.equipped; return { id, def: id ? item(id)?.weapon : undefined }; }
/** Cycle unarmed → owned weapons (T). */
export function cycleWeapon() {
  const s = useStore.getState(); const list = [undefined, ...s.game.weapons]; const i = list.indexOf(s.game.equipped); const next = list[(i + 1) % list.length];
  s.set({ game: { ...s.game, equipped: next } }); const it = next ? item(next) : undefined; sfx.ui();
  s.toast(it ? tl(`हाथ में: ${it.nameHi}`, `Equipped: ${it.name}`) : tl("खाली हाथ", "Unarmed"));
}
/** Reload the equipped weapon from carried ammunition (R on foot). Atomic within the store update. */
export function reload() {
  const s = useStore.getState(); const { id, def } = equippedWeapon(); if (!id || !def?.clip || !def.ammo) return false;
  const none = tl("गोली-बारूद खतम। शेरा स्पोर्ट्स से लीजिए।", "Out of ammo. Buy more at Shera Sports."); const have = s.game.items[def.ammo] ?? 0, inClip = s.game.clip[id] ?? 0, need = def.clip - inClip; if (need <= 0 || have <= 0) { if (have <= 0) s.toast(none, "error"); return false; }
  const take = Math.min(need, have); const items = { ...s.game.items, [def.ammo]: have - take }; if (!items[def.ammo]) delete items[def.ammo];
  s.set({ game: { ...s.game, items, clip: { ...s.game.clip, [id]: inClip + take } } }); sfx.ui(); return true;
}

const _f = new THREE.Vector3(), _d = new THREE.Vector3();
/**
 * Resolve one attack. `origin`/`dir` are the player's position and facing (melee) or the camera ray (ranged).
 * `blocked(dist)` lets the caller veto ranged hits hidden behind walls. Returns ids that were hit.
 */
export function attack(origin: THREE.Vector3, dir: THREE.Vector3, blocked?: (target: THREE.Vector3) => boolean): string[] {
  const s = useStore.getState(); const { id, def } = equippedWeapon(); const now = performance.now();
  const w: WeaponDef = def ?? { cls: "melee", damage: 9, range: 1.5, cooldown: 0.6 };
  if (now - lastAttack < w.cooldown * 1000) return []; lastAttack = now;
  if (id && w.clip) { const left = s.game.clip[id] ?? 0; if (left <= 0) { if (!reload()) { sfx.error(); return []; } return []; } s.set({ game: { ...s.game, clip: { ...s.game.clip, [id]: left - 1 } } }); }
  window.dispatchEvent(new CustomEvent("kv:attack", { detail: { cls: w.cls, id } }));
  if (w.cls === "ranged") sfx.shot(); else if (w.stun && w.damage === 0) sfx.spray(); else sfx.swing();
  const hits: string[] = []; _f.copy(dir).setY(w.cls === "ranged" ? dir.y : 0).normalize();
  for (const e of standing()) {
    _d.copy(e.pos).sub(origin); const dist = _d.length(); if (dist > w.range) continue;
    if (w.cls === "ranged") { const along = _d.dot(_f); if (along < 0) continue; const miss = Math.sqrt(Math.max(0, dist * dist - along * along)); if (miss > 0.7 || blocked?.(e.pos)) continue; }
    else { _d.y = 0; if (_d.normalize().dot(_f) < (w.cls === "nonlethal" && w.damage === 0 ? 0.6 : 0.35)) continue; }
    hits.push(e.id); wound(e, w.damage, w.stun ?? 0, _f.x, _f.z, w.cls === "ranged" ? 1.2 : 2.4); if (w.cls === "ranged") break;
  }
  return hits;
}
/** Add to the running counts kept with the save. */
export function tally(add: Partial<Record<keyof Stats, number>>, best: Partial<Record<keyof Stats, number>> = {}) { const s = useStore.getState(), stats = { ...s.game.stats }; for (const k in add) stats[k as keyof Stats] = (stats[k as keyof Stats] ?? 0) + (add[k as keyof Stats] ?? 0); for (const k in best) stats[k as keyof Stats] = Math.max(stats[k as keyof Stats] ?? 0, best[k as keyof Stats] ?? 0); s.set({ game: { ...s.game, stats } }); }
/** Somebody takes a blow, a shot or a blast travelling along (dx, dz). At nought he falls, and the law hears of it if he was no thug. */
export function wound(e: EnemyState, damage: number, stun: number, dx: number, dz: number, shove: number, how: How = {}) {
  const now = performance.now(), you = how.by !== "them"; e.hitAt = now; e.blows = (e.blows ?? 0) + 1; e.from = [dx, dz]; e.shove = shove; e.how = how; e.thrown = shove; if (stun) e.stunUntil = now + stun * 1000; if (damage > 0) { if (how.kind === "shot") sfx.bulletHit(); else sfx.hit(); }
  if (e.safe) return; e.health = Math.max(0, e.health - damage); const down = e.health <= 0 && !e.knockedAt; if (down) e.knockedAt = now; const x = e.pos.x, z = e.pos.z;
  if (e.side && you && (damage > 0 || stun)) { offence(e.side === "police" ? (down ? "officerDown" : "officer") : down ? "murder" : how.kind === "car" ? "hitrun" : "assault", x, z, e.id); alarm(x, z, down ? 26 : 13, down ? 9 : 5); }
  if (!down) return; if (!e.side) tally({ knockouts: 1 }); else if (you) { tally(e.side === "police" ? { kills: 1, cops: 1 } : { kills: 1 }); if (e.purse) drop("cash", x, z, e.purse); if (e.side === "police" && Math.random() < 0.6) drop("ammo", x + 0.5, z + 0.3, 12); }
}
export interface Blow { x: number; z: number; yaw: number; reach: number; /** Cosine of half the angle it sweeps. */ arc: number; damage: number; stun?: number; shove: number; heavy?: boolean; spark?: boolean }
/** A swing or a kick lands now: everyone in front and within reach takes it, unless he has his guard up. Returns how many felt it and how many blocked. */
export function landBlow(b: Blow): { felt: number; blocked: number } {
  const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), now = performance.now(); let felt = 0, blocked = 0;
  for (const e of standing()) {
    const dx = e.pos.x - b.x, dz = e.pos.z - b.z, d = Math.hypot(dx, dz); if (d > b.reach + 0.35 || (d > 0.4 && (dx * fx + dz * fz) / d < b.arc)) continue; const nx = d > 0.05 ? dx / d : fx, nz = d > 0.05 ? dz / d : fz, y = e.pos.y + 1.35;
    if ((e.guardUntil ?? 0) > now && !b.heavy) { blocked++; e.shove = b.shove * 0.5; e.from = [nx, nz]; wound(e, Math.round(b.damage * 0.2), 0, nx, nz, b.shove * 0.6); sfx.clack(); mark({ kind: "block", x: e.pos.x - nx * 0.3, y, z: e.pos.z - nz * 0.3, dx: -nx, dy: 0.3, dz: -nz, power: 0.6 }); continue; }
    felt++; e.guardUntil = 0; wound(e, b.damage, b.stun ?? 0, nx, nz, b.shove); mark({ kind: b.spark ? "spark" : "hit", x: e.pos.x - nx * 0.22, y, z: e.pos.z - nz * 0.22, dx: nx, dy: 0.2, dz: nz, power: Math.min(1, b.damage / 34) });
  }
  return { felt, blocked };
}
/** Take one round from the equipped weapon. False (and a reload or a click) when it is empty. */
export function spendRound(): "ok" | "reload" | "empty" {
  const s = useStore.getState(), { id, def } = equippedWeapon(); if (!id || !def?.clip) return "ok"; const left = s.game.clip[id] ?? 0; if (runtime.endless) { if (left < def.clip) s.set({ game: { ...s.game, clip: { ...s.game.clip, [id]: def.clip } } }); return "ok"; } if (left <= 0) { if (reload()) return "reload"; sfx.error(); return "empty"; } s.set({ game: { ...s.game, clip: { ...s.game.clip, [id]: left - 1 } } }); return "ok";
}
const PARTS: [number, number, boolean][] = [[1.66, 0.17, true], [1.35, 1, false], [0.95, 1, false], [0.5, 0.7, false]];
/** First person along a line, how far away, and whether it meets the head. `wall` is how far the line runs before it meets the city. */
export function alongLine(o: THREE.Vector3, d: THREE.Vector3, range: number, wall: number, forgiving = 0.55): { e: EnemyState; dist: number; head: boolean } | null {
  let best: { e: EnemyState; dist: number; head: boolean } | null = null; for (const e of standing()) for (const [h, wide, head] of PARTS) { _d.copy(e.pos); _d.y += h * (e.tall ?? 1); _d.sub(o); const along = _d.dot(d); if (along < 0.3 || along > range || along > wall + 0.6) continue; const off = Math.sqrt(Math.max(0, _d.lengthSq() - along * along)); if (off < (head ? wide : forgiving * wide) && (!best || along < best.dist - 0.2)) { best = { e, dist: along, head }; if (head) break; } } return best;
}
let lastAttack = -Infinity;
export function resetCombat() { lastAttack = -Infinity; enemies.clear(); folk.clear(); marks.length = 0; blowsTaken.length = 0; defence.up = false; }
