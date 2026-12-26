import { describe, expect, it } from "vitest";
import { MEND, mend } from "../apps/web/src/game/playerStatus";

describe("bruises", () => {
  it("heal after a while, slowly, and only so far", () => {
    expect(mend(20, MEND.after - 0.1, 0.1)).toBe(0); let h = 20, t = 0; while (h < MEND.upTo && t < 120) { h += mend(h, MEND.after + t, 0.1); t += 0.1; }
    expect(h).toBeCloseTo(MEND.upTo, 5); expect(t).toBeGreaterThan(12); expect(t).toBeLessThan(40); expect(mend(MEND.upTo, 99, 1)).toBe(0); expect(mend(85, 99, 1)).toBe(0);
  });
  it("nobody comes back from nothing", () => { expect(mend(0, 99, 1)).toBe(0); });
});
