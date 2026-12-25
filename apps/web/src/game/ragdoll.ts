/**
 * A body gone limp. Fifteen points joined by sticks fall under gravity, slide, catch on walls and come to rest; the skeleton is then turned
 * to follow them. It takes over from whatever movement was playing, and hands back through a short blend when somebody gets up again. All of
 * it happens in the figure's own space, so people of any height share it. Tested in tests/ragdoll.test.ts.
 */
import * as THREE from "three";
import { weight } from "./playerStatus";

const BONE = ["pelvis", "spine_03", "Head", "upperarm_l", "upperarm_r", "lowerarm_l", "lowerarm_r", "hand_l", "hand_r", "thigh_l", "thigh_r", "calf_l", "calf_r", "foot_l", "foot_r"] as const;
const PELVIS = 0, CHEST = 1, HEAD = 2, SL = 3, SR = 4, EL = 5, ER = 6, HL = 7, HR = 8, TL = 9, TR = 10, KL = 11, KR = 12, FL = 13, FR = 14, N = 15;
/** How thick each point is, and how easily it is moved. */
const SIZE = [0.115, 0.12, 0.1, 0.075, 0.075, 0.05, 0.05, 0.045, 0.045, 0.09, 0.09, 0.06, 0.06, 0.055, 0.055], LIGHT = [0.45, 0.45, 0.8, 0.7, 0.7, 1.1, 1.1, 1.4, 1.4, 0.6, 0.6, 1, 1, 1.2, 1.2];
/** Sticks that keep their length: the trunk as a stiff cage, then the limbs. */
const STICKS: [number, number][] = [[PELVIS, CHEST], [CHEST, HEAD], [SL, SR], [TL, TR], [CHEST, SL], [CHEST, SR], [PELVIS, TL], [PELVIS, TR], [SL, TL], [SR, TR], [SL, TR], [SR, TL], [CHEST, TL], [CHEST, TR], [PELVIS, SL], [PELVIS, SR], [SL, EL], [EL, HL], [SR, ER], [ER, HR], [TL, KL], [KL, FL], [TR, KR], [KR, FR]];
/** Pairs that may not come closer than a share of how far they are when the body is straight. */
const APART: [number, number, number][] = [[HEAD, SL, 0.86], [HEAD, SR, 0.86], [SL, HL, 0.42], [SR, HR, 0.42], [TL, FL, 0.42], [TR, FR, 0.42], [CHEST, KL, 0.55], [CHEST, KR, 0.55]];
const DRIVEN = ["pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "Head", "clavicle_l", "clavicle_r", "upperarm_l", "upperarm_r", "lowerarm_l", "lowerarm_r", "hand_l", "hand_r", "thigh_l", "thigh_r", "calf_l", "calf_r", "foot_l", "foot_r"];
const G = 12.5, STEP = 1 / 60;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Quaternion(), _s = new THREE.Vector3();

export interface Push { /** Speed the whole body is given (m/s, in the world). */ x: number; y: number; z: number; /** Turning over, in the direction of travel (rad/s). */ tumble?: number; /** Extra speed at one height, 0 feet to 1.7 head. */ at?: number; hit?: number }
export interface Surroundings { /** Height of what one would land on at a spot. */ floor?: (x: number, z: number) => number; /** True when something solid stands between two points. */ wall?: (x0: number, y: number, z0: number, x1: number, z1: number) => boolean }

export class Ragdoll {
  live = false; /** Come to rest. */ asleep = false; rising = false; t = 0;
  private now = new Float64Array(N * 3); private was = new Float64Array(N * 3); private len: number[] = []; private gap: number[] = []; private owed = 0; private calm = 0;
  private root: THREE.Object3D | null = null; private bones = new Map<string, THREE.Object3D>(); private turn0 = new Map<string, THREE.Quaternion>(); private kept = new Map<THREE.Object3D, THREE.Quaternion>(); private hips = new THREE.Vector3(); private frame0 = [new THREE.Quaternion(), new THREE.Quaternion()]; private dir0 = new Map<string, THREE.Vector3>();
  private limp = new Map<THREE.Object3D, THREE.Quaternion>(); private limpHips = new THREE.Vector3(); private mixed = new Map<THREE.Object3D, THREE.Quaternion>(); private mixedHips = new THREE.Vector3(); private k = 0; private scale = 1; private floorY = 0; private floorAt = 0;
  constructor(private push: Push, private around: Surroundings = {}) {}
  /** Not yet lying still. */
  get busy() { return !this.asleep && !this.rising; }

  private point(i: number, out: THREE.Vector3) { return out.set(this.now[i * 3], this.now[i * 3 + 1], this.now[i * 3 + 2]); }
  /** Trunk directions from the points: up along the back, across the shoulders or hips. */
  private frame(low: number, high: number, left: number, right: number, out: THREE.Quaternion) { this.point(high, _y).sub(this.point(low, _a)).normalize(); this.point(left, _x).sub(this.point(right, _b)); _x.addScaledVector(_y, -_x.dot(_y)).normalize(); _z.crossVectors(_x, _y); return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); }

  /** Take over from the pose the figure is in. */
  start(root: THREE.Object3D) {
    this.root = root; this.live = true; root.updateWorldMatrix(true, true); _inv.copy(root.matrixWorld).invert(); root.traverse(o => { if ((o as THREE.Bone).isBone) { this.bones.set(o.name, o); this.kept.set(o, o.quaternion.clone()); } }); const g = (n: string) => this.bones.get(n)!; this.hips.copy(g("pelvis").position); this.scale = root.getWorldScale(_s).y || 1;
    BONE.forEach((n, i) => { const b = g(n); _m.multiplyMatrices(_inv, b.matrixWorld); if (i === HEAD) _a.set(0, 0.11, 0).applyMatrix4(_m); else _a.setFromMatrixPosition(_m); _a.toArray(this.now, i * 3); });
    for (const n of DRIVEN) { const b = this.bones.get(n); if (!b) continue; _m.multiplyMatrices(_inv, b.matrixWorld).decompose(_a, _q, _s); this.turn0.set(n, _q.clone()); }
    this.len = STICKS.map(([a, b]) => this.point(a, _a).distanceTo(this.point(b, _b))); // the straight-limbed distances come from the sticks, not from a pose with bent knees
    const L = (a: number, b: number) => this.len[STICKS.findIndex(([p, q]) => p === a && q === b)]; this.gap = [this.point(HEAD, _a).distanceTo(this.point(SL, _b)), this.point(HEAD, _a).distanceTo(this.point(SR, _b)), L(SL, EL) + L(EL, HL), L(SR, ER) + L(ER, HR), L(TL, KL) + L(KL, FL), L(TR, KR) + L(KR, FR), L(CHEST, TL) + L(TL, KL), L(CHEST, TR) + L(TR, KR)];
    this.frame(PELVIS, CHEST, TL, TR, this.frame0[0]); this.frame(PELVIS, CHEST, SL, SR, this.frame0[1]); const dir = (n: string, a: number, b: number) => this.dir0.set(n, this.point(b, _a).sub(this.point(a, _b)).normalize().clone());
    dir("Head", CHEST, HEAD); dir("upperarm_l", SL, EL); dir("upperarm_r", SR, ER); dir("lowerarm_l", EL, HL); dir("lowerarm_r", ER, HR); dir("thigh_l", TL, KL); dir("thigh_r", TR, KR); dir("calf_l", KL, FL); dir("calf_r", KR, FR);
    // the push, turned into the figure's own space, and a tumble about the hips
    const p = this.push, dt = STEP; _c.set(p.x, p.y, p.z).transformDirection(_inv).multiplyScalar(Math.hypot(p.x, p.y, p.z) / this.scale); const flat = Math.hypot(_c.x, _c.z) || 1, ax = _c.z / flat, az = -_c.x / flat, spin = p.tumble ?? 0, mid = this.now[1];
    for (let i = 0; i < N; i++) { const y = this.now[i * 3 + 1], rx = this.now[i * 3], ry = y - mid, rz = this.now[i * 3 + 2], near = p.hit ? p.hit * Math.exp(-(((y - (p.at ?? 1.2)) / 0.32) ** 2)) : 0, wob = 0.35 * Math.sin(i * 12.9898 + mid * 78.2); const vx = _c.x * (1 + near) + spin * (0 * rz - az * ry) + wob, vy = _c.y + spin * (az * rx - ax * rz), vz = _c.z * (1 + near) + spin * (ax * ry - 0 * rx) + wob * 0.6; this.was[i * 3] = rx - vx * dt; this.was[i * 3 + 1] = y - vy * dt; this.was[i * 3 + 2] = rz - vz * dt; }
  }
  /** Another blow while it is already lying or flying. */
  kick(p: Push) { if (!this.live || this.rising || !this.root) { this.push = p; return; } this.asleep = false; this.calm = 0; _inv.copy(this.root.matrixWorld).invert(); _c.set(p.x, p.y, p.z).transformDirection(_inv).multiplyScalar(Math.hypot(p.x, p.y, p.z) / this.scale); for (let i = 0; i < N; i++) { const k = 0.7 + 0.6 * ((i * 7) % 5) / 5; this.was[i * 3] -= _c.x * STEP * k; this.was[i * 3 + 1] -= _c.y * STEP * k; this.was[i * 3 + 2] -= _c.z * STEP * k; } }

  step(dt: number) { if (!this.live || this.asleep || this.rising) return; this.owed = Math.min(0.12, this.owed + dt); while (this.owed >= STEP) { this.owed -= STEP; this.t += STEP; this.tick(); if (this.asleep) return; } }
  private tick() {
    const P = this.now, W = this.was, h = STEP, fall = ((G * weight()) / this.scale) * h * h; if (this.around.floor && this.root && (this.floorAt -= h) <= 0) { this.floorAt = 0.08; this.where(_a); this.floorY = (this.around.floor(_a.x, _a.z) - this.root.getWorldPosition(_b).y) / this.scale; }
    if (this.around.wall && this.root) for (const i of [PELVIS, HEAD]) { const x0 = W[i * 3], z0 = W[i * 3 + 2], x1 = P[i * 3], z1 = P[i * 3 + 2]; if (Math.hypot(x1 - x0, z1 - z0) < 0.02) continue; this.root.localToWorld(_a.set(x0, P[i * 3 + 1], z0)); this.root.localToWorld(_b.set(x1 + (x1 - x0) * 3, P[i * 3 + 1], z1 + (z1 - z0) * 3)); if (this.around.wall(_a.x, _a.y, _a.z, _b.x, _b.z)) { const sx = (x1 - x0) * 1.12, sz = (z1 - z0) * 1.12; for (let k = 0; k < N; k++) { W[k * 3] += sx; W[k * 3 + 2] += sz; } break; } }
    let fast = 0; for (let i = 0; i < N; i++) { const j = i * 3, vx = (P[j] - W[j]) * 0.996, vy = (P[j + 1] - W[j + 1]) * 0.996, vz = (P[j + 2] - W[j + 2]) * 0.996; W[j] = P[j]; W[j + 1] = P[j + 1]; W[j + 2] = P[j + 2]; P[j] += vx; P[j + 1] += vy - fall; P[j + 2] += vz; }
    for (let n = 0; n < 7; n++) {
      STICKS.forEach(([a, b], s) => this.pull(a, b, this.len[s], 1)); APART.forEach(([a, b, share], s) => { const want = this.gap[s] * share; if (this.apart(a, b) < want) this.pull(a, b, want, 0.8); }); if (this.apart(KL, KR) < 0.13) this.pull(KL, KR, 0.13, 0.7); if (this.apart(FL, FR) < 0.11) this.pull(FL, FR, 0.11, 0.7);
      // knees bend forwards and elbows backwards, seen from the chest
      this.point(TL, _x).sub(this.point(TR, _b)); this.point(CHEST, _y).sub(this.point(PELVIS, _a)); _z.crossVectors(_x, _y).normalize(); this.bend(TL, KL, FL, _z, 1); this.bend(TR, KR, FR, _z, 1); this.bend(SL, EL, HL, _z, -1); this.bend(SR, ER, HR, _z, -1);
      for (let i = 0; i < N; i++) { const j = i * 3, low = this.floorY + SIZE[i]; if (P[j + 1] < low) { P[j + 1] = low; if (n === 6) { const vy = P[j + 1] - W[j + 1]; W[j] += (P[j] - W[j]) * 0.22; W[j + 2] += (P[j + 2] - W[j + 2]) * 0.22; if (vy < 0) W[j + 1] = P[j + 1] + vy * 0.18; } } }
    }
    for (let i = 0; i < N; i++) { const j = i * 3; fast = Math.max(fast, Math.hypot(P[j] - W[j], P[j + 1] - W[j + 1], P[j + 2] - W[j + 2]) / h); } this.calm = fast < 0.2 ? this.calm + h : 0; if (this.t > 0.9 && (this.calm > 0.35 || this.t > 7)) this.asleep = true;
  }
  private apart(a: number, b: number) { const P = this.now; return Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]); }
  private pull(a: number, b: number, want: number, k: number) { const P = this.now, i = a * 3, j = b * 3, dx = P[j] - P[i], dy = P[j + 1] - P[i + 1], dz = P[j + 2] - P[i + 2], d = Math.hypot(dx, dy, dz) || 1e-6, wa = LIGHT[a], wb = LIGHT[b], f = ((d - want) / d / (wa + wb)) * k; P[i] += dx * f * wa; P[i + 1] += dy * f * wa; P[i + 2] += dz * f * wa; P[j] -= dx * f * wb; P[j + 1] -= dy * f * wb; P[j + 2] -= dz * f * wb; }
  private bend(a: number, m: number, b: number, ahead: THREE.Vector3, way: number) { const P = this.now; let off = 0; for (let c = 0; c < 3; c++) off += (P[m * 3 + c] - (P[a * 3 + c] + P[b * 3 + c]) / 2) * ahead.getComponent(c) * way; if (off > 0.012) return; const by = (0.012 - off) * 0.5; for (let c = 0; c < 3; c++) { P[m * 3 + c] += ahead.getComponent(c) * way * by; P[a * 3 + c] -= ahead.getComponent(c) * way * by * 0.4; P[b * 3 + c] -= ahead.getComponent(c) * way * by * 0.4; } }

  /** Where the hips lie, in the world. */
  where(out: THREE.Vector3) { return this.root ? this.root.localToWorld(this.point(PELVIS, out)) : out.set(0, 0, 0); }
  /** Turn the skeleton to follow the points. */
  apply() {
    if (!this.live) return; const g = (n: string) => this.bones.get(n), turned = new Map<string, THREE.Quaternion>(); const low = this.frame(PELVIS, CHEST, TL, TR, new THREE.Quaternion()).multiply(_q.copy(this.frame0[0]).invert()), high = this.frame(PELVIS, CHEST, SL, SR, new THREE.Quaternion()).multiply(_q.copy(this.frame0[1]).invert());
    /** Whole turn of each bone since the start, then its own share against its parent. */
    const set = (n: string, delta: THREE.Quaternion) => { const b = g(n), q0 = this.turn0.get(n); if (!b || !q0) return; const now = delta.clone().multiply(q0); turned.set(n, now); const up = b.parent && turned.get(b.parent.name); b.quaternion.copy(up ? _p.copy(up).invert().multiply(now) : now); };
    set("pelvis", low); g("pelvis")!.position.copy(this.point(PELVIS, _a)); set("spine_01", _q.slerpQuaternions(low, high, 0.33).clone()); set("spine_02", _q.slerpQuaternions(low, high, 0.67).clone()); set("spine_03", high);
    const limb = (n: string, a: number, b: number, base: THREE.Quaternion) => { const d0 = _c.copy(this.dir0.get(n)!).applyQuaternion(base), d1 = this.point(b, _a).sub(this.point(a, _b)).normalize(), delta = new THREE.Quaternion().setFromUnitVectors(d0, d1).multiply(base); set(n, delta); return delta; };
    const nod = _c.copy(this.dir0.get("Head")!).applyQuaternion(high), to = this.point(HEAD, _a).sub(this.point(CHEST, _b)).normalize(), bow = new THREE.Quaternion().setFromUnitVectors(nod, to).multiply(high); set("neck_01", _q.slerpQuaternions(high, bow, 0.6).clone()); set("Head", bow); set("clavicle_l", high); set("clavicle_r", high);
    for (const [s, sh, el, ha, hi, kn, fo] of [["l", SL, EL, HL, TL, KL, FL], ["r", SR, ER, HR, TR, KR, FR]] as const) { const u = limb("upperarm_" + s, sh, el, high), f = limb("lowerarm_" + s, el, ha, u); set("hand_" + s, f); const t = limb("thigh_" + s, hi, kn, low), c = limb("calf_" + s, kn, fo, t); set("foot_" + s, c); }
  }
  /** On its back rather than on its face. */
  get onBack() { this.point(TL, _x).sub(this.point(TR, _b)); this.point(CHEST, _y).sub(this.point(PELVIS, _a)); return _z.crossVectors(_x, _y).y > 0; }
  /** Where the figure must stand, and which way it must face, for the getting-up movement to begin where the body lies. */
  stand() { const back = this.onBack, r = this.root!; r.localToWorld(this.point(PELVIS, _a)); r.localToWorld(this.point(CHEST, _b)); const dx = _b.x - _a.x, dz = _b.z - _a.z, d = Math.hypot(dx, dz) || 1, yaw = back ? Math.atan2(-dx / d, -dz / d) : Math.atan2(dx / d, dz / d), off = back ? 0.66 : -0.66; return { x: _a.x + Math.sin(yaw) * off * this.scale, z: _a.z + Math.cos(yaw) * off * this.scale, yaw, back }; }
  /** Begin to hand back to ordinary movement. Call before the figure is moved to `stand()`; the next frames blend out of the limp pose. */
  release() {
    if (!this.live || this.rising || !this.root) { this.rising = true; this.k = 1; return; } this.apply(); this.root.updateWorldMatrix(true, true); g3.setFromMatrixPosition(this.bones.get("pelvis")!.matrixWorld); this.limpHips.copy(g3); this.bones.get("pelvis")!.getWorldQuaternion(this.limpTurn); for (const [o] of this.kept) this.limp.set(o, o.quaternion.clone());
    for (const [o, q] of this.kept) o.quaternion.copy(q); this.bones.get("pelvis")!.position.copy(this.hips); this.rising = true; this.k = 0; this.mixed.clear();
  }
  /** Let go of the skeleton at once: every bone back where the clips left it, so they pick up without a trace. */
  restore() { if (!this.live) return; if (this.rising) { this.undo(); this.mixed.clear(); return; } for (const [o, q] of this.kept) o.quaternion.copy(q); this.bones.get("pelvis")!.position.copy(this.hips); this.live = false; }
  private limpTurn = new THREE.Quaternion();
  /** Before the clips run. */
  undo() { if (!this.mixed.size) return; for (const [o, q] of this.mixed) o.quaternion.copy(q); this.bones.get("pelvis")!.position.copy(this.mixedHips); }
  /** After the clips have run. True when nothing of the limp pose is left. */
  blend(dt: number): boolean {
    if (!this.root || this.k >= 1) return true; this.k = Math.min(1, this.k + dt / 0.5); const e = this.k * this.k * (3 - 2 * this.k), pelvis = this.bones.get("pelvis")!; for (const [o] of this.limp) this.mixed.set(o, (this.mixed.get(o) ?? new THREE.Quaternion()).copy(o.quaternion)); this.mixedHips.copy(pelvis.position);
    this.root.updateWorldMatrix(true, false); const parent = pelvis.parent!; parent.updateWorldMatrix(true, false); _a.copy(this.limpHips); parent.worldToLocal(_a); pelvis.position.lerpVectors(_a, this.mixedHips, e); parent.getWorldQuaternion(_p).invert().multiply(this.limpTurn); for (const [o, q] of this.limp) o.quaternion.copy(o === pelvis ? _p : q).slerp(this.mixed.get(o)!, e); return this.k >= 1;
  }
}
const g3 = new THREE.Vector3();
