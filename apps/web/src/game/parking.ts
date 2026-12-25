/**
 * The two-wheelers standing outside the shops. The map tiles say where (frontage.ts); this remembers which of them has been knocked over
 * or ridden away, for as long as the street stands. ParkedBikes.tsx draws them, carjack.ts turns one into a vehicle she can ride.
 */
import type { VehicleKind } from "@kanpurverse/shared";
import { PLACE } from "./frontage";

export interface ParkedBike { id: string; x: number; z: number; yaw: number; kind: VehicleKind; color: number; /** Lean from upright (rad, to its left is negative), how fast that changes, and where it comes to rest. */ lean: number; spin: number; rest: number; /** Sliding over the ground (m/s). */ vx: number; vz: number; /** On its side. */ down: boolean; /** Moving: its place has to be worked out again. */ live: boolean }
/** Resting on the side stand. */
export const STAND = -0.17;
const TINTS = [0x15161a, 0x15161a, 0x8c1a1a, 0x20407a, 0xd9d9d6, 0x5d6166, 0x1f6f78, 0x3a3d42, 0xb3231d];
const kindOf = (s: number): VehicleKind => (s < 0.47 ? "bike" : s < 0.87 ? "scooter" : s < 0.965 ? "cruiser" : "sportbike");
const tiles = new Map<string, ParkedBike[]>(), away = new Set<string>();
export const parking = {
  /** Goes up whenever the list has changed. */ version: 0,
  /** Everything standing in the tiles that are up. */ list: [] as ParkedBike[],
  /** The tiles that are standing now. */
  sync(up: { key: string; list: Float32Array }[]) {
    const keep = new Set(up.map(t => t.key)); let changed = false; for (const k of tiles.keys()) if (!keep.has(k)) { tiles.delete(k); changed = true; }
    for (const t of up) { if (tiles.has(t.key)) continue; const out: ParkedBike[] = []; for (let i = 0; i + PLACE <= t.list.length; i += PLACE) { const id = `park:${t.key}:${i}`, s = t.list[i + 3]; if (away.has(id)) continue; out.push({ id, x: t.list[i], z: t.list[i + 1], yaw: t.list[i + 2], kind: kindOf(s), color: TINTS[Math.floor(s * 997) % TINTS.length], lean: STAND, spin: 0, rest: STAND, vx: 0, vz: 0, down: false, live: false }); } tiles.set(t.key, out); changed = true; }
    if (changed) { this.list = [...tiles.values()].flat(); this.version++; }
  },
  get(id: string) { return this.list.find(b => b.id === id) ?? null; },
  /** The nearest one she could swing a leg over. */
  near(x: number, z: number): { b: ParkedBike; d: number } | null { let best: { b: ParkedBike; d: number } | null = null; for (const b of this.list) { if (Math.abs(b.x - x) > 3 || Math.abs(b.z - z) > 3) continue; const s = Math.sin(b.yaw), c = Math.cos(b.yaw), dx = x - b.x, dz = z - b.z, d = Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - 0.35), Math.max(0, Math.abs(dx * s + dz * c) - 0.9)); if (d < 1.1 && (!best || d < best.d)) best = { b, d }; } return best; },
  /** Ridden away. */
  take(id: string) { const b = this.get(id); if (!b) return null; away.add(id); for (const [k, l] of tiles) if (l.includes(b)) tiles.set(k, l.filter(o => o !== b)); this.list = this.list.filter(o => o !== b); this.version++; return b; },
  /** Something ran into it, or a blast caught it: over it goes, away from the blow. */
  topple(b: ParkedBike, dx: number, dz: number, shove: number) { const right = -(dx * Math.cos(b.yaw) - dz * Math.sin(b.yaw)); b.vx += dx * shove * 0.55; b.vz += dz * shove * 0.55; if (!b.down) { b.down = true; b.rest = (Math.abs(right) > 0.12 ? Math.sign(right) : -1) * 1.36; b.spin += Math.sign(b.rest) * (1.2 + Math.min(6, shove) * 0.7); } b.live = true; },
  /** Falling, sliding, and taking the next one in the row down with it. */
  step(dt: number, near: ParkedBike[]) {
    for (const b of near) { if (!b.live) continue; const slow = Math.exp(-dt * 4.5); b.x += b.vx * dt; b.z += b.vz * dt; b.vx *= slow; b.vz *= slow; b.spin += Math.sign(b.rest) * Math.min(1, Math.abs(b.lean) + 0.25) * 13 * dt; const was = b.lean; b.lean += b.spin * dt;
      if (Math.abs(was) < 0.62 && Math.abs(b.lean) >= 0.62) { const side = -Math.sign(b.rest), sx = Math.cos(b.yaw) * side, sz = -Math.sin(b.yaw) * side; for (const o of near) { if (o === b || o.down) continue; const ox = o.x - b.x, oz = o.z - b.z; if (Math.hypot(ox, oz) < 1.15 && ox * sx + oz * sz > 0.3) this.topple(o, sx, sz, 1.4); } }
      if (Math.abs(b.lean) > 1.36) { b.lean = b.rest; b.spin = Math.abs(b.spin) > 2.2 ? -b.spin * 0.22 : 0; } if (!b.spin && Math.abs(b.vx) + Math.abs(b.vz) < 0.05) { b.vx = b.vz = 0; b.live = false; } }
  },
  /** A new game. */
  reset() { tiles.clear(); away.clear(); this.list = []; this.version++; },
};
