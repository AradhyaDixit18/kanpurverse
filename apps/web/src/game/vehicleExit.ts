import type * as Rapier from "@dimforge/rapier3d-compat";
import { vehicleExitCandidates, type VehicleSnapshot, type VehicleSeat, type Vec3 } from "@kanpurverse/shared";
import { CHARACTER } from "./characterPhysics";
import { VEHICLE_SPECS } from "@kanpurverse/shared";
import { waterAt } from "./waterMap";

/** Collision masks: everything but the unseen shore walls (group 6) and the drowned steps (7); and everything but the steps. */
const NOT_SHORE = 0x1ff3f, NOT_SHALLOWS = 0x1ff7f;
/** From a boat: the nearest step, pier or bank within a stride or two, never the open water. */
function shoreExit(world: Rapier.World, rapier: Pick<typeof Rapier, "Capsule" | "Ray">, boat: VehicleSnapshot, playerBody?: Rapier.RigidBody, hull?: Rapier.RigidBody): Vec3 | null {
  const capsule = new rapier.Capsule(CHARACTER.halfHeight, CHARACTER.radius), size = VEHICLE_SPECS[boat.kind].size;
  for (let r = size[0] / 2 + 0.6; r <= size[2] / 2 + 3; r += 0.45) for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2, x = boat.p[0] + Math.cos(a) * r, z = boat.p[2] + Math.sin(a) * r, own = (c: Rapier.Collider) => !c.isSensor() && c.parent()?.handle !== hull?.handle;
    const hit = world.castRay(new rapier.Ray({ x, y: 3.6, z }, { x: 0, y: -1, z: 0 }), 4, true, undefined, NOT_SHORE, undefined, playerBody, own); if (!hit) continue; const top = 3.6 - hit.timeOfImpact; if (top > 1.9 || (waterAt(x, z) ? top < 0.12 : top < -0.2)) continue;
    let blocked = false; world.intersectionsWithShape({ x, y: top + CHARACTER.feetOffset + 0.03, z }, { x: 0, y: 0, z: 0, w: 1 }, capsule, () => { blocked = true; return false; }, undefined, NOT_SHALLOWS, undefined, playerBody, own); if (!blocked) return [x, top, z];
  }
  return null;
}

/** Query the actual streamed physics scene, including procedural walls and other vehicles. */
export function findClearVehicleExit(world: Rapier.World, rapier: Pick<typeof Rapier, "Capsule" | "Ray">, vehicle: VehicleSnapshot, seat: VehicleSeat, playerBody?: Rapier.RigidBody, occupiedBody?: Rapier.RigidBody): Vec3 | null {
  if (VEHICLE_SPECS[vehicle.kind].cls === "boat") return shoreExit(world, rapier, vehicle, playerBody, occupiedBody);
  const capsule = new rapier.Capsule(CHARACTER.halfHeight, CHARACTER.radius);
  for (const candidate of vehicleExitCandidates(vehicle.kind, vehicle.p, vehicle.q, seat)) {
    const ground = world.castRayAndGetNormal(new rapier.Ray({ x: candidate[0], y: 0.65, z: candidate[2] }, { x: 0, y: -1, z: 0 }), 0.9, true, undefined, undefined, undefined, playerBody, c => !c.isSensor());
    if (!ground || ground.normal.y < 0.7) continue;
    const y = 0.65 - ground.timeOfImpact;
    if (y < -0.2 || y > 0.45) continue; // current city is at grade; do not exit onto a roof or into a hole
    let blocked = false;
    world.intersectionsWithShape({ x: candidate[0], y: y + CHARACTER.feetOffset, z: candidate[2] }, { x: 0, y: 0, z: 0, w: 1 }, capsule, () => { blocked = true; return false; }, undefined, undefined, undefined, playerBody, c => !c.isSensor());
    // Sweep the whole capsule, excluding the occupied chassis, so a thin wall between
    // seat and endpoint cannot be skipped by choosing a clear point on its far side.
    const passage = world.castShape({ x: vehicle.p[0], y: y + CHARACTER.feetOffset, z: vehicle.p[2] }, { x: 0, y: 0, z: 0, w: 1 }, { x: candidate[0] - vehicle.p[0], y: 0, z: candidate[2] - vehicle.p[2] }, capsule, 0.02, 1, true, undefined, undefined, undefined, playerBody, c => !c.isSensor() && c.parent()?.handle !== occupiedBody?.handle);
    if (!blocked && !passage) return [candidate[0], y, candidate[2]];
  }
  return null;
}
