import { describe, it, expect } from "vitest";
import { stepBoom, newBoom, chaseTarget, BOOM, trail, Trailer, trailYaw } from "../apps/web/src/game/chaseCamera";

const DT = 1 / 60;
describe("vehicle chase camera boom", () => {
  it("a pole that crosses the boom for a few frames at speed does not move the camera", () => {
    let b = newBoom(6); for (let i = 0; i < 4; i++) b = stepBoom(b, 6, 2, DT, 15); // 67 ms obstruction
    expect(b.dist).toBeCloseTo(6, 6); b = stepBoom(b, 6, null, DT, 15); expect(b.blockedFor).toBe(0);
  });
  it("a wall shortens the boom quickly but never in one jump, then it eases back out slowly", () => {
    let b = newBoom(6); const first = stepBoom(b, 6, 2, DT, 1); // slow reverse into a wall: no debounce
    expect(first.dist).toBeLessThan(6); expect(6 - first.dist).toBeLessThan(1.2); // no teleport
    b = first; let worstStep = 0; for (let i = 0; i < 40; i++) { const n = stepBoom(b, 6, 2, DT, 1); worstStep = Math.max(worstStep, b.dist - n.dist); b = n; }
    expect(b.dist).toBeLessThan(2); expect(b.dist).toBeGreaterThan(1.6); expect(worstStep).toBeLessThan(1);
    const inTime = 41 * DT; let out = 0; while (b.dist < 5.5 && out < 600) { b = stepBoom(b, 6, null, DT, 1); out++; }
    expect(out * DT).toBeGreaterThan(inTime); // slower out than in
  });
  it("a lasting obstruction at speed is honoured after the debounce", () => {
    let b = newBoom(6); const frames = Math.ceil(BOOM.debounce / DT) + 30; for (let i = 0; i < frames; i++) b = stepBoom(b, 6, 3, DT, 20);
    expect(b.dist).toBeLessThan(3.2);
  });
  it("the boom never exceeds the wanted length and never collapses onto the target", () => {
    let b = newBoom(11); b = stepBoom(b, 6, null, DT, 0); expect(b.dist).toBeLessThanOrEqual(6);
    for (let i = 0; i < 300; i++) b = stepBoom(b, 6, 0.01, DT, 0); expect(b.dist).toBeGreaterThanOrEqual(0.3 - 1e-9);
  });
  it("follows the drawn vehicle only when that sample is fresh and belongs to the vehicle being driven", () => {
    const phys = { x: 1, y: 2, z: 3 }, drawn = { id: "v_hatch_1", x: 1.2, y: 2, z: 3.4, at: 1000 };
    expect(chaseTarget(phys, drawn, "v_hatch_1", 1100)).toBe(drawn); expect(chaseTarget(phys, drawn, "v_hatch_1", 1400)).toBe(phys);
    expect(chaseTarget(phys, drawn, "v_auto_1", 1100)).toBe(phys); expect(chaseTarget(phys, drawn, null, 1100)).toBe(phys);
  });
});

describe("what trails the car", () => {
  /** Frames as a busy computer makes them: 8 to 50 ms, never the same twice. */
  const frames = (n: number) => { let s = 7; return Array.from({ length: n }, () => { s = (s * 16807) % 2147483647; return 0.008 + 0.042 * (s / 2147483647); }); };
  const wobble = (list: number[]) => Math.max(...list) - Math.min(...list);
  it("hangs back by the same distance however unevenly the frames come", () => {
    const T = new Trailer(), gaps: number[] = [], old: number[] = []; let x = 0, was = 0; for (const dt of [...frames(120), ...frames(200)]) { x += 23 * dt; T.step({ x, y: 1, z: 0 }, 11, 8, dt); was += (x - was) * (1 - Math.exp(-11 * dt)); gaps.push(x - T.x); old.push(x - was); }
    expect(wobble(gaps.slice(120))).toBeLessThan(0.001); expect(gaps[300]).toBeCloseTo(23 / 11, 3); expect(wobble(old.slice(120))).toBeGreaterThan(0.15); // the usual way of closing a gap shakes by a hand and more
  });
  it("ends in the same place whether the time comes in one piece or in many", () => { let a = 0, x = 0; for (let i = 0; i < 10; i++) { a = trail(a, x, x + 0.3, 6, 0.01); x += 0.3; } expect(a).toBeCloseTo(trail(0, 0, 3, 6, 0.1), 9); });
  it("comes round behind a turning car smoothly, also past due south", () => { let cam = 3, yaw = 3; const lag: number[] = []; for (const dt of frames(300)) { const to = yaw + 0.5 * dt; cam = trailYaw(cam, yaw, to, 2.2, dt); yaw = to; lag.push(yaw - cam); } expect(wobble(lag.slice(200))).toBeLessThan(0.002); expect(lag[299]).toBeCloseTo(0.5 / 2.2, 2); });
  it("starts afresh after a jump", () => { const T = new Trailer(); T.step({ x: 0, y: 0, z: 0 }, 11, 8, 0.016); T.step({ x: 500, y: 0, z: 0 }, 11, 8, 0.016); expect(T.x).toBe(500); });
});
