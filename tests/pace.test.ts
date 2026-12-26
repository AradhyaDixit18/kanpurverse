import { describe, expect, it } from "vitest";
import { beatIn, COARSE, GENTLE, judge, newPace, WANT, type Beat } from "../apps/web/src/game/Pace";
import { beatOf, every } from "../apps/web/src/game/screenBeat";

/** What a screen of sixty a second shows of a machine that needs `ms` for a picture: whole beats only, so work that takes a little too long costs a beat now and then. */
const shown = (ms: number): Beat => { const over = Math.max(0, ms / WANT - 1); return { avg: Math.max(WANT, ms), late: Math.min(1, over), want: WANT }; };
/** Seconds of play on a machine that needs `ms(scale, second)`. */
function play(ms: (scale: number, t: number) => number, secs = 120, from = 1.35, max = 1.5, stride = GENTLE) { const p = newPace(from), asks: number[] = [], scales: number[] = []; let poor = 0; for (let t = 0; t < secs; t++) { const need = ms(p.scale, t); if (need > WANT * 1.04) poor++; if (judge(p, shown(need), 0.75, max, stride) === "lower") asks.push(t); scales.push(p.scale); } return { p, asks, scales, poor }; }
const changes = (s: number[]) => s.filter((x, i) => i > 0 && Math.abs(x - s[i - 1]) > 1e-3).length;
describe("keeping play smooth", () => {
  it("a picture that crawls is made smaller within three seconds", () => { const r = play(s => 6 + 13 * s * s, 60); expect(6 + 13 * r.scales[8] ** 2).toBeLessThan(WANT * 1.04); expect(r.scales[3]).toBeLessThan(1.3); expect(r.asks).toHaveLength(0); });
  it("one dropped picture in twelve is enough to act on", () => { const r = play(s => 10 + 4.4 * s * s, 40); expect(r.scales[5]).toBeLessThan(1.35); expect(r.poor).toBeLessThan(8); });
  it("a machine that gets hot after two minutes and slows by a third stays smooth", () => { const r = play((s, t) => (5 + 5.6 * s * s) * (1 + 0.36 * Math.min(1, Math.max(0, (t - 120) / 20))), 600); expect(r.poor).toBeLessThan(24); expect(r.scales[599]).toBeLessThan(1.4); expect(r.scales[599]).toBeGreaterThan(0.95); });
  it("grows again where there is time to spare, and learns where the limit is", () => { const r = play(s => 5 + 6 * s * s, 900, 1.35); expect(r.scales[40]).toBeGreaterThan(1.35); expect(r.poor).toBeLessThan(30); expect(changes(r.scales)).toBeLessThan(30); });
  it("when fewer points do not help it goes back, leaves the size alone for longer and longer, and asks for lighter graphics", () => { const r = play(() => 46, 60); expect(r.p.scale).toBeCloseTo(1.35, 2); expect(r.asks.length).toBeGreaterThan(0); expect(r.asks[0]).toBeLessThan(16); expect(changes(play(() => 19, 600).scales)).toBeLessThan(18); });
  it("leaves a machine that keeps up alone at its sharpest", () => { const r = play(() => 12, 60, 1.5); expect(r.scales.every(s => s === 1.5)).toBe(true); expect(r.asks).toHaveLength(0); });
  it("a phone saving its battery shows thirty a second, and that is nobody's fault", () => { const p = newPace(1.35), asks: unknown[] = []; for (let t = 0; t < 120; t++) asks.push(judge(p, { avg: 33.3, late: 0, want: 33.3 }, 0.75, 1.35)); expect(p.scale).toBe(1.35); expect(asks.every(a => a === null)).toBe(true); const q = newPace(1.35), said: unknown[] = []; for (let t = 0; t < 120; t++) said.push(judge(q, { avg: 33.3, late: 1, even: true, want: WANT }, 0.75, 1.35)); expect(q.scale).toBe(1.35); expect(said.every(a => a === null)).toBe(true); });
  it("canvases that must be made anew are changed by a lot or not at all", () => { const r = play(s => 6 + 9 * s * s, 200, 1.5, 1.5, COARSE), steps = r.scales.map((s, i) => (i ? Math.abs(s - r.scales[i - 1]) : 0)).filter(d => d > 1e-3); expect(steps.length).toBeGreaterThan(0); expect(Math.min(...steps)).toBeGreaterThan(0.12); });
  it("one hitch in a second is not a slow card", () => { const b = beatIn([...Array(52).fill(16.7), 130]); expect(b.avg).toBeCloseTo(16.7, 1); expect(b.late).toBe(0); const s = beatIn([...Array(44).fill(16.7), ...Array(8).fill(33.3)]); expect(s.late).toBeGreaterThan(0.1); expect(s.avg).toBeGreaterThan(17.4); expect(beatIn(Array(30).fill(33.3)).even).toBe(true); });
});
describe("the screen", () => {
  it("is told by its shortest usual gap", () => { expect(beatOf([...Array(30).fill(16.7), 33, 50, 16.6])).toBeCloseTo(16.7, 1); expect(beatOf([...Array(24).fill(8.3), ...Array(10).fill(16.7)])).toBeCloseTo(8.3, 1); expect(beatOf([16, 17])).toBeNull(); });
  it("gets sixty pictures a second or a little more, never the double", () => { for (const [hz, k] of [[30, 1], [60, 1], [75, 1], [90, 1], [120, 2], [144, 2], [165, 2], [240, 4]]) { expect(every(1000 / hz)).toBe(k); if (hz >= 60) expect(hz / k).toBeGreaterThanOrEqual(60); } });
});
