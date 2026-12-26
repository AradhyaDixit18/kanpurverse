import { describe, expect, it } from "vitest";
import { beforeLens } from "../apps/web/src/game/nearFade";

const cam = { x: 0, y: 1.9, z: 0 }, her = { x: 0, z: 3.8 };
describe("people right before the lens", () => {
  it("are left out while they would fill the picture, and come back a little further off than they went", () => {
    expect(beforeLens(cam, her, 0.3, 0, 0.8, false)).toBe(true); expect(beforeLens(cam, her, 0, 0, 1.25, false)).toBe(false); expect(beforeLens(cam, her, 0, 0, 1.25, true)).toBe(true); expect(beforeLens(cam, her, 0, 0, 1.5, true)).toBe(false);
  });
  it("stay when they stand beside her, on another storey, or when she looks through her own eyes", () => {
    expect(beforeLens(cam, her, 0.6, 0, 3.6, false)).toBe(false); expect(beforeLens(cam, her, 0.3, 4, 0.8, false)).toBe(false); expect(beforeLens({ x: 0, y: 1.6, z: 3.75 }, her, 0.4, 0, 4.4, false)).toBe(false);
  });
});
