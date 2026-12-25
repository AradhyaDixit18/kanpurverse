/**
 * Taking somebody else's vehicle. Traffic.tsx says what is on the road; Player.tsx walks her through it: a hand on the door, the driver
 * out on the street, and away. The vehicle keeps its paint and its place, and from then on is hers like any other.
 */
import { TWO_WHEELERS, VEHICLE_HEIGHT, VEHICLE_INFO, VEHICLE_SPECS, vehicleLocalToWorld, vehicleSeats, type VehicleKind, type VehicleSnapshot } from "@kanpurverse/shared";
import type { Mover, TrafficSim } from "./trafficSim";
import { crewOf, riderLook } from "./riders";
import { passers } from "./cast";
import { throwOut } from "./Crowd";
import { offence, watched } from "./law";
import { parking } from "./parking";
import { alarm } from "./folk";
import { tally } from "./combatRuntime";
import { useStore, tl } from "../state/store";
import { sfx } from "../audio/sfx";

export const street: { sim: TrafficSim | null; kinds: VehicleKind[]; paint: (i: number) => number; /** Police in a hurry: the traffic makes way for them. */ rush: { x: number; z: number; yaw: number; v: number } | null } = { sim: null, kinds: [], paint: () => 0xffffff, rush: null };
/** Anything rolling faster than this will not wait for her (m/s). */
export const TOO_FAST = 5;
/** The nearest vehicle in the traffic she could take from where she stands. */
export function takeable(x: number, z: number): { i: number; d: number } | null {
  const sim = street.sim; if (!sim) return null; let best: { i: number; d: number } | null = null; sim.movers.forEach((m, i) => { if (!m.live || m.v > TOO_FAST || m.y > 0.6 || i >= street.kinds.length) return; const dx = x - m.x, dz = z - m.z, s = Math.sin(m.yaw), c = Math.cos(m.yaw), side = Math.abs(dx * c - dz * s) - m.body.halfW, along = Math.abs(dx * s + dz * c) - m.body.halfL, d = Math.hypot(Math.max(0, side), Math.max(0, along)); if (d < 2.1 && (!best || d < best.d)) best = { i, d }; }); return best;
}
export const takeLabel = (i: number): [string, string] => { const k = street.kinds[i], m = street.sim!.movers[i], n = VEHICLE_INFO[k]; return m.empty ? [`${n.nameHi} ले लो`, `Take the ${n.name}`] : TWO_WHEELERS.includes(k) || VEHICLE_SPECS[k].cls === "three" || VEHICLE_SPECS[k].cls === "pedal" ? [`उतारो और ${n.nameHi} ले लो`, `Pull them off and take the ${n.name}`] : [`ड्राइवर को खींचो, ${n.nameHi} ले लो`, `Drag the driver out of the ${n.name}`]; };
export interface Jack { i: number; m: Mover; t: number; x: number; z: number; yaw: number; from: { x: number; z: number }; out: boolean }
/** She has made up her mind: where to stand, and which way to face. */
export function begin(i: number, x: number, z: number): Jack | null {
  const m = street.sim?.movers[i]; if (!m?.live) return null; const kind = street.kinds[i], two = VEHICLE_SPECS[kind].cls === "two" || VEHICLE_SPECS[kind].cls === "pedal", seat = vehicleSeats(kind).driver.seat, dx = x - m.x, dz = z - m.z, left = dx * Math.cos(m.yaw) - dz * Math.sin(m.yaw) > 0, side = two ? (left ? 1 : -1) : -1; m.held = true; m.v = 0;
  const [a, , b] = vehicleLocalToWorld([m.x, 0, m.z], m.yaw, [side * (m.body.halfW + 0.42), 0, two ? seat[2] : seat[2] + 0.1]); return { i, m, t: 0, x: a, z: b, yaw: m.yaw - (side * Math.PI) / 2, from: { x, z }, out: false };
}
/** Out they come: the driver over her shoulder, whoever else was in it on their own feet. */
export function haulOut(j: Jack) {
  if (j.out) return; j.out = true; const kind = street.kinds[j.i], m = j.m; if (m.empty) return; const list = crewOf(kind, j.i), fx = Math.sin(j.yaw), fz = Math.cos(j.yaw), first = list[0] ? riderLook(kind, list[0]) : passers(12)[(j.i * 2) % 12]; sfx.doorOpen();
  // past her on her left, on to the road
  const lx = Math.cos(j.yaw), lz = -Math.sin(j.yaw); throwOut({ ...first, pace: 1.2 }, { x: j.x + fx * 0.25 + lx * 0.35, z: j.z + fz * 0.25 + lz * 0.35, yaw: j.yaw + Math.PI, push: { x: -fx * 3.4 + lx * 1.2, y: 1.1, z: -fz * 3.4 + lz * 1.2 }, hurt: 4 });
  list.slice(1, 3).forEach((who, n) => { const [px, , pz] = vehicleLocalToWorld([m.x, 0, m.z], m.yaw, [(n % 2 ? -1 : 1) * (m.body.halfW + 0.6), 0, -0.4 - n * 0.5]); throwOut({ ...riderLook(kind, who), pace: 1.15 }, { x: px, z: pz, yaw: m.yaw + (n % 2 ? -1 : 1) * 1.4, push: { x: 0, y: 0, z: 0 }, hurt: 0 }); });
  alarm(m.x, m.z, 15, 5); m.empty = true;
}
let taken = 0;
/** The mover leaves the traffic and becomes a vehicle she can drive. Returns its id. */
export function keep(j: Jack): string { const m = j.m, id = own(street.kinds[j.i], m.x, m.y, m.z, m.yaw, street.paint(j.i)); street.sim!.remove(m); return id; }
/** One of those outside the shops (parking.ts), with nobody on it. */
export function rideOff(id: string): string | null { const b = parking.take(id); return b && own(b.kind, b.x, 0, b.z, b.yaw, b.color); }
function own(kind: VehicleKind, x: number, y: number, z: number, yaw: number, color: number): string {
  const s = useStore.getState(), id = `got_${Date.now().toString(36)}_${++taken}`, snap: VehicleSnapshot = { id, kind, p: [x, y + VEHICLE_HEIGHT[kind] / 2 + 0.05, z], q: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], v: 0, color, taken: true }, seen = watched(x, z, 60);
  // only the last few stay where she left them
  const old = Object.values(s.vehicles).filter(v => v.taken).sort((a, b) => Math.hypot(b.p[0] - x, b.p[2] - z) - Math.hypot(a.p[0] - x, a.p[2] - z)), vehicles = { ...s.vehicles }; while (old.length > 4) delete vehicles[old.shift()!.id]; s.set({ vehicles: { ...vehicles, [id]: snap } });
  tally({ stolen: 1 }); offence(kind === "policejeep" ? "policecar" : "theft", x, z); if (!seen && kind !== "policejeep") s.toast(tl("गाड़ी अब आपकी। किसी ने फ़ोन किया तो पुलिस आएगी!", "It's yours now. If somebody calls it in, the police will come!")); return id;
}
