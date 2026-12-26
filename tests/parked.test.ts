import { describe, expect, it } from "vitest";
import { VEHICLE_SPECS, type VehicleSnapshot } from "@kanpurverse/shared";
import { parkedBoxes, pastCars, roundCars, type Box, type Round } from "../apps/web/src/game/parked";

const car = (x: number, z: number, yaw: number, kind: VehicleSnapshot["kind"] = "hatchback", driver?: string): VehicleSnapshot => ({ id: kind + x, kind, p: [x, VEHICLE_SPECS[kind].size[1] / 2 + 0.05, z], q: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], v: 0, driver } as VehicleSnapshot);
const inside = (b: Box, x: number, z: number, gap = 0) => { const dx = x - b.x, dz = z - b.z; return Math.abs(dx * b.cos - dz * b.sin) < b.w + gap && Math.abs(dx * b.sin + dz * b.cos) < b.l + gap; };

describe("vehicles left where people walk", () => {
  it("counts what stands on three or four wheels with nobody at the wheel", () => {
    const all = { a: car(0, 0, 0), b: car(9, 0, 0, "scooter"), c: car(20, 0, 0, "sedan", "solo"), d: car(40, 0, 0, "auto") }, boxes = parkedBoxes(all); expect(boxes.length).toBe(2); expect(parkedBoxes(all)).toBe(boxes);
    expect(boxes[0].top).toBeCloseTo(VEHICLE_SPECS.hatchback.size[1] + 0.05, 2);
  });
  it("lets nobody stand in a car", () => {
    for (const yaw of [0, 0.7, 1.9, -2.6]) { const [b] = parkedBoxes({ a: car(3, 4, yaw) }); for (const [ox, oz] of [[0.1, 0.2], [-0.5, 1.2], [0.4, -1.6]]) { let x = 3 + ox, z = 4 + oz, n = 0; for (; n < 200; n++) { const r = roundCars([b], x, z, 0, 0); if (!r) break; expect(r.out).toBe(true); x += r.x * 0.02; z += r.z * 0.02; } expect(inside(b, x, z)).toBe(false); expect(n * 0.02).toBeLessThan(2.6); } }
  });
  it("takes a walker round it, whichever way it stands, and on along his way", () => {
    for (const kind of ["hatchback", "auto", "bus"] as const) for (const yaw of [0, 0.4, 1.57, 2.4, -0.9]) for (const off of [-0.8, -0.2, 0.05, 0.6]) {
      const [b] = parkedBoxes({ a: car(0, 0, yaw, kind) }), mind: Round = { box: null, turn: 0, free: 0 }; let x = off, z = -11; const lane = off; let cut = false;
      for (let i = 0; i < 2600 && z < 14; i++) { const tz = z + 2.2, L = Math.hypot(lane - x, tz - z), v = { x: (lane - x) / L, z: (tz - z) / L }, r = roundCars([b], x, z, v.x, v.z, mind), g = r ?? v; x += g.x * 1.3 / 60; z += g.z * 1.3 / 60; if (inside(b, x, z)) cut = true; }
      expect(cut, `through the ${kind} at ${yaw}, ${off}`).toBe(false); expect(z, `stuck at a ${kind}, ${yaw}, ${off}`).toBeGreaterThan(13.9); expect(Math.abs(x - lane)).toBeLessThan(0.6);
    }
  });
  it("leaves everyone else alone", () => { const boxes = parkedBoxes({ a: car(0, 0, 0) }); expect(roundCars(boxes, 4, 0, 0, 1)).toBeNull(); expect(roundCars(boxes, 0, -8, 0, 1)).toBeNull(); expect(roundCars(boxes, 0, -4, 0, -1)).toBeNull(); });
  it("lifts the camera over a car and stops it short of a bus", () => {
    const boxes = parkedBoxes({ a: car(0, 1.7, Math.PI / 2) }), at = { x: 0, y: 1.5, z: 0 }, p = pastCars(boxes, at.x, at.y, at.z, 0, 0, 3.6); expect(p.dist).toBe(3.6); expect(p.lift).toBeGreaterThan(0.15); expect(p.lift).toBeLessThan(0.76);
    const edge = 1.7 - VEHICLE_SPECS.hatchback.size[0] / 2; expect(1.5 + edge * Math.tan(p.lift)).toBeGreaterThan(VEHICLE_SPECS.hatchback.size[1] + 0.05);
    expect(pastCars(boxes, 0, 1.5, 0, Math.PI, 0.16, 3.6)).toEqual({ lift: 0, dist: 3.6 });
    const bus = parkedBoxes({ a: car(0, 4, Math.PI / 2, "bus") }), q = pastCars(bus, 0, 1.5, 0, 0, 0.16, 3.6); expect(q.lift).toBe(0); expect(q.dist).toBeLessThan(4 - VEHICLE_SPECS.bus.size[0] / 2); expect(q.dist).toBeGreaterThan(0.89);
  });
});
