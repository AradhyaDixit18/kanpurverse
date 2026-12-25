/**
 * Where Kanpur Metro runs and stands: the line, its piers, every station's way in, and the timetable. Worked out from the map with no
 * drawing code, so the page and the map worker reach the same answer.
 */
import { clearZones } from "@kanpurverse/shared";
import { insideBuilding, roadsNear, type GeoData } from "./roads";
import { metroRoute, type Route } from "./metroRoute";
import { along, lineOf, nearestOn, METRO_CAR, type P2, type Service } from "./railTraffic";
import type { MetroStop } from "./refs";

const HINDI: Record<string, string> = { "Geeta Nagar": "गीता नगर", Rawatpur: "रावतपुर", "LLR Hospital": "एलएलआर अस्पताल", "Moti Jheel": "मोती झील", Chunniganj: "चुन्नीगंज", "Naveen Market": "नवीन मार्केट", "Bada Chauraha": "बड़ा चौराहा", Nayaganj: "नयागंज", "Kanpur Central": "कानपुर सेंट्रल" };
const ORDER = Object.keys(HINDI), SPAN = 28;
export const SIZE = { L: 80, W: 27 };
export interface Stop extends MetroStop { s: number; at: P2; turn: number; raised: boolean; /** Has a proper building over the way down. */ house?: boolean }
export interface Plan { route: Route; from: number; stops: Stop[]; piers: { x: number; z: number; y: number; yaw: number }[]; services: Service[] }
const toRoad = (x: number, z: number, r: number) => { let best = { d: Infinity, w: 0, dx: 1, dz: 0, side: 1 }; for (const q of roadsNear(x, z, r)) { const dx = q.b[0] - q.a[0], dz = q.b[1] - q.a[1], l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - q.a[0]) * dx + (z - q.a[1]) * dz) / l)), ox = x - q.a[0] - dx * t, oz = z - q.a[1] - dz * t, d = Math.hypot(ox, oz) - q.w / 2; if (d < best.d) best = { d, w: q.w, dx: q.dx, dz: q.dz, side: Math.sign(ox * -q.dz + oz * q.dx) || 1 }; } return best; };
/** A clear piece of pavement for an entrance: beside a street, away from walls, as near the station as possible. */
function findSpot(p: P2, taken: (x: number, z: number) => boolean): { x: number; z: number; yaw: number } | null {
  for (let r = 14; r < 130; r += 5) for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2 + r, x = p[0] + Math.cos(a) * r, z = p[1] + Math.sin(a) * r, q = toRoad(x, z, 40); if (q.d < 3.2 || q.d > 8 || q.w < 7 || taken(x, z)) continue; let free = true; for (const u of [-6, -3, 0, 3, 6]) for (const v of [-1.5, 1.5]) { const cx = x + q.dx * u - q.dz * v, cz = z + q.dz * u + q.dx * v; if (insideBuilding(cx, cz, 1.2) || toRoad(cx, cz, 30).d < 1.2) free = false; } if (free) return { x, z, yaw: Math.atan2(q.dx, q.dz) }; } return null;
}
/** Stations whose building is modelled: the middle of its front, and which way that faces. The way in is on the right as one walks up. */
const HOUSES: Record<string, { at: P2; turn: number }> = { "Bada Chauraha": { at: [503.5, -276.3], turn: 2.79 } };
const plans = new WeakMap<GeoData, Plan | null>();
export function metroPlan(geo: GeoData, taken: (x: number, z: number) => boolean = () => false): Plan | null {
  const hit = plans.get(geo); if (hit !== undefined) return hit; const route = metroRoute(geo.metro ?? []); if (!route) { plans.set(geo, null); return null; }
  let from = 0; while (from < route.line.length && along(route.line, from).x < -5750) from += 20; const stops: Stop[] = [];
  for (const name of ORDER) { const st = geo.stations.filter(s => s.name === name).map(s => ({ s, n: nearestOn(route.line, s.p[0], s.p[1]) })).sort((a, b) => a.n.d - b.n.d), under = ["Chunniganj", "Naveen Market", "Bada Chauraha", "Nayaganj", "Kanpur Central"].includes(name), pick = under ? geo.stations.filter(s => s.name === name).pop() : st[0]?.s; if (!pick) continue;
    if (!under && st[0].n.d < 40) { const s = st[0].n.s, q = along(route.line, s), turn = Math.atan2(-q.tz, q.tx), foot = (side: 1 | -1): P2 => { const x = SIZE.L / 2 - 6.8, z = side * (SIZE.W / 2 + 1.7); return [q.x + q.tx * x - q.tz * z, q.z + q.tz * x + q.tx * z]; }, a = foot(1), b = foot(-1), door = insideBuilding(a[0], a[1], 0.4) ? b : a; stops.push({ id: name, name, nameHi: HINDI[name], p: door, s, at: [q.x, q.z], turn, raised: true }); }
    else if (HOUSES[name]) { const { at, turn } = HOUSES[name], x = 4.7, z = -1.1; stops.push({ id: name, name, nameHi: HINDI[name], p: [at[0] + x * Math.cos(turn) + z * Math.sin(turn), at[1] - x * Math.sin(turn) + z * Math.cos(turn)], s: -1, at, turn, raised: false, house: true }); }
    else { const spot = findSpot(pick.p, taken); if (spot) stops.push({ id: name, name, nameHi: HINDI[name], p: [spot.x + Math.sin(spot.yaw) * 2.2, spot.z + Math.cos(spot.yaw) * 2.2], s: -1, at: [spot.x, spot.z], turn: spot.yaw, raised: false }); } }
  const piers: Plan["piers"] = [], raised = stops.filter(s => s.raised); for (let s = from; s < route.portal - 170; s += SPAN) { if (raised.some(q => Math.abs(q.s - s) < SIZE.L / 2 + 3)) continue; let best = s; for (const d of [0, 5, -5, 9, -9]) { const q = along(route.line, s + d); if (toRoad(q.x, q.z, 30).d > 0.9) { best = s + d; break; } } const q = along(route.line, best); piers.push({ x: q.x, z: q.z, y: route.height(best) - 2.35, yaw: Math.atan2(q.tx, q.tz) }); }
  // the running line starts where the drawn viaduct does and carries on a little way into the tunnel
  const pts: P2[] = [], end = route.line.length; for (let s = from; s <= end; s += 15) { const q = along(route.line, s); pts.push([q.x, q.z]); } const tip = along(route.line, end); pts.push([tip.x + tip.tx * 90, tip.z + tip.tz * 90]); const line = lineOf(pts), at = raised.map(s => s.s - from), base = { line, stops: at, speed: 16.5, halt: 20, lengths: [METRO_CAR, METRO_CAR, METRO_CAR] }, services: Service[] = []; for (const back of [false, true]) for (const start of [0, 190]) services.push({ ...base, back, gap: 40, start: start + (back ? 95 : 0) });
  const plan = { route, from, stops, piers, services }; plans.set(geo, plan); return plan;
}

/** Spots the story already uses, which a metro entrance must not cover. */
export const taken = (x: number, z: number) => clearZones().some(c => Math.hypot(c.x - x, c.z - z) < Math.min(c.r, 14) + 9);
/** Ground the stations need: kept clear of buildings, trees and stalls. */
export const metroZones = (plan: Plan | null) => (plan?.stops ?? []).flatMap(s => (s.raised ? [{ x: s.at[0], z: s.at[1], r: 17 }, { x: s.p[0], z: s.p[1], r: 6 }] : s.house ? [{ x: s.at[0] - Math.sin(s.turn) * 6, z: s.at[1] - Math.cos(s.turn) * 6, r: 10 }, { x: s.at[0] + Math.sin(s.turn) * 5, z: s.at[1] + Math.cos(s.turn) * 5, r: 9.5 }, { x: s.at[0] - Math.cos(s.turn) * 12.8, z: s.at[1] + Math.sin(s.turn) * 12.8, r: 4 }] : [{ x: s.at[0] - Math.sin(s.turn) * 5, z: s.at[1] - Math.cos(s.turn) * 5, r: 8.5 }]));
