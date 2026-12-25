/**
 * Sits people down properly. After a seated clip has played, the back takes the seat's angle, both feet go to the pedals, pegs or floor
 * and both hands to the wheel or the handlebar (two-bone reach), so nobody holds thin air. `bakePerson` then freezes a posed person
 * into one mesh, which is how a street full of drivers and passengers stays cheap.
 */
import * as THREE from "three";
import type { Hold } from "@kanpurverse/shared";
import { shadeOf } from "./peopleMerge";
import { scalp } from "./proceduralHuman";

const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), w = new THREE.Vector3(), joint = new THREE.Vector3(), goal = new THREE.Vector3(), pole = new THREE.Vector3(), q = new THREE.Quaternion(), pq = new THREE.Quaternion(), oq = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0);
/** Turn a bone, in the world, by the smallest rotation that takes one direction to another. */
function swing(o: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3) { q.setFromUnitVectors(from.normalize(), to.normalize()); o.getWorldQuaternion(oq).premultiply(q); o.parent!.getWorldQuaternion(pq).invert(); o.quaternion.copy(pq.multiply(oq)); o.updateWorldMatrix(false, true); }
/** Bend a limb so its end reaches a world position, the middle joint pointing towards `out`. */
export function reach(upper: THREE.Object3D, lower: THREE.Object3D, end: THREE.Object3D, target: THREE.Vector3, out: THREE.Vector3) {
  upper.getWorldPosition(a); lower.getWorldPosition(b); end.getWorldPosition(c); const la = a.distanceTo(b), lb = b.distanceTo(c); d.copy(target).sub(a); const far = Math.min(la + lb - 0.002, Math.max(Math.abs(la - lb) + 0.002, d.length())); d.normalize();
  const cos = Math.min(1, Math.max(-1, (la * la + far * far - lb * lb) / (2 * la * far))), sin = Math.sqrt(1 - cos * cos); w.copy(out).addScaledVector(d, -out.dot(d)).normalize(); joint.copy(a).addScaledVector(d, la * cos).addScaledVector(w, la * sin);
  swing(upper, b.sub(a), goal.copy(joint).sub(a)); lower.getWorldPosition(b); end.getWorldPosition(c); goal.copy(a).addScaledVector(d, far).sub(b); swing(lower, c.sub(b), goal);
}
/** Wrist to the middle of the palm. */
const PALM = 0.085;
export class Sitter {
  private bones = new Map<string, THREE.Object3D>(); private t = new THREE.Vector3(); private s = new THREE.Vector3(); private flat = new THREE.Quaternion(); private kept = new Map<string, { base: THREE.Quaternion; out: THREE.Quaternion }>();
  constructor(private root: THREE.Object3D) { root.traverse(o => { if ((o as THREE.Bone).isBone) this.bones.set(o.name, o); }); }
  /** Tilt a bone from where the clip put it. A mixer leaves unchanged values alone, so what was added last time is taken off first. */
  private tilt(name: string, angle: number) { const bone = this.bones.get(name)!; let k = this.kept.get(name); if (!k) this.kept.set(name, (k = { base: new THREE.Quaternion(), out: new THREE.Quaternion(0, 0, 0, 0) })); if (bone.quaternion.equals(k.out)) bone.quaternion.copy(k.base); else k.base.copy(bone.quaternion); bone.quaternion.premultiply(q.setFromAxisAngle(X, angle)); k.out.copy(bone.quaternion); }
  /** Call every frame after the mixer. */
  apply(hold: Hold) {
    const g = (n: string) => this.bones.get(n)!, r = this.root; this.tilt("pelvis", hold.lean); this.tilt("neck_01", -hold.lean * 0.42); this.tilt("Head", -hold.lean * 0.42); r.updateWorldMatrix(true, true); r.getWorldQuaternion(this.flat);
    for (const [i, side] of (["l", "r"] as const).entries()) { const k = i ? -1 : 1;
      pole.set(k * 0.3, 0.6, 1).applyQuaternion(this.flat); reach(g("thigh_" + side), g("calf_" + side), g("foot_" + side), r.localToWorld(this.t.set(...hold.feet[i])), pole);
      const foot = g("foot_" + side); foot.parent!.getWorldQuaternion(pq).invert(); foot.quaternion.copy(pq.multiply(this.flat)); foot.updateWorldMatrix(false, true);
      if (!hold.hands) continue; const upper = g("upperarm_" + side); r.localToWorld(this.t.set(...hold.hands[i])); upper.getWorldPosition(this.s); const n = this.t.distanceTo(this.s), scale = r.getWorldScale(w).y; this.t.addScaledVector(this.s.sub(this.t).normalize(), Math.min(n, PALM * scale)); pole.set(k * 0.75, -1, -0.35).applyQuaternion(this.flat); reach(upper, g("lowerarm_" + side), g("hand_" + side), this.t, pole); }
  }
}

/** A posed person (its root unparented) as a single mesh: position, normal, colour and finish for riderMaterial(). */
export function bakePerson(root: THREE.Object3D, skip: (m: THREE.Mesh) => boolean = () => false): THREE.BufferGeometry {
  root.updateMatrixWorld(true); const pos: number[] = [], nor: number[] = [], col: number[] = [], pbr: number[] = [], idx: number[] = [], cache = new Map<THREE.Skeleton, Float32Array[]>(), n3 = new THREE.Matrix3(), v = new THREE.Vector3(), m4 = new THREE.Matrix4();
  root.traverse(o => {
    const m = o as THREE.SkinnedMesh; if (!m.isMesh || !m.visible || skip(m)) return; const g = m.geometry, P = g.getAttribute("position"), N = g.getAttribute("normal"), C = g.getAttribute("color"), I = g.getIndex(), mat = m.material as THREE.MeshStandardMaterial, base = pos.length / 3, tint = mat.color, dim = shadeOf(mat.map), roots = m.name === "Body" ? (mat.userData.roots as THREE.Color | undefined) : undefined, map = new Int32Array(P.count).fill(-1); let used = 0;
    let bones: Float32Array[] | null = null; if (m.isSkinnedMesh) { bones = cache.get(m.skeleton) ?? null; if (!bones) { bones = m.skeleton.bones.map((bone, i) => new Float32Array(m4.multiplyMatrices(bone.matrixWorld, m.skeleton.boneInverses[i]).elements)); cache.set(m.skeleton, bones); } } else n3.getNormalMatrix(m.matrixWorld);
    const J = g.getAttribute("skinIndex"), W = g.getAttribute("skinWeight"), e = new Float64Array(12);
    const put = (i: number) => { if (map[i] >= 0) return map[i]; map[i] = base + used++;
      if (bones) { e.fill(0); for (let k = 0; k < 4; k++) { const s = W.getComponent(i, k); if (s === 0) continue; const B = bones[J.getComponent(i, k)]; for (let r = 0; r < 3; r++) { e[r] += B[r] * s; e[r + 3] += B[r + 4] * s; e[r + 6] += B[r + 8] * s; e[r + 9] += B[r + 12] * s; } } const x = P.getX(i), y = P.getY(i), z = P.getZ(i), nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i); pos.push(e[0] * x + e[3] * y + e[6] * z + e[9], e[1] * x + e[4] * y + e[7] * z + e[10], e[2] * x + e[5] * y + e[8] * z + e[11]); v.set(e[0] * nx + e[3] * ny + e[6] * nz, e[1] * nx + e[4] * ny + e[7] * nz, e[2] * nx + e[5] * ny + e[8] * nz).normalize(); nor.push(v.x, v.y, v.z); }
      else { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(n3).normalize(); nor.push(v.x, v.y, v.z); }
      const has = C && mat.vertexColors; col.push(tint.r * dim[0] * (has ? C.getX(i) : 1), tint.g * dim[1] * (has ? C.getY(i) : 1), tint.b * dim[2] * (has ? C.getZ(i) : 1)); if (roots) { const h = scalp(P.getX(i), P.getY(i), P.getZ(i), !!mat.userData.female), q = col.length - 3; if (h > 0) for (const [c, v] of [roots.r, roots.g, roots.b].entries()) col[q + c] = col[q + c] * (1 - h) + Math.min(1, v * 0.7) * h; } pbr.push(mat.roughness, mat.metalness, 0); return map[i]; };
    for (let i = 0, n = I ? I.count : P.count; i < n; i++) idx.push(put(I ? I.getX(i) : i));
  });
  const g = new THREE.BufferGeometry(), at = (name: string, list: number[]) => g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(list), 3)); at("position", pos); at("normal", nor); at("color", col); at("aPbr", pbr); g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1)); g.computeBoundingSphere(); return g;
}
