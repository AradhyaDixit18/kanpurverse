/**
 * Builds everything that is generated in code before the city appears: ground surfaces, bodies, hair, clothes, fabrics and
 * movements. The work is sliced so the loading screen keeps moving, its progress is real, and nobody's clothes have to be
 * cut in the middle of play.
 */
import { surfacePixels } from "./proceduralTextures";
import { HAIR_STYLES, humanBody, humanClips, humanHair } from "./proceduralHuman";
import { bandGeometry, bottomGeometry, cloth, shoeGeometry, topGeometry } from "./proceduralClothes";
import { CROWD_DETAIL } from "./HumanAvatar";
import { RIDER_FAR } from "./riders";
import { carGeometry, DESIGNS } from "./carBody";
import { kitGeometry } from "./vehicleKit";
import { VEHICLE_SPECS, type VehicleKind } from "@kanpurverse/shared";

const D = CROWD_DETAIL, F = RIDER_FAR;
export const STEPS: (() => unknown)[] = [
  ...(["asphalt", "pavement", "grass", "concrete", "plaster", "dirt"] as const).map(s => () => surfacePixels(s)),
  () => humanClips(),
  // Kanupriya, at full detail
  () => humanBody(true, 1), () => humanHair("Hair_Long", 1), () => topGeometry("kurti", true, 1), () => bottomGeometry("jeans", true, 1), () => shoeGeometry("std", 1), () => bandGeometry("strap", "kurti", true, 1),
  // everyone else
  () => humanBody(true, D), () => humanBody(false, D), ...Object.keys(HAIR_STYLES).map(n => () => humanHair(n, D)),
  ...(["shirt", "fullshirt", "tee", "kurta", "tucked"] as const).map(c => () => topGeometry(c, false, D)), ...(["kurti", "blouse"] as const).map(c => () => topGeometry(c, true, D)),
  ...(["jeans", "salwar"] as const).map(c => () => bottomGeometry(c, false, D)), ...(["leggings", "salwar", "palazzo", "saree"] as const).map(c => () => bottomGeometry(c, true, D)),
  () => shoeGeometry("std", D), () => shoeGeometry("juttis", D), () => bandGeometry("dupatta", "kurti", true, D), () => bandGeometry("pallu", "blouse", true, D), () => bandGeometry("belt", "tucked", false, D),
  // the same people again, coarser, riding in the traffic across the street
  () => humanBody(true, F), () => humanBody(false, F), ...Object.keys(HAIR_STYLES).map(n => () => humanHair(n, F)), ...(["shirt", "fullshirt", "tee", "kurta", "tucked"] as const).map(c => () => topGeometry(c, false, F)), ...(["kurti", "blouse"] as const).map(c => () => topGeometry(c, true, F)),
  ...(["jeans", "salwar"] as const).map(c => () => bottomGeometry(c, false, F)), ...(["leggings", "salwar", "palazzo", "saree"] as const).map(c => () => bottomGeometry(c, true, F)), () => shoeGeometry("std", F), () => shoeGeometry("juttis", F), () => bandGeometry("dupatta", "kurti", true, F), () => bandGeometry("pallu", "blouse", true, F), () => bandGeometry("belt", "tucked", false, F),
  // every vehicle, near and far
  ...(Object.keys(VEHICLE_SPECS) as VehicleKind[]).flatMap(k => [() => kitGeometry(k), ...(DESIGNS[k] ? [() => carGeometry(k), () => carGeometry(k, 0.1)] : [])]),
  ...(["plain", "check", "stripe", "print", "denim", "silk", "leather", "knit"] as const).map(w => () => cloth(0xffffff, w)),
];
let ready: Promise<void> | null = null;
/** Run every step once, reporting 0..1. Later calls share the same promise. */
export function prepareWorld(report: (fraction: number) => void = () => undefined): Promise<void> {
  return (ready ??= (async () => {
    let last = performance.now();
    for (let i = 0; i < STEPS.length; i++) {
      STEPS[i]();
      if (performance.now() - last > 12) { report((i + 1) / STEPS.length); await new Promise(r => setTimeout(r, 0)); last = performance.now(); }
    }
    report(1);
  })());
}
