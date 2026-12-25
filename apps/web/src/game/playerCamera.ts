/**
 * The camera on foot. It hangs behind one shoulder on a soft arm, comes in when a wall is close and eases back out, closes up over the
 * shoulder to aim, breathes a little with her stride, and shakes when a blow lands. Direction comes straight from the mouse or thumb,
 * so looking about never lags. Pure except for the camera it moves.
 */
import * as THREE from "three";
import { film } from "./skyTexture";
import { Trailer } from "./chaseCamera";

export interface View { /** Point on her the camera hangs from. */ x: number; y: number; z: number; yaw: number; pitch: number; /** Arm length and how far to the right it sits. */ dist: number; shoulder: number; fov: number; speed: number; phase: number; steady: boolean }
/** How far something at the camera's size can go along a direction before it touches the city; null when nothing is in the way. */
export type Probe = (from: THREE.Vector3, way: THREE.Vector3, far: number) => number | null;
const damp = (rate: number, dt: number) => 1 - Math.exp(-dt * rate);
export class ShoulderCamera {
  private at = new THREE.Vector3(); private hang = new Trailer(6); private arm = 4; private side = 0.4; private fresh = true; private trauma = 0; private t = 0; private sway = 0; private way = new THREE.Vector3(); private right = new THREE.Vector3(); private hook = new THREE.Vector3(); private look = new THREE.Vector3();
  /** Distance from her at which the camera ended up. */ gap = 4;
  jolt(k: number) { this.trauma = Math.min(1, this.trauma + k); if (k > 0.24) film.pulse.value = Math.min(1, Math.max(film.pulse.value, k * 1.3)); }
  /** What is left of the last knocks, shaken into a camera that has just been set. */
  rattle(cam: THREE.Camera, dt: number, steady: boolean) { this.trauma = Math.max(0, this.trauma - dt * 1.9); const k = this.trauma * this.trauma; if (k < 1e-4 || steady) return; const n = (a: number) => Math.sin(this.t * a) * 0.6 + Math.sin(this.t * a * 1.7 + 1.3) * 0.4; cam.rotateX(n(39) * 0.02 * k); cam.rotateY(n(47) * 0.018 * k); cam.rotateZ(n(31) * 0.026 * k); }
  /** Forget where it was: after a teleport or when stepping out of a car. */
  reset() { this.fresh = true; }
  update(cam: THREE.PerspectiveCamera, v: View, dt: number, probe: Probe) {
    this.t += dt; if (this.fresh || Math.hypot(this.at.x - v.x, this.at.z - v.z) > 6) { this.hang.reset(); this.arm = v.dist; this.fresh = false; }
    this.at.copy(this.hang.step(v, v.steady ? 60 : 24, v.steady ? 40 : 11, dt) as unknown as THREE.Vector3);
    this.way.set(Math.sin(v.yaw) * Math.cos(v.pitch), Math.sin(v.pitch), Math.cos(v.yaw) * Math.cos(v.pitch)); this.right.set(Math.cos(v.yaw), 0, -Math.sin(v.yaw)); // towards the camera, and to its right
    const wantSide = v.shoulder, wall = probe(this.at, this.right.clone().multiplyScalar(Math.sign(wantSide) || 1), Math.abs(wantSide) + 0.12), side = wall === null ? wantSide : Math.sign(wantSide) * Math.max(0, wall - 0.16); this.side += (side - this.side) * damp(Math.abs(side) < Math.abs(this.side) ? 18 : 7, dt); this.hook.copy(this.at).addScaledVector(this.right, this.side);
    const hit = probe(this.hook, this.way, v.dist + 0.1), want = hit === null ? v.dist : Math.max(0.28, Math.min(v.dist, hit - 0.12)); this.arm = want < this.arm ? Math.max(want, this.arm + (want - this.arm) * damp(34, dt)) : this.arm + (want - this.arm) * damp(4.5, dt); if (hit !== null) this.arm = Math.min(this.arm, Math.max(0.28, hit - 0.04)); this.gap = this.arm;
    cam.position.copy(this.hook).addScaledVector(this.way, this.arm); this.sway += ((v.steady ? 0 : Math.min(1, v.speed / 7)) - this.sway) * damp(5, dt); const s = this.sway; if (s > 0.01) { cam.position.y += Math.sin(v.phase * Math.PI * 4) * 0.014 * s; cam.position.addScaledVector(this.right, Math.sin(v.phase * Math.PI * 2) * 0.012 * s); }
    this.look.copy(cam.position).addScaledVector(this.way, -10); cam.up.set(0, 1, 0); cam.lookAt(this.look);
    this.rattle(cam, dt, v.steady);
    if (Math.abs(cam.fov - v.fov) > 0.03) { cam.fov += (v.fov - cam.fov) * damp(6, dt); cam.updateProjectionMatrix(); }
  }
}
/** One camera for the whole game, so a blow anywhere can shake it. */
export const shoulderCamera = new ShoulderCamera();
