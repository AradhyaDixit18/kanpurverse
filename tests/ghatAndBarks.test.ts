import { describe, it, expect, beforeEach } from "vitest";
import { barkGate, timely } from "../apps/web/src/game/barks";

describe("NPC idle barks", () => {
  beforeEach(() => { barkGate.last = -Infinity; barkGate.recent = []; });
  it("leaves a quiet gap between any two barks on the street", () => {
    expect(barkGate.open(1000)).toBe(true);
    barkGate.said("a", 1000);
    expect(barkGate.open(1000 + barkGate.gapMs - 1)).toBe(false);
    expect(barkGate.open(1000 + barkGate.gapMs)).toBe(true);
  });
  it("does not repeat a line while other lines are unused", () => {
    const pool = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
    barkGate.said("a", 0); barkGate.said("b", 1);
    expect(barkGate.fresh(pool).map(l => l.id)).toEqual(["c", "d"]);
  });
  it("still speaks when every line has been used recently", () => {
    const pool = [{ id: "a" }];
    barkGate.said("a", 0);
    expect(barkGate.fresh(pool)).toEqual(pool);
  });
  it("forgets old lines so the pool comes round again", () => {
    for (const id of ["a", "b", "c", "d"]) barkGate.said(id, 0);
    expect(barkGate.recent).toHaveLength(barkGate.memory);
    expect(barkGate.recent).not.toContain("a");
  });
});

describe("Parmat Ghat dressing", () => {
  it("stone blocks are the same size on every step (texture coordinates in metres)", async () => {
    const { tiledBox } = await import("../apps/web/src/game/Ganga");
    const g = tiledBox(110, 1.2, 0.75, 2.4); const uv = g.getAttribute("uv");
    let maxU = 0, maxV = 0; for (let i = 16; i < 20; i++) { maxU = Math.max(maxU, uv.getX(i)); maxV = Math.max(maxV, uv.getY(i)); } // +z face: width × height
    expect(maxU).toBeCloseTo(110 / 2.4, 5); expect(maxV).toBeCloseTo(1.2 / 2.4, 5);
    let topU = 0, topV = 0; for (let i = 8; i < 12; i++) { topU = Math.max(topU, uv.getX(i)); topV = Math.max(topV, uv.getY(i)); } // +y face: width × depth
    expect(topU).toBeCloseTo(110 / 2.4, 5); expect(topV).toBeCloseTo(0.75 / 2.4, 5);
  });
  it("floating diyas sit on the water in front of the steps, inside the ghat, and are repeatable", async () => {
    const { diyaField, GHAT, ghatToWorld, inPoly } = await import("../apps/web/src/game/Ganga");
    const a = diyaField(), b = diyaField(); expect(a).toEqual(b); expect(a.length).toBeGreaterThan(30);
    const geo = (await import("../apps/web/public/geo/kanpur.json")).default as unknown as { water: { name?: string; pts: [number, number][] }[] };
    const ganga = geo.water.find(w => w.name === "Ganga")!.pts;
    for (const [x, z] of a) { expect(Math.abs(x)).toBeLessThan(GHAT.width / 2); expect(z).toBeGreaterThan(1.5); expect(z).toBeLessThan(18); expect(inPoly(ghatToWorld(x, z), ganga)).toBe(true); }
  });
});
describe("greetings", () => {
  it("nobody is told she is out early in the middle of the night, or wished a lovely evening at noon", () => {
    expect([23.2, 2, 12, 17].map(h => timely("any.greet_morning", h))).toEqual([false, false, false, false]); expect([5, 7.5, 9.9].every(h => timely("any.greet_morning", h))).toBe(true);
    expect([6, 12, 23].some(h => timely("any.greet_evening", h))).toBe(false); expect([17, 20].every(h => timely("any.greet_evening", h))).toBe(true); expect(timely("chai_munna.idle_1", 3)).toBe(true);
  });
});
