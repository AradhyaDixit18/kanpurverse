/**
 * What can be done to vehicles. Every vehicle near her is known here with its size and what is left of it, whoever drives it; shots and
 * blasts find it, it smokes, burns and goes up, and takes with it whoever stands too near. Carnage.tsx draws fire, wrecks and craters.
 */
import * as THREE from "three";
import type { VehicleKind } from "@kanpurverse/shared";
import { hurtPlayer, mark, standing, tally, wound, type How } from "./combatRuntime";
import { offence } from "./law";
import { alarm } from "./folk";
import { playerPos } from "./refs";
import { shoulderCamera } from "./playerCamera";
import { sfx } from "../audio/sfx";

export interface Shell {
  id: string; kind: VehicleKind; color: number; x: number; /** Height of its underside. */ y: number; z: number; yaw: number; halfW: number; halfL: number; tall: number;
  /** What is left of it, and what it had. */ hp: number; full: number; /** Seconds until it goes up, once it burns. */ fuse: number | null; /** The police's own. */ police?: boolean; /** She is in it. */ mine?: boolean; by: "you" | "them";
  /** It has gone up: take it off the road. */ gone: () => void; /** Something hit it: how hard, which way, and how fast it was shoved (m/s). */ knock?: (damage: number, dx: number, dz: number, shove: number) => void;
}
export const shells = new Map<string, Shell>();
const TOUGH: Partial<Record<VehicleKind, number>> = { bus: 420, schoolbus: 400, truck: 420, van: 220, suv: 210, muv: 200, offroader: 210, policejeep: 260, monster: 2400, supercar: 190, bike: 70, scooter: 60, cruiser: 80, sportbike: 70, auto: 110, rocketauto: 260, erickshaw: 90, cyclerickshaw: 60 };
export const toughness = (kind: VehicleKind) => TOUGH[kind] ?? 170;

/** The first vehicle along a line, and where. */
export function shellAlong(o: THREE.Vector3Like, d: THREE.Vector3Like, range: number, not?: string): { s: Shell; dist: number } | null {
  let best: { s: Shell; dist: number } | null = null; for (const s of shells.values()) {
    if (s.id === not) continue; const sn = Math.sin(s.yaw), cs = Math.cos(s.yaw), ox = o.x - s.x, oz = o.z - s.z, lx = ox * cs - oz * sn, lz = ox * sn + oz * cs, dx = d.x * cs - d.z * sn, dz = d.x * sn + d.z * cs; let t0 = 0, t1 = range;
    for (const [p, v, lo, hi] of [[lx, dx, -s.halfW, s.halfW], [o.y - s.y, d.y, 0.15, s.tall], [lz, dz, -s.halfL, s.halfL]]) { if (Math.abs(v) < 1e-6) { if (p < lo || p > hi) { t0 = 1; t1 = 0; } continue; } const a = (lo - p) / v, b = (hi - p) / v; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); }
    if (t0 <= t1 && t0 < range && (!best || t0 < best.dist)) best = { s, dist: t0 }; } return best;
}
/** Damage from outside. A burning vehicle has a few seconds left; a ruined one none. `meant`: more than the kind of bump that happens in traffic, so somebody will call the police. */
export function dent(s: Shell, damage: number, by: "you" | "them", dx = 0, dz = 0, shove = damage * 0.02, meant = damage > 4) {
  if (damage <= 0) return; s.hp -= damage; s.by = by; s.knock?.(damage, dx, dz, shove); if (by === "you" && !s.mine && (meant || s.hp <= 0)) offence("wreck", s.x, s.z); if (s.hp <= 0 && s.fuse === null) { s.fuse = s.hp < -s.full * 0.35 ? 0 : 2.6 + Math.random() * 2.4; }
}
/** Everything within `r` metres is thrown about and hurt, most at the middle. */
export function blast(x: number, y: number, z: number, r: number, damage: number, by: "you" | "them", skip?: string) {
  mark({ kind: "boom", x, y, z, dx: 0, dy: 1, dz: 0, power: r }); sfx.explode(x, z); if (by === "you") { offence("blast", x, z); tally({ booms: 1 }); } else alarm(x, z, 55, 12);
  const how: How = { by, kind: "blast" }, mine = Math.hypot(playerPos.x - x, playerPos.y + 0.9 - y, playerPos.z - z); shoulderCamera.jolt(Math.max(0, 1.1 - mine * 0.022)); if (mine < r * 1.05) hurtPlayer(Math.round(damage * 0.62 * Math.pow(1 - mine / (r * 1.1), 1.1)), "blast", { x, z });
  for (const e of standing()) { const dx = e.pos.x - x, dz = e.pos.z - z, d = Math.hypot(dx, e.pos.y + 0.9 - y, dz), f = 1 - d / (r * 1.15); if (f <= 0) continue; const n = Math.hypot(dx, dz) || 1; wound(e, Math.round(damage * f * 1.25), 2.4 * f, dx / n, dz / n, 3 + 11 * f, { ...how, lift: 2 + 6 * f }); }
  for (const s of [...shells.values()]) { if (s.id === skip) continue; const dx = s.x - x, dz = s.z - z, d = Math.max(0, Math.hypot(dx, dz) - s.halfL * 0.6), f = 1 - d / (r * 1.1); if (f > 0) { const n = Math.hypot(dx, dz) || 1; dent(s, damage * 1.7 * f, by, dx / n, dz / n, 7 * f); } }
}
/** Her vehicle has run into something at `v` m/s: whichever vehicle is in front takes its share. */
export function ram(id: string, x: number, z: number, yaw: number, v: number, halfL: number, crush: boolean) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw), way = v < 0 ? -1 : 1; for (const s of [...shells.values()]) { if (s.id === id) continue; const dx = s.x - x, dz = s.z - z, along = (dx * fx + dz * fz) * way, side = Math.abs(dx * fz - dz * fx); if (along < 0 || along > halfL + Math.max(s.halfL, s.halfW) + 0.9 || side > s.halfW + s.halfL * 0.7 + 1) continue; const n = Math.hypot(dx, dz) || 1; dent(s, crush ? 900 : Math.max(0, Math.abs(v) - 4) * 5.5, "you", (fx * way * 0.8 + (dx / n) * 0.4), (fz * way * 0.8 + (dz / n) * 0.4), Math.min(9, Math.abs(v) * 0.42), crush || Math.abs(v) > 16); return s; } return null;
}
const was = new Map<string, { x: number; z: number }>();
/** Every step of play: what is burning burns down, and goes up. */
export function stepShells(dt: number) {
  for (const s of [...shells.values()]) {
    // at speed the smoke is drawn out thin behind it, or it would stand between the camera and her
    const share = s.hp / s.full, v = was.has(s.id) && dt > 0 ? Math.hypot(s.x - was.get(s.id)!.x, s.z - was.get(s.id)!.z) / dt : 0; if (share < 0.45) was.set(s.id, { x: s.x, z: s.z }); if (share < 0.45 && Math.random() < dt * (s.fuse !== null ? 0 : 9 / (1 + v * 0.45))) mark({ kind: "fumes", x: s.x + Math.sin(s.yaw) * s.halfL * 0.72, y: s.y + s.tall * 0.62, z: s.z + Math.cos(s.yaw) * s.halfL * 0.72, dx: 0, dy: 1, dz: 0, power: share < 0.22 ? 1 : 0.55 });
    if (s.fuse === null) continue; s.fuse -= dt; if (Math.random() < dt * 26) mark({ kind: "burn", x: s.x + Math.sin(s.yaw) * s.halfL * (0.72 - Math.random() * 0.5) + (Math.random() - 0.5) * s.halfW, y: s.y + s.tall * 0.6, z: s.z + Math.cos(s.yaw) * s.halfL * (0.72 - Math.random() * 0.5) + (Math.random() - 0.5) * s.halfW, dx: 0, dy: 1, dz: 0, power: 0.8 });
    if (s.fuse > 0) continue; shells.delete(s.id); was.delete(s.id); wrecks.list.push({ id: ++wrecks.n, kind: s.kind, x: s.x, y: s.y, z: s.z, yaw: s.yaw, at: performance.now(), spin: (Math.random() - 0.5) * 0.7 }); if (wrecks.list.length > 8) wrecks.list.shift(); s.gone(); blast(s.x, s.y + 0.6, s.z, 5.5 + s.halfL * 0.75, 95, s.by, s.id);
  }
}
/** Burnt out, and left where they stood. */
export interface Wreck { id: number; kind: VehicleKind; x: number; y: number; z: number; yaw: number; at: number; /** How far the blast turned it. */ spin: number }
export const wrecks: { list: Wreck[]; n: number } = { list: [], n: 0 };
export function resetCarnage() { shells.clear(); was.clear(); wrecks.list = []; }
