/**
 * How a boat moves. A rowing boat surges with each pull of the oars and glides between them; a motor boat climbs onto its bow wave and
 * needs way on to answer the helm. Water slows everything, the Ganga carries it gently downstream, and a hull never leaves the water.
 * Pure, tested in tests/boating.test.ts.
 */
export interface BoatSpec { length: number; beam: number; top: number; push: number; turn: number; oars: boolean }
export interface Boat { x: number; z: number; yaw: number; /** speed through the water, forwards */ u: number; /** turning to the right, rad/s */ r: number; /** 0..1 through one stroke; the pull is the first half */ stroke: number; /** how hard the crew is working, 0..1 */ effort: number }
export const newBoat = (x: number, z: number, yaw: number): Boat => ({ x, z, yaw, u: 0, r: 0, stroke: 0.55, effort: 0 });
export const PULL = 0.52, STROKE_TIME = 1.75;
/** Points round the waterline that must stay afloat, in the boat's own frame [left, forward]. */
export function hullPoints(s: BoatSpec): [number, number][] { const w = s.beam / 2, l = s.length / 2; return [[0, l * 0.96], [w * 0.7, l * 0.6], [-w * 0.7, l * 0.6], [w, 0], [-w, 0], [w * 0.8, -l * 0.7], [-w * 0.8, -l * 0.7], [0, -l * 0.96]]; }
export const afloat = (s: BoatSpec, x: number, z: number, yaw: number, water: (x: number, z: number) => boolean) => { const c = Math.cos(yaw), n = Math.sin(yaw); return hullPoints(s).every(([a, f]) => water(x + a * c + f * n, z - a * n + f * c)); };

/** Advance by dt. `free` says whether the hull may be somewhere; returns how hard it bumped (m/s), 0 when it did not. */
export function stepBoat(b: Boat, s: BoatSpec, go: { throttle: number; steer: number }, dt: number, free: (x: number, z: number, yaw: number) => boolean, stream: [number, number] = [0, 0]): number {
  const work = Math.min(1, Math.abs(go.throttle) + Math.abs(go.steer) * 0.8); b.effort += (work - b.effort) * Math.min(1, dt * 4); let push = 1;
  if (s.oars) { const rest = b.stroke > PULL && b.stroke < PULL + 0.06; if (work > 0.05 || !rest) b.stroke = (b.stroke + (dt / STROKE_TIME) * (0.75 + 0.35 * b.effort)) % 1; push = b.stroke < PULL ? Math.sin((b.stroke / PULL) * Math.PI) * 1.85 : 0; }
  const astern = go.throttle < 0 ? 0.5 : 1, drag = s.push / s.top; b.u += (go.throttle * astern * s.push * push - drag * b.u * (0.35 + (0.65 * Math.abs(b.u)) / s.top)) * dt;
  const bite = s.oars ? (0.25 + push * 0.75) * (go.throttle < 0 ? -1 : 1) * 1.0 : Math.min(1, Math.abs(b.u) / (s.top * 0.28)) * (b.u < 0 ? -1 : 1); b.r += (go.steer * s.turn * (s.oars ? Math.abs(bite) : bite) - b.r) * Math.min(1, dt * (s.oars ? 1.5 : 2.2));
  const yaw = b.yaw - b.r * dt, x = b.x + (Math.sin(b.yaw) * b.u + stream[0]) * dt, z = b.z + (Math.cos(b.yaw) * b.u + stream[1]) * dt; if (free(x, z, yaw)) { b.x = x; b.z = z; b.yaw = yaw; return 0; }
  const bump = Math.abs(b.u); if (free(x, z, b.yaw)) { b.x = x; b.z = z; b.r *= -0.3; return 0; } if (free(b.x, b.z, yaw)) b.yaw = yaw; else b.r *= -0.3; if (free(x, b.z, b.yaw)) { b.x = x; b.u *= 1 - Math.min(1, dt * 5); } else if (free(b.x, z, b.yaw)) { b.z = z; b.u *= 1 - Math.min(1, dt * 5); } else b.u *= -0.22; return bump > 0.7 ? bump : 0;
}
/** Oar angles during a stroke: sweep fore and aft (blade towards the bow is positive) and dip of the blade. */
export function oarPose(stroke: number, effort: number) { const pull = stroke < PULL, t = pull ? stroke / PULL : (stroke - PULL) / (1 - PULL), sweep = (pull ? Math.cos(t * Math.PI) : -Math.cos(t * Math.PI)) * 0.58, dip = pull ? 0.24 + 0.115 * Math.sin(t * Math.PI) ** 0.4 : 0.24 - 0.12 * Math.sin(t * Math.PI) ** 0.6; return { sweep: sweep * (0.25 + 0.75 * effort), dip: 0.2 + (dip - 0.2) * effort }; }
/** Where the hull rides at a moment: small slow swell plus the lift of the bow with speed. */
export function ride(b: Boat, s: BoatSpec, t: number) { const k = s.oars ? 1 : 0.8, fast = Math.max(0, b.u) / 12, w = (p: number, q: number) => Math.sin(b.x * p + b.z * q + t * 1.15) * 0.6 + Math.sin(b.x * q * 1.7 - b.z * p * 1.3 - t * 1.75) * 0.4; return { y: w(0.31, 0.22) * 0.035 * k + fast * 0.13, pitch: -fast * 0.16 + w(0.2, 0.4) * 0.018 * k + (s.oars && b.stroke < PULL ? Math.sin((b.stroke / PULL) * Math.PI) * 0.012 * b.effort : 0), roll: w(0.45, 0.17) * 0.03 * k + (s.oars ? 0 : b.r * Math.max(0, b.u) * 0.028) }; }
