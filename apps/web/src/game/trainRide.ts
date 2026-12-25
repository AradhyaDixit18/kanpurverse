/**
 * Riding the train the way half of India does: in the open door of a coach, holding the rail. She can climb on wherever a train is standing
 * or crawling, and get off when it slows; let go at speed and she goes rolling. RailwayOsm.tsx says where every coach is.
 */
import { COACH_LENGTH } from "./trainModels";
import { tl } from "../state/store";

export interface Coach { x: number; z: number; yaw: number }
/** The trains on the map now: what each is made of, where its vehicles are and how fast it goes (m/s, towards its front). */
export const trains: { kinds: string[]; at: Coach[]; v: number; to: string[] }[] = [];
/** Doors: how far from the middle of a coach, out and along, and the height of its floor. */
const OUT = 1.68, ALONG = (COACH_LENGTH - 0.8) / 2 - 0.95, FLOOR = 1.4;
export const ride: { train: number; coach: number; side: 1 | -1; end: 1 | -1; on: boolean; since: number } = { train: 0, coach: 0, side: 1, end: 1, on: false, since: 0 };
const place = (c: Coach, side: number, end: number, out = OUT) => { const s = Math.sin(c.yaw), q = Math.cos(c.yaw); return { x: c.x + side * out * q + end * ALONG * s, z: c.z - side * out * s + end * ALONG * q }; };
/** The door within reach, if its train is slow enough to catch. */
export function doorNear(x: number, z: number): { train: number; coach: number; side: 1 | -1; end: 1 | -1 } | null {
  let best: ReturnType<typeof doorNear> = null, d = 2.3; trains.forEach((t, i) => { if (!t || Math.abs(t.v) > 3.4) return; t.at.forEach((c, j) => { if (!/general|sleeper|ac/.test(t.kinds[j]) || Math.abs(c.x - x) > 16 || Math.abs(c.z - z) > 16) return; for (const side of [1, -1] as const) for (const end of [1, -1] as const) { const p = place(c, side, end), q = Math.hypot(p.x - x, p.z - z); if (q < d) { d = q; best = { train: i, coach: j, side, end }; } } }); }); return best;
}
export const boardLabel = (i: number) => { const t = trains[i], where = t?.to; return where?.length ? tl(`ट्रेन पकड़ो · ${where[0]}`, `Catch the train · ${where[1]}`) : tl("ट्रेन पकड़ो", "Catch the train"); };
export function board(d: NonNullable<ReturnType<typeof doorNear>>) { Object.assign(ride, d, { on: true, since: performance.now() }); }
/** Where she stands this moment, or null when the train has gone off the map with her place on it. */
export function perch(): { x: number; y: number; z: number; yaw: number; v: number; dir: number } | null { const t = trains[ride.train], c = t?.at[ride.coach]; if (!ride.on || !t || !c) return null; const p = place(c, ride.side, ride.end); return { ...p, y: FLOOR, yaw: c.yaw + (ride.side > 0 ? Math.PI / 2 : -Math.PI / 2), v: t.v, dir: c.yaw }; }
/** A pace out from the door, on whichever side there is a platform; `ground` gives the height of what is there. */
export function alight(ground: (x: number, z: number) => number): { x: number; y: number; z: number } { const c = trains[ride.train]?.at[ride.coach]; ride.on = false; if (!c) return { x: 0, y: 0, z: 0 }; const a = place(c, ride.side, ride.end, 2.75), b = place(c, -ride.side, ride.end, 2.75), ha = ground(a.x, a.z), hb = ground(b.x, b.z); return hb > ha + 0.2 ? { ...b, y: hb } : { ...a, y: ha }; }
/** While she hangs in the doorway the camera keeps to the open side, wherever the player turns it. */
export function clearOfTrain(yaw: number): number { if (!ride.on) return yaw; const q = perch(); if (!q) return yaw; const ox = Math.sin(q.yaw), oz = Math.cos(q.yaw), x = Math.sin(yaw), z = Math.cos(yaw), out = x * ox + z * oz; return out >= 0.42 ? yaw : Math.atan2(x + ox * (0.42 - out), z + oz * (0.42 - out)); }
