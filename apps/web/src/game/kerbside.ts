/**
 * Her own scooter or car, standing at the kerb when she comes out of the police station or the hospital. Without it she would be at the far
 * end of the city with nothing but her feet, or somebody else's motorcycle and the police after her once more.
 */
import { DEFAULT_FUEL_LEVEL, VEHICLE_HEIGHT, VEHICLE_INFO, VEHICLE_SPECS, type VehicleSnapshot } from "@kanpurverse/shared";
import { useStore } from "../state/store";
import { fuelLevels } from "./fuelRuntime";
import { vehicleRuntime } from "./refs";
import { insideBuilding, roadsNear, segPoint, segYaw, type Seg } from "./roads";

const offRoad = (s: Seg, x: number, z: number) => { const t = Math.max(0, Math.min(s.len, (x - s.a[0]) * s.dx + (z - s.a[1]) * s.dz)); return Math.hypot(s.a[0] + s.dx * t - x, s.a[1] + s.dz * t - z) - s.w / 2; };
/** The nearest free place beside a road, facing the way the traffic goes on that side of it. */
export function kerbNear(x: number, z: number, free: (x: number, z: number) => boolean = () => true, reach = 32): { x: number; z: number; yaw: number } | null {
  const near = roadsNear(x, z, reach + 12); let best: { x: number; z: number; yaw: number; d: number } | null = null;
  for (const s of near) { if (s.len < 5) continue; for (const side of [1, -1]) for (let t = 1.5; t <= s.len - 1.5; t += 2) {
    const [px, pz] = segPoint(s, t, side * (s.w / 2 + 0.55)), d = Math.hypot(px - x, pz - z); if (d < 3 || d > reach || (best && d >= best.d)) continue;
    if (insideBuilding(px, pz, 0.7) || near.some(o => o !== s && offRoad(o, px, pz) < 0.3) || !free(px, pz)) continue;
    // traffic keeps left: along one edge the nearest lane runs with the street, along the other against it
    best = { x: px, z: pz, yaw: segYaw(s, !!s.oneway || side < 0), d };
  } }
  return best && { x: best.x, z: best.z, yaw: best.yaw };
}
/** Stand it there, mended enough to ride and with something in the tank. Returns what it is, or null when it is near already or there is none. */
export function bringRound(x: number, z: number): VehicleSnapshot["kind"] | null {
  const s = useStore.getState(), last = s.lastVehicle, id = [...(last && s.ownedVehicles.includes(last) ? [last] : []), ...s.ownedVehicles].find(o => { const v = s.vehicles[o]; return !!v && !v.driver && !["boat", "air"].includes(VEHICLE_SPECS[v.kind].cls); }); if (!id) return null;
  const v = s.vehicles[id], now = vehicleRuntime.get(id); if (Math.hypot((now?.x ?? v.p[0]) - x, (now?.z ?? v.p[2]) - z) < 40) return null;
  const at = kerbNear(x, z, (a, b) => { for (const [o, q] of vehicleRuntime) if (o !== id && Math.hypot(q.x - a, q.z - b) < 3.4) return false; return true; }); if (!at) return null;
  const h = s.game.vehicleHealth[id], vehicles = { ...s.vehicles }; delete vehicles[id]; fuelLevels.set(id, Math.max(0.4, fuelLevels.get(id) ?? DEFAULT_FUEL_LEVEL)); // taken off the street first, so that it is made afresh where it is put
  s.set({ vehicles, game: { ...s.game, vehicleHealth: { ...s.game.vehicleHealth, ...(h ? { [id]: { engine: Math.max(70, h.engine), body: Math.max(60, h.body) } } : {}) } } });
  setTimeout(() => { const t = useStore.getState(); if (!t.vehicles[id]) t.set({ vehicles: { ...t.vehicles, [id]: { ...v, p: [at.x, VEHICLE_HEIGHT[v.kind] / 2 + 0.08, at.z], q: [0, Math.sin(at.yaw / 2), 0, Math.cos(at.yaw / 2)], v: 0, driver: undefined } } }); }, 120); return v.kind;
}
/** The words for it, to go after what else there is to say. */
export const outside = (kind: VehicleSnapshot["kind"] | null): [string, string] => (kind ? [` आपकी ${VEHICLE_INFO[kind].nameHi} बाहर खड़ी है।`, ` Your ${VEHICLE_INFO[kind].name} is outside.`] : ["", ""]);
