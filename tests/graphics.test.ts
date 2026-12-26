import { guessQuality, withheld, type Device } from "../apps/web/src/game/deviceTier";
import { describe, it, expect } from "vitest";
import { resolveGraphics, sharpest, PRESETS } from "../apps/web/src/game/graphics";

describe("central graphics configuration", () => {
  it("presets scale every renderer knob monotonically", () => {
    const [l, m, h, u] = (["low", "medium", "high", "ultra"] as const).map(q => resolveGraphics(q));
    expect(l.shadows).toBe("low"); expect(l.shadowMap).toBe(1024); expect(l.post).toBe(false); expect(l.ao).toBe("off");
    expect(m.shadowMap).toBeLessThanOrEqual(h.shadowMap); expect(h.shadowMap).toBeLessThanOrEqual(u.shadowMap);
    expect(l.viewDistance).toBeLessThan(m.viewDistance); expect(m.viewDistance).toBeLessThan(h.viewDistance); expect(h.viewDistance).toBeLessThan(u.viewDistance);
    expect(l.traffic).toBeLessThan(m.traffic); expect(l.crowd).toBeLessThan(h.crowd);
    expect(u.dpr[1]).toBeLessThanOrEqual(1.5); // measured Ultra bottleneck: DPR 1.75 + full-res AO
    expect(u.aa).toBe("msaa"); expect(h.ao).toBe("off"); expect(resolveGraphics("high", { ao: "half" }).ao).toBe("half");
  });
  it("advanced overrides change only their own knob and are clamped", () => {
    const base = resolveGraphics("high"); const o = resolveGraphics("high", { shadows: "low", viewDistance: 5000, resScale: 0.1 });
    expect(o.shadows).toBe("low"); expect(o.shadowMap).toBe(1024); expect(o.viewDistance).toBe(1000); expect(o.resScale).toBe(0.5);
    expect(o.aa).toBe(base.aa); expect(o.traffic).toBe(base.traffic);
    expect(o.cameraFar).toBeGreaterThan(o.viewDistance); expect(o.fogNear).toBeLessThan(o.viewDistance);
  });
  it("keeps a phone sharp and a big window affordable", () => {
    const l = resolveGraphics("low"), h = resolveGraphics("high"); expect(sharpest(l, 844, 390, 3)).toBeGreaterThan(1.5); // a phone held sideways
    for (const [w, hh, d] of [[2560, 1440, 1], [1920, 1080, 2], [844, 390, 3]]) for (const g of [l, h]) { const k = sharpest(g, w, hh, d); expect(k).toBeLessThanOrEqual(d); expect(k * k * w * hh).toBeLessThanOrEqual(Math.max(g.pixels * 1e6 * 1.001, 0.25 * w * hh)); }
  });
  it("ambient occlusion is forced off when post-processing is disabled", () => {
    expect(resolveGraphics("ultra", { post: false }).ao).toBe("off");
    expect(resolveGraphics("ultra", { post: false }).post).toBe(false);
  });
  it("effects level drives particles, crowd and traffic", () => {
    const lo = resolveGraphics("ultra", { effects: "low" }); expect(lo.dustScale).toBe(0); expect(lo.traffic).toBe(20); expect(lo.crowd).toBe(12); expect(lo.throng).toBe(42);
    expect(Object.keys(PRESETS)).toEqual(["low", "medium", "high", "ultra"]);
  });
});

describe("vehicle draw distance", () => {
  it("culls whole vehicles beyond a distance tied to the view-distance setting", async () => {
    const { vehicleCullDistance, resolveGraphics } = await import("../apps/web/src/game/graphics");
    expect(vehicleCullDistance(240)).toBe(120); expect(vehicleCullDistance(600)).toBe(240); expect(vehicleCullDistance(1000)).toBe(320);
    for (const q of ["low", "medium", "high", "ultra"] as const) { const g = resolveGraphics(q); const d = vehicleCullDistance(g.viewDistance); expect(d).toBeGreaterThanOrEqual(120); expect(d).toBeLessThan(g.viewDistance); }
  });
});

describe("the first guess at a device", () => {
  const mac: Device = { gpu: "ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)", touch: false, side: 956, cores: 8, memory: 8 };
  it("does not take a Mac for a weak one because its browser keeps the name of the chip, or the number of cores, to itself", () => { expect(guessQuality(mac)).toBe("high"); for (const n of ["Brave", "", "unnamed", "Apple GPU"]) expect(withheld(n), n).toBe(true); expect(withheld(mac.gpu)).toBe(false); expect(guessQuality({ ...mac, gpu: "Apple M (name withheld)", cores: 5, memory: 2 })).toBe("high"); });
  it("starts phones light and unknown desktops in the middle", () => { expect(guessQuality({ gpu: "Apple GPU", touch: true, side: 393, cores: 6, memory: 4 })).toBe("low"); expect(guessQuality({ gpu: "Brave", touch: false, side: 900, cores: 8, memory: 8 })).toBe("medium"); });
});
