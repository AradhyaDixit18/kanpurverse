import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { besideHer, HOMES, HOME_SIZE, homeAt, homeToWorld, MISSIONS, NPCS, SHOPS, wakeAt, worldToHome } from "@kanpurverse/shared";
import { Mesher } from "../apps/web/src/game/mesher";
import { homeInside, homeShell, HOME_SOLIDS, HOME_USES, pieces, ROOF, RUNS } from "../apps/web/src/game/homeModels";
import { CIVIC, civicGate, civicOutlines, civicZones, SIZES } from "../apps/web/src/game/civicSites";
import { buildCivic, civicFacts } from "../apps/web/src/game/civicModels";
import { bumpAt, HUMP, humpsOf } from "../apps/web/src/game/humps";
import { distToRoad, stallAt, stallPeople } from "../apps/web/src/game/propPlacement";
import { getRoads, insideBuilding, roadsNear, setGeo, unpackOutlines, type GeoData } from "../apps/web/src/game/roads";
import { footLine, kerbRoom, wallGap } from "../apps/web/src/game/kerb";

let geo: GeoData;
beforeAll(() => { geo = JSON.parse(readFileSync("apps/web/public/geo/kanpur.json", "utf8")) as GeoData; geo.outlines = unpackOutlines(JSON.parse(readFileSync("apps/web/public/geo/buildings.json", "utf8"))); setGeo(geo); }, 60000);
const carriageway = (x: number, z: number, m = 0) => roadsNear(x, z, 40).some(r => distToRoad(x, z, r) < r.w / 2 + m);

describe("houses to go into", () => {
  it("frame and world agree", () => { for (const h of HOMES) for (const p of [[0, 0], [3, -2], [-4, 4]] as const) { const [x, z] = homeToWorld(h, p[0], p[1]), q = worldToHome(h, x, z); expect(q[0]).toBeCloseTo(p[0]); expect(q[1]).toBeCloseTo(p[1]); } expect(homeAt(...homeToWorld(HOMES[0], 1, 1))?.id).toBe(HOMES[0].id); expect(homeAt(...homeToWorld(HOMES[0], 0, 9))).toBeUndefined(); });
  it("holes in a wall leave the rest of it standing", () => { const w = pieces(0, 10, 0, 3, [[2, 3, 1, 2], [6, 7, 0, 2]]); const area = w.reduce((a, [p, q, l, h]) => a + (q - p) * (h - l), 0); expect(area).toBeCloseTo(30 - 1 - 2); expect(RUNS.length).toBeGreaterThan(5); });
  it("she can walk in at the door, reach every use, and climb to the roof", () => {
    const free = (x: number, z: number, y: number) => !HOME_SOLIDS.some(s => !s.turn && Math.abs(x - s.p[0]) < s.h[0] + 0.3 && Math.abs(z - s.p[2]) < s.h[2] + 0.3 && y + 0.5 < s.p[1] + s.h[1] && y + 1.6 > s.p[1] - s.h[1]);
    const F = HOME_SIZE.floor, D = HOME_SIZE.d / 2, seen = new Set<string>(), key = (x: number, z: number) => Math.round(x * 5) + "," + Math.round(z * 5), todo: [number, number][] = [[HOME_SIZE.door.x, D + 0.8]]; while (todo.length) { const [x, z] = todo.pop()!, k = key(x, z); if (seen.has(k) || Math.abs(x) > 5 || Math.abs(z) > 5.4 || !free(x, z, F)) continue; seen.add(k); todo.push([x + 0.2, z], [x - 0.2, z], [x, z + 0.2], [x, z - 0.2]); }
    for (const u of HOME_USES) expect([...seen].some(k => { const [a, b] = k.split(",").map(v => +v / 5); return Math.hypot(a - u.x, b - u.z) < u.r; }), u.id).toBe(true); const ramp = HOME_SOLIDS.find(s => s.turn)!; expect(Math.abs(ramp.turn!)).toBeLessThan((50 * Math.PI) / 180); expect(ROOF).toBeGreaterThan(3); });
  it("models are finite", () => { for (let i = 0; i < 4; i++) for (const f of [homeShell, homeInside]) { const k = new Mesher(); f(k, i); expect(k.pos.every(Number.isFinite) && k.nor.every(Number.isFinite)).toBe(true); } });
  it("stand on free ground beside a street", () => { for (const s of [...HOMES, ...SHOPS.slice(5)]) { expect(insideBuilding(s.p[0], s.p[1], 2), s.id).toBe(false); expect(carriageway(s.p[0], s.p[1], 3), s.id).toBe(false); expect(roadsNear(s.p[0], s.p[1], 24).length, s.id).toBeGreaterThan(0); } });
  it("night ends in the morning", () => { expect(wakeAt(22 / 24).time).toBeCloseTo(6.5 / 24); expect(wakeAt(22 / 24).hours).toBeCloseTo(8.5); expect(wakeAt(2 / 24).hours).toBeCloseTo(4.5); expect(wakeAt(12 / 24).time).toBeCloseTo(18 / 24); });
});
describe("the people of the story", () => {
  it("walk on the footpath, not down the middle of The Mall Road, and through no wall", () => {
    for (const n of NPCS) n.path.forEach((a, i) => { const b = n.path[(i + 1) % n.path.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); let across = 0; expect(carriageway(a[0], a[1]), `${n.id} stops in the road`).toBe(false);
      for (let d = 0; d <= L; d += 0.5) { const x = a[0] + ((b[0] - a[0]) * d) / (L || 1), z = a[1] + ((b[1] - a[1]) * d) / (L || 1); expect(insideBuilding(x, z, 0.3), `${n.id} in a wall`).toBe(false); const under = roadsNear(x, z, 30).filter(r => distToRoad(x, z, r) < r.w / 2); if (under.length) across += 0.5; expect(under.every(r => r.w <= 6), `${n.id} on a main road`).toBe(true); } expect(across, n.id).toBeLessThan(7); });
  });
  it("are found where their missions begin", () => { for (const m of MISSIONS) { const n = NPCS.find(p => p.id === m.giver); if (n) expect(Math.hypot(n.path[0][0] - m.start[0], n.path[0][1] - m.start[1]), m.id).toBeLessThan(12); } });
  it("are not in two places at once when she drives them somewhere", () => { const m = MISSIONS.find(q => q.id === "story_08_finale")!; expect(besideHer(m, 2)).toBeNull(); expect(besideHer(m, 3)).toBe("shop_gupta"); expect(besideHer(m, 5)).toBe("shop_gupta"); const t = MISSIONS.find(q => q.id === "taxi_station")!; expect(besideHer(t, 1)).toBe("fare"); expect(besideHer(undefined, 0)).toBeNull(); });
});
describe("schools, hospitals and the rest", () => {
  it("keep off the carriageway and off each other", () => { const at = civicOutlines(); CIVIC.forEach((s, i) => { for (const p of at[i].pts) expect(carriageway(p[0], p[1]), s.id).toBe(false); for (const o of CIVIC.slice(i + 1)) expect(Math.hypot(o.p[0] - s.p[0], o.p[1] - s.p[1]), s.id + " " + o.id).toBeGreaterThan(12); const g = civicGate(s, 0); expect(roadsNear(g.p[0], g.p[1], 20).length, s.id).toBeGreaterThan(0); }); expect(civicZones().length).toBeGreaterThan(CIVIC.length); expect(new Set(CIVIC.map(s => s.id)).size).toBe(CIVIC.length); });
  it("every kind can be built, and what is solid is known without building it", () => { for (const kind of Object.keys(SIZES) as (keyof typeof SIZES)[]) { const k = new Mesher(), b = buildCivic(k, kind, 5); expect(k.pos.every(Number.isFinite), kind).toBe(true); expect(k.idx.length / 3, kind).toBeLessThan(60000); expect(b.solid.length, kind).toBeGreaterThan(0); expect(b.labels.length, kind).toBeGreaterThan(0); } for (const s of CIVIC) expect(civicFacts(s).solid.flat().every(Number.isFinite), s.id).toBe(true); });
});
describe("the kerb", () => {
  it("stalls and the people at them have room before the wall", () => { let n = 0; for (const r of getRoads().filter((_, i) => i % 9 === 0)) for (let d = 22; d < r.len; d += 44) { const s = stallAt(r, d); if (!s) continue; n++; const off = distToRoad(s.p[0], s.p[1], r) - r.w / 2; expect(off).toBeGreaterThan(0); for (const p of stallPeople(s, s.seed)) expect(distToRoad(p.x, p.z, r) - r.w / 2 + 0.2).toBeLessThan(wallGap(r)); expect(insideBuilding(s.p[0], s.p[1], 0.4)).toBe(false); } expect(n).toBeGreaterThan(40); });
  it("walkers keep between the kerb and the wall", () => { for (const pw of [0.35, 0.5, 1.2, 1.7, 2.2]) { const r = { w: 7, pw }; expect(footLine(r)).toBeLessThan(kerbRoom(r) - 0.25); } });
});
describe("speed breakers", () => {
  it("lie across the street, away from junctions, and lift a wheel gently", () => { const h = humpsOf(geo.roads); expect(h.length).toBeGreaterThan(500); const q = h[10]; expect(bumpAt(q.x, q.z)).toBeCloseTo(HUMP.high, 3); expect(bumpAt(q.x + q.tx * 2, q.z + q.tz * 2)).toBe(0); expect(bumpAt(q.x + q.tx * 0.4, q.z + q.tz * 0.4)).toBeLessThan(HUMP.high); expect(Math.hypot(q.tx, q.tz)).toBeCloseTo(1); });
});
describe("the stairs", () => {
  it("take her from the sitting room to the roof", async () => {
    const RAPIER = (await import("@dimforge/rapier3d-compat")).default, { CHARACTER, createCharacterController, moveCharacter } = await import("../apps/web/src/game/characterPhysics"); await RAPIER.init(); const w = new RAPIER.World({ x: 0, y: -18, z: 0 }); w.timestep = 1 / 60; const fixed = w.createRigidBody(RAPIER.RigidBodyDesc.fixed()); for (const s of HOME_SOLIDS) { const a = s.turn ?? 0; w.createCollider(RAPIER.ColliderDesc.cuboid(...s.h).setTranslation(...s.p).setRotation({ x: 0, y: 0, z: Math.sin(a / 2), w: Math.cos(a / 2) }), fixed); }
    const b = w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0.4, 0.2 + CHARACTER.feetOffset, -3.5)); w.createCollider(RAPIER.ColliderDesc.capsule(CHARACTER.halfHeight, CHARACTER.radius), b); const c = createCharacterController(w); w.step(); let vy = 0; for (const [vx, vz, secs] of [[-3, 0, 4.4], [0, 3, 1.6]]) for (let i = 0; i < secs * 60; i++) { vy -= 0.3; if (moveCharacter(b, c, { x: vx / 60, y: vy / 60, z: vz / 60 }).grounded) vy = Math.max(vy, -0.5); w.step(); }
    const p = b.translation(); expect(p.y - CHARACTER.feetOffset).toBeGreaterThan(ROOF - 0.05); expect(p.z).toBeGreaterThan(-1);
  });
});
