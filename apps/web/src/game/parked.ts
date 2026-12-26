/**
 * Vehicles left standing where people walk and where the camera hangs. Walkers go round them and nobody stands in one; the camera looks over
 * the roof of a car that has come between, and comes in front of a bus. Pure, tested in tests/parked.test.ts.
 */
import { VEHICLE_SPECS, type VehicleSnapshot } from "@kanpurverse/shared";

export interface Box { x: number; z: number; sin: number; cos: number; /** Half its width, half its length, and the height of the roof. */ w: number; l: number; top: number }
const list: Box[] = []; let from: unknown = null;
/** Everything on four or three wheels that nobody is driving. Worked out again only when the vehicles have changed. */
export function parkedBoxes(vehicles: Record<string, VehicleSnapshot>): readonly Box[] {
  if (vehicles === from) return list; from = vehicles; list.length = 0;
  for (const v of Object.values(vehicles)) { const s = VEHICLE_SPECS[v.kind]; if (v.driver || s.cls === "two" || s.cls === "boat") continue; const yaw = 2 * Math.atan2(v.q[1], v.q[3]); list.push({ x: v.p[0], z: v.p[2], sin: Math.sin(yaw), cos: Math.cos(yaw), w: s.size[0] / 2, l: s.size[2] / 2, top: Math.max(0, v.p[1] - s.size[1] / 2) + s.size[1] }); }
  return list;
}
/** Where a line from (a, c) along (va, vc), both in the box's own frame, goes in and comes out; null when it misses. */
function through(a: number, c: number, va: number, vc: number, w: number, l: number, far: number): [number, number, "side" | "end"] | null {
  let t0 = -Infinity, t1 = far, face: "side" | "end" = "side";
  for (const [p, v, h, name] of [[a, va, w, "side"], [c, vc, l, "end"]] as const) { if (Math.abs(v) < 1e-6) { if (Math.abs(p) > h) return null; continue; } const q0 = (-h - p) / v, q1 = (h - p) / v, lo = Math.min(q0, q1), hi = Math.max(q0, q1); if (lo > t0) { t0 = lo; face = name; } t1 = Math.min(t1, hi); }
  return t0 < t1 && t1 > 0 ? [t0, t1, face] : null;
}
export interface Step { x: number; z: number; /** He stands in it and has to get out. */ out: boolean }
/** Which car he is going round and whether against the clock (1) or with it (-1), so that he does not change his mind half way. */
export interface Round { box: Box | null; turn: number; free: number }
/** Round a parked vehicle: which way to go instead of `(vx, vz)`, a direction of length one or nothing. Null when nothing is in the way. */
export function roundCars(boxes: readonly Box[], x: number, z: number, vx: number, vz: number, mind?: Round, gap = 0.42, ahead = 2.2): Step | null {
  for (const b of boxes) {
    const dx = x - b.x, dz = z - b.z; if (Math.abs(dx) > 9 || Math.abs(dz) > 9) continue; const a = dx * b.cos - dz * b.sin, c = dx * b.sin + dz * b.cos, W = b.w + gap, L = b.l + gap;
    const world = (across: number, along: number, out: boolean): Step => { const X = across * b.cos + along * b.sin, Z = -across * b.sin + along * b.cos, n = Math.hypot(X, Z) || 1; return { x: X / n, z: Z / n, out }; };
    if (Math.abs(a) < W && Math.abs(c) < L) return W - Math.abs(a) < L - Math.abs(c) ? world(a < 0 ? -1 : 1, 0, true) : world(0, c < 0 ? -1 : 1, true);
    if (!vx && !vz) continue; const va = vx * b.cos - vz * b.sin, vc = vx * b.sin + vz * b.cos, hit = through(a, c, va, vc, W, L, ahead); if (!hit) continue;
    // at first the way he was going, or else to the nearer corner; from then on right round it
    const side = hit[2] === "side", s = side ? Math.sign(a) || 1 : -Math.sign(c) || 1, along = side ? vc : va, at = side ? c : a, same = mind?.box && Math.hypot(mind.box.x - b.x, mind.box.z - b.z) < 0.5, turn = same ? mind!.turn : s * (Math.abs(along) > 0.5 ? Math.sign(along) : at < 0 ? -1 : 1);
    if (mind) { mind.box = b; mind.turn = turn; mind.free = 0; } return side ? world(va * 0.08, turn * s, false) : world(turn * s, vc * 0.08, false);
  }
  if (mind?.box && ++mind.free > 45) mind.box = null; return null;
}
/** Lowest a roof may be passed over (m), steepest the camera may be lifted for one (rad), and the tallest it still looks over. */
const OVER = 0.22, STEEP = 0.75, LOW = 2.1;
/** The camera `dist` behind her at `pitch`: how much higher it has to look down from, and how long its arm may be. (`x`, `y`, `z`) is where it hangs from, `yaw` points to it from there. */
export function pastCars(boxes: readonly Box[], x: number, y: number, z: number, yaw: number, pitch: number, dist: number): { lift: number; dist: number } {
  const ux = Math.sin(yaw), uz = Math.cos(yaw), flat = dist * Math.cos(pitch); let need = pitch, far = dist;
  for (const b of boxes) {
    const dx = x - b.x, dz = z - b.z; if (Math.abs(dx) > 12 || Math.abs(dz) > 12) continue; const hit = through(dx * b.cos - dz * b.sin, dx * b.sin + dz * b.cos, ux * b.cos - uz * b.sin, ux * b.sin + uz * b.cos, b.w + 0.1, b.l + 0.1, flat); if (!hit || hit[0] <= 0) continue;
    const rise = b.top + OVER - y; if (b.top < LOW) need = Math.max(need, Math.min(STEEP, Math.atan2(rise, rise > 0 ? hit[0] : hit[1]))); else if (b.top > y) far = Math.min(far, Math.max(0.9, hit[0] / Math.cos(pitch) - 0.3));
  }
  return { lift: need - pitch, dist: far };
}
