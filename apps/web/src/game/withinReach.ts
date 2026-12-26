/** Which of the vehicles standing about she would get into from here: the one whose side is nearest, not the first in some list. */
import { VEHICLE_SPECS, type VehicleKind } from "@kanpurverse/shared";

export interface Standing { id: string; kind: VehicleKind; x: number; y: number; z: number }
/** As far as a hand and two steps reach, measured to the middle (m). */
const REACH = 4.5, BOAT = 5.9;
export function nearestRide<T extends Standing>(list: Iterable<T>, x: number, y: number, z: number): { v: T; d: number; gap: number } | null {
  let best: { v: T; d: number; gap: number } | null = null;
  for (const v of list) { const d = Math.hypot(v.x - x, v.z - z), spec = VEHICLE_SPECS[v.kind]; if (Math.abs(v.y - y) > 3.6 || d >= (spec.cls === "boat" ? BOAT : REACH)) continue; const gap = d - (spec.size[0] + spec.size[2]) / 4; if (!best || gap < best.gap) best = { v, d, gap }; }
  return best;
}
