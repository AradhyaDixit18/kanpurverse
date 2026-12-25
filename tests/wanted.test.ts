import { describe, expect, it } from "vitest";
import { commit, CRIMES, EVADE, fading, force, newWanted, SEARCH, setStars, STAR_HEAT, stepWanted, type Crime } from "../apps/web/src/game/wanted";

describe("wanted level", () => {
  it("starts clean and gives every offence at least its stars, more when an officer watches", () => {
    for (const c of Object.keys(CRIMES) as Crime[]) for (const watched of [false, true]) { const w = newWanted(); expect(w.stars).toBe(0); expect(commit(w, c, 3, 4, watched)).toBe(true); expect(w.stars).toBeGreaterThanOrEqual(watched ? CRIMES[c].watched : CRIMES[c].least); expect([w.x, w.z]).toEqual([3, 4]); }
    const seen = newWanted(), told = newWanted(); commit(seen, "murder", 0, 0, true); commit(told, "murder", 0, 0, false); expect(seen.stars).toBeGreaterThan(told.stars);
  });
  it("climbs to five with a long spree and never past it", () => { const w = newWanted(); for (let i = 0; i < 40; i++) commit(w, "officerDown", 0, 0, true); expect(w.stars).toBe(5); for (let i = 0; i < 40; i++) commit(w, "blast", 0, 0, true); expect(w.stars).toBe(5); });
  it("never drops because of a smaller offence", () => { const w = newWanted(); setStars(w, 4); commit(w, "shots", 0, 0, false); expect(w.stars).toBe(4); });
  it("does not cool while she is seen", () => { const w = newWanted(); commit(w, "theft", 0, 0, true); for (let i = 0; i < 6000; i++) expect(stepWanted(w, 1 / 60, true, i * 0.1, 0)).toBeNull(); expect(w.stars).toBe(1); expect(w.x).toBeCloseTo(599.9); });
  it("is lost sooner outside the circle than hiding inside it, and later with more stars", () => {
    const time = (stars: number, x: number) => { const w = newWanted(); setStars(w, stars, 0, 0); let t = 0; while (stepWanted(w, 1 / 60, false, x, 0) === null) t += 1 / 60; expect(w.stars).toBe(0); return t; };
    for (let s = 1; s <= 5; s++) { expect(time(s, SEARCH[s] + 5)).toBeLessThan(time(s, 5)); if (s > 1) expect(time(s, 5)).toBeGreaterThan(time(s - 1, 5)); expect(time(s, 5)).toBeLessThan(EVADE[s] * 1.3); }
  });
  it("being spotted starts the clock again", () => { const w = newWanted(); setStars(w, 2, 0, 0); for (let i = 0; i < 600; i++) stepWanted(w, 1 / 60, false, 0, 0); expect(fading(w)).toBeGreaterThan(0.2); stepWanted(w, 1 / 60, true, 9, 9); expect(fading(w)).toBe(0); expect([w.x, w.z]).toEqual([9, 9]); });
  it("sends more, and worse, for every star, and fewer to small devices", () => { for (let s = 1; s <= 5; s++) { const f = force(s), g = force(s - 1), small = force(s, true); expect(f.men).toBeGreaterThanOrEqual(g.men); expect(f.cars).toBeGreaterThanOrEqual(g.cars); expect(small.men).toBeLessThanOrEqual(4); expect(small.cars).toBeLessThanOrEqual(3); expect(small.men).toBeGreaterThan(0); } expect(force(1).arms).toBe("lathi"); expect(force(3).chopper).toBe(true); expect(force(2).chopper).toBe(false); });
  it("heat steps are in order", () => { for (let i = 1; i < STAR_HEAT.length; i++) expect(STAR_HEAT[i]).toBeGreaterThan(STAR_HEAT[i - 1]); });
});
