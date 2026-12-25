import { describe, expect, it } from "vitest";
import { RoadNet, signalColour, TrafficSim, type Body } from "../apps/web/src/game/trafficSim";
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
  it("signals never show green to crossing streets at once", () => { const s = { x: 0, z: 0, r: 30, axis: 0 }; for (let t = 0; t < 70; t += 0.25) { const a = signalColour(s, 1, 0, t), b = signalColour(s, 0, 1, t); expect(a !== "red" && b !== "red").toBe(false); expect(signalColour(s, -1, 0, t)).toBe(a); } });
  it("buses keep to wide streets", () => { const sim = new TrafficSim(new RoadNet([...town, road(50, [[60, 0], [60, 120]], 4)]), [{ ...car, heavy: true, halfL: 5 }]); run(sim, 40, () => { if (sim.movers[0].live) expect(sim.movers[0].lane.w).toBeGreaterThanOrEqual(8.5); }); });
});
