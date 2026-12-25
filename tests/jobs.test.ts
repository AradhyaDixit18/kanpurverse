import { describe, expect, it } from "vitest";
import { farePay, fareLimit, medal, RACES } from "../apps/web/src/game/jobRules";
import { BUSINESSES, fill } from "../apps/web/src/game/business";
import { flightWorth } from "../apps/web/src/game/stunts";
import { drive, hitChance, lookAhead, newWheel } from "../apps/web/src/game/pursuit";
import { stepDriving, type DriveState } from "../apps/web/src/game/driving";
import { VEHICLE_SPECS } from "@kanpurverse/shared";

describe("work in the street", () => {
  it("a fare pays more for distance, haste, a smooth ride and a run of them", () => { const limit = fareLimit(1000, 16); expect(farePay(1000, limit / 2, limit, 1, 0)).toBeGreaterThan(farePay(400, limit / 2, limit, 1, 0)); expect(farePay(1000, limit, limit, 1, 0)).toBeGreaterThan(farePay(1000, 0, limit, 1, 0)); expect(farePay(1000, 9, limit, 1, 0)).toBeGreaterThan(farePay(1000, 9, limit, 0.3, 0)); expect(farePay(1000, 9, limit, 1, 5)).toBeGreaterThan(farePay(1000, 9, limit, 1, 0)); expect(farePay(300, 0, 50, 0, 0)).toBeGreaterThan(0); });
  it("slow vehicles are given longer", () => { expect(fareLimit(800, 4.5)).toBeGreaterThan(fareLimit(800, 28)); });
  it("races have gates apart from one another and medals in order", () => { for (const r of RACES) { let p = r.start; for (const g of r.gates) { expect(Math.hypot(g[0] - p[0], g[1] - p[1])).toBeGreaterThan(120); p = g; } expect(medal(r, r.par[0] - 1)).toBe(3); expect(medal(r, r.par[1])).toBe(2); expect(medal(r, r.par[2])).toBe(1); expect(medal(r, r.par[2] + 1)).toBe(0); } });
  it("tills fill at their rate and stop when full; every business earns its price back", () => { for (const b of BUSINESSES) { expect(fill(b, 0, 60)).toBe(b.rate); expect(fill(b, b.most - 1, 6000)).toBe(b.most); expect(b.price / b.rate).toBeLessThan(200); } });
  it("a hop over a kerb is worth nothing, a real flight is", () => { expect(flightWorth(0.3, 5)).toBe(0); expect(flightWorth(1.6, 32)).toBeGreaterThan(200); });
});
describe("police drivers", () => {
  const S = VEHICLE_SPECS.policejeep, go = (path: [number, number][], stop: number, seconds: number) => { let d: DriveState = { speed: 0, steer: 0, yaw: 0 }, x = path[0][0], z = path[0][1], far = 0; const w = newWheel(), DT = 1 / 60; for (let i = 0; i < seconds * 60; i++) { const a = lookAhead(path, x, z, 7 + Math.abs(d.speed) * 0.75), o = drive(w, { x, z, yaw: d.yaw, v: d.speed }, a.p, 22, a.bend, a.left < 14 ? stop : 0, DT); d = stepDriving(d, S, { throttle: o.throttle, steer: o.steer, brake: false, handbrake: o.handbrake }, d.speed, DT); x += Math.sin(d.yaw) * d.speed * DT; z += Math.cos(d.yaw) * d.speed * DT; let off = Infinity; for (let k = 0; k + 1 < path.length; k++) { const [ax, az] = path[k], bx = path[k + 1][0] - ax, bz = path[k + 1][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz))); off = Math.min(off, Math.hypot(x - ax - bx * t, z - az - bz * t)); } far = Math.max(far, off); } return { x, z, v: d.speed, far }; };
  it("follow the street round corners and stop short of somebody on foot", () => { const r = go([[0, 0], [0, 80], [70, 80], [70, 160]], 8.5, 40); expect(Math.hypot(r.x - 70, r.z - 160)).toBeLessThan(13); expect(Math.hypot(r.x - 70, r.z - 160)).toBeGreaterThan(4); expect(Math.abs(r.v)).toBeLessThan(1); expect(r.far).toBeLessThan(9); });
  it("back off when they are not getting anywhere", () => { const w = newWheel(); let back = false; for (let i = 0; i < 120; i++) back ||= drive(w, { x: 0, z: 0, yaw: 0, v: 0 }, [0, 50], 20, 0, 0, 1 / 60).throttle < 0; expect(back).toBe(true); });
  it("shoot better up close, worse at somebody running or low", () => { expect(hitChance(0.4, 6, 0, false, false)).toBeGreaterThan(hitChance(0.4, 30, 0, false, false)); expect(hitChance(0.4, 10, 7, false, false)).toBeLessThan(hitChance(0.4, 10, 0, false, false)); expect(hitChance(0.4, 10, 0, false, true)).toBeLessThan(hitChance(0.4, 10, 0, false, false)); });
});
describe("routes made fit to follow", () => {
  it("do not begin by going back, nor overshoot the end", async () => { const { tidy } = await import("../apps/web/src/game/pursuit"); expect(tidy([[-3, 0], [40, 0], [40, 30]], 0, 0)).toEqual([[40, 0], [40, 30]]); expect(tidy([[40, 0], [40, 60], [40, 30]], 0, 0)).toEqual([[40, 0], [40, 30]]); expect(tidy([[10, 0]], 0, 0)).toEqual([[10, 0]]); });
});
