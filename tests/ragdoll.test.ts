import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { Ragdoll } from "../apps/web/src/game/ragdoll";
import { humanBody } from "../apps/web/src/game/proceduralHuman";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";

const figure = (yaw = 0, x = 0, z = 0, tall = 1) => { const holder = new THREE.Group(); holder.position.set(x, 0, z); holder.rotation.y = yaw; const root = clone(humanBody(false, 0.18).scene) as THREE.Group; root.scale.setScalar(tall); holder.add(root); holder.updateMatrixWorld(true); return { holder, root, at: (n: string) => root.getObjectByName(n)!.getWorldPosition(new THREE.Vector3()) }; };
const run = (r: Ragdoll, root: THREE.Object3D, s: number) => { if (!r.live) r.start(root); for (let i = 0; i < s * 60; i++) r.step(1 / 60); r.apply(); root.updateMatrixWorld(true); };

describe("limp bodies", () => {
  it("fall, lie flat on the ground and come to rest", () => { for (const push of [{ x: 0, y: 0, z: -2 }, { x: 3, y: 1, z: 1 }, { x: 0, y: 4, z: 9, tumble: 5 }]) { const f = figure(0.7), r = new Ragdoll(push); run(r, f.root, 6); expect(r.asleep).toBe(true); for (const n of ["pelvis", "Head", "foot_l", "foot_r", "hand_l", "hand_r"]) { const y = f.at(n).y; expect(y).toBeGreaterThan(-0.06); expect(y).toBeLessThan(0.62); } } }, 30000);
  it("go the way they are pushed, whichever way they faced", () => { for (const yaw of [0, 1.2, 3, -2]) { const f = figure(yaw, 10, 20), r = new Ragdoll({ x: 8, y: 2.5, z: 0, tumble: 3 }); run(r, f.root, 4); const p = f.at("pelvis"); expect(p.x - 10).toBeGreaterThan(1.2); expect(Math.abs(p.z - 20)).toBeLessThan(2); } }, 30000);
  it("keep their limbs the same length", () => { const f = figure(), len = (a: string, b: string) => f.at(a).distanceTo(f.at(b)), pairs = [["thigh_l", "calf_l"], ["calf_r", "foot_r"], ["upperarm_l", "lowerarm_l"], ["lowerarm_r", "hand_r"]], before = pairs.map(([a, b]) => len(a, b)); run(new Ragdoll({ x: 4, y: 3, z: 5, tumble: 6 }), f.root, 0.5); pairs.forEach(([a, b], i) => expect(len(a, b)).toBeCloseTo(before[i], 3)); }, 30000);
  it("the skeleton follows the points: hands and feet end up where the points are", () => { const f = figure(0.4), r = new Ragdoll({ x: -3, y: 2, z: 2 }); run(r, f.root, 5); expect(r.where(new THREE.Vector3()).distanceTo(f.at("pelvis"))).toBeLessThan(0.01); }, 30000);
  it("stop at a wall", () => { const f = figure(), r = new Ragdoll({ x: 9, y: 1, z: 0 }, { wall: (x0, _y, _z, x1) => Math.max(x0, x1) > 1.5 }); run(r, f.root, 4); expect(f.at("pelvis").x).toBeLessThan(2); }, 30000);
  it("lie on a platform when there is one", () => { const f = figure(), r = new Ragdoll({ x: 1, y: 0, z: 1 }, { floor: () => 0.5 }); f.holder.position.y = 0.5; f.holder.updateMatrixWorld(true); run(r, f.root, 4); expect(f.at("pelvis").y).toBeGreaterThan(0.45); expect(f.at("pelvis").y).toBeLessThan(1); }, 30000);
  it("hand back to the clips without a jump", () => { const f = figure(1.1, 3, 4), r = new Ragdoll({ x: 2, y: 1, z: 2 }); run(r, f.root, 5); const hips = f.at("pelvis"), s = r.stand(); r.release(); f.holder.position.set(s.x, 0, s.z); f.holder.rotation.y = s.yaw; f.holder.updateMatrixWorld(true); r.undo(); expect(r.blend(1e-6)).toBe(false); f.root.updateMatrixWorld(true); expect(f.at("pelvis").distanceTo(hips)).toBeLessThan(0.02); let done = false; for (let i = 0; i < 60 && !done; i++) { r.undo(); done = r.blend(1 / 60); } expect(done).toBe(true); f.root.updateMatrixWorld(true); expect(f.at("Head").y).toBeGreaterThan(1.4); }, 30000);
});
