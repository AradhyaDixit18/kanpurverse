/**
 * How people move. Every movement is a function of time that returns a pose; poses say where hands and feet go and how the back bends,
 * and a two-bone solver finds the elbows and knees. Planted feet therefore stay planted and a two-handed grip stays closed. The
 * functions are sampled once into animation clips, split at the waist so arms can fight, wave or aim while the legs keep walking.
 * Same frame as the figure: metres, facing +Z, the left side is +X.
 */
import * as THREE from "three";
import { FOREARM, HIP_Y, SHIN_LEN, SHOULDER, THIGH_LEN, UPPER_ARM, clamp, ease, type V3 } from "./proceduralHuman";

const C = Math.SQRT1_2, PI = Math.PI;
/** Where an ankle goes: x, height, ahead, pitch of the foot (toes down is positive), turned to the left, bend at the toes. */
export type Foot = [number, number, number, number?, number?, number?];
/** Something held: the point in the palm, the way it runs out of the thumb side, and roughly where the fingers point. */
export type Held = [V3, V3, V3?];
export interface Pose {
  /** Hips: up, towards the left, forward. */ lift?: number; sway?: number; push?: number;
  /** Turns about x (bow), y (to the left) and z (left side up). */ tilt?: V3; spine?: V3; chest?: V3; head?: V3;
  /** An arm by angles [raised forward, lifted sideways, turned inward] and elbow… */ armL?: V3; armR?: V3; elbowL?: number; elbowR?: number;
  /** …or by the wrist, with the way the elbow points… */ handL?: V3; handR?: V3; outL?: V3; outR?: V3;
  /** …or by what it holds. Palms: [thumb side, fingers]. */ holdL?: Held; holdR?: Held; palmL?: [V3, V3?]; palmR?: [V3, V3?];
  curl?: number; curlL?: number; curlR?: number; shrug?: number;
  /** A leg by angles or by the ankle. */ hipL?: number; hipR?: number; kneeL?: number; kneeR?: number; footL?: number; footR?: number; splay?: number; stepL?: Foot; stepR?: Foot;
}
const V = (a: V3 = [0, 0, 0]) => new THREE.Vector3(a[0], a[1], a[2]);
const Q = (a: V3) => new THREE.Quaternion().setFromEuler(new THREE.Euler(a[0], a[1], a[2], "XYZ"));
const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);
const about = (a: THREE.Vector3, r: number) => new THREE.Quaternion().setFromAxisAngle(a, r);
const basis = (x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
const ELBOW = [new THREE.Vector3(-C, -C, 0), new THREE.Vector3(-C, C, 0)], ALONG = [new THREE.Vector3(C, -C, 0), new THREE.Vector3(-C, -C, 0)];
/** The bind pose of each upper arm: elbow hinge, bone, and the way it folds. */
const ARM_REST = [0, 1].map(i => basis(ELBOW[i], ALONG[i], AZ).invert());
/** Centre of a closed hand, from the wrist, in the hand's own frame (palm side is +X on the left hand and -X on the right). */
export const PALM: V3 = [0.02, 0.083, 0.004];
/** Arm as [raised forward, lifted sideways, turned inward] in radians from hanging straight down. */
const armQ = (a: V3, left: boolean) => about(AX, -a[0]).multiply(about(AZ, left ? a[1] : -a[1])).multiply(about(AY, left ? -a[2] : a[2])).multiply(about(AZ, left ? -PI / 4 : PI / 4));

/** World turn of the upper arm and bend of the elbow that take the wrist to a point, elbow towards `out`. */
function armTo(S: THREE.Vector3, i: number, wrist: THREE.Vector3, out: THREE.Vector3) {
  const a = UPPER_ARM, b = FOREARM, D = wrist.clone().sub(S), L = clamp(D.length(), Math.abs(a - b) + 0.02, (a + b) * 0.998); D.normalize();
  const cos = clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1), sin = Math.sqrt(1 - cos * cos), P = out.clone().addScaledVector(D, -out.dot(D)).normalize();
  const along = D.clone().multiplyScalar(cos).addScaledVector(P, sin), fold = D.clone().multiplyScalar(sin).addScaledVector(P, -cos), hinge = along.clone().cross(fold).normalize();
  return { turn: basis(hinge, along, fold).multiply(ARM_REST[i]), elbow: PI - Math.acos(clamp((a * a + b * b - L * L) / (2 * a * b), -1, 1)), fore: along.multiplyScalar(-a).addScaledVector(D, L).normalize() };
}
/** Turn of a hand whose thumb side and fingers point the given ways. */
function handTurn(thumb: THREE.Vector3, fingers: THREE.Vector3) { const z = thumb.clone().normalize(); let y = fingers.clone().addScaledVector(z, -fingers.dot(z)); if (y.lengthSq() < 0.02) y = new THREE.Vector3(0, -1, 0.25).addScaledVector(z, z.y - 0.25 * z.z); y.normalize(); return basis(y.clone().cross(z), y, z); }

function poseBones(p: Pose): Record<string, THREE.Quaternion> {
  const o: Record<string, THREE.Quaternion> = {}, v = (a?: V3): V3 => a ?? [0, 0, 0], part = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k], curl = p.curl ?? 0.35, splay = p.splay ?? 0.03;
  o.pelvis = Q(v(p.tilt)); o.spine_01 = Q(part(v(p.spine), 0.5)); o.spine_02 = Q(part(v(p.spine), 0.5)); o.spine_03 = Q(v(p.chest)); o.neck_01 = Q(part(v(p.head), 0.4)); o.Head = Q(part(v(p.head), 0.6));
  const P = new THREE.Vector3(p.sway ?? 0, 0.97 + (p.lift ?? 0), p.push ?? 0), Qp = o.pelvis, Q1 = Qp.clone().multiply(o.spine_01), Q2 = Q1.clone().multiply(o.spine_02), Q3 = Q2.clone().multiply(o.spine_03);
  const P3 = P.clone().add(V([0, 0.1, -0.005]).applyQuaternion(Qp)).add(V([0, 0.12, 0]).applyQuaternion(Q1)).add(V([0, 0.12, 0]).applyQuaternion(Q2));
  for (const i of [0, 1]) {
    const s = i ? "_r" : "_l", k = i ? -1 : 1, left = !i, hold = left ? p.holdL : p.holdR; let wrist = left ? p.handL : p.handR, palm: [V3, V3?] | undefined = left ? p.palmL : p.palmR; const out = V((left ? p.outL : p.outR) ?? [k * 0.7, -1, -0.4]);
    // the collar bone gives a little when the arm goes high or far
    const goal = hold?.[0] ?? wrist, up = goal ? clamp((goal[1] - 1.4) * 0.9, 0, 0.42) : clamp(((left ? p.armL : p.armR)?.[0] ?? 0) - 1.2, 0, 1.4) * 0.22, ahead = goal ? clamp((goal[2] - 0.3) * 0.75, 0, 0.3) : 0, collar = (o["clavicle" + s] = about(AY, -k * ahead).multiply(about(AZ, k * (up + (p.shrug ?? 0))))), Qc = Q3.clone().multiply(collar);
    const S = P3.clone().add(V([k * 0.03, 0.14, 0]).applyQuaternion(Q3)).add(V([k * (SHOULDER[0] - 0.03), -0.01, -0.005]).applyQuaternion(Qc)), rest = about(AZ, -k * 0.75 * PI);
    if (hold) { // the wrist follows from the grip; twice, because the fingers follow the forearm
      const grip = V(hold[0]), thumb = V(hold[1]); let fore = grip.clone().sub(S).normalize(), W = grip; for (let n = 0; n < 3; n++) { const f = hold[2] ? V(hold[2]) : fore.clone().multiplyScalar(0.75).add(V([0, -0.25, 0.1])); const H = handTurn(thumb, f); W = grip.clone().sub(V([k * PALM[0], PALM[1], PALM[2]]).applyQuaternion(H)); fore = armTo(S, i, W, out).fore; const y = AY.clone().applyQuaternion(H); palm = [hold[1], [y.x, y.y, y.z]]; }
      wrist = [W.x, W.y, W.z];
    }
    if (wrist) {
      const arm = armTo(S, i, V(wrist), out), upper = Qc.clone().invert().multiply(arm.turn), lower = about(ELBOW[i], arm.elbow); o["upperarm" + s] = upper; o["lowerarm" + s] = lower;
      o["hand" + s] = palm ? arm.turn.clone().multiply(lower).invert().multiply(handTurn(V(palm[0]), palm[1] ? V(palm[1]) : arm.fore)) : rest;
    } else { const a = (left ? p.armL : p.armR) ?? [0, 0.1, 0]; o["upperarm" + s] = Qc.clone().invert().multiply(Q3).multiply(armQ(a, left)); o["lowerarm" + s] = about(ELBOW[i], (left ? p.elbowL : p.elbowR) ?? 0.18); o["hand" + s] = rest; }
    const c = (left ? p.curlL : p.curlR) ?? curl; o["fingers" + s] = about(AZ, -k * c * 0.9); o["tips" + s] = about(AZ, -k * c * 0.95); o["thumb" + s] = about(AY, k * clamp(c - 0.4, 0, 1) * 0.75);
    const foot = left ? p.stepL : p.stepR;
    if (!foot) { const hip = (left ? p.hipL : p.hipR) ?? 0; o["thigh" + s] = about(AX, -hip).multiply(about(AZ, k * splay)); o["calf" + s] = about(AX, (left ? p.kneeL : p.kneeR) ?? 0); o["foot" + s] = about(AX, (left ? p.footL : p.footR) ?? 0); o["ball" + s] = new THREE.Quaternion(); continue; }
    const a = THIGH_LEN, b = SHIN_LEN, turn = foot[4] ?? 0, D = V([foot[0], foot[1], foot[2]]).sub(P).sub(V([k * 0.095, HIP_Y - 0.97, 0]).applyQuaternion(Qp)), L = clamp(D.length(), 0.12, (a + b) * 0.9985), up2 = D.normalize().negate(), x = up2.clone().cross(new THREE.Vector3(Math.sin(turn), 0, Math.cos(turn)).multiplyScalar(0.5).add(AZ.clone().applyQuaternion(Qp))).normalize();
    const thigh = basis(x, up2, x.clone().cross(up2)).multiply(about(AX, -Math.acos(clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1)))), calf = about(AX, PI - Math.acos(clamp((a * a + b * b - L * L) / (2 * a * b), -1, 1)));
    o["thigh" + s] = Qp.clone().invert().multiply(thigh); o["calf" + s] = calf; o["foot" + s] = thigh.clone().multiply(calf).invert().multiply(about(AY, turn).multiply(about(AX, foot[3] ?? 0))); o["ball" + s] = about(AX, -(foot[5] ?? 0));
  }
  return o;
}
/** Hip, knee and ankle angles that put the ankle at a height and distance ahead of the hip (two-bone solution). */
export function legFor(dy: number, dz: number, pitch: number) {
  const reach = Math.min(Math.sqrt(dy * dy + dz * dz), (THIGH_LEN + SHIN_LEN) * 0.998), knee = PI - Math.acos(clamp((THIGH_LEN ** 2 + SHIN_LEN ** 2 - reach * reach) / (2 * THIGH_LEN * SHIN_LEN), -1, 1));
  const hip = Math.atan2(dz, -dy) + Math.acos(clamp((THIGH_LEN ** 2 + reach * reach - SHIN_LEN ** 2) / (2 * THIGH_LEN * reach), -1, 1)); return { hip, knee, foot: hip - knee + pitch };
}

// ---- gaits ----
export interface Gait { speed: number; time: number; stance: number; drop: number; bob: number; raise: number; arm: number; elbow: number; lean: number; toe: number; shift: number; /** half the distance between the feet */ width: number; sway: number }
/** Five gaits. Between them HumanAvatar blends the two nearest, in step, so any speed looks natural. */
export const GAITS: Record<string, Gait> = {
  Stroll_Loop: { speed: 0.9, time: 1.16, stance: 0.62, drop: 0.026, bob: 0.009, raise: 0.045, arm: 0.26, elbow: 0.2, lean: 0.01, toe: 0.7, shift: 0.03, width: 0.07, sway: 0.024 },
  Walk_Loop: { speed: 1.6, time: 0.94, stance: 0.58, drop: 0.055, bob: 0.017, raise: 0.06, arm: 0.44, elbow: 0.3, lean: 0.035, toe: 0.95, shift: 0.04, width: 0.062, sway: 0.021 },
  Jog_Loop: { speed: 3.2, time: 0.72, stance: 0.36, drop: 0.085, bob: -0.027, raise: 0.17, arm: 0.56, elbow: 1.25, lean: 0.09, toe: 0.95, shift: -0.04, width: 0.05, sway: 0.012 },
  Run_Loop: { speed: 5.4, time: 0.64, stance: 0.26, drop: 0.112, bob: -0.032, raise: 0.28, arm: 0.8, elbow: 1.42, lean: 0.14, toe: 1, shift: -0.06, width: 0.042, sway: 0.009 },
  Sprint_Loop: { speed: 8.5, time: 0.48, stance: 0.2, drop: 0.108, bob: -0.027, raise: 0.4, arm: 1.08, elbow: 1.5, lean: 0.24, toe: 1.05, shift: -0.07, width: 0.036, sway: 0.006 },
};
/** Bent low, for creeping up. */
export const SNEAK: Gait = { speed: 1.5, time: 0.98, stance: 0.6, drop: 0.25, bob: 0.008, raise: 0.075, arm: 0.2, elbow: 0.85, lean: 0.5, toe: 0.7, shift: 0.05, width: 0.09, sway: 0.02 };
/** The ball of the foot sits 5 cm below and 11 cm ahead of the ankle; heel to ball is 16.5 cm. */
const BALL_Y = 0.035, ANKLE_UP = 0.05, ANKLE_BACK = 0.11, HEEL = 0.165, ANKLE = 0.085;
/**
 * One foot through a stride. While it is on the ground the ball of the foot travels back at exactly the gait's speed, the
 * heel lands first and peels up last; the ankle follows from the foot's pitch. Returns ankle height, ankle reach and pitch.
 */
export function footPath(g: Gait, phase: number) {
  const p = ((phase % 1) + 1) % 1, span = g.speed * g.time * g.stance, grounded = p < g.stance; let ballZ: number, up = 0, pitch: number, toe = 0;
  if (grounded) { const q = p / g.stance; ballZ = g.shift + span * (0.5 - q); pitch = g.toe * ease(0.5, 1.06, q) - 0.22 * (1 - ease(0, 0.16, q)); toe = Math.min(0.75, Math.max(0, pitch)); }
  else { const q = (p - g.stance) / (1 - g.stance); ballZ = g.shift + span * (ease(0, 1, q) - 0.5); up = g.raise * Math.sin(PI * q) * (1 - 0.3 * q); pitch = g.toe * ease(0.5, 1.06, 1) * (1 - ease(0, 0.5, q)) - 0.22 * ease(0.55, 1, q); toe = Math.min(0.75, Math.max(0, pitch)) * (1 - ease(0, 0.3, q)); }
  if (pitch < 0) up += HEEL * Math.sin(-pitch); // heel on the ground, toes raised
  return { y: BALL_Y + up + ANKLE_UP * Math.cos(pitch) + ANKLE_BACK * Math.sin(pitch), z: ballZ + ANKLE_UP * Math.sin(pitch) - ANKLE_BACK * Math.cos(pitch), pitch, toe, grounded, ballZ, ballY: BALL_Y + up };
}
function gaitPose(g: Gait, k: number): Pose {
  const mid = g.stance / 2, lift = -g.drop + g.bob * Math.cos(4 * PI * (k - mid)), run = g.elbow > 1, foot = (ph: number, s: number): Foot => { const f = footPath(g, ph); return [s * g.width, f.y, f.z, f.pitch, s * 0.07, f.toe]; };
  const c = Math.cos(2 * PI * k), s = Math.sin(2 * PI * k), lag = Math.cos(2 * PI * (k - 0.06)), over = Math.cos(2 * PI * (k - mid)), turn = run ? 0.1 : 0.085; // over: weight on the left foot
  return { lift, sway: g.sway * over, tilt: [g.lean * 0.4, -turn * c, (run ? 0.025 : 0.04) * over], spine: [g.lean * 0.6, (run ? 0.2 : 0.16) * lag, (run ? -0.03 : -0.05) * over], head: [-g.lean * 0.75, (run ? -0.1 : -0.075) * lag, 0.012 * over],
    armL: [-g.arm * lag + (run ? 0.12 : 0.05), 0.13, 0.16], armR: [g.arm * lag + (run ? 0.12 : 0.05), 0.13, 0.16], elbowL: g.elbow - (run ? 0.22 : 0.13) * Math.cos(2 * PI * (k - 0.1)), elbowR: g.elbow + (run ? 0.22 : 0.13) * Math.cos(2 * PI * (k - 0.1)), curl: run ? 0.95 : 0.42 + 0.05 * s, stepL: foot(k, 1), stepR: foot(k + 0.5, -1) };
}

// ---- standing, sitting, gestures ----
const wave = (k: number, n = 1, off = 0) => Math.sin(2 * PI * (k * n + off));
/** Slow back-and-forth that rests at both ends. */
const rest = (k: number, off = 0) => Math.tanh(2.4 * wave(k, 1, off)) / 0.984;
/** Feet on the ground under a standing person: how far apart, which is ahead, and how far each turns out. */
const planted = (apart = 0.1, ahead = 0.03, out = 0.16): Pick<Pose, "stepL" | "stepR"> => ({ stepL: [apart, ANKLE, ahead - 0.01, 0, out], stepR: [-apart, ANKLE, -ahead - 0.01, 0, -out - 0.05] });
/** Weight moving from one leg to the other: hips over the standing leg and level shoulders. */
function standing(k: number, breaths: number, extra: Pose = {}, shift = rest(k)): Pose {
  const b = wave(k, breaths); return { lift: -0.012 + 0.002 * b, sway: 0.028 * shift, push: 0.004, tilt: [0.01, 0.05 * shift, 0.05 * shift], spine: [0.012 + 0.008 * b, -0.04 * shift, -0.06 * shift], chest: [-0.022 * b, -0.01 * shift, -0.012 * shift], head: [0.012 * b + 0.01, 0.05 * wave(k, 1, 0.15), 0.02 * shift], shrug: 0.012 * b, armL: [0.03 + 0.015 * wave(k, breaths, 0.1), 0.15, 0.16], armR: [0.02 + 0.015 * wave(k, breaths, 0.05), 0.15, 0.16], elbowL: 0.24 + 0.04 * shift, elbowR: 0.24 - 0.04 * shift, curl: 0.42, ...planted(), ...extra };
}
const SEAT: Pose = { lift: -0.42, hipL: 1.5, hipR: 1.5, kneeL: 1.5, kneeR: 1.5, splay: 0.09 };
const breathe = (k: number, extra: Pose = {}): Pose => standing(k, 1, extra, 0.35);
/** What keeps a rolling body on the ground: measured on the figure itself, from the lowest point of it at 27 moments. */
const ROLL_UP = [0.011, 0.065, 0.154, 0.244, 0.313, 0.353, 0.401, 0.453, 0.397, 0.34, 0.221, 0.076, -0.045, -0.141, -0.166, -0.106, -0.085, -0.073, -0.03, 0.067, 0.137, 0.178, 0.178, 0.129, 0.06, 0.017, 0.011];
const between = (t: number[], k: number) => { const x = clamp(k, 0, 1) * (t.length - 1), i = Math.min(t.length - 2, Math.floor(x)); return t[i] + (t[i + 1] - t[i]) * (x - i); };
const CLIPS: Record<string, [number, (k: number) => Pose]> = {
  Idle_Loop: [11, k => standing(k, 3, { head: [0.012 * wave(k, 3), 0.16 * rest(k, 0.21) + 0.05 * wave(k, 2, 0.4), 0.02 * rest(k)] })],
  Idle_Talking_Loop: [5.6, k => { // both hands speak, one after the other, and the head goes with them
    const a = ease(0.02, 0.12, k) * (1 - ease(0.42, 0.55, k)), b = ease(0.5, 0.6, k) * (1 - ease(0.88, 0.99, k)), beat = wave(k, 7) * 0.018, low: V3 = [0.17, 0.93, 0.13];
    const L: V3 = [low[0] + 0.02 * b, low[1] + b * (0.23 + beat), low[2] + b * (0.2 + beat)], R: V3 = [-low[0] - 0.03 * a, low[1] + a * (0.26 + beat), low[2] + a * (0.19 - beat)];
    return standing(k, 2, { handL: L, handR: R, palmL: [[0.35 + 0.4 * b, 0.45, 0.8 - 0.4 * b], [-0.12, -0.8 + 0.95 * b, 0.35 + 0.6 * b]], palmR: [[-0.35 - 0.4 * a, 0.45, 0.8 - 0.4 * a], [0.12, -0.8 + 0.95 * a, 0.35 + 0.6 * a]], curl: 0.3, head: [0.05 * wave(k, 4), 0.1 * wave(k), 0.045 * wave(k, 2, 0.2)], chest: [0.02 * wave(k, 2), 0.05 * (a - b), 0] }); }],
  Listen_Loop: [6, k => standing(k, 2, { handL: [0.03, 1.02, 0.17], handR: [-0.03, 1.0, 0.18], palmL: [[0.1, 0.5, 0.86], [-0.95, -0.2, 0.2]], palmR: [[-0.1, 0.5, 0.86], [0.95, -0.2, 0.2]], curl: 0.5, head: [0.06 + 0.07 * Math.max(0, wave(k, 3)) * ease(0.1, 0.4, k), 0.06 * wave(k), 0.05 * rest(k)] })],
  Idle_Shy_Loop: [9, k => standing(k, 3, { handL: [0.13, 1.1, 0.16], outL: [1, -0.4, -0.2], palmL: [[0, 0.6, 0.8], [-1, 0.1, 0.1]], handR: [0.05, 1.12, 0.2], outR: [-1, -0.6, -0.1], palmR: [[0.1, 0.7, 0.7], [1, 0.1, 0]], curl: 0.5, head: [0.02, 0.2 * rest(k, 0.2), 0] })], // arms folded
  Turn_Loop: [0.7, k => { const up = (ph: number) => { const q = ((ph % 1) + 1) % 1; return q < 0.5 ? 0.045 * Math.sin(2 * PI * q) : 0; }, l = up(k), r = up(k + 0.5); return { ...standing(k, 1, {}, 0), lift: -0.03, sway: 0.02 * Math.cos(2 * PI * (k + 0.25)), stepL: [0.1, ANKLE + l, 0, l * 4, 0.12], stepR: [-0.1, ANKLE + r, 0, r * 4, -0.12] }; }],
  Jump_Rise: [0.9, k => ({ lift: 0.02, tilt: [0.06, 0, 0], spine: [-0.06, 0, 0], head: [-0.12, 0, 0], armL: [1.5 + 0.05 * wave(k), 0.35, 0], armR: [0.95 - 0.05 * wave(k), 0.4, 0], elbowL: 0.85, elbowR: 1.0, hipL: 0.95, kneeL: 1.35, footL: 0.45, hipR: -0.1, kneeR: 0.35, footR: 0.75, curl: 0.7 })],
  Jump_Loop: [0.9, k => ({ tilt: [0.12, 0, 0], spine: [0.1, 0, 0], head: [0.12, 0, 0], armL: [0.75 + 0.1 * wave(k), 0.75, 0], armR: [0.6 - 0.1 * wave(k), 0.8, 0], elbowL: 0.75, elbowR: 0.75, hipL: 0.55, kneeL: 0.75, footL: 0.3, hipR: 0.28, kneeR: 0.55, footR: 0.32, curl: 0.4 })],
  Guard_Loop: [1.5, k => guard(k)],
  Sneak_Idle_Loop: [4, k => ({ lift: -0.27 + 0.004 * wave(k), sway: 0.01 * wave(k), tilt: [0.28, 0, 0], spine: [0.28, 0, 0], head: [-0.42, 0.18 * wave(k, 1, 0.2), 0], armL: [0.5, 0.2, 0.3], armR: [0.42, 0.2, 0.3], elbowL: 1, elbowR: 0.95, curl: 0.6, stepL: [0.11, ANKLE, 0.16, 0, 0.15], stepR: [-0.11, ANKLE + 0.06, -0.19, 0.5, -0.2, 0.45] })],
  Sitting_Idle_Loop: [6, k => ({ ...SEAT, spine: [0.05 + 0.012 * wave(k, 2), 0.03 * rest(k), 0], handL: [0.12, 0.72, 0.36], handR: [-0.13, 0.72, 0.34], palmL: [[0.3, 0.75, 0.55], [-0.15, -0.45, 0.88]], palmR: [[-0.3, 0.75, 0.55], [0.15, -0.45, 0.88]], head: [0.02 * wave(k, 2), 0.16 * rest(k, 0.1), 0.02] })],
  Driving_Loop: [3, k => ({ ...SEAT, hipL: 1.42, hipR: 1.42, kneeL: 1.2, kneeR: 1.2, spine: [0.05, 0.02 * wave(k), 0], armL: [1.05 + 0.03 * wave(k), 0.12, 0.12], armR: [1.05 - 0.03 * wave(k), 0.12, 0.12], elbowL: 0.55, elbowR: 0.55, curl: 1.1 })],
  Riding_Loop: [3, k => ({ ...SEAT, hipL: 1.15, hipR: 1.15, kneeL: 1.35, kneeR: 1.35, footL: 0.15, footR: 0.15, splay: 0.3, spine: [0.22 + 0.01 * wave(k), 0, 0], head: [-0.2, 0.05 * wave(k), 0], armL: [0.95, 0.24, 0.05], armR: [0.95, 0.24, 0.05], elbowL: 0.35, elbowR: 0.35, curl: 1.3 })],
  Rowing_Loop: [2.4, k => { const s = wave(k), c = wave(k, 1, 0.25); return { ...SEAT, lift: -0.5, hipL: 1.35, hipR: 1.35, kneeL: 0.95 + 0.12 * s, kneeR: 0.95 + 0.12 * s, spine: [0.16 + 0.3 * s, 0, 0], head: [-0.1 - 0.2 * s, 0, 0], armL: [0.95 + 0.22 * c, 0.15, 0.1], armR: [0.95 + 0.22 * c, 0.15, 0.1], elbowL: 0.75 - 0.5 * s, elbowR: 0.75 - 0.5 * s, curl: 1.4 }; }],
  Dance_Loop: [1.9, k => { // bhangra: a bounce on every beat, arms high, hands turning, knees taking turns
    const b = Math.abs(wave(k, 2)), s = wave(k), upL = 0.17 * Math.max(0, wave(k, 2)) * (k < 0.5 ? 1 : 0), upR = 0.17 * Math.max(0, wave(k, 2)) * (k < 0.5 ? 0 : 1), w = wave(k, 4) * 0.4;
    return { lift: -0.06 + 0.05 * b, sway: 0.05 * s, tilt: [0.02, 0.1 * s, 0.06 * s], spine: [-0.02, 0.1 * s, -0.12 * s], head: [-0.05, -0.12 * s, 0.1 * s], handL: [0.36 + 0.04 * s, 1.72 + 0.06 * b, 0.12], handR: [-0.36 + 0.04 * s, 1.72 + 0.06 * b, 0.12], outL: [1, -0.3, 0], outR: [-1, -0.3, 0], palmL: [[-0.8, w, -0.6], [0.2 + w, 1, 0.1]], palmR: [[0.8, w, -0.6], [-0.2 - w, 1, 0.1]], curl: 0.12, stepL: [0.14, ANKLE + upL, 0.02 + upL * 0.8, upL * 2, 0.2], stepR: [-0.14, ANKLE + upR, 0.02 + upR * 0.8, upR * 2, -0.2] }; }],
  Cheer_Loop: [0.95, k => { const h = Math.max(0, wave(k)) * 0.16, d = Math.max(0, -wave(k)) * 0.09; return { lift: h - d - 0.01, spine: [-0.08, 0, 0], head: [-0.22, 0, 0], handL: [0.3, 1.86 + h, 0.1], handR: [-0.3, 1.86 + h, 0.1], outL: [1, 0, -0.2], outR: [-1, 0, -0.2], curl: 1.3, stepL: [0.12, ANKLE + h * 0.95, 0, h * 3, 0.15], stepR: [-0.12, ANKLE + h * 0.95, 0, h * 3, -0.15] }; }],
  Laugh_Loop: [2.2, k => { const j = Math.abs(wave(k, 4)) * (0.5 + 0.5 * wave(k, 1, 0.1)); return standing(k, 1, { spine: [0.1 + 0.05 * j, 0, 0], chest: [0.03 * j, 0, 0], head: [-0.24 + 0.09 * j, 0.06 * wave(k), 0.04], shrug: 0.05 * j, handR: [0.02, 1.08, 0.19], palmR: [[0, 0.8, 0.6], [1, 0, 0]], curl: 0.35 }, 0.3); }],
  Interact: [1.5, k => breathe(k, { handR: [-0.35 - 0.07 * wave(k, 2), 1.6, 0.16], outR: [-1, -0.6, 0], palmR: [[0.97, 0.22 * wave(k, 2), 0], [-0.24 * wave(k, 2), 1, 0.05]], head: [-0.02, -0.08, 0.04], curlR: 0.05 })],
  Namaste: [2.4, k => { const j = ease(0, 0.22, k) * (1 - ease(0.72, 1, k)), low = 1 - j; return standing(k, 1, { spine: [0.02 + 0.13 * j, 0, 0], head: [0.24 * j, 0, 0], handL: [0.028 * j + 0.2 * low, 1.27 * j + 0.92 * low, 0.19 * j + 0.05 * low], handR: [-0.028 * j - 0.2 * low, 1.27 * j + 0.92 * low, 0.19 * j + 0.05 * low], outL: [1, -0.8, 0], outR: [-1, -0.8, 0], palmL: [[0.2 * low, 0.1, j > 0.5 ? -1 : 1 - 2 * j], [0, 2 * j - 1, 0.25]], palmR: [[-0.2 * low, 0.1, j > 0.5 ? -1 : 1 - 2 * j], [0, 2 * j - 1, 0.25]], curl: 0.32 * low }, 0); }],
  Point: [1.6, k => { const j = ease(0, 0.2, k) * (1 - ease(0.75, 1, k)); return standing(k, 1, { handR: [-0.2 - 0.06 * j, 0.92 + 0.5 * j, 0.06 + 0.42 * j], palmR: [[0.1, 1, 0.2], [-0.1, -1 + j, 0.2 + j]], spine: [0.02, -0.12 * j, 0], head: [0, -0.16 * j, 0], curlR: 0.42 - 0.35 * j }, 0.4); }],
  Look_Far: [4.2, k => { const j = ease(0, 0.14, k) * (1 - ease(0.86, 1, k)); return standing(k, 1, { handR: [-0.2 + 0.13 * j, 0.92 + 0.78 * j, 0.05 + 0.15 * j], outR: [-1, -0.2, 0.2], palmR: [[0.2 - 0.2 * j, 0.3 - 0.5 * j, 0.9], [0.1 + 0.9 * j, -1 + j, 0.2]], head: [-0.06 * j, 0.5 * wave(k) * j, 0], spine: [0.01, 0.16 * wave(k) * j, 0], curlR: 0.42 - 0.35 * j }, rest(k)); }],
  Fix_Strap: [2.4, k => { const j = ease(0, 0.2, k) * (1 - ease(0.75, 1, k)), p = Math.sin(PI * clamp((k - 0.3) / 0.35, 0, 1)); return standing(k, 1, { handR: [-0.2 + 0.12 * j, 0.92 + 0.42 * j + 0.05 * p, 0.05 + 0.13 * j], palmR: [[0.2, 0.8, 0.5], [0.6 * j, -1 + 1.4 * j, 0.3]], head: [0.1 * j, 0.14 * j, 0], shrug: 0.03 * p, curlR: 0.42 + 0.7 * j }, 0.6); }],
  Punch_Cross: [0.7, k => strikePose(STRIKES.Cross, k * STRIKES.Cross.time)],
  Sword_Attack: [0.8, k => strikePose(STRIKES.Club_Over, k * STRIKES.Club_Over.time)],
  Pistol_Idle_Loop: [3, k => aim(k, 0)],
  Pistol_Shoot: [0.42, k => aim(0, Math.exp(-k * 7) * ease(0, 0.05, k + 0.03))],
  Reload: [1.25, k => { const down = ease(0, 0.16, k) * (1 - ease(0.86, 1, k)), go = ease(0.12, 0.34, k) * (1 - ease(0.44, 0.66, k)), G: V3 = [-0.02 - 0.05 * down, 1.46 - 0.19 * down, 0.52 - 0.15 * down], tap = Math.sin(PI * clamp((k - 0.64) / 0.1, 0, 1)) * 0.02, L: V3 = [0.012 + 0.17 * go, G[1] - 0.05 - 0.36 * go + tap, G[2] - 0.05 - 0.27 * go]; return { ...feetSet(), lift: -0.04, spine: [0.06, -0.1, 0], head: [0.2 * down, 0.1, 0], holdR: [G, [-0.35 * down, 1, 0], [0, 0.12 * down, 1]], handL: L, palmL: [[0.2, 1, 0.3], [-0.4 + 0.3 * go, 0.2 - 0.8 * go, 0.8]], curl: 1.1, curlL: 0.7 }; }],
  Spray_Loop: [0.5, k => ({ ...feetSet(), lift: -0.05, spine: [0.06, 0.14, 0], head: [0.03, -0.16, 0.03], holdR: [[-0.05 + 0.006 * wave(k, 2), 1.47 + 0.005 * wave(k, 3), 0.55], [0, 1, -0.1], [0.05, 0, 1]], handL: [0.15, 1.2, 0.22], palmL: [[0.2, 0.8, 0.5], [-0.6, 0.3, 0.7]], curl: 0.9 })],
  Sling_Hold: [0.55, k => sling(ease(0, 0.8, k), 0)],
  Sling_Shoot: [0.5, k => sling(1 - ease(0, 0.12, k), Math.sin(PI * clamp(k * 1.6, 0, 1)))],
  Throw_Over: [0.85, k => strikePose(STRIKES.Throw, k * STRIKES.Throw.time)],
  Block_Loop: [1.2, k => ({ ...feetSet(), lift: -0.085, spine: [0.16, -0.16, 0], head: [0.1, 0.16, 0], handL: [0.085, 1.56 + 0.004 * wave(k), 0.25], handR: [-0.07, 1.55, 0.21], palmL: [[-0.4, 0.3, -0.85], [-0.1, 1, 0.1]], palmR: [[0.4, 0.3, -0.85], [0.1, 1, 0.1]], outL: [0.5, -1, 0.35], outR: [-0.5, -1, 0.35], curl: 1.45 })],
  Stick_Block_Loop: [1.2, k => { const G: V3 = [-0.24, 1.52 + 0.004 * wave(k), 0.36], D: V3 = [0.985, 0.17, 0]; return { ...feetSet(), lift: -0.09, spine: [0.08, -0.05, 0], head: [0.02, 0.05, 0], holdR: [G, D, [0, 0.35, 1]], holdL: [[G[0] + D[0] * 0.5, G[1] + D[1] * 0.5, G[2]], [-D[0], -D[1], 0], [0, 0.35, 1]], curl: 1.45 }; }],
  Staff_Idle_Loop: [6, k => standing(k, 2, { holdR: [[-0.33, 1.06, 0.2], [0.02, 1, -0.02], [0.35, 0, 1]], outR: [-0.8, -1, -0.2], curlR: 1.4, head: [0.01, 0.18 * rest(k, 0.2), 0] })],
  // hands on the ledge while the body comes up past them, a knee, then the other foot
  Climb: [1.0, k => { const up = ease(0.05, 0.72, k), y = 1.62 - 0.92 * up, away = 1 - ease(0.72, 0.95, k), knee = Math.sin(PI * clamp((k - 0.35) / 0.55, 0, 1)); return { lift: -0.02 - 0.12 * knee, push: 0.06, tilt: [0.18 + 0.3 * knee, 0, 0], spine: [0.1 + 0.15 * knee, 0, 0], head: [-0.25 - 0.2 * knee, 0, 0], handL: [0.24, y * away + 0.95 * (1 - away), 0.36 * away + 0.1], handR: [-0.24, y * away + 0.95 * (1 - away), 0.36 * away + 0.1], palmL: [[-1, 0, 0.2], [0, 0.6 - up, 1]], palmR: [[1, 0, 0.2], [0, 0.6 - up, 1]], outL: [1, 0.1, -0.5], outR: [-1, 0.1, -0.5], curl: 0.7, hipL: 0.25 + 1.45 * knee, kneeL: 0.5 + 1.35 * knee, footL: 0.2, hipR: 0.1 + 0.35 * up * (1 - knee * 0.5), kneeR: 0.35 + 0.5 * Math.sin(PI * k), footR: 0.5 * (1 - k) }; }],
  Vault: [0.72, k => { const over = Math.sin(PI * clamp(k / 0.92, 0, 1)), y = 1.12 - 0.34 * ease(0, 0.5, k), on = 1 - ease(0.5, 0.75, k); return { lift: 0.02 * over, tilt: [0.32 * over, -0.25 * over, 0.18 * over], spine: [0.15 * over, 0, 0], head: [-0.3 * over, 0.2 * over, 0], handR: [-0.24, y * on + 1.1 * (1 - on), 0.42 * on + 0.15 - 0.35 * (1 - on)], palmR: [[1, 0, 0.2], [0, -0.3, 1]], outR: [-1, 0.2, -0.4], armL: [0.6 * over, 0.8 * over + 0.15, 0], elbowL: 0.8, curl: 0.7, hipL: 1.35 * over + 0.2, kneeL: 1.25 * over + 0.2, footL: 0.3, hipR: 1.05 * over + 0.1, kneeR: 1.6 * over + 0.2, footR: 0.45 }; }],
  Hit_Chest: [0.55, k => flinch(k, 0)], Hit_Left: [0.55, k => flinch(k, 1)], Hit_Right: [0.55, k => flinch(k, -1)],
  Hit_Head: [1.7, k => ({ ...feetSet(0.14, 0.05), lift: -0.07, sway: 0.03 * wave(k), spine: [0.24 + 0.07 * wave(k), 0.1 * wave(k, 1, 0.25), 0.08 * wave(k)], head: [0.3 + 0.1 * wave(k), 0.2 * wave(k, 1, 0.3), 0.14 * wave(k)], handL: [0.06, 1.5, 0.23], handR: [-0.05, 1.53, 0.2], palmL: [[-0.6, 0.2, -0.6], [-0.3, 1, 0]], palmR: [[0.6, 0.2, -0.6], [0.3, 1, 0]], outL: [1, -0.6, 0.1], outR: [-1, -0.6, 0.1], curl: 0.5 })],
  Death01: [1.25, k => fall(k, -1)], Fall_Front: [1.25, k => fall(k, 1)],
  // up again from the back, or from the face: a push of the arms, the knees under, then the back straightens
  Get_Up: [1.7, k => fall(1 - ease(0.06, 1, k), -1, true)], Get_Up_Front: [1.7, k => fall(1 - ease(0.06, 1, k), 1, true)],
  // people with a gun in front of them, people in fear, people calling for help
  Hands_Up_Loop: [2.2, k => standing(k, 3, { lift: -0.03, handL: [0.24, 1.72 + 0.012 * wave(k, 4), 0.14], handR: [-0.25, 1.7 + 0.012 * wave(k, 4, 0.3), 0.15], outL: [1, -0.5, -0.1], outR: [-1, -0.5, -0.1], palmL: [[-0.9, 0.1, -0.1], [0.05, 1, 0]], palmR: [[0.9, 0.1, -0.1], [-0.05, 1, 0]], curl: 0.12, head: [0.05, 0.05 * wave(k), 0], spine: [-0.03, 0, 0] }, 0)],
  Cower_Loop: [1.1, k => ({ lift: -0.52 + 0.006 * wave(k, 3), sway: 0.004 * wave(k, 5), tilt: [0.3, 0, 0], spine: [0.62, 0.02 * wave(k, 4), 0], head: [0.42, 0.04 * wave(k, 2), 0], handL: [0.1, 1.14 + 0.005 * wave(k, 5), 0.42], handR: [-0.1, 1.15 + 0.005 * wave(k, 5, 0.4), 0.41], outL: [1, -0.2, 0.3], outR: [-1, -0.2, 0.3], palmL: [[-0.5, 0.2, -0.8], [-0.35, 0.85, -0.35]], palmR: [[0.5, 0.2, -0.8], [0.35, 0.85, -0.35]], curl: 0.35, stepL: [0.12, ANKLE, 0.12, 0, 0.15], stepR: [-0.12, ANKLE + 0.07, -0.16, 0.75, -0.15, 0.7] })],
  Phone_Loop: [3.4, k => standing(k, 3, { handR: [-0.13, 1.58 + 0.004 * wave(k, 2), 0.085], outR: [-1, -0.8, 0.1], palmR: [[0.1, 1, 0.25], [0.75, 0.35, -0.5]], curlR: 0.95, handL: [0.2 + 0.03 * wave(k, 2), 1.02 + 0.06 * Math.max(0, wave(k, 2)), 0.2], palmL: [[0.2, 0.7, 0.6], [-0.6, -0.2, 0.6]], head: [0.04, 0.1 * wave(k), -0.1] })],
  // hands on somebody's collar: reach in, set the feet, and haul
  Yank: [0.95, k => { const go = ease(0, 0.28, k), haul = ease(0.36, 0.68, k), done = ease(0.8, 1, k), z = 0.2 + 0.42 * go - 0.52 * haul + 0.1 * done, y = 1.12 + 0.2 * go - 0.12 * haul; return { ...feetSet(0.2 - 0.05 * haul, 0.25), lift: -0.06 - 0.05 * haul * (1 - done), push: 0.05 * go - 0.12 * haul * (1 - done), spine: [0.3 * go - 0.42 * haul * (1 - done), 0.62 * haul * (1 - done), 0], head: [0.05, -0.2 * haul * (1 - done), 0], handL: [0.1 + 0.16 * haul * (1 - done), y, z], handR: [-0.11 + 0.1 * haul * (1 - done), y, z + 0.02], palmL: [[-0.2, 0.9, 0.2], [-0.2, 0, 1]], palmR: [[0.2, 0.9, 0.2], [0.2, 0, 1]], curl: 0.5 + 0.9 * ease(0.2, 0.34, k) * (1 - done) }; }],
  // a long gun: butt in the shoulder, the other hand under the barrel; low across the body when nobody is in front of it
  Rifle_Idle_Loop: [3, k => long(k, 0, 0)], Rifle_Low_Loop: [3.4, k => long(k, 0, 1)], Rifle_Shoot: [0.24, k => long(0, Math.exp(-k * 4.5) * ease(0, 0.08, k + 0.05), 0)], Shotgun_Shoot: [0.5, k => long(0, 2.4 * Math.exp(-k * 5) * ease(0, 0.06, k + 0.04), 0)],
  Rifle_Reload: [1.6, k => { const down = ease(0, 0.14, k) * (1 - ease(0.88, 1, k)), out = ease(0.12, 0.3, k) * (1 - ease(0.46, 0.64, k)), tap = Math.sin(PI * clamp((k - 0.62) / 0.1, 0, 1)) * 0.03, bolt = Math.sin(PI * clamp((k - 0.76) / 0.14, 0, 1)), p = long(0, 0, 0.42 * down), G = p.holdR![0]; return { ...p, head: [0.22 * down, 0.3, -0.05], holdL: undefined, handL: [G[0] + 0.07 + 0.2 * out, G[1] - 0.02 - 0.3 * out + tap + 0.06 * bolt, G[2] + 0.2 - 0.12 * out - 0.12 * bolt], palmL: [[-0.3, 0.8, 0.5], [-0.8 + 0.6 * out, 0.4 - 0.9 * out, 0.4]], outL: [0.8, -1, 0], curl: 1.2, curlL: 0.8 }; }],
  Rocket_Hold: [3, k => shoulderTube(k, 0)], Rocket_Shoot: [0.7, k => shoulderTube(0, Math.exp(-k * 5) * ease(0, 0.06, k + 0.03))],
  PickUp_Table: [1.6, k => { const j = Math.sin(PI * k); return breathe(0, { spine: [0.1 * j, 0, 0], head: [0.26 * j, 0, 0], handR: [-0.2 + 0.14 * j, 0.92 + 0.32 * j, 0.06 + 0.18 * j], handL: [0.2 - 0.15 * j, 0.92 + 0.28 * j, 0.06 + 0.19 * j], palmR: [[0, 0.7, 0.7], [0.6 * j, -1 + 1.2 * j, 0.4]], palmL: [[0, 0.7, 0.7], [-0.6 * j, -1 + 1.2 * j, 0.4]], curl: 0.8 }); }],
  Sip: [1.8, k => { const j = ease(0, 0.4, k) * (1 - ease(0.7, 1, k)); return breathe(0, { handR: [-0.17 + 0.12 * j, 1.05 + 0.44 * j, 0.24 - 0.04 * j], palmR: [[0, 1, 0.1 - 0.4 * j], [0.8, 0, 0.6]], head: [-0.16 * j, 0, 0], curlR: 0.9 }); }],
  // ---- the street: how people stand about, and what their hands say ----
  Hands_Back_Loop: [8, k => standing(k, 3, { handL: [0.075, 0.985, -0.15], handR: [-0.02, 0.965, -0.17], outL: [1, -0.35, -0.3], outR: [-1, -0.35, -0.3], palmL: [[0.1, 1, -0.1], [-0.9, -0.42, -0.05]], palmR: [[-0.1, 1, -0.1], [0.9, -0.42, -0.05]], curl: 0.75, spine: [0.04, 0.02 * rest(k), 0], head: [0.02, 0.24 * rest(k, 0.2), 0.02 * wave(k)] })],
  Hands_Hips_Loop: [7, k => standing(k, 3, { handL: [0.19, 1.045, 0.045], handR: [-0.19, 1.045, 0.045], outL: [1, 0.05, -0.55], outR: [-1, 0.05, -0.55], palmL: [[0, 0.35, -1], [-0.5, -0.8, 0.25]], palmR: [[0, 0.35, -1], [0.5, -0.8, 0.25]], curl: 0.35, head: [-0.02, 0.26 * rest(k, 0.15), 0.03 * rest(k)] })],
  One_Hip_Loop: [9, k => standing(k, 3, { handR: [-0.195, 1.04, 0.04], outR: [-1, 0.05, -0.55], palmR: [[0, 0.35, -1], [0.5, -0.8, 0.25]], curlR: 0.35, tilt: [0.01, -0.06, -0.085], head: [0.01, 0.2 * rest(k, 0.3), 0.06] }, -1 + 0.12 * wave(k))],
  // low on the haunches, arms over the knees: how half of Kanpur waits
  Squat_Loop: [9, k => ({ lift: -0.665 + 0.004 * wave(k, 2), push: -0.13, sway: 0.006 * wave(k), tilt: [0.32, 0, 0], spine: [0.42 + 0.02 * wave(k, 2), 0.03 * rest(k), 0], chest: [0.1, 0, 0], head: [-0.62 + 0.03 * wave(k, 3), 0.34 * rest(k, 0.2), 0.03 * wave(k)], handL: [0.1, 0.5, 0.44], handR: [-0.07, 0.52, 0.46], outL: [1, 0.05, -0.15], outR: [-1, 0.05, -0.15], palmL: [[-0.3, 0.6, 0.5], [-0.4, -0.85, 0.35]], palmR: [[0.3, 0.6, 0.5], [0.4, -0.85, 0.35]], curl: 0.5, stepL: [0.15, ANKLE, 0.03, 0, 0.42], stepR: [-0.15, ANKLE, 0.0, 0, -0.42] })],
  Text_Loop: [7, k => { const tap = Math.max(0, wave(k, 5)) * 0.014 * (k < 0.62 ? 1 : 0), up = ease(0.78, 0.84, k) * (1 - ease(0.94, 1, k)); return standing(k, 3, { handR: [-0.06, 1.17 + 0.003 * wave(k, 3), 0.27], outR: [-1, -1.1, -0.2], palmR: [[0.1, 0.85, 0.5], [0.95, 0.1, -0.1]], handL: [0.055, 1.155 + tap, 0.265], outL: [1, -1.1, -0.2], palmL: [[-0.1, 0.85, 0.5], [-0.95, 0.15, 0.05]], curl: 0.8, head: [0.46 * (1 - up), 0.3 * up, 0.03], spine: [0.06, 0, 0] }); }],
  Chai_Loop: [8, k => { const j = ease(0.34, 0.44, k) * (1 - ease(0.54, 0.64, k)), talk = Math.max(0, wave(k, 3, 0.1)) * (k > 0.68 || k < 0.3 ? 1 : 0); return standing(k, 3, { handR: [-0.13 + 0.09 * j, 1.19 + 0.285 * j + 0.02 * talk, 0.27 - 0.075 * j], outR: [-1, -0.75, 0], palmR: [[0, 1, 0.1 - 0.42 * j], [0.8, 0, 0.6]], curlR: 0.95, head: [0.05 - 0.17 * j, 0.2 * rest(k, 0.3) * (1 - j), 0.02] }); }],
  Umbrella_Loop: [4, k => standing(k, 2, { holdR: [[-0.09, 1.31 + 0.004 * wave(k), 0.19], [0.02, 1, -0.04], [0.5, 0, 0.9]], outR: [-0.8, -1, -0.15], curlR: 1.35, head: [0.05, 0.05 * wave(k), 0] })],
  Cover_Head_Loop: [1.6, k => standing(k, 2, { handR: [-0.06, 1.79, 0.09], outR: [-1, 0.2, 0.3], palmR: [[0.2, -0.1, 1], [1, 0.12, -0.1]], curlR: 0.12, handL: [0.05, 1.77, 0.12], outL: [1, 0.2, 0.3], palmL: [[-0.2, -0.1, 1], [-1, 0.12, -0.1]], curlL: 0.12, spine: [0.14, 0, 0], head: [0.2, 0.05 * wave(k), 0], shrug: 0.08 })],
  /** Out on the kerb, an arm across the traffic, the hand patting the air: stop, auto! */
  Hail_Loop: [2.2, k => standing(k, 1, { handR: [-0.36, 1.43 + 0.02 * wave(k, 3), 0.4], outR: [-1, -0.5, -0.2], palmR: [[1, 0.05, 0.4], [-0.45, 0.1 + 0.55 * wave(k, 3), 0.95]], curlR: 0.1, spine: [0.06, -0.1, 0], head: [0, -0.42, 0.03] }, -0.5)],
  Point_Way: [2.8, k => { const j = ease(0, 0.16, k) * (1 - ease(0.8, 1, k)), jab = 0.03 * Math.max(0, wave(k, 4)) * j; return standing(k, 1, { handR: [-0.2 - 0.24 * j - jab, 0.92 + 0.58 * j, 0.06 + 0.3 * j + jab], outR: [-1, -0.7, -0.2], palmR: [[0.5 * j, 0.6, 0.5], [-0.1 - 0.7 * j, -1 + 1.15 * j, 0.2 + 0.6 * j]], curlR: 0.42 + 0.35 * j, handL: [0.19, 1.045, 0.045], outL: [1, 0.05, -0.55], palmL: [[0, 0.35, -1], [-0.5, -0.8, 0.25]], spine: [0.02, -0.2 * j, 0], head: [0, -0.5 * j, 0.02] }, 0.4); }],
  Talk_B_Loop: [6.6, k => { // what can one do: both palms up, a wobble of the head, and a wave of the hand to be done with it
    const a = ease(0.04, 0.13, k) * (1 - ease(0.36, 0.46, k)), w = ease(0.34, 0.42, k) * (1 - ease(0.58, 0.64, k)), c = ease(0.6, 0.68, k) * (1 - ease(0.88, 0.97, k)), flick = c * wave(k, 6) * 0.05, beat = wave(k, 8) * 0.014;
    return standing(k, 2, { handL: [0.17 + 0.09 * a, 0.93 + a * (0.22 + beat), 0.13 + 0.17 * a], handR: [-0.17 - 0.09 * a - 0.1 * c + flick, 0.93 + a * (0.23 + beat) + 0.42 * c, 0.13 + 0.17 * (a + c)], palmL: [[0.35 + 0.6 * a, 0.45 - 0.2 * a, 0.8 - 0.8 * a], [-0.12 + 0.3 * a, -0.8 + 0.9 * a, 0.35 + 0.6 * a]], palmR: [[-0.35 - 0.6 * a + 0.5 * c, 0.45 - 0.2 * a, 0.8 - 0.8 * a], [0.12 - 0.3 * a - 0.2 * c, -0.8 + 0.9 * a + 1.5 * c, 0.35 + 0.6 * a]], curl: 0.22, shrug: 0.11 * a, head: [0.03 + 0.04 * a, 0.08 * wave(k), 0.15 * w * Math.sin(2 * PI * k * 9) + 0.05 * a], spine: [0.02, 0.05 * c, 0] }); }],
  Talk_C_Loop: [7.4, k => { // one, two, three: counted off on the fingers of the other hand, and then the point of it all
    const a = ease(0.03, 0.12, k) * (1 - ease(0.62, 0.7, k)), n = Math.max(0, Math.sin(2 * PI * k * 6.5)) * a, b = ease(0.68, 0.75, k) * (1 - ease(0.9, 0.98, k)), jab = b * Math.max(0, wave(k, 9)) * 0.04;
    return standing(k, 2, { handL: [0.17 - 0.1 * a, 0.93 + 0.24 * a, 0.13 + 0.15 * a], palmL: [[0.35 + 0.5 * a, 0.45 - 0.3 * a, 0.8 - 0.6 * a], [-0.12 - 0.35 * a, -0.8 + 0.95 * a, 0.35 + 0.55 * a]], curlL: 0.42 - 0.25 * a, handR: [-0.17 + 0.13 * a - 0.02 * b, 0.93 + 0.31 * a - 0.05 * n + 0.5 * b, 0.13 + 0.16 * a + 0.2 * b + jab], palmR: [[-0.35 + 0.6 * a, 0.45, 0.8 - 0.5 * a], [0.12 + 0.6 * a, -0.8 + 0.5 * a + 1.5 * b, 0.35 + 0.4 * a]], curlR: 0.42 + 0.5 * (a + b), head: [0.16 * a + 0.05 * n - 0.03 * b, 0.05 * wave(k), 0.05 * wave(k, 2)], chest: [0.02 * n, 0.04 * b, 0] }); }],
  Head_Wobble: [1.5, k => { const e = Math.sin(PI * k); return breathe(k, { head: [0.03 + 0.02 * e, 0.07 * Math.sin(2 * PI * k * 2.5 + 0.8) * e, 0.2 * Math.sin(2 * PI * k * 2.5) * e], chest: [0, 0.015 * wave(k, 2) * e, 0] }); }],
  Shrug: [1.6, k => { const j = ease(0, 0.24, k) * (1 - ease(0.62, 1, k)); return standing(k, 1, { handL: [0.17 + 0.12 * j, 0.93 + 0.2 * j, 0.13 + 0.13 * j], handR: [-0.17 - 0.12 * j, 0.93 + 0.2 * j, 0.13 + 0.13 * j], palmL: [[0.35 + 0.6 * j, 0.45 - 0.2 * j, 0.8 - 0.8 * j], [0.1 * j, -0.8 + 0.8 * j, 0.35 + 0.6 * j]], palmR: [[-0.35 - 0.6 * j, 0.45 - 0.2 * j, 0.8 - 0.8 * j], [-0.1 * j, -0.8 + 0.8 * j, 0.35 + 0.6 * j]], curl: 0.2, shrug: 0.2 * j, head: [0.02, 0, 0.12 * j] }, 0.2); }],
  /** Arre! An arm flung up at whoever nearly ran him over. */
  Arre: [1.7, k => { const j = ease(0, 0.13, k) * (1 - ease(0.68, 1, k)), s = j * wave(k, 3) * 0.045; return standing(k, 1, { handR: [-0.2 - 0.1 * j, 0.92 + 0.68 * j + s, 0.06 + 0.3 * j], outR: [-1, -0.6, -0.1], palmR: [[-0.8 * j, 0.5 - 0.3 * j, 0.5 - 0.5 * j], [-0.1, -1 + 1.9 * j, 0.2 + 0.5 * j]], curlR: 0.42 - 0.3 * j, spine: [0.02 + 0.11 * j, 0.14 * j, 0], head: [-0.06 * j, 0.05 * j, 0.08 * j], shrug: 0.05 * j }, 0.3); }],
  Clap_Loop: [0.62, k => { const o = 0.5 + 0.5 * wave(k); return standing(k, 1, { handL: [0.035 + 0.1 * o, 1.3 + 0.01 * o, 0.3], handR: [-0.035 - 0.1 * o, 1.3 + 0.01 * o, 0.3], outL: [1, -0.7, 0], outR: [-1, -0.7, 0], palmL: [[0.1, 0.5, -0.8], [-0.2, 0.75, 0.6]], palmR: [[-0.1, 0.5, -0.8], [0.2, 0.75, 0.6]], curl: 0.08, head: [0.02, 0, 0.05 * wave(k, 1, 0.2)] }, 0.2); }],
  Beckon: [1.7, k => { const j = ease(0, 0.18, k) * (1 - ease(0.8, 1, k)), f = 0.5 + 0.5 * wave(k, 4, 0.75); return standing(k, 1, { handR: [-0.2 - 0.02 * j, 0.92 + 0.46 * j, 0.06 + 0.36 * j], outR: [-1, -0.5, -0.1], palmR: [[0.2 + 0.8 * j, 0.3 - 0.2 * j, 0.6 - 0.5 * j], [0, -1 + (1.15 - 0.6 * f) * j, 0.2 + 0.85 * j]], curlR: 0.42 + j * (0.7 * f - 0.3), head: [0.02 + 0.05 * f * j, 0, 0.04 * j] }, 0.4); }],
  // things she does with nothing to do
  Stretch: [3.6, k => { const j = ease(0.02, 0.3, k) * (1 - ease(0.72, 1, k)), t = Math.sin(PI * clamp((k - 0.32) / 0.4, 0, 1)); return standing(k, 1, { lift: -0.012 + 0.012 * t, handL: [0.17 - 0.08 * j, 0.93 + 1.02 * j, 0.13 - 0.1 * j], handR: [-0.17 + 0.09 * j, 0.93 + 1.05 * j, 0.13 - 0.1 * j], outL: [1, 0.2, 0.1], outR: [-1, 0.2, 0.1], palmL: [[-0.2, 0.4 - 0.4 * j, 0.8 - 1.6 * j], [-0.3 * j, -0.8 + 1.8 * j, 0.3]], palmR: [[0.2, 0.4 - 0.4 * j, 0.8 - 1.6 * j], [0.3 * j, -0.8 + 1.8 * j, 0.3]], curl: 0.42 + 0.4 * j, spine: [-0.1 * j - 0.05 * t, 0, 0.1 * t], chest: [-0.08 * j, 0, 0], head: [-0.24 * j, 0, 0.05 * t] }, 0.1); }],
  Hair_Back: [2.3, k => { const a = ease(0, 0.2, k) * (1 - ease(0.42, 0.62, k)), b = ease(0.38, 0.58, k) * (1 - ease(0.72, 1, k)); return standing(k, 1, { handR: [-0.2 + 0.32 * a + 0.02 * b, 0.92 + 0.46 * a + 0.62 * b, 0.05 + 0.12 * a - 0.02 * b], outR: [-1, -0.2, 0.35], palmR: [[0.2, 0.6, 0.6 - 0.8 * b], [0.75 * a + 0.5 * b, -1 + 1.5 * (a + b), 0.3 - 0.6 * b]], curlR: 0.42 + 0.3 * a, head: [0.05 * a - 0.07 * b, 0.24 * a - 0.2 * b, 0.1 * a - 0.12 * b] }, 0.7); }],
  Check_Phone: [5.6, k => { const j = ease(0.02, 0.14, k) * (1 - ease(0.86, 0.98, k)), tap = Math.max(0, wave(k, 9)) * 0.012 * j; return standing(k, 2, { handR: [-0.2 + 0.14 * j, 0.92 + 0.25 * j, 0.05 + 0.22 * j], outR: [-1, -1, -0.2], palmR: [[0.2 - 0.1 * j, 0.5 + 0.35 * j, 0.6], [0.95 * j, -1 + 1.1 * j, 0.2 - 0.3 * j]], curlR: 0.42 + 0.4 * j, handL: [0.17 - 0.115 * j, 0.93 + 0.225 * j + tap, 0.13 + 0.135 * j], palmL: [[0.1 - 0.2 * j, 0.5 + 0.35 * j, 0.6], [-0.95 * j, -0.8 + 0.95 * j, 0.2 - 0.15 * j]], head: [0.44 * j, 0, 0.02], spine: [0.02 + 0.04 * j, 0, 0] }, 0.6); }],
  Wipe_Brow: [2.2, k => { const j = ease(0, 0.2, k) * (1 - ease(0.7, 1, k)), s = ease(0.22, 0.62, k); return standing(k, 1, { handR: [-0.2 + (0.25 - 0.24 * s) * j, 0.92 + 0.79 * j, 0.05 + 0.13 * j], outR: [-1, 0.05, 0.35], palmR: [[0.1, 0.5 - 0.9 * j, 0.7], [0.9 * j, -1 + 1.15 * j, 0.25]], curlR: 0.42 + 0.3 * j, head: [0.1 * j, 0.14 * j - 0.16 * s * j, 0.04 * j], shrug: 0.03 * j }, 0.5); }],
  Catch_Breath_Loop: [1.5, k => ({ lift: -0.125 + 0.012 * wave(k), push: -0.07, tilt: [0.42, 0, 0], spine: [0.5 + 0.035 * wave(k), 0.02, 0], chest: [0.14 - 0.03 * wave(k), 0, 0], head: [-0.36 + 0.07 * wave(k, 1, 0.1), 0.05, 0], shrug: 0.05 + 0.035 * wave(k), handL: [0.135, 0.585, 0.2], handR: [-0.135, 0.585, 0.19], outL: [1, 0.35, -0.2], outR: [-1, 0.35, -0.2], palmL: [[-0.85, 0.1, 0.4], [0.25, -0.85, 0.4]], palmR: [[0.85, 0.1, 0.4], [-0.25, -0.85, 0.4]], curl: 0.45, stepL: [0.135, ANKLE, 0.03, 0, 0.16], stepR: [-0.135, ANKLE, 0.01, 0, -0.18] })],
  /** Head over heels and up on her feet again: out of the way of a blow, or out of a long drop. */
  Roll: [0.78, k => { const a = 2 * PI * ease(0.03, 0.86, k), tuck = ease(0, 0.2, k) * (1 - ease(0.72, 0.97, k)), over = Math.max(0, -Math.cos(a)), dive = ease(0, 0.12, k) * (1 - ease(0.16, 0.36, k)); return { lift: -0.7 * tuck + 0.24 * over * tuck - 0.05 + between(ROLL_UP, k), tilt: [a, 0.12 * tuck * Math.sin(a), 0], spine: [0.95 * tuck, 0, 0], chest: [0.35 * tuck, 0, 0], head: [0.75 * tuck, 0, 0], armL: [0.35 + 1.0 * tuck + 0.7 * dive, 0.28, 0.25], armR: [0.35 + 0.9 * tuck + 0.75 * dive, 0.28, 0.25], elbowL: 0.5 + 0.95 * tuck - 0.7 * dive, elbowR: 0.5 + 1.0 * tuck - 0.7 * dive, hipL: 0.35 + 1.75 * tuck, hipR: 0.15 + 1.6 * tuck, kneeL: 0.55 + 1.6 * tuck, kneeR: 0.45 + 1.75 * tuck, footL: -0.2 + 0.3 * tuck, footR: -0.25 + 0.4 * tuck, curl: 0.6 }; }],
};

// ---- fighting ----
/** Left foot ahead, heel of the back foot up, knees soft. */
function feetSet(ahead = 0.19, heel = 0.3, step = 0): Pick<Pose, "stepL" | "stepR"> { return { stepL: [0.1, ANKLE, ahead, 0, 0.1], stepR: [-0.12, ANKLE + 0.09 * Math.sin(heel), -0.21 - step, heel, -0.45, heel * 0.9] }; }
const FISTS = { r: [-0.09, 1.46, 0.22] as V3, l: [0.1, 1.45, 0.34] as V3 };
/** Knuckles in line with the forearm; the fist rolls over as the arm goes out. */
const fist = (i: number, w: V3): [V3, V3?] => { const k = i ? -1 : 1, out = clamp((Math.hypot(w[0] - k * 0.12, w[1] - 1.44, w[2]) - 0.3) / 0.25, 0, 1); return [[-k * (0.35 + 0.65 * out), 0.5 - 0.35 * out, -0.75 * (1 - out)]]; };
function guard(k: number): Pose { const b = wave(k), r: V3 = [FISTS.r[0], FISTS.r[1] + 0.008 * wave(k, 1, 0.2), FISTS.r[2]], l: V3 = [FISTS.l[0], FISTS.l[1] + 0.01 * wave(k, 1, 0.35), FISTS.l[2] + 0.008 * b]; return { ...feetSet(), lift: -0.055 + 0.008 * b, sway: 0.008 * wave(k, 1, 0.25), spine: [0.09, -0.34, 0], head: [0, 0.32, 0], handR: r, handL: l, palmR: fist(1, r), palmL: fist(0, l), outL: [0.6, -1, 0.1], outR: [-0.6, -1, 0], curl: 1.45 }; }
function aim(k: number, kick: number): Pose { const G: V3 = [-0.015, 1.47 + 0.035 * kick + 0.002 * wave(k), 0.52 - 0.055 * kick], t: V3 = [0, 1, -0.28 * kick], f: V3 = [0, 0.28 * kick, 1]; return { ...feetSet(0.16, 0.15), lift: -0.035, spine: [0.05 - 0.05 * kick, -0.1, 0], head: [0.05, 0.1, -0.03], holdR: [G, t, f], holdL: [[G[0] + 0.02, G[1] - 0.022, G[2] + 0.012], [0.12, 1, -0.28 * kick], [-0.62, 0.05, 0.8]], outL: [0.7, -1, 0], outR: [-0.7, -1, 0], curl: 1.2 }; }
/** Right hand on the grip, left under the fore-end, butt at the shoulder. `low` lowers the muzzle across the body. */
function long(k: number, kick: number, low: number): Pose {
  const d = new THREE.Vector3(0.02 + 0.62 * low, 0.05 * kick - 0.42 * low, 1).normalize(), G: V3 = [-0.115 - 0.06 * low, 1.4 + 0.01 * kick - 0.23 * low + 0.003 * wave(k), 0.292 - 0.035 * kick - 0.06 * low], up: V3 = [0.03 + 0.1 * low, 1, -0.05 * kick + 0.35 * low], L: V3 = [G[0] + d.x * 0.31, G[1] + d.y * 0.31 + 0.012, G[2] + d.z * 0.31];
  return { ...feetSet(0.2, 0.2), lift: -0.055, spine: [0.1 - 0.05 * kick, -0.48 + 0.34 * low, 0], head: [0.05 + 0.02 * low, 0.44 - 0.32 * low, -0.12 * (1 - low)], holdR: [G, up, [d.x, d.y, d.z]], holdL: [L, [d.x * 0.6 - 0.1, d.y + 0.35, d.z * 0.6], [-0.95, 0.35, 0.1]], outL: [0.45, -1, 0.15], outR: [-1, -0.55 - 0.3 * low, -0.1], curl: 1.2 };
}
/** A launcher lying on the right shoulder. */
function shoulderTube(k: number, kick: number): Pose { const G: V3 = [-0.17, 1.375 + 0.03 * kick + 0.003 * wave(k), 0.25 - 0.09 * kick]; return { ...feetSet(0.24, 0.2), lift: -0.07, spine: [0.04 - 0.16 * kick, -0.3, 0.02], head: [0.03, 0.28, 0.06], holdR: [G, [0, 1, -0.12 * kick], [0, 0.12 * kick, 1]], holdL: [[-0.13, 1.4 + 0.03 * kick, 0.5 - 0.09 * kick], [0.1, 0.9, 0.4], [-0.9, 0.2, 0.3]], outL: [0.5, -1, 0.1], outR: [-0.9, -0.9, 0], curl: 1.2 }; }
/** Slingshot: left arm out with the fork, right hand draws to the cheek and lets go. */
function sling(draw: number, snap: number): Pose { const L: V3 = [0.035, 1.5, 0.56], R: V3 = [0.03 - 0.1 * draw - 0.07 * snap, 1.52 + 0.04 * draw, 0.47 - 0.33 * draw - 0.08 * snap]; return { ...feetSet(0.16, 0.1), lift: -0.035, spine: [0.03, -0.62 * (0.4 + 0.6 * draw), 0], head: [0.04, 0.55 * (0.4 + 0.6 * draw), -0.05], holdL: [L, [0, 1, 0.05], [0, 0, 1]], handR: R, palmR: [[0.1, 0.9, -0.2], [0.25, 0.05, 1]], outR: [-1, 0.1, -0.2], curlL: 1.4, curlR: 1.1 - 0.7 * snap }; }
/** Knocked off balance, from the front or from a side. */
function flinch(k: number, side: number): Pose { const j = Math.sin(PI * Math.min(1, k * 1.25)) * (1 - 0.35 * k), q = 1 - ease(0, 1, k); return { ...feetSet(0.12, 0.12, 0.08 * j), lift: -0.03 - 0.05 * j, push: -0.05 * j, sway: -0.05 * side * j, spine: [side ? 0.06 * j : -0.3 * j, -0.45 * side * j, 0.25 * side * j], chest: [side ? 0 : -0.1 * j, 0, 0], head: [side ? 0.05 : -0.35 * j * q + 0.12 * j, -0.5 * side * j, 0.3 * side * j], armL: [0.5 * j, 0.25 + 0.5 * j, 0.1], armR: [0.45 * j, 0.25 + 0.55 * j, 0.1], elbowL: 0.45 + 0.7 * j, elbowR: 0.45 + 0.75 * j, curl: 0.5 }; }
/** Knees go, then the body: backwards (-1) or on to the face (1), with one small bounce. The feet stay down until the weight has left them. */
function fall(k: number, way: number, /** No bounce, for getting up. */ soft = false): Pose {
  const buckle = ease(0, 0.3, k), down = ease(0.1, 0.62, k) ** 1.35, thud = soft ? 0 : Math.exp(-Math.max(0, k - 0.62) * 16) * Math.max(0, Math.sin((k - 0.62) * 24)) * 0.05, limp = ease(0.5, 0.82, k), lift = -0.2 * buckle * (1 - down) - 0.845 * down + thud, push = way * 0.66 * down;
  const foot = (s: number): Foot => (way < 0 ? [s * (0.1 + 0.07 * limp), ANKLE - 0.01 * limp, 0.02 + (s > 0 ? 0.02 : 0.13) * limp, -1.05 * limp - 0.1 * down, s * (0.12 + 0.5 * limp)] : [s * (0.1 + 0.05 * limp), ANKLE + 0.06 * down, 0.02 - 0.205 * down - (s > 0 ? 0.01 : 0) * limp, 1.4 * down, s * 0.12, 0.5 * down * (1 - limp)]);
  return { lift, push, sway: 0.04 * down, tilt: [way * 1.52 * down, 0.12 * limp * way, 0.05 * limp], spine: [way < 0 ? 0.42 * buckle * (1 - limp) - 0.08 * limp : 0.25 * buckle * (1 - down), 0.12 * limp, 0], head: [way < 0 ? 0.55 * buckle * (1 - limp) - 0.08 * limp : -0.5 * down * (1 - limp) - 0.1 * limp, 0.55 * limp, 0],
    armL: [way < 0 ? 0.75 * buckle * (1 - limp) + 0.05 : 1.5 * down * (1 - 0.35 * limp), 0.2 + 0.75 * limp, 0.1], armR: [way < 0 ? 0.55 * buckle * (1 - limp) + 0.1 * limp : 1.35 * down * (1 - 0.2 * limp), 0.2 + 0.5 * limp, 0.1], elbowL: 0.4 + 0.4 * limp, elbowR: 0.35 + 0.9 * limp, stepL: foot(1), stepR: foot(-1), curl: 0.55 };
}

/** Columns of a strike: time, right hand (x y z), thumb side of what it holds (x y z), twist to the left, bow, lift of the hips, left hand (x y z). */
type Row = [number, number, number, number, number, number, number, number, number, number, number, number, number];
export interface Strike {
  time: number; /** When it lands, seconds in. */ contact: number; /** How far it carries the body forward, by contact. */ step: number;
  /** Left hand on the same stick, this far along it from the right. */ both?: number; bare?: boolean;
  /** Right foot instead of the hands: time, x, y, z, pitch. */ kick?: [number, number, number, number, number][]; rows: Row[];
}
const G0: Row = [0, FISTS.r[0], FISTS.r[1], FISTS.r[2], 0, 1, 0, -0.34, 0.09, -0.055, FISTS.l[0], FISTS.l[1], FISTS.l[2]], at = (t: number, r: Row): Row => [t, r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9], r[10], r[11], r[12]];
const S0: Row = [0, -0.06, 1.12, 0.38, 0.1, 0.79, 0.6, -0.1, 0.08, -0.06, 0.1, 1.1, 0.25], C0: Row = [0, -0.15, 1.3, 0.3, -0.12, 0.86, 0.5, -0.3, 0.09, -0.055, 0.13, 1.4, 0.31];
export const STRIKES: Record<string, Strike> = {
  Jab: { time: 0.42, contact: 0.13, step: 0.28, bare: true, rows: [G0, [0.045, -0.09, 1.46, 0.2, 0, 1, 0, -0.16, 0.05, -0.06, 0.14, 1.43, 0.24], [0.13, -0.08, 1.47, 0.18, 0, 1, 0, -0.72, 0.12, -0.08, 0.02, 1.5, 0.6], [0.18, -0.08, 1.47, 0.18, 0, 1, 0, -0.7, 0.12, -0.08, 0.02, 1.5, 0.585], at(0.42, G0)] },
  Cross: { time: 0.54, contact: 0.18, step: 0.38, bare: true, rows: [G0, [0.075, -0.17, 1.43, 0.1, 0, 1, 0, -0.62, 0.05, -0.075, 0.09, 1.46, 0.32], [0.18, 0.0, 1.5, 0.63, 0, 1, 0, 0.66, 0.17, -0.09, 0.12, 1.47, 0.17], [0.25, 0.01, 1.49, 0.6, 0, 1, 0, 0.68, 0.18, -0.09, 0.12, 1.47, 0.17], at(0.54, G0)] },
  Hook: { time: 0.58, contact: 0.21, step: 0.2, bare: true, rows: [G0, [0.1, -0.09, 1.47, 0.18, 0, 1, 0, 0.2, 0.08, -0.09, 0.36, 1.38, 0.09], [0.21, -0.08, 1.48, 0.17, 0, 1, 0, -0.95, 0.1, -0.06, -0.02, 1.52, 0.47], [0.29, -0.08, 1.48, 0.17, 0, 1, 0, -1.2, 0.1, -0.06, -0.17, 1.5, 0.33], at(0.58, G0)] },
  Upper: { time: 0.62, contact: 0.23, step: 0.2, bare: true, rows: [G0, [0.11, -0.2, 1.08, 0.14, 0, 0.5, 1, -0.5, 0.24, -0.16, 0.1, 1.48, 0.28], [0.23, -0.02, 1.56, 0.42, 0, 0, -1, 0.42, 0, -0.03, 0.12, 1.46, 0.2], [0.31, -0.01, 1.68, 0.36, 0, -0.2, -1, 0.5, -0.06, -0.02, 0.12, 1.45, 0.2], at(0.62, G0)] },
  Kick: { time: 0.78, contact: 0.28, step: 0.3, bare: true, kick: [[0, -0.12, 0.11, -0.21, 0.3], [0.15, -0.09, 0.62, 0.2, 0.5], [0.28, -0.03, 0.98, 0.76, -0.35], [0.36, -0.03, 0.96, 0.72, -0.35], [0.53, -0.1, 0.5, 0.12, 0.4], [0.78, -0.12, 0.11, -0.21, 0.3]], rows: [G0, [0.15, -0.1, 1.42, 0.22, 0, 1, 0, -0.1, 0.02, -0.03, 0.13, 1.42, 0.3], [0.28, -0.24, 1.22, 0.12, 0, 1, 0, 0.12, -0.3, -0.03, 0.16, 1.4, 0.26], [0.36, -0.24, 1.22, 0.12, 0, 1, 0, 0.12, -0.28, -0.03, 0.16, 1.4, 0.26], [0.53, -0.14, 1.36, 0.2, 0, 1, 0, -0.2, 0, -0.05, 0.12, 1.43, 0.31], at(0.78, G0)] },
  Stick_Over: { time: 0.78, contact: 0.31, step: 0.45, both: -0.3, rows: [S0, [0.12, -0.13, 1.46, 0.14, -0.15, 0.76, -0.63, -0.2, -0.02, -0.05, 0, 0, 0], [0.2, -0.05, 1.68, 0.1, 0, 0.34, -0.94, -0.05, -0.12, -0.03, 0, 0, 0], [0.31, 0, 1.24, 0.5, 0, 0.06, 1, 0.1, 0.32, -0.12, 0, 0, 0], [0.39, 0.01, 0.98, 0.45, 0, -0.36, 0.93, 0.12, 0.42, -0.16, 0, 0, 0], at(0.78, S0)] },
  Stick_Sweep: { time: 0.74, contact: 0.29, step: 0.35, both: -0.3, rows: [S0, [0.14, -0.35, 1.26, 0.1, -0.86, 0.34, -0.38, -0.62, 0.05, -0.09, 0, 0, 0], [0.22, -0.26, 1.24, 0.38, -0.72, 0.14, 0.68, -0.25, 0.1, -0.1, 0, 0, 0], [0.29, -0.04, 1.2, 0.5, 0.05, 0.04, 1, 0.2, 0.14, -0.1, 0, 0, 0], [0.37, 0.2, 1.16, 0.4, 0.9, -0.02, 0.42, 0.68, 0.13, -0.09, 0, 0, 0], at(0.74, S0)] },
  Stick_Back: { time: 0.74, contact: 0.29, step: 0.3, both: -0.3, rows: [S0, [0.14, 0.2, 1.24, 0.3, 0.86, 0.4, -0.3, 0.62, 0.06, -0.08, 0, 0, 0], [0.22, 0.16, 1.22, 0.44, 0.7, 0.16, 0.7, 0.35, 0.1, -0.1, 0, 0, 0], [0.29, 0, 1.2, 0.5, -0.05, 0.04, 1, 0, 0.14, -0.1, 0, 0, 0], [0.37, -0.25, 1.18, 0.38, -0.88, 0, 0.46, -0.55, 0.12, -0.09, 0, 0, 0], at(0.74, S0)] },
  Club_Fore: { time: 0.52, contact: 0.2, step: 0.32, rows: [C0, [0.09, -0.35, 1.5, 0.03, -0.42, 0.66, -0.62, -0.62, 0.02, -0.06, 0.14, 1.38, 0.34], [0.15, -0.26, 1.46, 0.34, -0.45, 0.6, 0.66, -0.2, 0.08, -0.08, 0.14, 1.36, 0.28], [0.2, -0.03, 1.34, 0.54, 0.35, 0.22, 0.9, 0.35, 0.14, -0.09, 0.15, 1.34, 0.22], [0.28, 0.2, 1.12, 0.38, 0.86, -0.36, 0.35, 0.62, 0.18, -0.09, 0.17, 1.32, 0.18], at(0.52, C0)] },
  Club_Back: { time: 0.54, contact: 0.21, step: 0.28, rows: [C0, [0.1, 0.2, 1.36, 0.28, 0.78, 0.55, -0.28, 0.45, 0.08, -0.07, 0.2, 1.24, 0.14], [0.16, 0.12, 1.36, 0.46, 0.55, 0.3, 0.78, 0.2, 0.1, -0.08, 0.2, 1.26, 0.16], [0.21, -0.05, 1.32, 0.54, -0.2, 0.16, 0.97, -0.12, 0.12, -0.08, 0.18, 1.3, 0.22], [0.29, -0.34, 1.2, 0.32, -0.9, -0.16, 0.4, -0.58, 0.1, -0.07, 0.14, 1.36, 0.32], at(0.54, C0)] },
  Club_Over: { time: 0.62, contact: 0.24, step: 0.4, rows: [C0, [0.12, -0.17, 1.7, 0, -0.05, 0.42, -0.9, -0.45, -0.08, -0.04, 0.12, 1.46, 0.36], [0.24, -0.03, 1.28, 0.53, 0.06, 0.1, 1, 0.32, 0.32, -0.11, 0.16, 1.32, 0.2], [0.32, -0.01, 1.0, 0.42, 0.1, -0.5, 0.86, 0.38, 0.4, -0.13, 0.17, 1.28, 0.18], at(0.62, C0)] },
  Throw: { time: 0.85, contact: 0.4, step: 0.3, rows: [C0, [0.24, -0.36, 1.5, -0.16, -0.5, 0.7, -0.5, -0.85, -0.08, -0.05, 0.1, 1.5, 0.48], [0.33, -0.3, 1.68, 0.1, -0.2, 0.8, -0.5, -0.2, 0, -0.06, 0.18, 1.36, 0.32], [0.4, -0.08, 1.7, 0.42, 0.1, 0.8, 0.5, 0.45, 0.16, -0.08, 0.2, 1.2, 0.12], [0.52, 0.16, 1.1, 0.4, 0.7, 0.2, 0.6, 0.72, 0.34, -0.1, 0.22, 1.1, 0.02], at(0.85, C0)] },
};
// a bat is held like a stick, with the hands together
for (const n of ["Over", "Sweep", "Back"]) STRIKES["Bat_" + n] = { ...STRIKES["Stick_" + n], both: -0.1 };
// at the crease, side on to the bowler (who is to her left): bat down by the back foot, up behind, through the ball and over the shoulder
const B0: Row = [0, -0.06, 0.88, 0.3, -0.14, -0.96, 0.22, 0.28, 0.42, -0.11, 0, 0, 0];
STRIKES.Bat_Drive = { time: 0.62, contact: 0.17, step: 0.05, both: -0.1, rows: [B0, [0.07, -0.28, 1.1, 0.2, -0.78, 0.5, -0.12, -0.22, 0.34, -0.1, 0, 0, 0], [0.17, 0.12, 0.92, 0.42, 0.16, -0.92, 0.36, 0.38, 0.42, -0.16, 0, 0, 0], [0.27, 0.34, 1.36, 0.34, 0.6, 0.78, -0.12, 0.82, 0.16, -0.09, 0, 0, 0], [0.4, 0.3, 1.42, 0.2, 0.3, 0.8, -0.5, 0.86, 0.1, -0.07, 0, 0, 0], at(0.62, B0)] };
/** Smooth curve through rows of numbers whose first column is time. */
export function through(rows: readonly (readonly number[])[], t: number): number[] {
  const n = rows.length; let i = 0; while (i < n - 2 && t > rows[i + 1][0]) i++; const a = rows[i], b = rows[i + 1], h = b[0] - a[0], q = clamp((t - a[0]) / h, 0, 1), q2 = q * q, q3 = q2 * q;
  const slope = (j: number, c: number) => (j <= 0 || j >= n - 1 ? 0 : (rows[j + 1][c] - rows[j - 1][c]) / (rows[j + 1][0] - rows[j - 1][0])); return a.map((v, c) => (c === 0 ? t : v * (2 * q3 - 3 * q2 + 1) + slope(i, c) * h * (q3 - 2 * q2 + q) + b[c] * (3 * q2 - 2 * q3) + slope(i + 1, c) * h * (q3 - q2)));
}
/** How far a strike has carried the body forward by time t (m). */
export const lunge = (s: Strike, t: number) => s.step * ease(0.02, s.contact * 1.05, t);
export function strikePose(s: Strike, t: number): Pose {
  const [, rx, ry, rz, dx, dy, dz, twist, bow, lift, lx, ly, lz] = through(s.rows, t), gone = lunge(s, t), r: V3 = [rx, ry, rz], l: V3 = [lx, ly, lz], catchUp = ease(s.contact * 1.25, s.time * 0.96, t);
  // the front foot goes out with the blow; the back foot stays where it was and is brought up afterwards
  const swing = clamp(t / (s.contact * 1.05), 0, 1), hop = Math.sin(PI * swing) * Math.min(0.07, s.step * 0.2), drag = gone * (1 - catchUp), lift2 = Math.sin(PI * catchUp) * 0.04; let right: Foot = [-0.12, ANKLE + 0.027 + lift2 + 0.05 * Math.min(1, drag * 2), -0.21 - drag, 0.3 + Math.min(0.5, drag), -0.45, 0.27 + Math.min(0.3, drag)];
  if (s.kick) { const [, kx, ky, kz, kp] = through(s.kick, t); right = [kx, ky, kz, kp, -0.15, 0]; }
  const p: Pose = { lift, push: 0.04 * swing * (1 - catchUp), tilt: [bow * 0.25, twist * 0.3, 0], spine: [bow * 0.75, twist * 0.7, 0], head: [-bow * 0.6, -twist * 0.92, 0], outL: [0.7, -1, 0], outR: [-0.7, -1, 0], curl: 1.45, stepL: [0.1, ANKLE + hop, s.kick ? 0.05 : 0.19, hop * 2, 0.1], stepR: right };
  if (s.bare) return { ...p, handR: r, handL: l, palmR: s.kick || dz !== 0 ? [[dx, dy, dz], [0, 0.4, 0.8]] : fist(1, r), palmL: fist(0, l) };
  const n = Math.hypot(dx, dy, dz) || 1, d: V3 = [dx / n, dy / n, dz / n]; p.holdR = [r, d]; if (s.both !== undefined) p.holdL = [[r[0] + d[0] * s.both, r[1] + d[1] * s.both, r[2] + d[2] * s.both], d]; else { p.handL = l; p.palmL = fist(0, l); } return p;
}
/** Ready, with a long stick in both hands or something short in one. */
const ready = (row: Row, both?: number) => (k: number): Pose => { const p = strikePose({ time: 1, contact: 0.5, step: 0, both, rows: [row, at(1, row)] }, 0); return { ...p, lift: (p.lift ?? 0) + 0.008 * wave(k), sway: 0.008 * wave(k, 1, 0.25) }; };
CLIPS.Stick_Guard_Loop = [1.6, ready(S0, -0.3)]; CLIPS.Bat_Guard_Loop = [1.6, ready(S0, -0.1)]; CLIPS.Club_Guard_Loop = [1.6, ready(C0)]; CLIPS.Bat_Stance_Loop = [1.8, ready(B0, -0.1)];
// the arm goes right round and the back follows it down
CLIPS.Bowl_Over = [0.8, k => { const a = -2.3 + 4.7 * ease(0.1, 0.85, k), late = ease(0.45, 0.9, k), y = 1.42 + 0.6 * Math.cos(a), z = 0.6 * Math.sin(a); return { ...feetSet(0.12, 0.34), lift: -0.05 - 0.06 * late, spine: [-0.18 + 0.62 * late, -0.5 + 0.9 * late, 0], head: [0.1 - 0.4 * late, 0.4 - 0.7 * late, 0], handR: [-0.2 + 0.1 * late, y, z], palmR: [[0, Math.cos(a), Math.sin(a)], [0, -Math.sin(a), Math.cos(a)]], handL: [0.26, 1.72 - 0.75 * ease(0.2, 0.7, k), 0.34 - 0.3 * late], curl: 0.8 }; }];
for (const [name, s] of Object.entries(STRIKES)) CLIPS[name] = [s.time, k => strikePose(s, k * s.time)];
for (const [name, g] of Object.entries(GAITS)) CLIPS[name] = [g.time, k => gaitPose(g, k)];
CLIPS.Sneak_Loop = [SNEAK.time, k => { const p = gaitPose(SNEAK, k); return { ...p, tilt: [0.2, p.tilt![1], p.tilt![2]], spine: [0.38, p.spine![1], p.spine![2]], head: [-0.42, 0, 0] }; }];

// ---- clips ----
export const CLIP_NAMES = Object.keys(CLIPS);
const LOWER = /^(pelvis|thigh|calf|foot|ball)/;
/** Sampled finely enough for fast blows, coarsely enough for slow breathing. */
export function makeClips() {
  return CLIP_NAMES.map(name => {
    const [time, pose] = CLIPS[name], keys = Math.max(28, Math.ceil(time * (time < 1.3 ? 48 : 12))), times: number[] = [], hips: number[] = [], turns: Record<string, number[]> = {};
    for (let i = 0; i <= keys; i++) {
      const k = i / keys, p = pose(k); times.push(k * time); hips.push(p.sway ?? 0, 0.97 + (p.lift ?? 0), p.push ?? 0);
      for (const [b, q] of Object.entries(poseBones(p))) { const a = (turns[b] ??= []), n = a.length, s = n && a[n - 4] * q.x + a[n - 3] * q.y + a[n - 2] * q.z + a[n - 1] * q.w < 0 ? -1 : 1; a.push(q.x * s, q.y * s, q.z * s, q.w * s); }
    }
    return new THREE.AnimationClip(name, time, [new THREE.VectorKeyframeTrack("pelvis.position", times, hips), ...Object.entries(turns).map(([b, a]) => new THREE.QuaternionKeyframeTrack(b + ".quaternion", times, a))]);
  });
}
let clips: THREE.AnimationClip[] | null = null, halves: Map<string, { upper: THREE.AnimationClip; lower: THREE.AnimationClip; time: number }> | null = null;
export const humanClips = () => (clips ??= makeClips());
/** The same movements split at the waist, so the arms and the legs can do different things. */
export function halfClips() {
  if (halves) return halves; halves = new Map();
  for (const c of humanClips()) { const low = c.tracks.filter(t => LOWER.test(t.name)), high = c.tracks.filter(t => !LOWER.test(t.name)); halves.set(c.name, { upper: new THREE.AnimationClip(c.name + "/upper", c.duration, high), lower: new THREE.AnimationClip(c.name + "/lower", c.duration, low), time: c.duration }); }
  return halves;
}
