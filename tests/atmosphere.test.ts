import { describe, expect, it } from "vitest";
import { exposureFor, fillAir, HAZE, LiveAir, newAir, skyAt, skyLight, sunAt } from "../apps/web/src/game/atmosphere";
const at = (h: number, haze = HAZE.clear) => { const a = newAir(); fillAir(a, sunAt(h / 24), haze); return a; };
describe("the sky over Kanpur", () => {
  it("raises the sun in the east, carries it through the south and sets it in the west", () => { expect(sunAt(7 / 24)[0]).toBeGreaterThan(0.9); expect(sunAt(12.15 / 24)[2]).toBeGreaterThan(0.2); expect(sunAt(12.15 / 24)[1]).toBeGreaterThan(0.9); expect(sunAt(17 / 24)[0]).toBeLessThan(-0.9); expect(sunAt(0.05)[1]).toBeLessThan(-0.7); expect(Math.hypot(...sunAt(0.4))).toBeCloseTo(1, 6); });
  it("is blue overhead at midday and pale along the horizon", () => { const a = at(15), up = skyAt(a, [0.3, 0.9, -0.3]), low = skyAt(a, [0.02, 0.05, -0.998]); expect(up[2]).toBeGreaterThan(up[0] * 1.8); expect(low[0] + low[1] + low[2]).toBeGreaterThan(up[0] + up[1] + up[2]); expect(low[2] / low[0]).toBeLessThan(up[2] / up[0]); });
  it("turns the sun orange in the evening and leaves it white at noon", () => { const noon = at(12).sunColour, dusk = at(17.7).sunColour; expect(noon[2] / noon[0]).toBeGreaterThan(0.6); expect(dusk[2] / dusk[0]).toBeLessThan(0.35); expect(noon[1]).toBeGreaterThan(dusk[1] * 3); });
  it("keeps every value finite and positive all day, clear or hazy", () => { for (let h = 0; h < 24; h += 0.75) for (const z of [HAZE.clear, HAZE.thick]) { const a = at(h, z); for (const v of a.table) expect(Number.isFinite(v) && v >= 0).toBe(true); expect(exposureFor(a)).toBeGreaterThan(0.6); } }, 30_000);
  it("gives a believable share of light from the sky", () => { const a = at(12), s = skyLight(a), direct = a.sunColour[1] * a.sun[1]; expect(s[1] / direct).toBeGreaterThan(0.1); expect(s[1] / direct).toBeLessThan(0.45); });
  it("follows the sun a few rows at a time and ends on the same sky", () => { const live = new LiveAir(), whole = at(16); expect(live.step(sunAt(15 / 24), HAZE.clear)).toBe(true); let n = 0; while (!live.step(sunAt(16 / 24), HAZE.clear)) n++; expect(n).toBeGreaterThan(3); for (let i = 0; i < whole.table.length; i += 97) expect(live.air.table[i]).toBeCloseTo(whole.table[i], 5); expect(live.step(sunAt(16 / 24), HAZE.clear)).toBe(false); });
  it("goes dark after sunset", () => { expect(skyLight(at(21))[1]).toBeLessThan(0.002); });
});
