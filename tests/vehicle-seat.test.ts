import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { vehicleSeatPose, vehicleSeats, vehicleLocalToWorld, vehicleExitCandidates, VEHICLE_SPECS, type VehicleKind } from "../packages/shared/src/index";
import { makeBones } from "../apps/web/src/game/proceduralHuman";
import { Sitter } from "../apps/web/src/game/seating";

const KINDS = Object.keys(VEHICLE_SPECS) as VehicleKind[];
for (const kind of KINDS) {
  it(`${kind}: driver/passenger roots occupy distinct valid parts of the chassis`, () => {
    const driver = vehicleSeatPose(kind, "driver"), passenger = vehicleSeatPose(kind, "passenger"); const [w, , l] = VEHICLE_SPECS[kind].size;
    expect(new THREE.Vector3(...driver.p).distanceTo(new THREE.Vector3(...passenger.p))).toBeGreaterThan(0.35);
    for (const pose of [driver, passenger]) { expect(pose.p.every(Number.isFinite)).toBe(true); expect(Math.abs(pose.p[0]) + 0.24 * pose.scale).toBeLessThan(w / 2); expect(Math.abs(pose.p[2])).toBeLessThan(l / 2); }
  });
  it(`${kind}: both seat roots follow the real chassis quaternion without independent interpolation`, () => {
    for (const yaw of [-Math.PI, -Math.PI / 2, 0, Math.PI / 2, Math.PI]) for (const seat of ["driver", "passenger"] as const) {
      const local = vehicleSeatPose(kind, seat).p, origin = [476, 1, -330], expected = new THREE.Vector3(...local).applyQuaternion(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)).add(new THREE.Vector3(...origin));
      vehicleLocalToWorld(origin, yaw, local).forEach((value, i) => expect(value).toBeCloseTo(expected.getComponent(i), 8));
    }
  });
  it(`${kind}: the driver's hands reach the controls and the feet the pedals`, () => {
    const { p, scale, hold } = vehicleSeatPose(kind, "driver"), root = new THREE.Group(); root.position.set(...p); root.scale.setScalar(scale); root.add(makeBones()[0]); const pelvis = root.getObjectByName("pelvis")!; pelvis.position.y = 0.55; new Sitter(root).apply(hold);
    const at = (n: string) => root.getObjectByName(n)!.getWorldPosition(new THREE.Vector3());
    for (const [i, side] of ["l", "r"].entries()) { const grip = root.localToWorld(new THREE.Vector3(...hold.hands![i])), foot = root.localToWorld(new THREE.Vector3(...hold.feet[i])); expect(at("hand_" + side).distanceTo(grip)).toBeLessThan(0.13); expect(at("foot_" + side).distanceTo(foot)).toBeLessThan(0.04); expect(at("Head").y).toBeGreaterThan(at("hand_" + side).y); }
  });
}
it("holding a seat for many frames does not tip anyone over", () => {
  const { hold } = vehicleSeatPose("sportbike", "driver"), root = new THREE.Group(); root.add(makeBones()[0]); root.getObjectByName("pelvis")!.position.y = 0.55; const sit = new Sitter(root); sit.apply(hold); const head = root.getObjectByName("Head")!.getWorldPosition(new THREE.Vector3()); for (let i = 0; i < 200; i++) sit.apply(hold); expect(root.getObjectByName("Head")!.getWorldPosition(new THREE.Vector3()).distanceTo(head)).toBeLessThan(1e-4);
});
describe("India drives on the left", () => {
  it("puts every car's driver on the right and lets them out on that side", () => { for (const kind of KINDS.filter(k => ["car", "heavy"].includes(VEHICLE_SPECS[k].cls))) { expect(vehicleSeats(kind).driver.seat[0]).toBeLessThan(0); expect(vehicleExitCandidates(kind, [0, 1, 0], [0, 0, 0, 1], "driver")[0][0]).toBeLessThan(0); } });
  it("gets off a motorcycle on its left", () => { expect(vehicleExitCandidates("bike", [0, 1, 0], [0, 0, 0, 1], "driver")[0][0]).toBeGreaterThan(0); });
});
