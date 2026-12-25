/**
 * The people in and on the traffic: auto drivers in khaki, office-goers on scooters, families on one motorcycle, women riding
 * side-saddle, helmets on some heads and not on others. Each is dressed by the same code as everyone else on the street, seated by
 * seating.ts and frozen into one mesh per person, shared by every vehicle of that kind.
 */
import * as THREE from "three";
import { seatRoot, vehicleSeats, VEHICLE_SPECS, type Appearance, type SeatPlace, type VehicleKind } from "@kanpurverse/shared";
import { buildCharacter } from "./HumanAvatar";
import { humanClips } from "./motionClips";
import { kitFor, type PersonKit } from "./peopleKit";
import { Mesher } from "./mesher";
import { coarsen } from "./coarsen";
import { slim } from "./packing";
import { bakePerson, Sitter } from "./seating";

/** One mesh for each distance, finest first; and the plainest, to be built into a vehicle seen from far away (FarTraffic.tsx). */
export interface Rider { levels: THREE.BufferGeometry[]; far: THREE.BufferGeometry; p: [number, number, number]; turn: number }
/** Mesh detail at a few paces, along the street, and further off. */
export const RIDER_DETAIL = [0.5, 0.34, 0.18];
/** Where the second and third take over (m). */
export const RIDER_REACH = [8, 24];
const HELMETS = [0x15161a, 0xe9e6df, 0x8c1a1a, 0x20407a, 0x3a3d42, 0xc9a227];
/** A full-face helmet around a standing head: shell, wrapped visor, chin bar and rim. */
const helmet = (color: number) => {
  const k = new Mesher(), patch = (a0: number, a1: number, b0: number, b1: number, lift: number) => k.skin(Array.from({ length: 7 }, (_, r) => Array.from({ length: 15 }, (_, c): [number, number, number] => { const a = a0 + ((a1 - a0) * c) / 14, b = b0 + ((b1 - b0) * r) / 6, n = Math.cos(b); return [Math.sin(a) * n * (0.128 + lift), 1.728 + Math.sin(b) * (0.137 + lift), -0.012 + Math.cos(a) * n * (0.148 + lift)]; })), false, true);
  k.paint(color, 0.2, 0.05); k.ball(0, 1.728, -0.012, 0.128, 0.137, 0.148, 24); k.paint(0x0b0c0f, 0.05, 0.3); patch(-1.15, 1.15, -0.36, 0.3, 0.003); k.paint(0x22242a, 0.5); patch(-1.22, 1.22, 0.3, 0.37, 0.004); patch(-1.22, 1.22, -0.43, -0.36, 0.004); k.paint(color === 0x15161a ? 0xb3121a : 0x15161a, 0.35); patch(-0.12, 0.12, 0.5, 2.4, 0.0015); k.paint(0x15161a, 0.7); k.ring(0, 1.618, -0.008, 0.098, 0.015, "y", 24); return k.geometry();
};
/** Which people a vehicle carries. Deterministic, so the same vehicle always has the same people. */
export function crew(kind: VehicleKind, seed: number): { place: SeatPlace; seed: number; female: boolean; role: "auto" | "pedestrian" | "police"; helmet: boolean }[] {
  const r = (n: number) => { const s = Math.sin(seed * 78.233 + n * 37.719) * 43758.5453; return s - Math.floor(s); }, seats = vehicleSeats(kind), cls = VEHICLE_SPECS[kind].cls, two = cls === "two", hired = kind === "auto" || kind === "erickshaw" || kind === "cyclerickshaw" || kind === "taxi"; if (cls === "heavy") return []; if (kind === "policejeep") return [seats.driver, seats.rest[0]].map((place, i) => ({ place, seed: (seed + i) % 4, female: false, role: "police" as const, helmet: false }));
  const pick = (n: number, of: number) => Math.floor(r(n) * of), out = [{ place: seats.driver, seed: pick(1, 4), female: !hired && r(2) < (kind === "scooter" ? 0.45 : 0.12), role: kind === "auto" ? "auto" as const : "pedestrian" as const, helmet: two && r(3) < 0.62 }];
  const carry = two ? (r(4) < 0.45 ? 1 : 0) : hired && kind !== "taxi" ? pick(4, seats.rest.length + 1) : pick(4, 3); for (let i = 0; i < carry; i++) { const female = r(10 + i) < 0.5, aside = two && female && r(20) < 0.6, place = seats.rest[i]; out.push({ place: aside ? { ...place, seat: [0.03, place.seat[1], place.seat[2]], lean: 0, turn: Math.PI / 2, foot: [0.07, 0.44, 0.34] } : place, seed: 4 + pick(30 + i, 3), female, role: "pedestrian", helmet: false }); } return out;
}
/** The same few crews turn up on each kind of vehicle all over the city, so that those far away can be drawn together. */
export const CREWS = 4;
export const crewOf = (kind: VehicleKind, index: number) => crew(kind, (index % CREWS) * 3 + 1);
/** What somebody on the road looks like, seated or put out on the street. */
export function riderLook(kind: VehicleKind, who: ReturnType<typeof crew>[number]): { app: Appearance; kit: PersonKit } {
  const s = who.seed, f = who.female, police = who.role === "police", app: Appearance = { body: f ? "f" : "m", skin: 1 + (s % 4), hair: police ? 0 : f ? [5, 3, 4][s % 3] : [0, 1, 5, 1][s % 4], hairColor: 0, top: 0, bottom: 0, shoes: 0, accessory: 0 }, kit = { ...kitFor(s * 13 + (f ? 7 : 3) + kind.length, who.role, f), bag: "none" as const, height: 1, build: 1 }; if (f && who.place.turn !== Math.PI / 2 && kit.legs === "saree" && VEHICLE_SPECS[kind].cls === "two") { kit.legs = "leggings"; kit.cut = "kurti"; } return { app, kit };
}
const people = new Map<string, Rider>();
/** One seated person. The first request for a combination takes a few milliseconds; everyone after shares it. */
export function rider(kind: VehicleKind, who: ReturnType<typeof crew>[number]): Rider {
  const steer = !!who.place.hand, cabin = VEHICLE_SPECS[kind].cls === "car", key = [cabin ? "car" : kind, who.place.seat[0], cabin ? who.place.seat[2] > -0.5 : who.place.seat[2], who.place.turn ?? 0, who.seed, who.female, who.role, who.helmet].join(), size = (who.female ? 0.9 : 0.94) + (who.seed % 3) * 0.012, { p, turn, hold } = seatRoot(kind, who.place, size); let hit = people.get(key);
  if (!hit) {
    const s = who.seed, { app, kit } = riderLook(kind, who);
    const clip = humanClips().find(c => c.name === (steer ? (VEHICLE_SPECS[kind].cls === "two" ? "Riding_Loop" : "Driving_Loop") : "Sitting_Idle_Loop"))!, hat = who.helmet ? helmet(HELMETS[s % HELMETS.length]) : null;
    const make = (detail: number) => { const body = buildCharacter(app, false, undefined, kit, detail), mixer = new THREE.AnimationMixer(body.root); mixer.clipAction(clip).play(); mixer.update(0.4 + s * 0.3); body.root.scale.setScalar(size); if (hat) { const head = body.root.getObjectByName("Head")!, skin = body.root.getObjectByName("Body") as THREE.SkinnedMesh, i = skin.skeleton.bones.indexOf(head as THREE.Bone), shell = new THREE.Mesh(hat, HAT); shell.applyMatrix4(skin.skeleton.boneInverses[i]); head.add(shell); } new Sitter(body.root).apply(hold); const g = bakePerson(body.root, m => detail < 0.3 && /Eyes|Eyebrows/.test(m.name)); mixer.stopAllAction(); body.dispose(); return g; };
    const levels = RIDER_DETAIL.map(make), far = coarsen(levels[levels.length - 1], 0.085, true); hit = { levels: levels.map(g => slim(g)), far, p, turn }; people.set(key, hit);
  }
  return { ...hit, p, turn };
}
const HAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25 });
