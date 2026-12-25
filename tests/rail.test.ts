import { describe, expect, it } from "vitest";
import { along, approaching, consist, lineOf, nearestOn, throughLines, trainAt, type P2, type Service } from "../apps/web/src/game/railTraffic";
const straight = lineOf([[0, 0], [0, 1000], [40, 1400], [200, 2200]] as P2[]);
const express: Service = { line: straight, back: false, stops: [900], speed: 18, halt: 30, gap: 20, lengths: [20.6, 22.8, 22.8, 22.8], start: 0 };
describe("railway lines and timetable", () => {
  it("joins rails that run on and refuses to double back at a switch", () => {
    const lines = throughLines([{ id: 1, pts: [[0, 0], [100, 0]] }, { id: 2, pts: [[200, 5], [100, 0]] }, { id: 3, pts: [[100, 0], [30, 20]] }, { id: 4, pts: [[0, 4], [90, 4]] }], 2);
    expect(lines[0].ids.sort()).toEqual([1, 2]); expect(lines[0].length).toBeCloseTo(100 + Math.hypot(100, 5), 3); expect(lines[1].ids).toHaveLength(1);
  });
  it("starts, stops at the station and leaves without a jump in position or speed", () => {
    let last = trainAt(express, 0)!, halted = 0; for (let t = 0.1; t < 160; t += 0.1) { const q = trainAt(express, t); if (!q) break; expect(Math.abs(q.s - last.s)).toBeLessThan(1.9); expect(Math.abs(q.v - last.v)).toBeLessThan(0.2); if (q.halted) { halted += 0.1; expect(q.s).toBeCloseTo(900, 6); } last = q; } expect(halted).toBeGreaterThan(29); expect(halted).toBeLessThan(31);
  });
  it("keeps every coach on the rails, coupled and facing forwards, in both directions", () => {
    for (const back of [false, true]) { const sv = { ...express, back }; for (const s of [200, 1000, 1300, 1700]) { const c = consist(sv, s); expect(c).toHaveLength(4); c.forEach((v, i) => { expect(nearestOn(straight, v.x, v.z).d).toBeLessThan(0.6); if (i) { const d = Math.hypot(v.x - c[i - 1].x, v.z - c[i - 1].z); expect(d).toBeGreaterThan(20.5); expect(d).toBeLessThan(23); expect((c[i - 1].x - v.x) * Math.sin(v.yaw) + (c[i - 1].z - v.z) * Math.cos(v.yaw)).toBeGreaterThan(20); } }); } }
  });
  it("closes a level crossing before the train arrives and opens it after the last coach", () => { const s = 500; let first = -1, gone = -1, through = -1; for (let t = 0; t < 150; t += 0.25) { const near = approaching(express, s, t), q = trainAt(express, t)!; if (near && first < 0) first = t; if (!near && first >= 0 && gone < 0) gone = t; if (through < 0 && q && q.s + 44.5 > s) through = t; } expect(through - first).toBeGreaterThan(6); expect(gone).toBeGreaterThan(through); });
  it("reads positions along a line", () => { expect(along(straight, 500)).toMatchObject({ x: 0, z: 500 }); expect(nearestOn(straight, 3, 250)).toEqual({ s: 250, d: 3 }); });
});
