/**
 * What the body does on top of its movement: the head turns to what matters, the back leans into bends and braces against stops, the
 * knees soak up a landing, both feet find the real ground on steps and kerbs, and the wrist holds a weapon the way it is carried. Applied
 * after the clips every frame and taken off again before the next, so nothing builds up.
 */
import * as THREE from "three";
import { reach } from "./seating";
import type { Act, BodyCues } from "./bodyCues";
export type { Act, BodyCues };

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), a = new THREE.Vector3(), b = new THREE.Vector3(), pole = new THREE.Vector3(), flat = new THREE.Quaternion(), m = new THREE.Matrix4(), z = new THREE.Vector3(), y = new THREE.Vector3(), x = new THREE.Vector3();
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** A value drawn to its goal by a spring, for motion that overshoots a touch and settles. */
class Spring { v = 0; s = 0; constructor(private k: number, private d: number) {} step(goal: number, dt: number) { const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n; for (let i = 0; i < n; i++) { this.s += ((goal - this.v) * this.k - this.s * this.d) * h; this.v += this.s * h; } return this.v; } }

export class BodyLayer {
  private bones = new Map<string, THREE.Object3D>(); private list: THREE.Object3D[] = []; private rest: Float32Array; private hips = new THREE.Vector3(); private saved = false;
  private headYaw = new Spring(60, 14); private headPitch = new Spring(60, 14); private dip = new Spring(190, 21); private bow = new Spring(70, 15); private side = new Spring(70, 15); private twist = new Spring(80, 16); private legs = new Spring(70, 15); private feet = [{ h: 0, on: 0 }, { h: 0, on: 0 }]; private seat = 0; private landed = 0; private carry = 0;
  private spots = [new THREE.Vector3(), new THREE.Vector3()]; private turns = [new THREE.Quaternion(), new THREE.Quaternion()];
  constructor(private root: THREE.Object3D) { root.traverse(o => { if ((o as THREE.Bone).isBone) { this.bones.set(o.name, o); this.list.push(o); } }); this.rest = new Float32Array(this.list.length * 4); }
  /** Before the clips run: put every bone back where they left it. */
  undo() { if (!this.saved) return; this.list.forEach((o, i) => o.quaternion.fromArray(this.rest, i * 4)); this.bones.get("pelvis")!.position.copy(this.hips); }
  private turn(name: string, axis: THREE.Vector3, r: number) { if (r) this.bones.get(name)!.quaternion.premultiply(q.setFromAxisAngle(axis, r)); }
  /** After the clips have run. */
  apply(dt: number, c: BodyCues) {
    this.list.forEach((o, i) => o.quaternion.toArray(this.rest, i * 4)); const pelvis = this.bones.get("pelvis")!; this.hips.copy(pelvis.position); this.saved = true; const step = Math.min(dt, 0.05);
    // legs go the way she travels, the chest the way she faces
    const own = c.act?.whole ? 0 : 1, legYaw = this.legs.step((c.legs ?? 0) * own, step), lead = this.twist.step(clamp((c.turning ?? 0) * 0.075, -0.38, 0.38) * own, step), bow = this.bow.step((clamp((c.push ?? 0) * 0.014, -0.16, 0.2) + (c.pitch ?? 0) * 0.55) * own, step), lean = this.side.step(clamp(c.lean ?? 0, -0.3, 0.3) * own, step);
    if (c.landed && c.landed.id !== this.landed) { this.landed = c.landed.id; this.dip.s += clamp(c.landed.speed, 1, 14) * 0.42; } const dip = clamp(this.dip.step(0, step), -0.03, 0.34) * own;
    this.turn("pelvis", Y, legYaw); this.turn("spine_01", Y, -legYaw * 0.4 + lead * 0.25); this.turn("spine_02", Y, -legYaw * 0.35 + lead * 0.35); this.turn("spine_03", Y, -legYaw * 0.25 + lead * 0.4);
    if (Math.abs(bow) > 1e-4) { this.turn("spine_01", X, bow * 0.3); this.turn("spine_02", X, bow * 0.35); this.turn("spine_03", X, bow * 0.35); this.turn("neck_01", X, -bow * 0.3); this.turn("Head", X, -bow * 0.35); } if (Math.abs(lean) > 1e-4) { this.turn("spine_01", Z, lean * 0.5); this.turn("neck_01", Z, -lean * 0.4); }
    if (dip > 0.002) { this.turn("spine_01", X, dip * 0.9); this.turn("Head", X, -dip * 0.6); }
    const h = c.habit; if (h && own) { const s = Math.sin((c.phase ?? 0) * Math.PI * 2) * h.strut * Math.min(1, c.speed / 1.2); this.turn("spine_01", X, h.bow * 0.5); this.turn("spine_03", X, h.bow * 0.6); this.turn("neck_01", X, -h.bow * 0.75); this.turn("spine_03", Y, s); this.turn("spine_03", Z, s * 0.35); this.turn("pelvis", Y, -s * 0.5); this.turn("Head", Z, h.tip); if (h.wide && !c.act) { this.turn("upperarm_l", Z, h.wide); this.turn("upperarm_r", Z, -h.wide); } }
    const deep = c.breath ?? 0; if (deep > 0.02) { const wave = Math.sin((c.time ?? 0) * (2.2 + deep * 4.6)); this.turn("spine_02", X, wave * 0.035 * deep + 0.07 * deep); this.turn("clavicle_l", Z, wave * 0.05 * deep); this.turn("clavicle_r", Z, -wave * 0.05 * deep); }
    const look = own ? c.look : undefined, hy = this.headYaw.step(look ? clamp(look.yaw, -1.25, 1.25) * (look.weight ?? 1) : 0, step), hp = this.headPitch.step(look ? clamp(look.pitch, -0.6, 0.7) * (look.weight ?? 1) : 0, step);
    if (Math.abs(hy) + Math.abs(hp) > 1e-3) { this.turn("spine_03", Y, hy * 0.16); this.turn("neck_01", Y, hy * 0.32); this.turn("Head", Y, hy * 0.52); this.turn("neck_01", X, hp * 0.4); this.turn("Head", X, hp * 0.6); }
    if (own && (dip > 0.002 || c.ground)) this.stand(step, c, dip);
    if (c.carry) this.hold(c.carry, step); else this.carry = 0;
  }
  /** Lowers the hips and bends the knees so both ankles stay where they were, or go to the ground that is really there. */
  private stand(dt: number, c: BodyCues, dip: number) {
    const root = this.root, pelvis = this.bones.get("pelvis")!; root.updateWorldMatrix(true, true); root.getWorldQuaternion(flat); const scale = root.getWorldScale(a).y, base = root.getWorldPosition(b).y; let lowest = 0;
    (["l", "r"] as const).forEach((side, i) => { const foot = this.bones.get("foot_" + side)!, f = this.feet[i]; foot.getWorldPosition(this.spots[i]); foot.getWorldQuaternion(this.turns[i]); const h = c.ground ? clamp(c.ground(this.spots[i].x, this.spots[i].z) - base, -0.42, 0.42) : 0; f.h += (h - f.h) * (1 - Math.exp(-dt * 16)); lowest = Math.min(lowest, f.h); });
    const want = lowest; this.seat += (want - this.seat) * (1 - Math.exp(-dt * 13)); const drop = dip * scale - this.seat; if (drop < 0.004 && Math.abs(this.feet[0].h) + Math.abs(this.feet[1].h) < 0.008) return;
    pelvis.position.y -= drop / scale; pelvis.updateWorldMatrix(false, true);
    (["l", "r"] as const).forEach((side, i) => { const k = i ? -1 : 1, foot = this.bones.get("foot_" + side)!; pole.set(k * 0.14, 0.25, 1).applyQuaternion(flat); reach(this.bones.get("thigh_" + side)!, this.bones.get("calf_" + side)!, foot, a.copy(this.spots[i]).setY(this.spots[i].y + this.feet[i].h), pole); foot.parent!.getWorldQuaternion(q).invert(); foot.quaternion.copy(q.multiply(this.turns[i])); foot.updateWorldMatrix(false, true); });
  }
  /** Turns the right wrist so what it holds points where it should, in the body's own directions. */
  private hold(way: NonNullable<BodyCues["carry"]>, dt: number) {
    this.carry += (way.weight - this.carry) * (1 - Math.exp(-dt * 10)); if (this.carry < 0.01) return; const hand = this.bones.get("hand_r")!, arm = hand.parent!; arm.updateWorldMatrix(true, false); this.root.getWorldQuaternion(flat);
    z.set(...way.along).normalize(); if (way.fingers) y.set(...way.fingers); else { arm.getWorldPosition(a); hand.getWorldPosition(b); y.subVectors(b, a).applyQuaternion(q2.copy(flat).invert()); } y.addScaledVector(z, -y.dot(z)); if (y.lengthSq() < 0.01) y.set(0, -1, 0.2).addScaledVector(z, z.y - 0.2 * z.z); y.normalize(); x.crossVectors(y, z); q.setFromRotationMatrix(m.makeBasis(x, y, z)).premultiply(flat); arm.getWorldQuaternion(q2).invert(); q.premultiply(q2); hand.quaternion.slerp(q, this.carry);
    for (const n of ["fingers_r", "tips_r"]) this.bones.get(n)!.quaternion.slerp(q.setFromAxisAngle(Z, 1.3), this.carry);
  }
}
