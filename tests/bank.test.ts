import { describe, expect, it } from "vitest";
import { EARLY, MOTORS, RATE, RECIPES, sound } from "../apps/web/src/audio/bank";
import { barSeed, phrase, pitch, STATIONS } from "../apps/web/src/audio/radio";
import { revs } from "../apps/web/src/audio/sfx";

describe("the sound bank", () => {
  it("every sound is finite, audible and not too loud", () => { for (const k of Object.keys(RECIPES)) { const b = sound(k); let m = 0; for (const v of b) { if (!Number.isFinite(v)) throw new Error(k); m = Math.max(m, Math.abs(v)); } expect(m, k).toBeLessThan(1.05); expect(m, k).toBeGreaterThan(0.3); expect(b.length / RATE, k).toBeLessThan(9); } }, 60000);
  it("what goes round has no seam", () => { for (const k of [...Object.keys(MOTORS).map(m => "motor." + m), "walla", "rumble", "rain", "gale", "heli", "squeal"]) { const b = sound(k); let step = 0; for (let i = 1; i < b.length; i++) step = Math.max(step, Math.abs(b[i] - b[i - 1])); expect(Math.abs(b[0] - b[b.length - 1]), k).toBeLessThanOrEqual(step * 1.05); } }, 60000);
  it("what is made at the loading screen exists", () => { for (const k of EARLY) expect(RECIPES[k]).toBeTruthy(); });
  it("engines rise with speed inside a gear and drop at the change", () => { const v = { idle: 0.6, top: 3, gear: 8 }; expect(revs(v, 7, 1)).toBeGreaterThan(revs(v, 2, 1)); expect(revs(v, 8.1, 1)).toBeLessThan(revs(v, 7.9, 1)); expect(revs(v, 0, 0)).toBeCloseTo(0.6); });
});
describe("the radio", () => {
  it("drum rows are sixteen steps, and every instrument is in the bank", () => { for (const s of STATIONS) { for (const set of s.drums) for (const [k, row] of Object.entries(set)) { expect(row).toHaveLength(16); expect(RECIPES[k], k).toBeTruthy(); } expect(RECIPES[s.lead]).toBeTruthy(); } expect(new Set(STATIONS.map(s => s.id)).size).toBe(STATIONS.length); });
  it("a phrase stays in its scale, does not run off, and comes home", () => { for (const s of STATIONS) for (let i = 0; i < 40; i++) { const p = phrase(s, i * 31 + s.seed, 2); expect(p[p.length - 1].degree).toBe(2); let last = -1; for (const n of p) { expect(n.step).toBeGreaterThan(last); last = n.step; expect(n.long).toBeGreaterThan(0); expect(s.scale).toContain((((pitch(s, n.degree) - s.key) % 12) + 12) % 12); expect(Math.abs(n.degree - 2)).toBeLessThan(s.scale.length + 3); } } });
  it("the same bar comes back, so there is a tune to remember", () => { for (const s of STATIONS) { expect(barSeed(s, 0)).toBe(barSeed(s, 4)); expect(barSeed(s, 0)).toBe(barSeed(s, 12)); expect(barSeed(s, 0)).not.toBe(barSeed(s, 8)); expect(barSeed(s, 8)).not.toBe(barSeed(s, 24)); } });
});
