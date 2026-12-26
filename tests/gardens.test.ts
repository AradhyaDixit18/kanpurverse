import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { MISSIONS, STEPS, treeSites } from "@kanpurverse/shared";
import { BANYAN, COMPOUND, COURT, FOUNTAINS, GATES, LAWNS, PLANTED, PLOTS, WALKS, WELL } from "../apps/web/src/game/gardens";
import { jkGarden, wellCircle } from "../apps/web/src/game/gardenModels";
import { greenPark } from "../apps/web/src/game/landmarkModels";
import { drops, showing } from "../apps/web/src/game/Fountains";
import { Mesher } from "../apps/web/src/game/mesher";
import { RESERVED } from "../apps/web/src/game/landmarkSites";
import { getRoads, insideBuilding, setGeo, unpackOutlines, type GeoData } from "../apps/web/src/game/roads";
import { waterAt } from "../apps/web/src/game/waterMap";

let geo: GeoData;
beforeAll(() => { geo = JSON.parse(readFileSync("apps/web/public/geo/kanpur.json", "utf8")) as GeoData; geo.outlines = unpackOutlines(JSON.parse(readFileSync("apps/web/public/geo/buildings.json", "utf8"))); setGeo(geo); }, 60000);

describe("gardens and grounds", () => {
  it("are laid out once, however often the map is set", () => { const n = geo.roads.length, p = geo.parks.length; setGeo(geo); expect([geo.roads.length, geo.parks.length]).toEqual([n, p]); expect(geo.parks.some(q => q.id === LAWNS[0].id)).toBe(true); expect(new Set(geo.roads.map(r => r.id)).size).toBe(n); });
  it("walks are for walking: no street runs along them, and none goes through the pond", () => { for (const w of WALKS) { expect(w.pts.length).toBe(2); expect(getRoads().some(s => s.a[0] === w.pts[0][0] && s.a[1] === w.pts[0][1] && s.b[0] === w.pts[1][0])).toBe(false); const [a, b] = w.pts; for (let t = 0; t <= 1; t += 0.05) expect(waterAt(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)).toBeNull(); } });
  it("nothing stands where the models do, and the gates are open", () => {
    for (const p of PLOTS) for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, r = p.r * 0.6; expect(insideBuilding(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r)).toBe(false); }
    for (let d = -3; d <= 3; d++) { expect(insideBuilding(COMPOUND.w + d * 3, GATES.west.z)).toBe(false); expect(insideBuilding(GATES.south.x, COMPOUND.s + d)).toBe(false); }
    for (const f of FOUNTAINS) expect(PLOTS.some(p => Math.hypot(p.x - f.x, p.z - f.z) < 1)).toBe(true); expect(Math.hypot(BANYAN.x - WELL.x, BANYAN.z - WELL.z)).toBeGreaterThan(45);
  });
  it("Green Park is a cricket ground: no trees and no houses on it", () => {
    for (let r = 0; r < 88; r += 11) for (let a = 0; a < 6.28; a += 0.3) expect(insideBuilding(77 + Math.cos(a) * r, -1342 + Math.sin(a) * r)).toBe(false); expect(RESERVED.some(z => z.x === 77 && z.r > 100)).toBe(true);
    const t = treeSites({ roads: [], buildings: [], rails: [], water: [], parks: geo.parks, avoid: RESERVED }, 1); expect(t.length).toBeGreaterThan(500); expect(t.filter(s => Math.hypot(s.x - 77, s.z + 1342) < 100).length).toBe(0); const nana = t.filter(s => Math.hypot(s.x - WELL.x, s.z - WELL.z) < 320).length; expect(nana).toBeGreaterThan(90);
    const gate = MISSIONS.find(m => m.id === "sabzi_run")!.checkpoints[0]; expect(Math.hypot(gate[0] - 1, gate[1] + 1272.4)).toBeLessThan(8);
  });
  it("the models are whole", () => { for (const f of [jkGarden, wellCircle, (k: Mesher) => greenPark(k, 88, 88, [2.275, 2.525])]) { const k = new Mesher(); f(k); expect(k.pos.length).toBeGreaterThan(3000); expect(k.pos.every(Number.isFinite) && k.nor.every(Number.isFinite)).toBe(true); expect(k.idx.length / 3).toBeLessThan(140000); } });
  it("palms and hedges stand clear of the walks", () => { for (const t of PLANTED) for (const w of WALKS) { const [a, b] = w.pts, dx = b[0] - a[0], dz = b[1] - a[1], u = Math.max(0, Math.min(1, ((t.x - a[0]) * dx + (t.z - a[1]) * dz) / (dx * dx + dz * dz))); expect(Math.hypot(t.x - a[0] - dx * u, t.z - a[1] - dz * u), `${t.species} ${t.x},${t.z}`).toBeGreaterThan(w.w / 2 + (t.species === "hedge" ? 0.4 : 0.7)); } });
  it("the fountain keeps to its bowl and dances after half past seven", () => { const d = drops(800, 4.3, 4.6, Math.random); for (let i = 0; i < 800; i++) { expect(Math.abs(d.jet[i * 3 + 1])).toBeLessThan(4.3); expect(d.jet[i * 3 + 2]).toBeLessThan(4.61); } expect(showing(19)).toBe(0); expect(showing(20)).toBe(1); expect(showing(21)).toBe(0); });
  it("the photograph asked for in Nana Rao Park is of the statue", () => { const s = STEPS.park_photo[0]; expect(s.do === "snap" && Math.hypot(s.target[0] - WELL.x, s.target[2] - WELL.z)).toBeLessThan(1); const c = MISSIONS.find(m => m.id === "park_photo")!.checkpoints[0]; expect(Math.hypot(c[0] - WELL.x, c[1] - WELL.z)).toBeLessThan(s.do === "snap" ? s.far! : 0); });
});
void COURT;
