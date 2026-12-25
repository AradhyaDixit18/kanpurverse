/**
 * How people and vehicles run away, and how watchmen notice someone. Whoever is chased knows how close she is: he sprints when she is on
 * his heels, eases off when he thinks he is safe, slows for corners and tires in the end, so a chase stays close without being decided in
 * advance. Pure, tested in tests/chase.test.ts.
 */
import { along, lineOf, type Line, type P2 } from "./railTraffic";

/** A route as one line: repeated points and turning back on itself are taken out. */
export function trail(pts: readonly P2[]): Line {
  const out: P2[] = []; const same = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.8;
  for (const p of pts) { if (out.length && same(out[out.length - 1], p)) continue; if (out.length > 1 && same(out[out.length - 2], p)) { out.pop(); continue; } out.push([p[0], p[1]]); }
  return lineOf(out);
}
/** Where one is `s` metres along, `left` metres to the left of the line, with corners rounded over `r` metres. */
export function onTrail(l: Line, s: number, r = 4, left = 0) {
  const a = along(l, s - r), b = along(l, s + r), m = along(l, s), d = Math.hypot(b.x - a.x, b.z - a.z) || 1, tx = (b.x - a.x) / d, tz = (b.z - a.z) / d;
  return { x: m.x * 0.5 + (a.x + b.x) * 0.25 + tz * left, z: m.z * 0.5 + (a.z + b.z) * 0.25 - tx * left, yaw: Math.atan2(tx, tz) };
}
/** Fastest one can take what lies ahead (m/s), given how much sideways pull the runner can stand. */
export function cornerSpeed(l: Line, s: number, ahead: number, pull: number) {
  let v = 60; for (let q = 0; q <= ahead; q += 4) { const a = onTrail(l, s + q - 3), b = onTrail(l, s + q + 5); let t = Math.abs(b.yaw - a.yaw); if (t > Math.PI) t = 2 * Math.PI - t; if (t > 0.06) v = Math.min(v, Math.sqrt(Math.pow(Math.sqrt((pull * 8) / t), 2) + 2 * pull * 0.8 * q)); } return v;
}

export interface Quarry { state: "waiting" | "away" | "caught" | "lost"; /** Metres along the route, speed, and seconds on the run. */ s: number; v: number; t: number; /** How nearly he has given up, 0..1; seconds she has been out of sight. */ hold: number; out: number }
export const newQuarry = (): Quarry => ({ state: "waiting", s: 0, v: 0, t: 0, hold: 0, out: 0 });
const ease = (v: number, want: number, up: number, down: number, dt: number) => (want > v ? Math.min(want, v + up * dt) : Math.max(want, v - down * dt));

/** On foot. `gap` is how far behind she is; within arm's reach he is caught. */
export function stepRunner(q: Quarry, l: Line, gap: number, dt: number): Quarry {
  if (q.state === "caught" || q.state === "lost") return q; if (q.state === "waiting") { if (gap < 15) q.state = "away"; return q; }
  q.t += dt; const spent = q.t > 18, left = l.length - q.s; let want = q.t < 5 ? 7.2 : gap < 6 ? 6.9 : gap < 15 ? 6.1 : gap < 28 ? 5.2 : 3.8; if (spent) want = Math.min(want, 5.1 - Math.min(2.6, (q.t - 18) * 0.1)); want = Math.min(want, Math.max(0, left * 1.4), cornerSpeed(l, q.s, 8, 9));
  q.v = ease(q.v, want, 7, 9, dt); q.s = Math.min(l.length, q.s + q.v * dt); q.out = gap > 75 ? q.out + dt : 0; if (gap < 1.55) q.state = "caught"; else if (q.out > 9) q.state = "lost"; return q;
}
/** On wheels or on the water. Staying close wears him down; hanging back lets him breathe. */
export function stepRunaway(q: Quarry, l: Line, gap: number, dt: number, top = 15.5, near = 16): Quarry {
  if (q.state === "caught" || q.state === "lost") return q; if (q.state === "waiting") { if (gap < near * 3) q.state = "away"; return q; }
  q.t += dt; const left = l.length - q.s, want = Math.min(gap < near * 0.7 ? top * 1.12 : gap < near * 2 ? top : gap < near * 4.5 ? top * 0.76 : top * 0.5, Math.max(0, left * 0.6), cornerSpeed(l, q.s, 34, top > 12 ? 6.5 : 5));
  q.v = ease(q.v, want, top * 0.24, 8, dt); q.s = Math.min(l.length, q.s + q.v * dt); if (gap < near) q.hold = Math.min(1, q.hold + (dt * (gap < near * 0.55 ? 1.6 : 1)) / 17); else if (gap > near * 2.2) q.hold = Math.max(0, q.hold - dt / 24);
  q.out = gap > near * 12 ? q.out + dt : 0; if (q.hold >= 1 || (left < 4 && gap < near * 4)) q.state = "caught"; else if (q.out > 10 || (left < 4 && gap >= near * 4)) q.state = "lost"; return q;
}

/** A watchman walking between two points: stops at each end and looks about. */
export interface Watch { a: P2; b: P2; /** 0..1 from a to b, which way, and how long he still stands. */ u: number; to: 1 | -1; rest: number; x: number; z: number; yaw: number; down: boolean }
export const newWatch = (a: P2, b: P2, u = 0): Watch => ({ a, b, u, to: 1, rest: 0, x: a[0] + (b[0] - a[0]) * u, z: a[1] + (b[1] - a[1]) * u, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]), down: false });
export function stepWatch(w: Watch, dt: number, speed = 1.05) {
  if (w.down) return 0; const dx = w.b[0] - w.a[0], dz = w.b[1] - w.a[1], len = Math.hypot(dx, dz) || 1, way = Math.atan2(dx * w.to, dz * w.to); let v = 0;
  if (w.rest > 0) { w.rest -= dt; w.yaw = way + Math.PI * (w.rest < 1.2 ? 1 - w.rest / 1.2 : 0) * 1 + Math.sin(w.rest * 1.7) * 0.55 * Math.min(1, w.rest); if (w.rest <= 0) w.to = -w.to as 1 | -1; }
  else { v = speed; w.u += (w.to * speed * dt) / len; if (w.u >= 1 || w.u <= 0) { w.u = Math.max(0, Math.min(1, w.u)); w.rest = 3.4; } let d = way - w.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; w.yaw += d * Math.min(1, dt * 6); }
  w.x = w.a[0] + dx * w.u; w.z = w.a[1] + dz * w.u; return v;
}
/** Sight reaches this far (m) and this wide either side (rad); bent low she is seen from much nearer. */
export const SIGHT = { far: 17, low: 9, wide: 0.92 };
/** How fast he becomes sure of her, per second; 0 when he neither sees nor hears anything. `open` is false when a wall is in between. */
export function notice(w: Watch, x: number, z: number, low: boolean, speed: number, open: boolean): number {
  if (w.down) return 0; const dx = x - w.x, dz = z - w.z, d = Math.hypot(dx, dz), heard = d < (low ? 1.4 : speed > 6 ? 11 : speed > 2.2 ? 5.5 : 2.6); if (heard && open) return 1.7; const far = low ? SIGHT.low : SIGHT.far; if (d > far || !open) return 0;
  let a = Math.atan2(dx, dz) - w.yaw; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; if (Math.abs(a) > SIGHT.wide) return 0; return 0.45 + 1.9 * (1 - d / far);
}
/** She is close behind him and he has no idea. */
export const behind = (w: Watch, x: number, z: number) => { const dx = x - w.x, dz = z - w.z, d = Math.hypot(dx, dz); return !w.down && d < 1.9 && (dx * Math.sin(w.yaw) + dz * Math.cos(w.yaw)) / (d || 1) < 0.1; };
