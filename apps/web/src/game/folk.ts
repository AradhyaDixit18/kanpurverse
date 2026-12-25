/**
 * Everybody in the street who can be hurt besides the Seth's men: passers-by, people at the stalls, drivers pulled out of their seats,
 * the police. Also the loud things that send people running. Plain registers, so the fight, the law and the crowd need not know each other.
 */
import type { EnemyState } from "./combatRuntime";

export const folk = new Map<string, EnemyState>();
/** Something frightening happened here: a shot, a body, a blast. People within `r` metres run from it until it has died down. */
export interface Alarm { x: number; z: number; r: number; until: number }
export const alarms: Alarm[] = [];
export function alarm(x: number, z: number, r: number, seconds = 6) {
  const now = performance.now(), old = alarms.find(a => Math.hypot(a.x - x, a.z - z) < 6); for (let i = alarms.length - 1; i >= 0; i--) if (alarms[i].until < now) alarms.splice(i, 1);
  if (old && old.until >= now) { old.x = x; old.z = z; old.r = Math.max(old.r, r); old.until = Math.max(old.until, now + seconds * 1000); return; } alarms.push({ x, z, r, until: now + seconds * 1000 }); if (alarms.length > 8) alarms.shift();
}
/** The nearest frightening thing somebody at (x, z) would run from. */
export function frightAt(x: number, z: number): Alarm | null { const now = performance.now(); let best: Alarm | null = null, bd = Infinity; for (const a of alarms) { if (a.until < now) continue; const d = Math.hypot(a.x - x, a.z - z); if (d < a.r && d < bd) { bd = d; best = a; } } return best; }
