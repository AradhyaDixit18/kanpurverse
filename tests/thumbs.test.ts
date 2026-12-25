import { describe, expect, it } from "vitest";
import { drawTo, Gaze, slide, steerOf, STICK, touchDown } from "../apps/web/src/game/thumbs";

describe("the stick under the left thumb", () => {
  const R = STICK.radius;
  it("does nothing near where it lands, grows smoothly, and is full at the rim whichever way it goes", () => {
    expect(Math.hypot(slide(touchDown(100, 200), 104, 200).x, 0)).toBeLessThan(0.001); let last = 0; for (let r = 0; r <= R * 1.1; r += 2) { const s = slide(touchDown(100, 200), 100 + r, 200); expect(s.x).toBeGreaterThanOrEqual(last - 1e-9); last = s.x; } expect(last).toBeCloseTo(1); for (const a of [0.4, 2, 4]) { const s = slide(touchDown(0, 0), Math.cos(a) * R, Math.sin(a) * R); expect(Math.hypot(s.x, s.y)).toBeCloseTo(1); expect(Math.atan2(s.y, s.x)).toBeCloseTo(Math.atan2(Math.sin(a), Math.cos(a))); }
  });
  it("runs past the rim and does not flicker at the edge", () => { let s = slide(touchDown(0, 0), 0, -R * 1.2); expect(s.run).toBe(false); s = slide(s, 0, -R * 1.4); expect(s.run).toBe(true); s = slide(s, 0, -R * 1.25); expect(s.run).toBe(true); s = slide(s, 0, -R); expect(s.run).toBe(false); expect(slide(touchDown(0, 0), 0, -R * 1.5, 1, false).run).toBe(false); });
  it("the base comes along, so turning back answers at once", () => { let s = touchDown(0, 0); for (let x = 0; x < 300; x += 10) s = slide(s, x, 0); expect(s.bx).toBeGreaterThan(150); s = slide(s, 290 - R * 2.4, 0); expect(s.x).toBeLessThan(-0.2); });
  it("pushed far up it stays on when let go, but not sideways", () => { expect(slide(touchDown(0, 0), 10, -STICK.lock - 5).lock).toBe(true); expect(slide(touchDown(0, 0), 200, -STICK.lock - 5).lock).toBe(false); });
  it("steers gently about the middle", () => { const at = (x: number) => steerOf(touchDown(0, 0), x).x; expect(at(3)).toBe(0); expect(at(R * 0.4)).toBeLessThan(0.3); expect(at(R * 1.3)).toBeCloseTo(1); expect(at(-R * 1.3)).toBeCloseTo(-1); });
});

describe("looking with the right thumb", () => {
  /** A steady drag of `v` px/s for a second, reported `hz` times a second and drawn 60 times. */
  const drag = (v: number, hz: number, seconds = 1) => { const g = new Gaze(); g.down(0); let sum = 0; const steps: number[] = []; let next = 1000 / hz; for (let f = 1; f <= 60 * seconds; f++) { while (next <= (f * 1000) / 60 + 1e-6) { g.move(v / hz, 0, next); next += 1000 / hz; } const d = g.take(1 / 60).dx; sum += d; steps.push(d); } return { sum, steps, g }; };
  it("turns the same on a slow and a quick touchscreen", () => { const a = drag(200, 60).sum, b = drag(200, 120).sum, c = drag(200, 240).sum; expect(Math.abs(a - b) / a).toBeLessThan(0.05); expect(Math.abs(a - c) / a).toBeLessThan(0.05); });
  it("moves evenly although the finger is reported unevenly", () => { const { steps } = drag(300, 45), late = steps.slice(20), mean = late.reduce((p, q) => p + q, 0) / late.length; for (const s of late) expect(Math.abs(s - mean) / mean).toBeLessThan(0.75); });
  it("a quick drag goes further for the same distance, and a flick glides on and stops", () => {
    expect(drag(1600, 60, 0.25).sum / 400).toBeGreaterThan((drag(100, 60, 4).sum / 400) * 1.35); const { g } = drag(1400, 60, 0.2); g.up(205); let glide = 0, frames = 0; for (; frames < 300; frames++) { const d = g.take(1 / 60).dx; glide += d; if (d < 0.001) break; } expect(glide).toBeGreaterThan(40); expect(frames).toBeLessThan(75); const calm = drag(120, 60, 0.4).g; calm.up(405); let rest = 0; for (let i = 0; i < 60; i++) rest += calm.take(1 / 60).dx; expect(rest).toBeLessThan(20);
  });
});

describe("help with aiming", () => {
  const eye = { x: 0, y: 1.6, z: 0, yaw: 0, pitch: 0 }; // looks towards -z
  it("turns towards the nearest mark when the sights come up, and lets go of far ones", () => { const m = [{ x: 3, y: 1.6, z: -10 }]; let yaw = 0; for (let i = 0; i < 16; i++) yaw += drawTo({ ...eye, yaw }, m, 1 / 60, i / 60).yaw; expect(yaw).toBeCloseTo(Math.atan2(-3, 10), 1); expect(drawTo(eye, m, 1 / 60, 2).yaw).toBe(0); expect(drawTo(eye, [{ x: 0, y: 1.6, z: 10 }], 1 / 60, 0).grip).toBe(0); });
  it("holds on to one already in the sights without taking over", () => { const h = drawTo(eye, [{ x: 0.5, y: 1.4, z: -10 }], 1 / 60, 3); expect(h.grip).toBeGreaterThan(0.5); expect(Math.abs(h.yaw)).toBeLessThan(0.004); expect(h.yaw).toBeLessThan(0); expect(h.pitch).toBeGreaterThan(0); });
});
