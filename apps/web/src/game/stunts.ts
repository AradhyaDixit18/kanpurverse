/** Showing off at the wheel: time in the air, and shaving past other people's paint. Rewarded in cash and kept as records. */
import { tally } from "./combatRuntime";
import { shells } from "./damage";
import { useStore, tl } from "../state/store";
import { sfx } from "../audio/sfx";
import type { VehicleKind } from "@kanpurverse/shared";

const air = { t: 0, from: { x: 0, z: 0 }, top: 0 }, near = { at: 0, last: "", chain: 0 };
/** What a flight is worth: nothing for a kerb, a good deal for a second and a half. */
export const flightWorth = (seconds: number, metres: number) => (seconds < 0.75 || metres < 9 ? 0 : Math.round((seconds * 90 + metres * 6) / 10) * 10);
export function stunt(dt: number, v: { x: number; z: number; y: number; speed: number; kind: VehicleKind }) {
  const s = useStore.getState(); if (v.y > 0.35 && Math.abs(v.speed) > 6) { if (!air.t) { air.from = { x: v.x, z: v.z }; air.top = 0; } air.t += dt; air.top = Math.max(air.top, v.y); }
  else if (air.t) { const far = Math.hypot(v.x - air.from.x, v.z - air.from.z), won = flightWorth(air.t, far), t = air.t; air.t = 0; if (won && s.profile) { s.set({ profile: { ...s.profile, coins: s.profile.coins + won } }); tally({ jumps: 1 }, { airBest: Math.round(t * 100) / 100 }); sfx.stunt(); s.toast(tl(`हवा में ${t.toFixed(1)} सेकंड! +₹${won}`, `${t.toFixed(1)} s in the air! +₹${won}`), "reward"); } }
  if (Math.abs(v.speed) < 16) return; const now = performance.now(); for (const c of shells.values()) { if (c.mine || c.id === near.last) continue; const d = Math.hypot(c.x - v.x, c.z - v.z); if (d > c.halfL + 1.5 || d < c.halfW + 0.9) continue; near.last = c.id; near.chain = now - near.at < 5000 ? near.chain + 1 : 1; near.at = now; const p = useStore.getState().profile; if (near.chain % 3 === 0 && p) { const won = 15 * near.chain; s.set({ profile: { ...p, coins: p.coins + won } }); sfx.stunt(); s.toast(tl(`बाल-बाल बचे ×${near.chain}! +₹${won}`, `Near misses ×${near.chain}! +₹${won}`), "reward"); } break; }
}
