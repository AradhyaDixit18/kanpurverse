/**
 * The people in and on the traffic: auto drivers in khaki, office-goers on scooters, families on one motorcycle, women riding
 * side-saddle, helmets on some heads and not on others. Each is dressed by the same code as everyone else on the street, seated by
 * seating.ts and frozen into one mesh per person, shared by every vehicle of that kind.
 */
import * as THREE from "three";
import { seatRoot, vehicleSeats, VEHICLE_SPECS, type Appearance, type SeatPlace, type VehicleKind } from "@kanpurverse/shared";
import { buildCharacter } from "./HumanAvatar";
import { humanClips } from "./proceduralHuman";
import { kitFor } from "./peopleKit";
import { Mesher } from "./mesher";
import { bakePerson, Sitter } from "./seating";

export interface Rider { near: THREE.BufferGeometry; far: THREE.BufferGeometry; p: [number, number, number]; turn: number }
const NEAR = 0.66, FAR = 0.34, HELMETS = [0x15161a, 0xe9e6df, 0x8c1a1a, 0x20407a, 0x3a3d42, 0xc9a227];
const helmet = (color: number) => { const k = new Mesher(); k.paint(color, 0.22, 0.1); k.ball(0, 1.728, -0.012, 0.128, 0.137, 0.148, 22); k.paint(0x0c0d10, 0.06, 0.2); k.at([0, 1.7, 0.03], () => k.ball(0, 0, 0, 0.113, 0.062, 0.114, 18)); k.paint(0x15161a, 0.7); k.ring(0, 1.622, -0.004, 0.094, 0.016, "y", 22); return k.geometry(); };
/** Which people a vehicle carries. Deterministic, so the same vehicle always has the same people. */
export function crew(kind: VehicleKind, seed: number): { place: SeatPlace; seed: number; female: boolean; role: "auto" | "pedestrian"; helmet: boolean }[] {
  const r = (n: number) => { const s = Math.sin(seed * 78.233 + n * 37.719) * 43758.5453; return s - Math.floor(s); }, seats = vehicleSeats(kind), cls = VEHICLE_SPECS[kind].cls, two = cls === "two", hired = kind === "auto" || kind === "erickshaw" || kind === "cyclerickshaw" || kind === "taxi"; if (cls === "heavy") return [];
  const pick = (n: number, of: number) => Math.floor(r(n) * of), out = [{ place: seats.driver, seed: pick(1, 4), female: !hired && r(2) < (kind === "scooter" ? 0.45 : 0.12), role: kind === "auto" ? "auto" as const : "pedestrian" as const, helmet: two && r(3) < 0.62 }];
  const carry = two ? (r(4) < 0.45 ? 1 : 0) : hired && kind !== "taxi" ? pick(4, seats.rest.length + 1) : pick(4, 3); for (let i = 0; i < carry; i++) { const female = r(10 + i) < 0.5, aside = two && female && r(20) < 0.6, place = seats.rest[i]; out.push({ place: aside ? { ...place, seat: [0.03, place.seat[1], place.seat[2]], lean: 0, turn: Math.PI / 2, foot: [0.07, 0.44, 0.34] } : place, seed: 4 + pick(30 + i, 3), female, role: "pedestrian", helmet: false }); } return out;
}
const people = new Map<string, Rider>();
/** One seated person. The first request for a combination takes a few milliseconds; everyone after shares it. */
export function rider(kind: VehicleKind, who: ReturnType<typeof crew>[number]): Rider {
  const steer = !!who.place.hand, cabin = VEHICLE_SPECS[kind].cls === "car", key = [cabin ? "car" : kind, who.place.seat[0], cabin ? who.place.seat[2] > -0.5 : who.place.seat[2], who.place.turn ?? 0, who.seed, who.female, who.role, who.helmet].join(), size = (who.female ? 0.9 : 0.94) + (who.seed % 3) * 0.012, { p, turn, hold } = seatRoot(kind, who.place, size); let hit = people.get(key);
  if (!hit) {
    const s = who.seed, f = who.female, app: Appearance = { body: f ? "f" : "m", skin: 1 + (s % 4), hair: f ? [2, 3, 4][s % 3] : [0, 1, 5, 1][s % 4], hairColor: 0, top: 0, bottom: 0, shoes: 0, accessory: 0 }, kit = { ...kitFor(s * 13 + (f ? 7 : 3) + kind.length, who.role, f), bag: "none" as const, height: 1, build: 1 }; if (f && who.place.turn !== Math.PI / 2 && kit.legs === "saree" && VEHICLE_SPECS[kind].cls === "two") { kit.legs = "leggings"; kit.cut = "kurti"; }
    const clip = humanClips().find(c => c.name === (steer ? (VEHICLE_SPECS[kind].cls === "two" ? "Riding_Loop" : "Driving_Loop") : "Sitting_Idle_Loop"))!, hat = who.helmet ? helmet(HELMETS[s % HELMETS.length]) : null;
    const make = (detail: number) => { const body = buildCharacter(app, false, undefined, kit, detail), mixer = new THREE.AnimationMixer(body.root); mixer.clipAction(clip).play(); mixer.update(0.4 + s * 0.3); body.root.scale.setScalar(size); if (hat) { const head = body.root.getObjectByName("Head")!, skin = body.root.getObjectByName("Body") as THREE.SkinnedMesh, i = skin.skeleton.bones.indexOf(head as THREE.Bone), shell = new THREE.Mesh(hat, HAT); shell.applyMatrix4(skin.skeleton.boneInverses[i]); head.add(shell); } new Sitter(body.root).apply(hold); const g = bakePerson(body.root, m => detail < 0.5 && /Eyes|Eyebrows/.test(m.name)); mixer.stopAllAction(); return g; };
    hit = { near: make(NEAR), far: make(FAR), p, turn }; people.set(key, hit);
  }
  return { ...hit, p, turn };
}
const HAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25 });
