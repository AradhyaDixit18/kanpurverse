import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { SHOPS, SHOP_SIZE, shopLocalToWorld } from "@kanpurverse/shared";
import { bringRound, kerbNear } from "../apps/web/src/game/kerbside";
import { CIVIC, civicGate } from "../apps/web/src/game/civicSites";
import { insideBuilding, roadsNear, setGeo, unpackOutlines, type GeoData } from "../apps/web/src/game/roads";
import { useStore } from "../apps/web/src/state/store";

const load = (f: string) => JSON.parse(readFileSync(new URL(`../apps/web/public/geo/${f}`, import.meta.url), "utf8"));
beforeAll(() => { const geo = load("kanpur.json") as GeoData; geo.outlines = unpackOutlines(load("buildings.json")); setGeo(geo); }, 60000);
afterEach(() => { vi.useRealTimers(); });
const doors = [...CIVIC.filter(c => c.kind === "thana").map(c => civicGate(c).p), ...SHOPS.filter(s => s.type === "hospital").map(s => shopLocalToWorld(s, 3.4, SHOP_SIZE.d / 2 + 4.2))];

describe("her scooter at the kerb", () => {
  it("finds a place beside a road, clear of buildings and of the traffic, near every police station and hospital", () => {
    expect(doors.length).toBeGreaterThan(3);
    for (const [x, z] of doors) {
      const at = kerbNear(x, z)!; expect(at, `${x},${z}`).toBeTruthy(); expect(Math.hypot(at.x - x, at.z - z)).toBeLessThan(33); expect(insideBuilding(at.x, at.z, 0.4)).toBe(false);
      for (const s of roadsNear(at.x, at.z, 30)) { const t = Math.max(0, Math.min(s.len, (at.x - s.a[0]) * s.dx + (at.z - s.a[1]) * s.dz)); expect(Math.hypot(s.a[0] + s.dx * t - at.x, s.a[1] + s.dz * t - at.z)).toBeGreaterThan(s.w / 2); }
    }
  });
  it("keeps away from what stands there already", () => {
    const [x, z] = doors[0], a = kerbNear(x, z)!, b = kerbNear(x, z, (p, q) => Math.hypot(p - a.x, q - a.z) > 4)!; expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(4);
  });
  it("brings her own ride from the far end of the city, mended enough to use, and leaves one that is near where it is", () => {
    vi.useFakeTimers(); const [x, z] = doors[0], s = useStore.getState(), far = { id: "v_scooter_1", kind: "scooter" as const, p: [x + 900, 0.6, z] as [number, number, number], q: [0, 0, 0, 1] as [number, number, number, number], v: 0 };
    s.set({ vehicles: { v_scooter_1: far }, ownedVehicles: ["v_scooter_1"], lastVehicle: "park:1,1:3", game: { ...s.game, vehicleHealth: { v_scooter_1: { engine: 12, body: 30 } } } });
    expect(bringRound(x, z)).toBe("scooter"); vi.advanceTimersByTime(300); const now = useStore.getState(), v = now.vehicles.v_scooter_1; expect(Math.hypot(v.p[0] - x, v.p[2] - z)).toBeLessThan(33); expect(now.game.vehicleHealth.v_scooter_1.engine).toBeGreaterThanOrEqual(70);
    expect(bringRound(x, z)).toBeNull();
  });
  it("has nothing to bring when she owns nothing that rolls", () => { const s = useStore.getState(); s.set({ vehicles: {}, ownedVehicles: [] }); expect(bringRound(0, 0)).toBeNull(); });
});
