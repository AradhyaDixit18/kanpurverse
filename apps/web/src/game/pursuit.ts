/**
 * How a police driver thinks: follow the streets towards where she is or was, look ahead by as much as the speed needs, slow for the turn,
 * back off a wall and try again, and stop short of somebody on foot. Pure, tested in tests/pursuit.test.ts; Police.tsx gives it a car.
 */
import { wrap } from "./footwork";

export type P2 = [number, number];
/** The point `ahead` metres further along a line of points, from the nearest place on it to (x, z). */
export function lookAhead(pts: readonly P2[], x: number, z: number, ahead: number): { p: P2; left: number; bend: number } {
  let best = Infinity, at = 0, t0 = 0; for (let i = 0; i + 1 < pts.length; i++) { const [ax, az] = pts[i], dx = pts[i + 1][0] - ax, dz = pts[i + 1][1] - az, l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)), d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d <= best) { best = d; at = i; t0 = t; } }
  let p: P2 = pts[pts.length - 1], togo = ahead, left = 0, found = false, bend = 0; const first = at + 1 < pts.length ? Math.atan2(pts[at + 1][0] - pts[at][0], pts[at + 1][1] - pts[at][1]) : 0;
  for (let i = at; i + 1 < pts.length; i++) { const from = i === at ? t0 : 0, dx = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1], len = Math.hypot(dx, dz), rest = len * (1 - from); left += rest; if (!found) { if (len > 1) bend = Math.max(bend, Math.abs(wrap(Math.atan2(dx, dz) - first))); if (rest >= togo) { const t = from + togo / (len || 1); p = [pts[i][0] + dx * t, pts[i][1] + dz * t]; found = true; } else togo -= rest; } }
  return { p, left, bend };
}
/** Routes begin and end at junctions; this takes off the steps that would first lead back the way one came, or past the goal and back. */
export function tidy(pts: readonly P2[], x: number, z: number): P2[] {
  const p = pts.slice(); while (p.length > 1 && (p[0][0] - x) * (p[1][0] - p[0][0]) + (p[0][1] - z) * (p[1][1] - p[0][1]) < 0) p.shift(); while (p.length > 2) { const n = p.length, a = p[n - 3], b = p[n - 2], c = p[n - 1]; if ((b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) >= 0) break; p.splice(n - 2, 1); } return p;
}
export interface Wheel { /** Seconds without getting anywhere, seconds left of backing off, and which way the wheel is turned meanwhile. */ stuck: number; back: number; way: 1 | -1; /** How long it has been hopeless. */ lost: number }
export const newWheel = (): Wheel => ({ stuck: 0, back: 0, way: 1, lost: 0 });
export interface Order { throttle: number; steer: number; handbrake: boolean }
/** What to do with the pedals and the wheel. `goal` is where to point the bonnet, `top` how fast it may go there, `stopAt` how short of the goal to stop (0 to ram). */
export function drive(w: Wheel, me: { x: number; z: number; yaw: number; v: number }, goal: P2, top: number, bend: number, stopAt: number, dt: number): Order {
  const dx = goal[0] - me.x, dz = goal[1] - me.z, d = Math.hypot(dx, dz), off = wrap(Math.atan2(dx, dz) - me.yaw), steer = Math.max(-1, Math.min(1, -off * 1.9));
  if (w.back > 0) { w.back -= dt; return { throttle: -1, steer: w.way, handbrake: false }; }
  const want = stopAt > 0 && d < stopAt ? 0 : Math.max(3.5, Math.min(top * (1 - 0.72 * Math.min(1, Math.abs(off) / 1.25)) * (1 - 0.45 * Math.min(1, bend / 1.4)), stopAt > 0 ? Math.sqrt(2 * 6 * Math.max(0, d - stopAt)) + 1 : Infinity));
  if (want > 1 && Math.abs(me.v) < 0.9) { w.stuck += dt; w.lost += dt; } else { w.stuck = Math.max(0, w.stuck - dt * 2); w.lost = Math.max(0, w.lost - dt * (Math.abs(me.v) > 4 ? 1 : 0.1)); } if (w.stuck > 0.9) { w.stuck = 0; w.back = 0.9 + Math.random() * 0.5; w.way = off > 0 ? 1 : -1; }
  if (want === 0) return { throttle: me.v > 0.5 ? -1 : 0, steer: 0, handbrake: Math.abs(me.v) < 2 };
  return { throttle: me.v < want - 0.5 ? 1 : me.v > want + 1.5 ? (want < 0.5 ? -1 : -0.7) : 0.15, steer: Math.abs(off) > 2.4 && Math.abs(me.v) < 4 ? Math.sign(steer) || 1 : steer, handbrake: Math.abs(off) > 1.2 && me.v > 9 };
}
/** Chance that a shot finds her. */
export const hitChance = (aim: number, metres: number, speed: number, riding: boolean, low: boolean) => Math.max(0.03, Math.min(0.9, aim * Math.pow(10 / Math.max(3, metres), 0.6) * (speed > 5.5 ? 0.55 : speed > 2 ? 0.8 : 1) * (riding ? 0.85 : 1) * (low ? 0.7 : 1)));
