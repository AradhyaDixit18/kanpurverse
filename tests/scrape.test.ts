import { beforeAll, describe, expect, it } from "vitest";
import RAPIER from "@dimforge/rapier3d-compat";
import { applyVehicleMotion, EDGE, scrape, stepDriving, type DriveState } from "../apps/web/src/game/driving";
import { readFileSync } from "node:fs";
import { setGeo, unpackOutlines, type GeoData } from "../apps/web/src/game/roads";
import { buildTile, cityWorld } from "../apps/web/src/game/cityTile";
import { dividers } from "../apps/web/src/game/dividers";
import { along } from "../apps/web/src/game/cityStreets";
import { SPECS } from "../apps/web/src/game/vehicleSpecs";
import type { VehicleKind } from "@kanpurverse/shared";

beforeAll(async () => { await RAPIER.init(); });
const DT = 1 / 60, shell = (s: readonly number[]) => RAPIER.ColliderDesc.roundCuboid(s[0] / 2 - EDGE, s[1] / 2 - EDGE, s[2] / 2 - EDGE, EDGE);
/** `secs` on the throttle against a long wall on the left of the way north, nosed into it by `angle`; how fast it goes along the wall in the end, and how far it is turned from it. */
function against(kind: VehicleKind, angle: number, secs: number, o: { helped?: boolean; steer?: number; from?: number; throttle?: number } = {}) {
  const spec = SPECS[kind], world = new RAPIER.World({ x: 0, y: -18, z: 0 }); world.timestep = DT;
  try {
    world.createCollider(RAPIER.ColliderDesc.cuboid(300, 1, 300).setTranslation(0, -1, 0)); world.createCollider(RAPIER.ColliderDesc.cuboid(0.2, 1, 280).setTranslation(3, 1, 0));
    const way = o.throttle && o.throttle < 0 ? -1 : 1, car = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, spec.size[1] / 2 + 0.05, 0).enabledRotations(false, true, false).setCcdEnabled(true));
    world.createCollider(shell(spec.size).setMass(900).setFriction(0).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min).setRestitution(0), car);
    let s: DriveState = { speed: (o.from ?? 0) * way, steer: 0, yaw: way > 0 ? angle : Math.PI + angle };
    for (let i = 0; i < secs / DT; i++) {
      const v = car.linvel(); let ahead = v.x * Math.sin(s.yaw) + v.z * Math.cos(s.yaw); if (i === 0) ahead = s.speed; else if (o.helped !== false) { const turn = scrape(s, ahead, v.x * Math.cos(s.yaw) - v.z * Math.sin(s.yaw), DT); if (turn) { s.yaw += turn; ahead = v.x * Math.sin(s.yaw) + v.z * Math.cos(s.yaw); } }
      s = stepDriving(s, spec, { throttle: o.throttle ?? 1, steer: o.steer ?? 0, brake: false }, ahead, DT); applyVehicleMotion(car, s); world.step();
    }
    const v = car.linvel(); return { along: Math.abs(v.z), off: s.yaw, x: car.translation().x };
  } finally { world.free(); }
}
describe("a car against a wall", () => {
  it("used to stand there with its wheels spinning, and now runs along it", () => { expect(against("hatchback", 0.42, 6, { helped: false }).along).toBeLessThan(2.2); const r = against("hatchback", 0.42, 6); expect(r.along).toBeGreaterThan(6); expect(Math.abs(r.off)).toBeLessThan(0.12); expect(r.x).toBeLessThan(2.4); });
  it("so does everything else on wheels, and at speed most of the speed is kept", () => { for (const k of ["auto", "bus", "scooter", "erickshaw", "suv"] as const) expect(against(k, 0.35, 8).along).toBeGreaterThan(k === "bus" || k === "erickshaw" ? 3 : 5); expect(against("hatchback", 0.2, 1.2, { from: 16, throttle: 0.2 }).along).toBeGreaterThan(11); });
  it("holds when she steers into it, lets go when she steers away, and works backwards too", () => { expect(against("hatchback", 0.3, 5, { steer: -0.5 }).along).toBeGreaterThan(2); const r = against("hatchback", 0.3, 4, { steer: 0.6 }); expect(r.x).toBeLessThan(0.5); expect(against("hatchback", 0.3, 5, { throttle: -1 }).along).toBeGreaterThan(2); });
  it("head on it stays where it is", () => { const r = against("hatchback", Math.PI / 2, 4); expect(r.along).toBeLessThan(0.3); expect(r.off).toBeCloseTo(Math.PI / 2, 1); });
  it("nothing is turned that nothing pushes, not even in a slide", () => { expect(scrape({ speed: 12, slip: 3 }, 12, 3, DT)).toBe(0); expect(scrape({ speed: 0, slip: 0 }, 0, 0, DT)).toBe(0); });
});
describe("the planted divider of The Mall", () => {
  it("lets a car that has run into it carry on, wherever that happens", () => {
    const g = JSON.parse(readFileSync("apps/web/public/geo/kanpur.json", "utf8")) as GeoData; g.outlines = unpackOutlines(JSON.parse(readFileSync("apps/web/public/geo/buildings.json", "utf8"))); setGeo(g); const city = cityWorld(g), world = new RAPIER.World({ x: 0, y: -18, z: 0 }), spec = SPECS.hatchback; world.timestep = DT;
    try {
      world.createCollider(RAPIER.ColliderDesc.cuboid(5000, 1, 5000).setTranslation(0, -1, 0)); const fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
      for (const k of ["0,-2", "1,-2", "2,-2"]) for (const h of buildTile(city, k, false, 32).hull) world.createCollider(RAPIER.ColliderDesc.trimesh(h.tris, Uint32Array.from({ length: h.tris.length / 3 }, (_, i) => i), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES), fixed); world.step();
      const share = dividers(g.roads), speeds: number[] = [], low: number[] = [];
      for (const r of g.roads.filter(q => q.oneway && q.w >= 9 && /Mall Road/.test(q.name ?? "") && share.get(q.id)?.right)) { const right = share.get(r.id)!.right, len = r.pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - r.pts[i][0], p[1] - r.pts[i][1]), 0);
        for (let q = 12; q < len - 60; q += 61) for (const angle of [0.15, 0.3]) { const p = along(r.pts, q); if (p.x < 60 || p.x > 560 || p.z < -440 || p.z > -270) continue; const off = right - 2.2;
          const car = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x - p.tz * off, spec.size[1] / 2 + 0.05, p.z + p.tx * off).enabledRotations(false, true, false).setCcdEnabled(true)); world.createCollider(shell(spec.size).setMass(900).setFriction(0).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min).setRestitution(0), car); let s: DriveState = { speed: 10, steer: 0, yaw: Math.atan2(p.tx, p.tz) - angle };
          for (let i = 0; i < 300; i++) { const v = car.linvel(); let ahead = i ? v.x * Math.sin(s.yaw) + v.z * Math.cos(s.yaw) : 10; const turn = i ? scrape(s, ahead, v.x * Math.cos(s.yaw) - v.z * Math.sin(s.yaw), DT) : 0; if (turn) { s.yaw += turn; ahead = v.x * Math.sin(s.yaw) + v.z * Math.cos(s.yaw); } s = stepDriving(s, spec, { throttle: 1, steer: 0, brake: false }, ahead, DT); applyVehicleMotion(car, s); world.step(); }
          const v = car.linvel(); speeds.push(Math.hypot(v.x, v.z)); low.push(car.translation().y); world.removeRigidBody(car); } }
      speeds.sort((a, b) => a - b); expect(speeds.length).toBeGreaterThan(14); expect(speeds[Math.floor(speeds.length / 2)]).toBeGreaterThan(15); expect(speeds.filter(v => v < 2).length / speeds.length).toBeLessThan(0.2); expect(Math.min(...low)).toBeGreaterThan(0.6); // a few stop at the end of the divider or at a post, as they should
    } finally { world.free(); }
  }, 60000);
});
