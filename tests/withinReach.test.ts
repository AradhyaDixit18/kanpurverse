import { describe, expect, it } from "vitest";
import { nearestRide } from "../apps/web/src/game/withinReach";

const at = (id: string, kind: "scooter" | "auto" | "bus" | "rowboat", x: number, z = 0, y = 0.6) => ({ id, kind, x, y, z });
describe("which vehicle she is offered", () => {
  it("is the nearest, whichever comes first in the list", () => {
    expect(nearestRide([at("auto", "auto", 4), at("mine", "scooter", 1.4)], 0, 0.6, 0)?.v.id).toBe("mine"); expect(nearestRide([at("mine", "scooter", 1.4), at("auto", "auto", 4)], 0, 0.6, 0)?.v.id).toBe("mine");
  });
  it("is measured to the side and not to the middle, so a long one beside her counts as near", () => { expect(nearestRide([at("s", "scooter", 2.6), at("a", "auto", 0, 2.7)], 0, 0.6, 0)?.v.id).toBe("a"); });
  it("is none when all are out of reach or on another level, and a boat may lie a little further off", () => {
    expect(nearestRide([at("s", "scooter", 5)], 0, 0.6, 0)).toBeNull(); expect(nearestRide([at("s", "scooter", 1, 0, 9)], 0, 0.6, 0)).toBeNull(); expect(nearestRide([at("b", "rowboat", 5.4)], 0, 0.6, 0)?.v.id).toBe("b"); expect(nearestRide([], 0, 0, 0)).toBeNull();
  });
});
