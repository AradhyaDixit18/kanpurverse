import { describe, expect, it } from "vitest";
import { STEPS, MISSIONS, STORY_CHAPTERS, stepOf, SPEAKERS, NPCS, item } from "@kanpurverse/shared";
import { behind, cornerSpeed, newQuarry, newWatch, notice, onTrail, stepRunaway, stepRunner, stepWatch, trail } from "../apps/web/src/game/chase";
import { bowl, bowled, flight, judgeShot, newScore, result, roll, strike, SWING } from "../apps/web/src/game/streetCricket";

const long = trail([[0, 0], [0, 400], [300, 400], [300, 900]]);
/** Somebody following along the same route at a steady speed. */
function follow(step: typeof stepRunner, speed: number, seconds: number, start = -10) { const q = newQuarry(); let me = start, t = 0; for (; t < seconds && q.state !== "caught" && q.state !== "lost"; t += 1 / 60) { me += speed / 60; step(q, long, Math.max(0, q.s - me), 1 / 60); } return { q, t }; }

describe("chases", () => {
  it("takes doubling back out of a route and rounds its corners", () => {
    const l = trail([[0, 0], [0, 0], [10, 0], [20, 0], [10, 0], [10, 30]]); expect(l.pts).toEqual([[0, 0], [10, 0], [10, 30]]);
    const p = onTrail(long, 400, 6); expect(p.x).toBeGreaterThan(0.5); expect(p.z).toBeLessThan(399.5); expect(onTrail(long, 100, 4, 2).x).toBeCloseTo(2, 5);
    expect(cornerSpeed(long, 392, 12, 9)).toBeLessThan(12); expect(cornerSpeed(long, 100, 12, 9)).toBe(60);
  });
  it("lets a sprinter catch a runner, but not someone strolling after him", () => {
    const fast = follow(stepRunner, 7.4, 90); expect(fast.q.state).toBe("caught"); expect(fast.t).toBeGreaterThan(6); expect(follow(stepRunner, 5.6, 120).q.state).toBe("caught"); expect(follow(stepRunner, 2, 120).q.state).toBe("lost");
  });
  it("wears a runaway car down only while somebody stays close", () => {
    const near = follow(stepRunaway, 16, 120, -14); expect(near.q.state).toBe("caught"); expect(near.t).toBeGreaterThan(7); const far = follow(stepRunaway, 3, 90, -40); expect(far.q.state).not.toBe("caught"); expect(far.q.hold).toBeLessThan(0.2);
  });
  it("starts running only when she comes near", () => { const q = newQuarry(); stepRunner(q, long, 40, 0.1); expect(q.state).toBe("waiting"); stepRunner(q, long, 12, 0.1); expect(q.state).toBe("away"); });
});

describe("watchmen", () => {
  it("walk their beat, turn round at the ends and stay on it", () => { const w = newWatch([0, 0], [0, 10]); let far = 0, back = false; for (let t = 0; t < 40; t += 1 / 30) { stepWatch(w, 1 / 30); far = Math.max(far, w.z); if (far > 9.9 && w.z < 1) back = true; expect(w.x).toBe(0); expect(w.z).toBeGreaterThanOrEqual(0); expect(w.z).toBeLessThanOrEqual(10); } expect(far).toBeGreaterThan(9.9); expect(back).toBe(true); });
  it("see ahead, hear running, and miss someone creeping behind them or behind a wall", () => {
    const w = newWatch([0, 0], [0, 10]); expect(notice(w, 0, 12, false, 0, true)).toBeGreaterThan(0.4); expect(notice(w, 0, 12, true, 1, true)).toBe(0); expect(notice(w, 0, 6, true, 1, true)).toBeGreaterThan(0); expect(notice(w, 0, 12, false, 0, false)).toBe(0); expect(notice(w, 0, -5, false, 7, true)).toBeGreaterThan(1); expect(notice(w, 0, -3, true, 1.5, true)).toBe(0); expect(behind(w, 0.2, -1.2)).toBe(true); expect(behind(w, 0, 1.2)).toBe(false);
  });
});

describe("street cricket", () => {
  let seed = 5; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  it("bowls balls that pitch once and arrive at bat height in about a second", () => { for (let i = 0; i < 60; i++) { const b = bowl(rnd); expect(b.reach).toBeGreaterThan(0.7); expect(b.reach).toBeLessThan(1.35); expect(flight(b, b.bounce)[1]).toBeCloseTo(0.04, 3); const [x, y, z] = flight(b, b.reach); expect(Math.abs(x)).toBeLessThan(0.35); expect(y).toBeGreaterThan(0.45); expect(y).toBeLessThan(1); expect(z).toBeCloseTo(0.45, 3); for (let t = 0; t < b.reach; t += 0.02) expect(flight(b, t)[1]).toBeGreaterThan(0); } });
  it("rewards timing", () => { const b = bowl(rnd); expect(judgeShot(b, b.reach - SWING, 0.1).shot).toBe("six"); expect(judgeShot(b, b.reach - SWING + 0.08, 0.1).shot).toBe("four"); expect(judgeShot(b, b.reach - SWING - 0.3, 0.1).shot).toBe("miss"); });
  it("carries a six well past the field and rolls a single a short way", () => { const go = (shot: "six" | "one") => { const b = bowl(rnd); strike(b, shot, 0, 0, 0.5); let far = 0; for (let t = 0; t < 12 && !b.rest; t += 1 / 60) { roll(b, 1 / 60); if (b.p[1] < 0.06 && !far) far = Math.hypot(b.p[0], b.p[2]); } return [far, Math.hypot(b.p[0], b.p[2])]; }; expect(go("six")[0]).toBeGreaterThan(45); expect(go("one")[1]).toBeLessThan(22); });
  it("knows when the match is over", () => { const need = { runs: 20, balls: 9, wickets: 2 }; expect(result({ runs: 20, balls: 4, out: 1 }, need)).toBe("won"); expect(result({ runs: 8, balls: 9, out: 0 }, need)).toBe("lost"); expect(result({ runs: 8, balls: 5, out: 2 }, need)).toBe("lost"); expect(result(newScore(), need)).toBeNull(); expect(typeof bowled(bowl(rnd))).toBe("boolean"); });
});

describe("mission steps", () => {
  it("line up with every mission's checkpoints and speak both languages", () => {
    for (const [id, steps] of Object.entries(STEPS)) { const def = MISSIONS.find(m => m.id === id); expect(def, id).toBeDefined(); expect(steps.length, id).toBe(def!.checkpoints.length); const story = STORY_CHAPTERS.some(c => c.missionId === id); steps.forEach((s, i) => { expect(!!s.say || story, `${id} ${i} has a task line`).toBe(true); for (const [who, hi, en] of s.after ?? []) { expect(who in SPEAKERS || NPCS.some(n => n.id === who), who).toBe(true); expect(/[ऀ-ॿ]/.test(hi)).toBe(true); expect(en.length).toBeGreaterThan(3); } for (const g of s.gift ?? []) expect(item(g)).toBeDefined(); if (s.do === "fight") expect(def!.enemies?.some(e => e.index === i), `${id} ${i} has somebody to fight`).toBe(true); if (s.do === "talk" && !s.stand) expect(NPCS.some(n => n.id === s.who)).toBe(true); }); }
  });
  it("leaves no goons at a checkpoint that does not ask for a fight", () => { for (const m of MISSIONS) for (const e of m.enemies ?? []) expect(stepOf(m, e.index).do, `${m.id} ${e.index}`).toBe("fight"); });
});
