/**
 * Vehicle chase-camera boom. Pure and unit-tested (tests/chaseCamera.test.ts).
 *
 * On foot the camera snaps in when a wall is behind the player. Behind a moving vehicle that rule made the view pop:
 * every pole, sign or stall the car passed crossed the camera ray for a frame or two and the camera jumped to it and
 * drifted back. The boom below never teleports. It shortens quickly but continuously for a real obstruction, eases
 * back out slowly, and while the vehicle is moving it ignores obstructions that last less than BOOM.debounce seconds.
 */
import { cameraClampDistance } from "./characterPhysics";

export const BOOM = { inRate: 14, outRate: 2.5, debounce: 0.12, debounceSpeed: 4 } as const;
export interface Boom { dist: number; blockedFor: number }
export const newBoom = (dist = 6): Boom => ({ dist, blockedFor: 0 });

/**
 * @param want unobstructed boom length (m)
 * @param toi distance to the first obstruction along the boom, or null when clear
 * @param speed vehicle speed (m/s, absolute)
 */
export function stepBoom(b: Boom, want: number, toi: number | null, dt: number, speed: number): Boom {
  const hit = toi !== null && toi < want;
  const blockedFor = hit ? b.blockedFor + dt : 0;
  const passing = hit && speed > BOOM.debounceSpeed && blockedFor < BOOM.debounce;
  const target = hit && !passing ? Math.min(want, cameraClampDistance(toi!)) : want;
  const rate = target < b.dist ? BOOM.inRate : BOOM.outRate;
  const dist = b.dist + (target - b.dist) * (1 - Math.exp(-Math.min(dt, 0.1) * rate));
  return { dist: Math.min(Math.max(dist, 0.3), Math.max(want, 0.3)), blockedFor };
}

/**
 * Where something that trails a moving target at `rate` (1/s) stands after `dt` seconds, worked out exactly for the way the target has
 * gone meanwhile. Simply closing a share of the gap every frame hangs back further after a short frame than after a long one, so
 * whenever frames came unevenly the car jumped to and fro before the camera and seemed to vibrate.
 */
export function trail(at: number, was: number, now: number, rate: number, dt: number): number {
  if (dt < 1e-5) return at; const lag = (now - was) / (dt * rate); return now - lag + (at - was + lag) * Math.exp(-rate * dt);
}
const TURN = Math.PI * 2, turnTo = (a: number, b: number) => { let d = (b - a) % TURN; if (d > Math.PI) d -= TURN; if (d < -Math.PI) d += TURN; return d; };
/** The same for a heading. */
export function trailYaw(at: number, was: number, now: number, rate: number, dt: number): number { return at + trail(0, turnTo(at, was), turnTo(at, was) + turnTo(was, now), rate, dt); }
/** A point that trails another; put down again after a jump longer than `far`. */
export class Trailer {
  x = 0; y = 0; z = 0; private wx = 0; private wy = 0; private wz = 0; private fresh = true; constructor(private far = 9) {}
  reset() { this.fresh = true; }
  step(t: { x: number; y: number; z: number }, rate: number, rise: number, dt: number) {
    if (this.fresh || Math.hypot(t.x - this.wx, t.y - this.wy, t.z - this.wz) > this.far) { this.x = t.x; this.y = t.y; this.z = t.z; this.fresh = false; }
    else { this.x = trail(this.x, this.wx, t.x, rate, dt); this.y = trail(this.y, this.wy, t.y, rise, dt); this.z = trail(this.z, this.wz, t.z, rate, dt); } this.wx = t.x; this.wy = t.y; this.wz = t.z; return this;
  }
}
/** Use the drawn (render-interpolated) vehicle position when it is fresh; otherwise the last physics position. */
export function chaseTarget<T extends { x: number; y: number; z: number }>(physics: T, drawn: { id: string; x: number; y: number; z: number; at: number }, vehicleId: string | null | undefined, now: number): { x: number; y: number; z: number } {
  return vehicleId && drawn.id === vehicleId && now - drawn.at < 250 ? drawn : physics;
}
