/**
 * Placement rules for generated roadside props (stalls, carts, poles) and street animals. Pure and unit-tested
 * (tests/propPlacement.test.ts). Props are generated beside one road segment; without these checks a stall beside
 * road A can land in road B's lane at a junction, or on top of a parked story vehicle (the fruit cart that sat
 * inside the red hatchback at Cafe Chowk).
 */
import { VEHICLE_SPAWNS, VEHICLE_SPECS, NPCS, PETROL_PUMP, SHOPS } from "@kanpurverse/shared";
import { stallCollision, type StallKind } from "./propCollisions";
import { insideBuilding, roadsNear, segPoint, type Seg } from "./roads";
import { kerbRoom, wallGap } from "./kerb";
import { civicZones } from "./civicSites";

export interface RoadLike { a: [number, number]; b: [number, number]; w: number }
export function distToRoad(x: number, z: number, r: RoadLike) {
  const dx = r.b[0] - r.a[0], dz = r.b[1] - r.a[1]; const l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - r.a[0]) * dx + (z - r.a[1]) * dz) / l2)); return Math.hypot(x - r.a[0] - t * dx, z - r.a[1] - t * dz);
}
/** No part of a prop of radius `radius` may reach into any carriageway (plus a small kerb margin). */
export function clearOfCarriageways(x: number, z: number, radius: number, roads: readonly RoadLike[], margin = 0.3) {
  for (const r of roads) if (distToRoad(x, z, r) < r.w / 2 + radius + margin) return false; return true;
}
/** Distance from the edge of the nearest carriageway (negative when on the road). Infinity when no road is near. */
export function kerbDistance(x: number, z: number, roads: readonly RoadLike[]) { let d = Infinity; for (const r of roads) d = Math.min(d, distToRoad(x, z, r) - r.w / 2); return d; }
const vehicleRadius = (kind: keyof typeof VEHICLE_SPECS) => { const [w, , l] = VEHICLE_SPECS[kind].size; return Math.hypot(w / 2, l / 2); };
/** Parked story vehicles keep a clear apron so nothing spawns inside them or blocks their doors. */
export function clearOfParkedVehicles(x: number, z: number, radius: number, gap = 0.6) {
  for (const v of VEHICLE_SPAWNS) if (Math.hypot(v.p[0] - x, v.p[1] - z) < vehicleRadius(v.kind) + radius + gap) return false; return true;
}
/** Standing characters (shopkeepers, the chai stall, the auto stand) are not buried in props either. */
export function clearOfStandingPeople(x: number, z: number, radius: number, gap = 1) {
  for (const n of NPCS) if (n.speed === 0 && Math.hypot(n.path[0][0] - x, n.path[0][1] - z) < radius + gap) return false; return true;
}
/** Built sites (the fuel station forecourt) take no generated props or animals. */
const CIVIC_ZONES = civicZones();
/** Places taken once the map is loaded, such as metro entrances. */
export const LIVE_ZONES: { x: number; z: number; r: number }[] = [];
export function clearOfReserved(x: number, z: number, radius: number) { return Math.hypot(PETROL_PUMP.x - x, PETROL_PUMP.z - z) > PETROL_PUMP.r + radius && LIVE_ZONES.every(q => Math.hypot(q.x - x, q.z - z) > q.r + radius) && CIVIC_ZONES.every(q => Math.abs(q.x - x) > 30 || Math.hypot(q.x - x, q.z - z) > q.r + radius - 0.8); }
/** Porches and steps of the station, the clock tower, the temple and the metro. */
const RAISED = [{ x: 424.5, z: 1812.5, r: 20 }, { x: 299, z: 1348, r: 7 }, { x: -4152, z: -395, r: 38 }, { x: 503, z: -280, r: 11 }];
/** No cow stands in a shop, in its doorway, or on the steps of somewhere grand. */
export const clearOfShops = (x: number, z: number, radius: number) => SHOPS.every(q => Math.hypot(q.p[0] - x, q.p[1] - z) > 8 + radius) && RAISED.every(q => Math.hypot(q.x - x, q.z - z) > q.r + radius);
export function propSpotClear(x: number, z: number, radius: number, nearRoads: readonly RoadLike[]) {
  return clearOfCarriageways(x, z, radius, nearRoads) && clearOfParkedVehicles(x, z, radius) && clearOfStandingPeople(x, z, radius) && clearOfReserved(x, z, radius);
}
/** Footprint radii (m) used for the checks above. */
export const PROP_RADIUS = { stall: 1.2, pole: 0.2 } as const;
/**
 * A utility pole is generated beside one segment only, so it may not stand in a crossing road's lane, inside a parked
 * vehicle or on a built site. Props.tsx (the poles) and NightLights.tsx (the lamps on them) share this one rule: when
 * they disagreed, lamp heads were left hanging in mid-air where a pole had been refused.
 */
export function poleSpotClear(x: number, z: number, nearRoads: readonly RoadLike[]) { return clearOfCarriageways(x, z, PROP_RADIUS.pole, nearRoads) && clearOfParkedVehicles(x, z, PROP_RADIUS.pole) && clearOfReserved(x, z, PROP_RADIUS.pole); }

/**
 * The utility poles Props.tsx actually built, published so other systems (crows perch on the cross-arms) use real
 * poles rather than regenerating a list that could disagree with what is drawn. `version` bumps on every rebuild.
 */
export const streetPoles: { list: { p: [number, number]; rot: number }[]; version: number } = { list: [], version: 0 };

/** One cart, tea stall, rickshaw or cycle at the side of a street. */
export interface Stall { p: [number, number]; rot: number; kind: StallKind; /** For everything about it that differs from the next one, whichever list it is in. */ seed: number; /** Not quite square to the road. */ turn: number }
const SELLS = ["thela", "chai", "rickshaw", "cycle", "cart", "thela", "thela"] as const;
/** How far each reaches back from its middle, seller included, and forward, customer included. */
const REACH: Record<StallKind, [number, number]> = { thela: [1.32, 0.75], cart: [1.32, 0.75], chai: [1.32, 0.7], rickshaw: [0.85, 1.35], cycle: [0.95, 0.95] };
const chance = (a: number, b: number) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** What stands `d` metres along a street, if there is room for it between the kerb and the wall behind. Where there is only a little, a cycle leans along the wall. */
export function stallAt(r: Seg, d: number): Stall | null {
  const seed = Math.abs(Math.round(r.a[0] * 3 + r.a[1] * 7 + d)), side = chance(seed, 1) < 0.5 ? 1 : -1, room = kerbRoom(r); if (chance(seed, 2) > (r.w >= 9 ? 0.86 : 0.5)) return null;
  let kind: StallKind = SELLS[Math.floor(chance(seed, 3) * SELLS.length)]; const facing = Math.atan2(r.dx, r.dz) + Math.PI / 2 + (side < 0 ? Math.PI : 0), along = REACH[kind][0] + REACH[kind][1] + 0.15 > room; if (along) kind = "cycle";
  if (along && (room < 1.05 || r.w < 5)) return null; const off = along ? room - 0.5 : Math.min(2.55, room - REACH[kind][0]), p = segPoint(r, d, side * (r.w / 2 + off)), wide = along ? 0.4 : PROP_RADIUS.stall, near = roadsNear(p[0], p[1], 40);
  if (insideBuilding(p[0], p[1], along ? 0.45 : 1.35) || !clearOfCarriageways(p[0], p[1], along ? 0.3 : wide, near, 0.15) || !clearOfParkedVehicles(p[0], p[1], wide) || !clearOfStandingPeople(p[0], p[1], wide) || !clearOfReserved(p[0], p[1], wide)) return null;
  if (near.some(o => o !== r && o.cls !== "service" && Math.abs(distToRoad(p[0], p[1], o) - o.w / 2 - wallGap(o)) < (along ? 1 : 1.75))) return null; // the walls of a street that meets this one
  const back = segPoint(r, d, side * (r.w / 2 + off + (along ? 0 : 1))); if (insideBuilding(back[0], back[1], 0.3)) return null; return { p, rot: along ? facing + Math.PI / 2 : facing, kind, seed, turn: along ? 0 : stallCollision(kind, seed).yaw };
}

/** Where a bin, a letter box, a hand pump or a milestone may stand `d` metres along a street. */
export function bitAt(r: Seg, d: number): { p: [number, number]; seed: number; side: number } | null {
  const seed = Math.round(r.a[0] * 11 + r.a[1] * 5 + d), side = chance(seed, 4) < 0.5 ? 1 : -1, p = segPoint(r, d, side * (r.w / 2 + kerbRoom(r) - 0.8)); if ((r.pw ?? 2.2) < 1.5 || chance(seed, 5) > 0.6 || !propSpotClear(p[0], p[1], 0.7, roadsNear(p[0], p[1], 40)) || insideBuilding(p[0], p[1], 0.7)) return null; return { p, seed, side };
}
/** Where a hoarding may stand on one side of a wide road. */
export function boardAt(r: Seg, d: number, side: number): [number, number] | null { const p = segPoint(r, d, side * (r.w / 2 + (r.pw ?? 2.2) + 2.2)); return r.w < 10 || insideBuilding(p[0], p[1], 3) || !propSpotClear(p[0], p[1], 3.6, roadsNear(p[0], p[1], 60)) ? null : p; }

/** The roadside stalls Props.tsx actually built, published the same way so their vendors and customers (NPCs.tsx) stand at real stalls. */
export const streetStalls: { list: Stall[]; version: number } = { list: [], version: 0 };
/** Who stands at a stall, in world space. A stall faces the road along its local +z: the vendor is behind the counter, a customer in front. */
export interface StallPerson { x: number; z: number; yaw: number; role: "vendor" | "customer"; seed: number }
export function stallPeople(stall: { p: [number, number]; rot: number; kind: StallKind }, seed: number): StallPerson[] {
  if (stall.kind === "rickshaw" || stall.kind === "cycle") return [];
  const s = Math.sin(stall.rot), c = Math.cos(stall.rot); const at = (lx: number, lz: number): [number, number] => [stall.p[0] + lx * c + lz * s, stall.p[1] - lx * s + lz * c];
  const [vx, vz] = at(stall.kind === "chai" ? -0.2 : 0.15, -1.0); const out: StallPerson[] = [{ x: vx, z: vz, yaw: stall.rot, role: "vendor", seed: seed * 2 + 11 }];
  // two stalls in three have someone buying
  if (seed % 3 !== 0) { const [cx, cz] = at(seed % 2 ? 0.55 : -0.5, 1.25); out.push({ x: cx, z: cz, yaw: stall.rot + Math.PI, role: "customer", seed: seed * 2 + 12 }); }
  return out;
}

/** How far from the centre line a pole stands: out on a wide footpath, hard against the kerb in a lane. */
export const poleOffset = (r: { w: number; pw?: number }) => r.w / 2 + Math.min(2.9, Math.max(0.56, (r.pw ?? 2.2) - 0.35));
/** Power poles for a set of streets. The lamps hang from these same poles, so both systems call this. Where the divider is planted the cables are underground and the lamps stand in the middle. */
export function polesAlong(segs: readonly Seg[], limit = 150): { p: [number, number]; rot: number; road: Seg; d: number }[] {
  const out: { p: [number, number]; rot: number; road: Seg; d: number }[] = [];
  for (const r of segs) if (!r.planted) for (let d = 14; d < r.len && out.length < limit; d += 36) { const p = segPoint(r, d, poleOffset(r)); if (poleSpotClear(p[0], p[1], roadsNear(p[0], p[1], 40)) && !insideBuilding(p[0], p[1], 0.17)) out.push({ p, rot: Math.atan2(r.dx, r.dz), road: r, d }); }
  return out;
}
