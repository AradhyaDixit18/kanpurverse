import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import * as THREE from "three";
import { insideBuilding, roadsNear, setGeo, unpackOutlines, type GeoData } from "../apps/web/src/game/roads";
import { buildTile, cityWorld, type CityWorld, type TileData } from "../apps/web/src/game/cityTile";
import { shopBehind } from "../apps/web/src/game/cityBlocks";
import { distToRoad } from "../apps/web/src/game/propPlacement";
import { footLine } from "../apps/web/src/game/kerb";
import { aboutAt, StreetFolk, type Look } from "../apps/web/src/game/streetFolk";
import { poses, STRIPS } from "../apps/web/src/game/crowdMoves";
import { BONE_NAMES, makeBones } from "../apps/web/src/game/proceduralHuman";
import { parking } from "../apps/web/src/game/parking";
import { alarm, alarms } from "../apps/web/src/game/folk";

/** Naveen Market, in the middle of the morning. */
const X = 1246, Z = 650, MORNING = 10.5 / 24;
let world: CityWorld, tile: TileData; const dice = (seed: number) => () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return (seed >>> 0) / 4294967296; };
beforeAll(() => { const g = JSON.parse(readFileSync("apps/web/public/geo/kanpur.json", "utf8")) as GeoData; g.outlines = unpackOutlines(JSON.parse(readFileSync("apps/web/public/geo/buildings.json", "utf8"))); setGeo(g); world = cityWorld(g); tile = buildTile(world, Math.floor(X / 250) + "," + Math.floor(Z / 250), true, 64); }, 60000);

describe("in front of the shops", () => {
  it("nobody walls off a shopfront, and the wall is only left out on its street side", () => { const at = shopBehind([0, 0, 10, 0]); expect(at(5, 4)).toBe(true); expect(at(5, -4)).toBe(false); expect(at(30, 4)).toBe(false); expect(at(5, 20)).toBe(false); });
  it("two-wheelers stand clear of houses, the road and the line people walk on", () => {
    const b = tile.bikes; expect(b.length / 4).toBeGreaterThan(40); for (let i = 0; i < b.length; i += 4) { const [x, z, yaw] = [b[i], b[i + 1], b[i + 2]]; for (const e of [-0.7, 0, 0.7]) { const px = x + Math.sin(yaw) * e, pz = z + Math.cos(yaw) * e; expect(insideBuilding(px, pz, 0.1)).toBe(false); for (const r of roadsNear(px, pz, 20)) if (r.cls !== "service") expect(distToRoad(px, pz, r) - r.w / 2).toBeGreaterThan(footLine(r) + 0.3); } }
  });
  it("customers face the shop they stand at", () => { const b = tile.buyers; expect(b.length / 4).toBeGreaterThan(20); let right = 0; for (let i = 0; i < b.length; i += 4) if ([1.2, 1.8, 2.4].some(d => insideBuilding(b[i] + Math.sin(b[i + 2]) * d, b[i + 1] + Math.cos(b[i + 2]) * d))) right++; expect(right / (b.length / 4)).toBeGreaterThan(0.95); });
  it("one knocked over takes the next one down, and one ridden away is gone for good", () => {
    parking.reset(); const up = [{ key: "a", list: Float32Array.from([0, 0, 0, 0.1, 0.8, 0, 0, 0.6, 9, 0, 0, 0.2]) }]; parking.sync(up); expect(parking.list.length).toBe(3); const [a, b, c] = parking.list; parking.topple(a, 1, 0, 5); for (let i = 0; i < 240; i++) parking.step(1 / 60, parking.list); expect(a.down).toBe(true); expect(b.down).toBe(true); expect(c.down).toBe(false); expect(Math.abs(a.lean)).toBeCloseTo(1.36, 1); expect(a.live).toBe(false);
    expect(parking.near(9.6, 0)?.b).toBe(c); parking.take(c.id); expect(parking.near(9.6, 0)).toBe(null); parking.sync([]); parking.sync(up); expect(parking.list.length).toBe(2); parking.reset();
  });
});

describe("people in the distance", () => {
  const north: Look = { x: X, z: Z, dx: 0, dz: -1 };
  it("fill a bazaar in the morning and leave it at night", () => { expect(aboutAt(MORNING)).toBeGreaterThan(0.9); expect(aboutAt(3 / 24)).toBeLessThan(0.15); const s = new StreetFolk(28, 170, 160, dice(3)); s.step(0.016, X, Z, MORNING, north, Infinity, true); for (let i = 0; i < 20; i++) s.step(0.016, X, Z, MORNING, north, Infinity, true); expect(s.list.length).toBe(s.want(MORNING)); expect(s.want(MORNING)).toBeGreaterThan(120); expect(s.want(3 / 24)).toBeLessThan(25); });
  it("walk about outside the houses, and nobody turns up in plain sight", () => {
    const s = new StreetFolk(28, 120, 160, dice(5)); for (let i = 0; i < 12; i++) s.step(0.016, X, Z, MORNING, north, Infinity, true); const known = new Set(s.list); let inside = 0, looked = 0, far = 0; const from = new Map(s.list.map(e => [e, [e.x, e.z]]));
    for (let i = 0; i < 60 * 40; i++) { s.step(1 / 60, X, Z, MORNING, north); for (const e of s.list) if (!known.has(e)) { known.add(e); const d = Math.hypot(e.x - X, e.z - Z), ahead = (Z - e.z) / d; expect(d < 104 && ahead > 0.36).toBe(false); expect(d).toBeGreaterThan(38); } if (i % 60 === 0) for (const e of s.list) { looked++; if (insideBuilding(e.x, e.z, -0.1)) inside++; } }
    for (const [e, [x, z]] of from) if (!e.stop && Math.hypot(e.x - x, e.z - z) > 20) far++; expect(far).toBeGreaterThan(20); expect(inside / looked).toBeLessThan(0.03);
  });
  it("one of each face at a time has a body, and goes on from where it was left", () => {
    const s = new StreetFolk(6, 60, 160, dice(9)); s.ring = 60; for (let i = 0; i < 10; i++) s.step(0.016, X, Z, MORNING, north, Infinity, true); const look = s.due.findIndex(Boolean); expect(look).toBeGreaterThanOrEqual(0); const e = s.claim(look)!; expect(e.away).toBeLessThan(60); expect(s.claim(look)).toBe(null); const x = e.x; for (let i = 0; i < 30; i++) s.step(1 / 60, X, Z, MORNING, north); expect(e.x).toBe(x);
    s.giveBack(e, e.x + 3, e.z, 1, e.way, 0.4, 0); expect(e.real).toBe(false); expect(e.x).toBeCloseTo(x + 3); s.step(1 / 60, X, Z, MORNING, north); expect(s.list).toContain(e);
  });
  it("run from a shot", () => { const s = new StreetFolk(28, 120, 160, dice(7)); for (let i = 0; i < 12; i++) s.step(0.016, X, Z, MORNING, north, Infinity, true); alarm(X, Z, 80, 5); for (let i = 0; i < 40; i++) s.step(1 / 60, X, Z, MORNING, north); const near = s.list.filter(e => Math.hypot(e.x - X, e.z - Z) < 60); expect(near.length).toBeGreaterThan(5); expect(near.every(e => e.flee > 0 && e.move === "run")).toBe(true); alarms.length = 0; });
  it("keep their feet on the ground in every pose", () => {
    const p = poses(), rest = makeBones(); const root = new THREE.Group(); root.add(rest[0]); root.updateMatrixWorld(true); const v = new THREE.Vector3(); expect(p.width).toBe(BONE_NAMES.length * 3); expect(Object.values(STRIPS).reduce((a, s) => a + s.rows, 0)).toBe(p.height);
    for (const [name, s] of Object.entries(STRIPS)) for (let r = 0; r < s.rows; r++) { let low = 9; for (const b of ["foot_l", "foot_r"]) { const i = BONE_NAMES.indexOf(b), o = ((s.row + r) * p.width + i * 3) * 4; rest[i].getWorldPosition(v); low = Math.min(low, p.data[o + 4] * v.x + p.data[o + 5] * v.y + p.data[o + 6] * v.z + p.data[o + 7]); } expect(low).toBeGreaterThan(0.05); if (name !== "run") expect(low).toBeLessThan(0.17); }
  });
});
