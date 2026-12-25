import { describe, expect, it } from "vitest";
import { dividers, lanesIn, STRIP } from "../apps/web/src/game/dividers";
import { StreetNetwork, type StreetRoad } from "../apps/web/src/game/cityStreets";
import { RoadNet } from "../apps/web/src/game/trafficSim";
import { mallHull, mallPillars } from "../apps/web/src/game/mallModel";

/** Two halves of a road running east, traffic on the left: the southern half goes west, the northern one east. */
const pair = (apart: number, w = 13): StreetRoad[] => [{ id: 1, cls: "secondary", w, oneway: true, name: "The Mall Road", pts: [[300, 0], [0, 0]] }, { id: 2, cls: "secondary", w, oneway: true, name: "The Mall Road", pts: [[0, apart], [300, apart]] }];
/** The same, with each half's twin on its right. */
const facing = (apart: number, w = 13): StreetRoad[] => [{ ...pair(apart, w)[0], pts: [[0, 0], [300, 0]] }, { ...pair(apart, w)[1], pts: [[300, apart], [0, apart]] }];

describe("divided roads", () => {
  it("finds the other half on the driver's right and leaves room for the planted strip", () => {
    const s = dividers(facing(10.5)); expect(s.get(1)!.planted).toBe(true); expect(s.get(1)!.right).toBeCloseTo(10.5 / 2 - STRIP, 5); expect(s.get(2)!.right).toBeCloseTo(s.get(1)!.right, 5); expect(lanesIn(13, s.get(1)!.right)).toBe(3);
  });
  it("puts a plain wall where the halves are close, and nothing where they are far apart or on the wrong side", () => {
    expect(dividers(facing(7.6, 7.5)).get(1)!.planted).toBe(false); expect(dividers(facing(22)).size).toBe(0); expect(dividers(pair(10.5)).size).toBe(0);
  });
  it("plants shrubs and lamp posts along the strip, clear of its ends, and makes the barrier solid", () => {
    const roads = facing(10.5), net = new StreetNetwork(roads, []), { shrubs, posts } = net.planting(roads); expect(shrubs.length).toBeGreaterThan(240); expect(posts.length).toBeGreaterThan(8);
    for (const p of [...shrubs, ...posts]) expect(Math.abs(p.z - 5.25)).toBeLessThan(0.6); const t = net.tile("0,0")!; expect(t.solid.length).toBeGreaterThan(1000); expect(t.kerbs.pos.every(Number.isFinite)).toBe(true);
  });
  it("keeps traffic off the strip", () => { const net = new RoadNet(facing(10.5)); expect(net.lanes.every(l => l.right < 4.4)).toBe(true); });
});

describe("Z Square", () => {
  const ring: [number, number][] = [[606.6, -303.1], [635.8, -383.1], [642.9, -405.8], [631.7, -413.5], [628.7, -417.6], [600.7, -428], [598, -421.2], [569.1, -429.4], [536.6, -450.1], [501.8, -392.8], [505.6, -391.4], [499.1, -381.3], [501.8, -353.8], [507.6, -341.7], [515.3, -334.6]];
  const inside = (x: number, z: number, p: [number, number][]) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
  it("can be walked up to under its overhang and into its entrance, and nowhere else", () => {
    const hull = mallHull(ring); expect(inside(570, -370, hull)).toBe(true); expect(inside(545, -330.5, hull)).toBe(false); expect(inside(560, -345, hull)).toBe(true); expect(inside(520, -300, hull)).toBe(false); for (const [x, z] of mallPillars()) expect(inside(x, z, hull)).toBe(false);
  });
});
