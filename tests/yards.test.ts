import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { clearZones } from "@kanpurverse/shared";
import { insideBuilding, roadsNear, setGeo, unpackOutlines, type GeoData } from "../apps/web/src/game/roads";
import { distToRoad } from "../apps/web/src/game/propPlacement";
import { YARD } from "../apps/web/src/game/yardModels";
import { yardsNear } from "../apps/web/src/game/yardPlacement";

const load = (n: string) => JSON.parse(readFileSync(new URL("../apps/web/public/geo/" + n, import.meta.url), "utf8"));
const geo = load("kanpur.json") as GeoData; geo.outlines = unpackOutlines(load("buildings.json")); setGeo(geo);

describe("what stands about between the houses", () => {
  const places: [number, number][] = [[500, -300], [-150, -430], [300, 1350], [-800, -790], [1100, 1560], [-1500, 300]], all = places.flatMap(([x, z]) => yardsNear(x, z, 120));
  it("fills the yards without crowding them", () => { expect(all.length).toBeGreaterThan(80); expect(all.length).toBeLessThan(places.length * 420); expect(new Set(all.map(y => y.name)).size).toBeGreaterThan(12); });
  it("stays off the streets, out of the houses and away from the story", () => {
    for (const y of all) { expect(YARD[y.name], y.name).toBeTruthy(); expect(insideBuilding(y.x, y.z, 0.25), y.name).toBe(false); for (const r of roadsNear(y.x, y.z, 30)) expect(distToRoad(y.x, y.z, r) - r.w / 2, y.name).toBeGreaterThan(0.75); for (const c of clearZones()) expect(Math.hypot(c.x - y.x, c.z - y.z)).toBeGreaterThan(Math.min(c.r, 16)); }
  });
  it("is the same every time", () => { expect(yardsNear(-150, -430, 60)).toEqual(yardsNear(-150, -430, 60)); });
  it("is built from sound models of reasonable size", () => { for (const [name, { make, half }] of Object.entries(YARD)) { const g = make(), n = g.getIndex()!.count / 3; g.computeBoundingBox(); const b = g.boundingBox!; expect(b.min.y, name).toBeGreaterThan(-0.09); expect(b.max.y, name).toBeLessThan(2.6); expect(n, name).toBeLessThan(20000); expect(half[1] * 2, name).toBeLessThan(b.max.y + 0.3); for (const v of g.getAttribute("position").array as Float32Array) if (!Number.isFinite(v)) throw new Error(name); } });
});
