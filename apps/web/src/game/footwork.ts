/**
 * How the player gets about on foot. Facing and travel are separate: she turns towards where she is asked to go, slower the faster she
 * runs; she pushes off along the way she is turning, leans into bends, checks her stride before going back the way she came, and needs a
 * step to get going and another to stop. While aiming or guarding she keeps facing her mark and moves any way. Pure, tested in
 * tests/footwork.test.ts.
 */
import { stepVelocity } from "./characterPhysics";

export interface Walker { /** Velocity over the ground. */ x: number; z: number; /** Where she faces, and how fast that turns (to the left is positive). */ yaw: number; turn: number; /** Gathering speed forwards (m/s²), leaning over (rad, left side down is negative). */ push: number; lean: number; /** Which way the legs go against the way she faces, and whether they walk backwards. */ legs: number; back: boolean }
export interface Intent { /** Direction asked for, length 1 or 0. */ x: number; z: number; /** Speed asked for (m/s). */ speed: number; /** Keep facing this way. */ face?: number }
export const newWalker = (yaw = 0): Walker => ({ x: 0, z: 0, yaw, turn: 0, push: 0, lean: 0, legs: 0, back: false });
export const wrap = (a: number) => { let d = a % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
/** Quickest turn at a speed (rad/s): on her heel when standing, wide at a sprint. */
export const turnRate = (speed: number) => 12 - 0.9 * Math.min(8, speed);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function stepWalker(w: Walker, go: Intent, grounded: boolean, dt: number): Walker {
  const speed = Math.hypot(w.x, w.z), moving = go.speed > 0.05 && (go.x !== 0 || go.z !== 0), aim = go.face ?? (moving ? Math.atan2(go.x, go.z) : undefined), err = aim === undefined ? 0 : wrap(aim - w.yaw), most = grounded ? turnRate(speed) : 2.4;
  const wantTurn = aim === undefined ? 0 : clamp(err * 13, -most, most), turn = w.turn + (wantTurn - w.turn) * Math.min(1, dt * 20), by = Math.abs(turn * dt) > Math.abs(err) && Math.sign(turn) === Math.sign(err) ? err : aim === undefined ? turn * dt * 0.5 : turn * dt, yaw = wrap(w.yaw + by);
  let wx = 0, wz = 0; if (moving) {
    if (go.face !== undefined) { wx = go.x * go.speed; wz = go.z * go.speed; }
    else { const left = wrap(aim! - yaw), off = Math.abs(left), along = yaw + left * 0.6, pace = go.speed * (off < 0.8 ? 1 : Math.max(0.1, 1 - (off - 0.8) / 1.25)); wx = Math.sin(along) * pace; wz = Math.cos(along) * pace; }
  }
  const quick = Math.hypot(wx, wz) > speed + 0.1 ? 1 - 0.5 * Math.min(1, speed / 8) : 1, v = stepVelocity({ x: w.x, z: w.z }, { x: wx, z: wz }, grounded, dt * quick), s = Math.sin(yaw), c = Math.cos(yaw), ax = (v.x - w.x) / dt, az = (v.z - w.z) / dt, now = Math.hypot(v.x, v.z);
  const push = ax * s + az * c, side = ax * c - az * s, bank = grounded ? clamp(-side * 0.02, -0.2, 0.2) * Math.min(1, now / 3) : 0, k = Math.min(1, dt * 10);
  // legs: sideways and backwards steps only while something holds her gaze
  let legs = 0, back = false; if (go.face !== undefined && now > 0.4) { legs = wrap(Math.atan2(v.x, v.z) - yaw); if (Math.abs(legs) > 1.85) { back = true; legs = wrap(legs + Math.PI); } legs = clamp(legs, -1.25, 1.25); }
  return { x: v.x, z: v.z, yaw, turn: aim === undefined ? turn * (1 - Math.min(1, dt * 9)) : turn, push: w.push + (push - w.push) * k, lean: w.lean + (bank - w.lean) * k, legs, back };
}
