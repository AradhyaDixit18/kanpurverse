import { beforeAll, expect, it } from "vitest";
import RAPIER from "@dimforge/rapier3d-compat";
import { advancePedestrian } from "../apps/web/src/game/pedestrianPhysics";
import { createCharacterController } from "../apps/web/src/game/characterPhysics";
import { RoadNet, TrafficSim } from "../apps/web/src/game/trafficSim";

beforeAll(async () => { await RAPIER.init(); });
it("traffic stops short of someone standing in the road and moves on once they step off", () => {
  const net = new RoadNet([{ id: 1, cls: "secondary", w: 7, pts: [[0, 0], [400, 0]], oneway: true }]), sim = new TrafficSim(net, [{ halfW: 0.86, halfL: 1.95, top: 13, accel: 2, heavy: false, slim: false }]), m = sim.movers[0];
  Object.assign(m, { live: true, lane: net.lanes[0], dir: 1, s: 40, off: 0, v: 9, x: 40, z: 0, yaw: Math.PI / 2 }); const person = [{ x: 110, z: 0.2, r: 0.45, v: 0 }];
  for (let i = 0; i < 60 * 12; i++) sim.step(1 / 60, m.x, 0, person); expect(m.x + 1.95).toBeLessThan(110 - 0.45); expect(m.x).toBeGreaterThan(95); const x = m.x; for (let i = 0; i < 60 * 6; i++) sim.step(1 / 60, m.x, 0, []); expect(m.x).toBeGreaterThan(x + 15);
});
it("a pedestrian capsule cannot tunnel through a thin wall", () => {
  const w = new RAPIER.World({ x: 0, y: -18, z: 0 }); w.createCollider(RAPIER.ColliderDesc.cuboid(8, 0.5, 8).setTranslation(0, -0.5, 0)); w.createCollider(RAPIER.ColliderDesc.cuboid(2, 2, 0.05).setTranslation(0, 2, 0));
  const p = w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0.95, -2)); w.createCollider(RAPIER.ColliderDesc.capsule(0.55, 0.35), p); const c = createCharacterController(w); w.step(); let vy = 0; for (let i = 0; i < 120; i++) { const r = advancePedestrian(p, c, { x: 0, y: 0, z: 20 }, vy, 1 / 60); vy = r.verticalSpeed; w.step(); }
  expect(p.translation().z).toBeLessThan(-0.35); expect(p.translation().y).toBeGreaterThan(0.8); w.free();
});
