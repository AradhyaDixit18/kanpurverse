import { describe, expect, it } from "vitest";
import { judge, newPace } from "../apps/web/src/game/Pace";

/** Two-second windows on a machine that needs `ms(scale)` for a picture. Returns the seconds until it runs well, and what was asked for. */
function play(ms: (scale: number) => number, windows = 30) { const p = newPace(1.35), asks: number[] = []; let good = -1; for (let i = 0; i < windows; i++) { const mid = ms(p.scale); if (mid <= 21 && good < 0) good = i * 2; if (mid > 21) good = -1; if (judge(p, { mid, late: mid > 21 ? 0.9 : mid > 17 ? 0.2 : 0.01 }, 0.75, 1.35) === "lower") asks.push(i * 2); } return { good, asks, scale: p.scale }; }
describe("keeping play smooth", () => {
  it("a card with too many pixels gets fewer within ten seconds when the picture crawls", () => { const r = play(s => 6 + 15 * s * s); expect(r.good).toBeGreaterThanOrEqual(0); expect(r.good).toBeLessThan(12); expect(r.asks).toHaveLength(0); });
  it("a little too slow is put right in small steps", () => { const r = play(s => 9 + 7.6 * s * s); expect(r.scale).toBeGreaterThan(1.05); expect(r.good).toBeLessThan(14); });
  it("when fewer pixels do not help it goes back and asks for lighter graphics", () => { const r = play(() => 46); expect(r.scale).toBeCloseTo(1.35, 2); expect(r.asks.length).toBeGreaterThan(0); expect(r.asks[0]).toBeLessThan(20); });
  it("finds the sharpest picture a machine can keep up with and stays there", () => {
    const p = newPace(1.5), scales: number[] = []; for (let i = 0; i < 150; i++) { const mid = 9 + 7.6 * p.scale * p.scale; judge(p, { mid, late: mid > 21 ? 0.9 : mid > 17.2 ? 0.2 : 0.01 }, 0.7, 1.5); scales.push(p.scale); }
    const changes = scales.filter((s, i) => i > 0 && Math.abs(s - scales[i - 1]) > 0.001).length; expect(changes).toBeLessThan(9); expect(scales[149]).toBeGreaterThan(0.95);
  });
  it("leaves a machine that keeps up alone", () => { const r = play(() => 16.6); expect(r.scale).toBe(1.35); expect(r.asks).toHaveLength(0); });
});
