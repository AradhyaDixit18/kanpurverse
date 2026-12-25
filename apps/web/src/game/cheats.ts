/**
 * The ten cheat codes. Typed in the pause menu, or in the small box that opens with the ` key while playing. Each does what it says at
 * once; two of them switch something on and off. The list here is the only one: the menu, the tests and the printed sheet all read it.
 */
import { ITEMS, VEHICLE_HEIGHT, VEHICLE_INFO, VEHICLE_SPECS, type GameState, type Say, type VehicleKind, type VehicleSnapshot } from "@kanpurverse/shared";
import { useStore, tl } from "../state/store";
import { forgive, giveStars } from "./law";
import { drop } from "./pickups";
import { runtime } from "./playerStatus";
import { playerPos, playerYaw } from "./refs";
import { roadsNear } from "./roads";
import { tally } from "./combatRuntime";
import { sfx } from "../audio/sfx";

export interface Cheat { code: string; name: Say; what: Say; kind: "money" | "health" | "weapons" | "vehicle" | "police" | "body"; vehicle?: VehicleKind; color?: number }
export const CHEATS: Cheat[] = [
  { code: "PAISABARSAO", kind: "money", name: ["पैसा बरसाओ", "Make it rain money"], what: ["₹1,00,000 सीधे जेब में, और सड़क पर गड्डियाँ", "₹1,00,000 in your pocket, and bundles on the road"] },
  { code: "AMARBABA", kind: "health", name: ["अमर बाबा", "The immortal sage"], what: ["पूरी सेहत, और कोई चोट नहीं लगेगी (दोबारा लिखो तो बंद)", "Full health, and nothing can hurt you (enter it again to switch it off)"] },
  { code: "HATHIYAAR", kind: "weapons", name: ["हथियार घर", "The armoury"], what: ["सारे हथियार, गोलियों से भरे हुए", "Every weapon, fully loaded"] },
  { code: "SABMAAF", kind: "police", name: ["सब माफ़", "All is forgiven"], what: ["पुलिस के सारे सितारे साफ़", "Clears every police star"] },
  { code: "ANDHERNAGRI", kind: "police", name: ["अंधेर नगरी", "City of chaos"], what: ["सीधे पाँच सितारे: पूरी पुलिस पीछे", "Straight to five stars: the whole force after you"] },
  { code: "UDANKHATOLA", kind: "vehicle", vehicle: "khatola", color: 0xffffff, name: ["उड़न खटोला", "The flying cot"], what: ["उड़ने वाली खाट: Space से ऊपर, Shift से नीचे", "A cot that flies: Space to climb, Shift to come down"] },
  { code: "ROCKETAUTO", kind: "vehicle", vehicle: "rocketauto", color: 0x1f7a3d, name: ["रॉकेट ऑटो", "The rocket auto"], what: ["दो बूस्टर वाला ऑटो: Shift दबाओ और उड़ो", "An auto with two boosters: hold Shift and hang on"] },
  { code: "HAATHI", kind: "vehicle", vehicle: "monster", color: 0xf06a12, name: ["हाथी", "The elephant"], what: ["मॉन्स्टर ट्रक, जो रास्ते में आए उसे कुचल दे", "A monster truck that crushes whatever is in the way"] },
  { code: "SONEKICHIDIYA", kind: "vehicle", vehicle: "supercar", color: 0xe0a92a, name: ["सोने की चिड़िया", "The golden bird"], what: ["सोने की सुपरकार, 220 km/h से ऊपर, Shift से नाइट्रो", "A golden supercar, past 220 km/h, with nitro on Shift"] },
  { code: "HAWABAAZ", kind: "body", name: ["हवाबाज़", "Child of the wind"], what: ["तूफ़ानी दौड़ और छत तक की छलाँग (दोबारा लिखो तो बंद)", "Run like a storm and jump on to roofs (enter it again to switch it off)"] },
];
const plain = (typed: string) => typed.toUpperCase().replace(/[^A-Z]/g, "");
export const findCheat = (typed: string) => CHEATS.find(c => c.code === plain(typed)) ?? null;
/** Everything that hurts, loaded, and rounds for all of it. */
export function armed(g: GameState): GameState { const weapons = [...new Set([...g.weapons, ...ITEMS.filter(i => i.kind === "weapon").map(i => i.id)])], clip = { ...g.clip }, items = { ...g.items }; for (const i of ITEMS) { if (i.weapon?.clip) clip[i.id] = i.weapon.clip; if (i.kind === "ammo") items[i.id] = i.max ?? 200; } return { ...g, weapons, clip, items, equipped: "w_rifle" }; }
/** Clear road a few steps ahead, or the ground in front of her when there is no road. */
function roomFor(kind: VehicleKind): { x: number; z: number; yaw: number; y: number } {
  const [w, , l] = VEHICLE_SPECS[kind].size, fx = Math.sin(playerYaw.v), fz = Math.cos(playerYaw.v), ax = playerPos.x + fx * (3.5 + l / 2), az = playerPos.z + fz * (3.5 + l / 2); let best: { x: number; z: number; yaw: number; d: number } | null = null;
  for (const r of roadsNear(ax, az, 24)) { if (r.w < w + 1.4 || r.len < 6) continue; const t = Math.max(2, Math.min(r.len - 2, (ax - r.a[0]) * r.dx + (az - r.a[1]) * r.dz)), x = r.a[0] + r.dx * t, z = r.a[1] + r.dz * t, d = Math.hypot(x - ax, z - az), way = r.dx * fx + r.dz * fz >= 0 ? 1 : -1; if (Math.hypot(x - playerPos.x, z - playerPos.z) < l / 2 + 1.4) continue; if (!best || d < best.d) best = { x: x - r.nx * way * (r.oneway ? 0 : r.w * 0.2), z: z - r.nz * way * (r.oneway ? 0 : r.w * 0.2), yaw: Math.atan2(r.dx * way, r.dz * way), d }; }
  return best && best.d < 20 ? { ...best, y: 0 } : { x: ax, z: az, yaw: playerYaw.v, y: Math.max(0, playerPos.y) };
}
export function bringVehicle(kind: VehicleKind, color?: number) { const s = useStore.getState(), p = roomFor(kind), id = "gift_" + kind, snap: VehicleSnapshot = { id: s.inVehicle === id ? id + "_2" : id, kind, p: [p.x, p.y + VEHICLE_HEIGHT[kind] / 2 + 0.08, p.z], q: [0, Math.sin(p.yaw / 2), 0, Math.cos(p.yaw / 2)], v: 0, color, taken: true }, vehicles = { ...s.vehicles }, vehicleHealth = { ...s.game.vehicleHealth }; delete vehicles[snap.id]; delete vehicleHealth[snap.id]; s.set({ vehicles, game: { ...s.game, vehicleHealth } }); setTimeout(() => { const t = useStore.getState(); t.set({ vehicles: { ...t.vehicles, [snap.id]: snap } }); }, 60); return snap.id; }
/** Try what was typed. Returns the cheat that ran, or null. */
export function enterCheat(typed: string): Cheat | null {
  const c = findCheat(typed), s = useStore.getState(); if (!c || !s.profile) { sfx.error(); if (plain(typed)) s.toast(tl("ये कोड नहीं चलता।", "That code does nothing."), "error"); return null; } let say = c.what;
  if (c.kind === "money") { s.set({ profile: { ...s.profile, coins: s.profile.coins + 100000 } }); if (!s.inVehicle) for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; drop("cash", playerPos.x + Math.sin(a) * (2.4 + (i % 3) * 0.7), playerPos.z + Math.cos(a) * (2.4 + (i % 3) * 0.7), 500, 60, playerPos.y); } }
  else if (c.kind === "health") { runtime.god = !runtime.god; runtime.stamina = 100; s.set({ health: 100 }); if (!runtime.god) say = ["अमर बाबा चले गए, अब चोट लगेगी।", "The sage has left. You can be hurt again."]; }
  else if (c.kind === "weapons") s.set({ game: armed(s.game) }); else if (c.code === "SABMAAF") forgive(); else if (c.code === "ANDHERNAGRI") giveStars(5); else if (c.vehicle) bringVehicle(c.vehicle, c.color);
  else { runtime.wind = !runtime.wind; if (!runtime.wind) say = ["हवा थम गई।", "The wind has dropped."]; }
  tally({ cheats: 1 }); sfx.cheat(); s.toast(`${tl(c.name[0], c.name[1])}: ${tl(say[0], say[1])}`, "reward"); if (c.vehicle) useStore.getState().set({ notice: { text: tl(VEHICLE_INFO[c.vehicle].nameHi, VEHICLE_INFO[c.vehicle].name), sub: tl("सामने खड़ी है", "waiting in front of you"), at: Date.now() } }); known(c.code); return c;
}
const KEY = "kanpurverse.cheats.v1";
/** Codes that have worked on this device, so the menu can offer them again. */
export function knownCheats(): string[] { try { const l = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(l) ? l.filter(c => typeof c === "string") : []; } catch { return []; } }
function known(code: string) { try { const l = knownCheats(); if (!l.includes(code)) localStorage.setItem(KEY, JSON.stringify([...l, code])); } catch { /* private window */ } }
