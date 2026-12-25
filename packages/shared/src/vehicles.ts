import type { VehicleKind } from "./protocol";
export interface VehicleSpec {
  accel: number; max: number; turn: number; size: [number, number, number]; seats: number; wheelR: number;
  wheelBase: number; steerLock: number; brake: number; grip: number; drag: number; response: number; steerFade: number;
  /** Visual/handling family. */
  cls: "car" | "two" | "three" | "heavy" | "pedal" | "boat" | "air";
}
type S = Omit<VehicleSpec, "turn" | "seats" | "drag"> & { drag?: number; seats?: number };
const v = (s: S): VehicleSpec => ({ turn: 2, seats: 2, drag: s.cls === "two" ? 0.0022 : s.cls === "heavy" ? 0.0026 : 0.0016, ...s });
/** Handling sheet. Sizes are metres [width, height, length]; speeds m/s; accelerations m/s²; grip in g. */
export const VEHICLE_SPECS: Record<VehicleKind, VehicleSpec> = {
  hatchback: v({ cls: "car", accel: 9, max: 30, size: [1.72, 1.5, 3.85], wheelR: 0.31, wheelBase: 2.45, steerLock: 0.55, brake: 10, grip: 0.95, response: 9, steerFade: 16 }),
  sedan: v({ cls: "car", accel: 8.5, max: 33, size: [1.74, 1.5, 4.0], wheelR: 0.32, wheelBase: 2.45, steerLock: 0.52, brake: 10, grip: 0.95, response: 8, steerFade: 18 }),
  taxi: v({ cls: "car", accel: 8.5, max: 28, size: [1.72, 1.5, 3.95], wheelR: 0.31, wheelBase: 2.45, steerLock: 0.55, brake: 10, grip: 0.92, response: 8.5, steerFade: 16 }),
  compactsuv: v({ cls: "car", accel: 8.5, max: 32, size: [1.8, 1.64, 4.0], wheelR: 0.36, wheelBase: 2.5, steerLock: 0.52, brake: 10, grip: 0.9, response: 7.5, steerFade: 17 }),
  suv: v({ cls: "car", accel: 7.5, max: 31, size: [1.86, 1.88, 4.6], wheelR: 0.4, wheelBase: 2.75, steerLock: 0.5, brake: 10, grip: 0.85, response: 6, steerFade: 18 }),
  muv: v({ cls: "car", accel: 7.2, max: 31, size: [1.83, 1.8, 4.75], wheelR: 0.37, wheelBase: 2.75, steerLock: 0.5, brake: 10, grip: 0.86, response: 6, steerFade: 19 }),
  offroader: v({ cls: "car", accel: 8, max: 28, size: [1.82, 1.9, 3.98], wheelR: 0.42, wheelBase: 2.45, steerLock: 0.55, brake: 10, grip: 0.82, response: 7, steerFade: 15 }),
  bike: v({ cls: "two", accel: 8.5, max: 26, size: [0.72, 1.05, 2.0], wheelR: 0.3, wheelBase: 1.25, steerLock: 0.6, brake: 10, grip: 1.0, response: 12, steerFade: 12 }),
  cruiser: v({ cls: "two", accel: 7.5, max: 31, size: [0.8, 1.1, 2.15], wheelR: 0.33, wheelBase: 1.38, steerLock: 0.55, brake: 10, grip: 0.95, response: 9, steerFade: 14 }),
  sportbike: v({ cls: "two", accel: 12, max: 40, size: [0.78, 1.1, 2.0], wheelR: 0.31, wheelBase: 1.35, steerLock: 0.55, brake: 11, grip: 1.1, response: 14, steerFade: 18 }),
  scooter: v({ cls: "two", accel: 7, max: 22, size: [0.7, 1.1, 1.83], wheelR: 0.24, wheelBase: 1.27, steerLock: 0.65, brake: 10, grip: 0.95, response: 12, steerFade: 10 }),
  auto: v({ cls: "three", accel: 5.5, max: 16, size: [1.4, 1.75, 2.65], wheelR: 0.27, wheelBase: 1.95, steerLock: 0.7, brake: 10, grip: 0.75, response: 7, steerFade: 9 }),
  erickshaw: v({ cls: "three", accel: 3.8, max: 7, size: [1.3, 1.8, 2.9], wheelR: 0.3, wheelBase: 2.0, steerLock: 0.7, brake: 10, grip: 0.75, response: 6, steerFade: 8 }),
  cyclerickshaw: v({ cls: "pedal", accel: 2.2, max: 4.5, size: [1.1, 1.8, 2.6], wheelR: 0.33, wheelBase: 1.7, steerLock: 0.75, brake: 10, grip: 0.7, response: 5, steerFade: 6 }),
  van: v({ cls: "heavy", accel: 6, max: 22, size: [1.55, 1.85, 3.8], wheelR: 0.33, wheelBase: 2.25, steerLock: 0.58, brake: 10, grip: 0.78, response: 5.5, steerFade: 14 }),
  schoolbus: v({ cls: "heavy", accel: 4.5, max: 20, size: [2.4, 2.9, 8.0], wheelR: 0.45, wheelBase: 4.6, steerLock: 0.52, brake: 10, grip: 0.65, response: 3.5, steerFade: 14 }),
  bus: v({ cls: "heavy", accel: 4.2, max: 22, size: [2.5, 3.1, 10.5], wheelR: 0.5, wheelBase: 6.0, steerLock: 0.5, brake: 10, grip: 0.62, response: 3.2, steerFade: 14 }),
  truck: v({ cls: "heavy", accel: 4.5, max: 22, size: [2.4, 2.8, 7.5], wheelR: 0.5, wheelBase: 4.2, steerLock: 0.52, brake: 10, grip: 0.62, response: 3.4, steerFade: 14 }),
  policejeep: v({ cls: "car", accel: 10.5, max: 37, size: [1.86, 1.88, 4.6], wheelR: 0.4, wheelBase: 2.75, steerLock: 0.54, brake: 11.5, grip: 1.0, response: 8, steerFade: 20 }),
  supercar: v({ cls: "car", accel: 17, max: 62, size: [1.98, 1.2, 4.52], wheelR: 0.345, wheelBase: 2.66, steerLock: 0.5, brake: 15, grip: 1.45, response: 12, steerFade: 26, drag: 0.0008 }),
  monster: v({ cls: "car", accel: 12.5, max: 34, size: [2.7, 3.02, 5.0], wheelR: 0.82, wheelBase: 3.05, steerLock: 0.56, brake: 12, grip: 1.05, response: 6.5, steerFade: 16 }),
  rocketauto: v({ cls: "three", accel: 14, max: 36, size: [1.4, 1.75, 2.65], wheelR: 0.27, wheelBase: 1.95, steerLock: 0.62, brake: 14, grip: 1.25, response: 10, steerFade: 22, drag: 0.0008 }),
  // The flying cot hangs in the air; `size[1] / 2` is how far its middle sits above the ground when it lands.
  khatola: v({ cls: "air", accel: 15, max: 44, size: [1.5, 1.1, 2.4], wheelR: 0.3, wheelBase: 1.6, steerLock: 0.5, brake: 12, grip: 1, response: 5, steerFade: 20 }),
  // Boats float at half height: `size[1] / 2` is how far their middle sits above the waterline.
  rowboat: v({ cls: "boat", accel: 1.5, max: 2.7, size: [1.7, 1.0, 6.2], wheelR: 0.3, wheelBase: 3, steerLock: 0.6, brake: 1.2, grip: 0.4, response: 3, steerFade: 6 }),
  motorboat: v({ cls: "boat", accel: 3.4, max: 12.5, size: [2.0, 1.1, 5.2], wheelR: 0.3, wheelBase: 2.6, steerLock: 0.5, brake: 2.5, grip: 0.4, response: 3, steerFade: 9 }),
};

/**
 * Player-facing catalogue. Every model is an original Velto Studios design built in code. "Class" names the familiar
 * Indian road category it represents; no manufacturer name, logo or endorsement is used or implied.
 */
export const VEHICLE_INFO: Record<VehicleKind, { name: string; nameHi: string; cls: string; clsHi: string }> = {
  hatchback: { name: "Velto Zing", nameHi: "वेल्टो ज़िंग", cls: "Compact hatchback", clsHi: "कॉम्पैक्ट हैचबैक" },
  sedan: { name: "Velto Nawab", nameHi: "वेल्टो नवाब", cls: "Compact sedan", clsHi: "कॉम्पैक्ट सेडान" },
  taxi: { name: "Kaali-Peeli Cab", nameHi: "काली-पीली कैब", cls: "City taxi", clsHi: "सिटी टैक्सी" },
  compactsuv: { name: "Velto Baaz", nameHi: "वेल्टो बाज़", cls: "Compact SUV", clsHi: "कॉम्पैक्ट SUV" },
  suv: { name: "Velto Sultan", nameHi: "वेल्टो सुल्तान", cls: "Full-size SUV", clsHi: "बड़ी SUV" },
  muv: { name: "Velto Baraat", nameHi: "वेल्टो बारात", cls: "Seven-seat MUV", clsHi: "सात-सीटर MUV" },
  offroader: { name: "Velto Junglee", nameHi: "वेल्टो जंगली", cls: "Off-roader", clsHi: "ऑफ़-रोडर" },
  bike: { name: "Saathi 100", nameHi: "साथी 100", cls: "Commuter motorcycle", clsHi: "कम्यूटर बाइक" },
  cruiser: { name: "Garaj 350", nameHi: "गरज 350", cls: "Classic thumper", clsHi: "क्लासिक बुलेट-स्टाइल" },
  sportbike: { name: "Bijli RR 200", nameHi: "बिजली RR 200", cls: "Street sport bike", clsHi: "स्पोर्ट्स बाइक" },
  scooter: { name: "Titli 110", nameHi: "तितली 110", cls: "Family scooter", clsHi: "स्कूटर" },
  auto: { name: "Sawaari Auto", nameHi: "सवारी ऑटो", cls: "Auto-rickshaw", clsHi: "ऑटो-रिक्शा" },
  erickshaw: { name: "Hawa-E Rickshaw", nameHi: "हवा-ई रिक्शा", cls: "E-rickshaw", clsHi: "ई-रिक्शा" },
  cyclerickshaw: { name: "Paidal Rickshaw", nameHi: "पैडल रिक्शा", cls: "Cycle rickshaw", clsHi: "साइकिल रिक्शा" },
  van: { name: "Chhotu Loader", nameHi: "छोटू लोडर", cls: "Mini delivery truck", clsHi: "मिनी ट्रक" },
  schoolbus: { name: "Peeli School Bus", nameHi: "पीली स्कूल बस", cls: "School bus", clsHi: "स्कूल बस" },
  bus: { name: "Nagar Sewa Bus", nameHi: "नगर सेवा बस", cls: "City bus", clsHi: "सिटी बस" },
  truck: { name: "Horn OK Truck", nameHi: "हॉर्न ओके ट्रक", cls: "Goods truck", clsHi: "ट्रक" },
  policejeep: { name: "Velto Kotwal", nameHi: "वेल्टो कोतवाल", cls: "Police SUV", clsHi: "पुलिस की गाड़ी" },
  supercar: { name: "Sone ki Chidiya GT", nameHi: "सोने की चिड़िया GT", cls: "Golden supercar", clsHi: "सोने की सुपरकार" },
  monster: { name: "Velto Haathi", nameHi: "वेल्टो हाथी", cls: "Monster truck", clsHi: "मॉन्स्टर ट्रक" },
  rocketauto: { name: "Rocket Auto", nameHi: "रॉकेट ऑटो", cls: "Turbo auto-rickshaw", clsHi: "टर्बो ऑटो-रिक्शा" },
  khatola: { name: "Udan Khatola", nameHi: "उड़न खटोला", cls: "Flying cot", clsHi: "उड़ने वाली खाट" },
  rowboat: { name: "Nishad Naav", nameHi: "निषाद नाव", cls: "Rowing boat", clsHi: "चप्पू वाली नाव" },
  motorboat: { name: "Ganga Lehar", nameHi: "गंगा लहर", cls: "Motor boat", clsHi: "मोटर बोट" },
};
export const TWO_WHEELERS: readonly VehicleKind[] = ["bike", "cruiser", "sportbike", "scooter"];
/** Machines that only turn up by a cheat, a purchase or the police: never part of the ordinary traffic. */
export const SPECIAL_KINDS: readonly VehicleKind[] = ["policejeep", "supercar", "monster", "rocketauto", "khatola"];
/** Everything that runs on the road. */
export const LAND_KINDS = (Object.keys(VEHICLE_SPECS) as VehicleKind[]).filter(k => VEHICLE_SPECS[k].cls !== "boat" && VEHICLE_SPECS[k].cls !== "air");

export type VehicleSeat = "driver" | "passenger";
type V3 = [number, number, number];
/**
 * A place to sit. `seat` is the point of the seat under the hips, from the road up in the vehicle's frame (+z forward, +x the driver's
 * left). `hand` and `foot` say what is held and where the ankles rest: sideways from the seat's centre line, height above the road, and
 * reach ahead of the hips; the other side mirrors. `lean` tilts the back forward (radians); `turn` faces the seat away from the front.
 */
export interface SeatPlace { seat: V3; lean: number; hand: V3 | null; foot: V3; turn?: number }
/** Cars: seat height, floor height, z of the foot of the windscreen, steering-wheel height. India drives on the left, so the wheel is on the right. */
const CABIN: Partial<Record<VehicleKind, [number, number, number, number]>> = { hatchback: [0.47, 0.285, 1, 0.955], taxi: [0.46, 0.285, 0.94, 0.96], sedan: [0.46, 0.275, 1.04, 0.958], compactsuv: [0.59, 0.325, 1.08, 1.08], suv: [0.74, 0.355, 1.16, 1.185], muv: [0.68, 0.305, 1.32, 1.095], offroader: [0.76, 0.375, 0.96, 1.195], policejeep: [0.74, 0.355, 1.16, 1.185], supercar: [0.29, 0.24, 0.98, 0.76], monster: [1.8, 1.42, 1.16, 2.25] };
/** Every seat of a vehicle: the driver's first, then the rest from the most to the least used. */
export function vehicleSeats(kind: VehicleKind): { driver: SeatPlace; rest: SeatPlace[] } {
  const [w, , l] = VEHICLE_SPECS[kind].size, cabin = CABIN[kind], at = (x: number, y: number, z: number, lean: number, foot: V3, hand: V3 | null = null, turn = 0): SeatPlace => ({ seat: [x, y, z], lean, hand, foot, turn });
  if (cabin) { const [y, floor, cowl, wheel] = cabin, low = kind === "supercar", x = (kind === "monster" ? 1.88 : w) * 0.23, z = cowl - (low ? 1.18 : 1.06), foot: V3 = [0.1, floor + 0.09, low ? 0.78 : 0.69]; if (low) return { driver: at(-x, y, z, -0.62, foot, [0.17, wheel, 0.36]), rest: [at(x, y, z, -0.64, foot)] }; return { driver: at(-x, y, z, -0.16, foot, [0.175, wheel, 0.41]), rest: [at(x, y, z, -0.2, foot), at(0.36, y + 0.03, cowl - 1.94, -0.18, [0.1, floor + 0.09, 0.44]), at(-0.36, y + 0.03, cowl - 1.94, -0.18, [0.1, floor + 0.09, 0.44])] }; }
  switch (kind) {
    case "bike": return { driver: at(0, 0.845, -0.14, 0.2, [0.17, 0.39, 0.11], [0.34, 0.99, 0.385]), rest: [at(0, 0.87, -0.56, 0.05, [0.17, 0.5, 0.17])] };
    case "cruiser": return { driver: at(0, 0.83, -0.16, 0.2, [0.17, 0.39, 0.13], [0.34, 1.03, 0.47]), rest: [at(0, 0.865, -0.66, 0.05, [0.17, 0.5, 0.27])] };
    case "sportbike": return { driver: at(0, 0.835, -0.2, 0.56, [0.17, 0.39, 0.14], [0.34, 0.92, 0.495]), rest: [at(0, 0.965, -0.66, 0.4, [0.17, 0.52, 0.27])] };
    case "scooter": return { driver: at(0, 0.82, -0.18, 0.18, [0.1, 0.415, 0.37], [0.29, 0.99, 0.455]), rest: [at(0, 0.82, -0.62, 0.05, [0.18, 0.42, 0.2])] };
    case "khatola": return { driver: at(0, 0.6, 0.3, 0.04, [0.13, 0.17, 0.42], [0.24, 1.02, 0.42]), rest: [at(0, 0.6, -0.5, -0.06, [0.14, 0.17, 0.42])] };
    case "auto": case "rocketauto": return { driver: at(0, 0.72, 0.2, 0.1, [0.15, 0.495, 0.42], [0.34, 1.005, 0.3]), rest: [0.33, -0.33].map(x => at(x, 0.79, -0.68, -0.1, [0.09, 0.495, 0.44])) };
    case "erickshaw": return { driver: at(0, 0.84, 0.46, 0.1, [0.14, 0.555, 0.4], [0.32, 1.065, 0.21]), rest: [...[0.3, -0.3].map(x => at(x, 0.81, -1.14, -0.08, [0.09, 0.555, 0.44])), ...[0.3, -0.3].map(x => at(x, 0.81, 0.08, -0.05, [0.09, 0.555, 0.44], null, Math.PI))] };
    case "cyclerickshaw": return { driver: at(0, 0.965, 0.17, 0.44, [0.14, 0.5, 0.17], [0.29, 1.025, 0.45]), rest: [0.22, -0.22].map(x => at(x, 0.84, -0.6, -0.1, [0.08, 0.52, 0.44])) };
    // Heights in a boat are from the waterline. A rower sits with their back to the bow.
    case "rowboat": return { driver: at(0, 0.24, 0.02, 0, [0.16, 0.06, 0.62], [0.2, 0.7, 0.42], Math.PI), rest: [at(0, 0.28, 1.6, -0.05, [0.12, 0.04, 0.42], null, Math.PI)] };
    case "motorboat": return { driver: at(-0.45, 0.48, 0.08, -0.05, [0.1, 0.12, 0.62], [0.16, 0.86, 0.36]), rest: [at(0.45, 0.48, 0.08, -0.08, [0.1, 0.12, 0.58])] };
    case "van": return { driver: at(-w * 0.24, 0.8, 0.98, 0, [0.1, 0.58, 0.58], [0.17, 1.12, 0.42]), rest: [at(w * 0.24, 0.8, 0.98, 0, [0.1, 0.58, 0.58])] };
    default: { const lorry = kind === "truck", y = lorry ? 1.3 : 1.2, z = lorry ? 2.7 : l / 2 - 1.15; return { driver: at(-w * 0.25, y, z, 0, [0.1, y - 0.3, 0.52], [0.2, y + 0.34, 0.44]), rest: [at(w * 0.25, y, lorry ? z : z - 1.3, 0, [0.1, y - 0.3, 0.42])] }; }
  }
}
/** What someone seated holds and how they lean, in the figure's own space: left side, then right. */
export interface Hold { lean: number; hands: [V3, V3] | null; feet: [V3, V3] }
export const SEATED_SCALE = 0.94;
/** Seat surface above a seated figure's origin, before scaling. */
const SIT = 0.42;
/** Where a figure of a given size goes to sit there, in the chassis frame (origin at half height). */
export function seatRoot(kind: VehicleKind, place: SeatPlace, scale = SEATED_SCALE): { p: V3; turn: number; hold: Hold } {
  const y = place.seat[1] - SIT * scale, own = (q: V3, side: 1 | -1): V3 => [(side * q[0]) / scale, (q[1] - y) / scale, q[2] / scale];
  return { p: [place.seat[0], y - VEHICLE_SPECS[kind].size[1] / 2, place.seat[2]], turn: place.turn ?? 0, hold: { lean: place.lean, hands: place.hand && [own(place.hand, 1), own(place.hand, -1)], feet: [own(place.foot, 1), own(place.foot, -1)] } };
}
interface SeatPose { p: V3; scale: number; eye: V3; hold: Hold }
const poses = new Map<string, SeatPose>();
/** Where the player's figure and eyes go in a seat, in the chassis frame. */
export function vehicleSeatPose(kind: VehicleKind, seat: VehicleSeat): SeatPose {
  const key = kind + seat, hit = poses.get(key); if (hit) return hit; const all = vehicleSeats(kind), place = seat === "driver" ? all.driver : all.rest[0], k = SEATED_SCALE, { p, hold } = seatRoot(kind, place, k);
  // A lorry's or bus's glass is dark from both sides, so their driver's view starts just ahead of it.
  const outside = VEHICLE_SPECS[kind].cls === "heavy", pose: SeatPose = { p, scale: k, hold, eye: [p[0], p[1] + k * (0.52 + 0.75 * Math.cos(place.lean)), outside ? VEHICLE_SPECS[kind].size[2] / 2 + 0.2 : p[2] + k * (0.1 + 0.75 * Math.sin(place.lean))] }; poses.set(key, pose); return pose;
}
export function vehicleYaw(q: readonly number[]) { return Math.atan2(2 * (q[3] * q[1] + q[0] * q[2]), 1 - 2 * (q[1] ** 2 + q[2] ** 2)); }
export function vehicleLocalToWorld(p: readonly number[], yaw: number, local: readonly number[]): [number, number, number] {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [p[0] + local[0] * c + local[2] * s, p[1] + local[1], p[2] - local[0] * s + local[2] * c];
}
/** Both doors, then front and rear. The capsule clears the full chassis, including buses/trucks. */
export function vehicleExitCandidates(kind: VehicleKind, p: readonly number[], q: readonly number[], seat: VehicleSeat): [number, number, number][] {
  const [w, , l] = VEHICLE_SPECS[kind].size;
  const doorZ = vehicleSeatPose(kind, seat).p[2]; const side = (seat === "driver") === !TWO_WHEELERS.includes(kind) ? -1 : 1; // the driver sits on the right; riders get off a two-wheeler on the left
  const sideX = w / 2 + 0.35 + 0.35;
  const offsets = [[sideX * side, 0, doorZ], [-sideX * side, 0, doorZ], [0, 0, l / 2 + 0.7], [0, 0, -l / 2 - 0.7]];
  return offsets.map(local => { const pos = vehicleLocalToWorld(p, vehicleYaw(q), local); pos[1] = 0; return pos; });
}

/** Feature negotiation lets new previews fail closed against an older production backend. */
export const VEHICLE_EXIT_CAPABILITY = "vehicle-exit-candidates-v1";
