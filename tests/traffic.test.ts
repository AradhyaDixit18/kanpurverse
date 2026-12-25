import { describe, expect, it } from "vitest";
import { RoadNet, signalColour, signalJunctions, TrafficSim, type Body } from "../apps/web/src/game/trafficSim";
import type { StreetRoad } from "../apps/web/src/game/cityStreets";

const road = (id: number, pts: [number, number][], w = 10, o: Partial<StreetRoad> = {}): StreetRoad => ({ id, cls: "secondary", w, pts, ...o });
/** A 3 by 3 block of streets, 120 m apart. */
const town = [0, 1, 2].flatMap(i => [road(i, [[0, i * 120], [120, i * 120], [240, i * 120]]), road(10 + i, [[i * 120, 0], [i * 120, 120], [i * 120, 240]], 8)]);
const car: Body = { halfW: 0.86, halfL: 1.95, top: 14, accel: 2.4, heavy: false, slim: false };
const run = (sim: TrafficSim, seconds: number, each?: () => void, obstacles: Parameters<TrafficSim["step"]>[3] = []) => { for (let i = 0; i < seconds * 30; i++) { sim.step(1 / 30, 120, 120, obstacles); each?.(); } };

describe("street traffic", () => {
  it("cuts streets at junctions and knows every way out of them", () => { const net = new RoadNet(town); expect(net.lanes.length).toBe(12); expect(net.exits.get("600,600")!.length).toBe(4); expect(net.lanes.every(l => Math.abs(l.len - 120) < 1e-6)).toBe(true); });
  it("keeps to the left, moves smoothly and never leaves the tarmac", () => {
    const sim = new TrafficSim(new RoadNet(town), Array.from({ length: 6 }, () => car)); const last = sim.movers.map(m => ({ x: 0, z: 0, fresh: -1, yaw: 0, m })); let checked = 0, distance = 0;
    run(sim, 90, () => last.forEach(l => { const m = l.m; if (!m.live) return; if (l.fresh === m.fresh) { const d = Math.hypot(m.x - l.x, m.z - l.z); distance += d; expect(d).toBeLessThan(0.8); } l.x = m.x; l.z = m.z; l.fresh = m.fresh; if (m.bend || m.s < 14 || m.s > m.lane.len - 14) return; const p = sim.net.at(m.lane, m.dir > 0 ? m.s : m.lane.len - m.s), tx = p.tx * m.dir, tz = p.tz * m.dir, right = (m.x - p.x) * -tz + (m.z - p.z) * tx; expect(right).toBeLessThan(-0.5); expect(-right).toBeLessThan(m.lane.w / 2 - 0.4); checked++; }));
    expect(checked).toBeGreaterThan(2000); expect(distance).toBeGreaterThan(1500);
  });
  it("a queue forms behind an obstacle without anyone running into anyone", () => {
    const sim = new TrafficSim(new RoadNet([road(1, [[0, 0], [400, 0]], 7, { oneway: true })]), Array.from({ length: 4 }, () => car)); const wall = [{ x: 330, z: 0, r: 4 }]; sim.movers.forEach((m, i) => Object.assign(m, { live: true, lane: sim.net.lanes[0], dir: 1, s: 20 + i * 22, off: 0, v: 6, x: 20 + i * 22, z: 0, yaw: Math.PI / 2 })); for (let i = 0; i < 40 * 30; i++) { sim.movers.forEach(m => { m.stuck = Math.min(m.stuck, 2); }); sim.step(1 / 30, 200, 0, wall); }
    const xs = sim.movers.map(m => m.x).sort((a, b) => a - b); expect(xs[3]).toBeLessThan(330 - 4 - 1.9); expect(xs[3]).toBeGreaterThan(300); for (let i = 1; i < 4; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThan(3.9);
  });
  it("pulls out round a parked car and comes back to its own side", () => {
    const sim = new TrafficSim(new RoadNet([road(1, [[0, 0], [500, 0]], 10)]), [car]), m = sim.movers[0]; Object.assign(m, { live: true, lane: sim.net.lanes[0], dir: 1, s: 20, off: 2.7, v: 6, x: 20, z: -2.7, yaw: Math.PI / 2 }); const parked = [{ x: 150, z: -3.9, r: 0.95 }]; let widest = -9, closest = 9;
    for (let i = 0; i < 40 * 30 && m.x < 300; i++) { sim.step(1 / 30, m.x, 0, parked); if (Math.abs(m.x - 150) < 1.5) { widest = Math.max(widest, m.z); closest = Math.min(closest, Math.abs(m.z + 3.9)); } } expect(m.x).toBeGreaterThan(290); expect(closest).toBeGreaterThan(0.95 + 0.86); expect(widest).toBeLessThan(1.6); expect(m.z).toBeLessThan(-2.3);
  });
  it("a car passes a cycle rickshaw without touching it", () => {
    const slow: Body = { halfW: 0.55, halfL: 1.3, top: 3, accel: 1.5, heavy: false, slim: true }, sim = new TrafficSim(new RoadNet([road(1, [[0, 0], [900, 0]], 12)]), [car, slow]), [a, b] = sim.movers; Object.assign(a, { live: true, lane: sim.net.lanes[0], dir: 1, s: 20, off: 3.2, v: 6, x: 20, z: -3.2, yaw: Math.PI / 2 }); Object.assign(b, { live: true, lane: sim.net.lanes[0], dir: 1, s: 60, off: 3.6, v: 3, x: 60, z: -3.6, yaw: Math.PI / 2 });
    let passed = false; for (let i = 0; i < 40 * 30 && !passed; i++) { sim.step(1 / 30, a.x, 0, []); const along = Math.abs(a.x - b.x) < 3.2; if (along) expect(Math.abs(a.z - b.z)).toBeGreaterThan(0.86 + 0.55); passed = a.x > b.x + 12; } expect(passed).toBe(true);
  });
  it("signals never show green to crossing streets at once", () => { const s = { x: 0, z: 0, r: 30, axis: 0 }; for (let t = 0; t < 70; t += 0.25) { const a = signalColour(s, 1, 0, t), b = signalColour(s, 0, 1, t); expect(a !== "red" && b !== "red").toBe(false); expect(signalColour(s, -1, 0, t)).toBe(a); } });
  it("a mapped signal gets one post per approach, on the driver's left", () => { const [s] = signalJunctions([[118, 118], [122, 121]], new RoadNet(town)); expect(s.arms!.length).toBe(4); for (const a of s.arms!) { expect(Math.hypot(a.x - 120, a.z - 120)).toBeLessThan(12); expect((a.x - 120) * -a.tz + (a.z - 120) * a.tx).toBeLessThan(-3.5); } });
  it("buses keep to wide streets", () => { const sim = new TrafficSim(new RoadNet([...town, road(50, [[60, 0], [60, 120]], 4)]), [{ ...car, heavy: true, halfL: 5 }]); run(sim, 40, () => { if (sim.movers[0].live) expect(sim.movers[0].lane.w).toBeGreaterThanOrEqual(8.5); }); });
});
