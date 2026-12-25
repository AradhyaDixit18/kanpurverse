/**
 * Cheats. A code is typed in the pause menu, or in the small box that opens with the ` key while playing. The codes are written down nowhere
 * in the game: only a fingerprint of each is kept here, made the slow way round, so that neither the page nor its source gives one away.
 * To change a code, make the fingerprint of the new one with fingerprint() and put it in the old one's place.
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

export type CheatId = "cash" | "iron" | "guns" | "clean" | "hot" | "cot" | "auto" | "giant" | "gold" | "wind" | "endless" | "slow" | "fists" | "dance" | "sky" | "moon";
export interface Cheat { id: CheatId; mark: string; name: Say; what: Say; /** For one that stays on until it is typed again: is it on, and what to say when it goes. */ on?: () => boolean; off?: Say; vehicle?: VehicleKind; color?: number }
export const CHEATS: Cheat[] = [
  { id: "cash", mark: "b522cc6800386690dc09c3fe", name: ["नोटों की बारिश", "Raining notes"], what: ["₹1,00,000 सीधे जेब में, और सड़क पर गड्डियाँ", "₹1,00,000 in your pocket, and bundles on the road"] },
  { id: "iron", mark: "6089002f181352106bd13aab", name: ["फ़ौलाद", "Made of steel"], what: ["पूरी सेहत, और कोई चोट नहीं लगेगी", "Full health, and nothing can hurt you"], on: () => runtime.god, off: ["अब फिर से चोट लगेगी।", "You can be hurt again."] },
  { id: "guns", mark: "dc4504ba82d006f906b7077c", name: ["हथियार घर", "The armoury"], what: ["सारे हथियार, गोलियों से भरे हुए", "Every weapon, fully loaded"] },
  { id: "clean", mark: "7dfd3fa2deadfc94ba644f64", name: ["दूध का धुला", "Clean as milk"], what: ["पुलिस के सारे सितारे साफ़", "Clears every police star"] },
  { id: "hot", mark: "12d61663b7ad08656927b5cc", name: ["आ बैल मुझे मार", "Asking for trouble"], what: ["सीधे पाँच सितारे: पूरी पुलिस पीछे", "Straight to five stars: the whole force after you"] },
  { id: "cot", mark: "a2353412c0072607d7fe8d59", vehicle: "khatola", color: 0xffffff, name: ["उड़न खटोला", "The flying cot"], what: ["उड़ने वाली खाट: Space से ऊपर, Shift से नीचे", "A cot that flies: Space to climb, Shift to come down"] },
  { id: "auto", mark: "87af1eab655a4fe3b30f3c54", vehicle: "rocketauto", color: 0x1f7a3d, name: ["रॉकेट ऑटो", "The rocket auto"], what: ["दो बूस्टर वाला ऑटो: Shift दबाओ और उड़ो", "An auto with two boosters: hold Shift and hang on"] },
  { id: "giant", mark: "432b7bb7e529f808e237ff38", vehicle: "monster", color: 0xf06a12, name: ["दैत्य ट्रक", "The giant truck"], what: ["मॉन्स्टर ट्रक, जो रास्ते में आए उसे कुचल दे", "A monster truck that crushes whatever is in the way"] },
  { id: "gold", mark: "b33cdb36d50571384641fde1", vehicle: "supercar", color: 0xe0a92a, name: ["सोने की सुपरकार", "The golden supercar"], what: ["220 km/h से ऊपर, Shift से नाइट्रो", "Past 220 km/h, with nitro on Shift"] },
  { id: "wind", mark: "9b005849533b98c1c6a84b75", name: ["तूफ़ानी पैर", "Feet like a storm"], what: ["तूफ़ानी दौड़ और छत तक की छलाँग", "Run like a storm and jump on to roofs"], on: () => runtime.wind, off: ["हवा थम गई।", "The wind has dropped."] },
  { id: "endless", mark: "5d84bda688120f0cf003410d", name: ["गोलियों का झरना", "A river of bullets"], what: ["न गोली ख़त्म, न रीलोड", "No reloading, and the rounds never run out"], on: () => runtime.endless, off: ["अब गोलियाँ गिनकर चलाओ।", "Count your rounds again."] },
  { id: "slow", mark: "3b70542de8aa68cf90ecfd25", name: ["सब कुछ आराम से", "All in good time"], what: ["पूरी दुनिया स्लो मोशन में", "The whole world in slow motion"], on: () => runtime.drowsy, off: ["दुनिया फिर अपनी रफ़्तार पर।", "The world is back up to speed."] },
  { id: "fists", mark: "8ae45aa27be9938c3ae04989", name: ["बम जैसा मुक्का", "A punch like a bomb"], what: ["हर मुक्के पर धमाका, आपको कुछ नहीं होगा", "Every punch goes off like a bomb, and does you no harm"], on: () => runtime.fists, off: ["हाथ फिर मामूली हाथ हैं।", "They are ordinary hands again."] },
  { id: "dance", mark: "20cca6e64a6dcb290177fedd", name: ["पूरा शहर झूमे", "The whole town moves"], what: ["ढोल बजा, सब भांगड़ा करेंगे", "The dhol starts, and everyone dances the bhangra"], on: () => runtime.party, off: ["ढोल बंद, सब अपने रास्ते।", "The dhol stops, and they all go on their way."] },
  { id: "sky", mark: "d02cbe01edddd09b971dba5c", name: ["आसमान में फूल", "Flowers in the sky"], what: ["दो मिनट की आतिशबाज़ी, जहाँ जाओ वहाँ", "Two minutes of fireworks, wherever you go"] },
  { id: "moon", mark: "e1c32d835104c465b00b7fd2", name: ["रुई जैसा हल्का", "Light as cotton"], what: ["धरती की पकड़ ढीली: लंबी छलाँगें, उड़ती गाड़ियाँ", "The ground lets go: long leaps and flying cars"], on: () => runtime.moon, off: ["पैर फिर ज़मीन पर।", "Feet back on the ground."] },
];
const SALT = "kanpur chronicles, second set", ROUNDS = 60000;
/** What is left of a code when it is not to be read by anyone. Capitals, spaces and dots make no difference. */
export async function fingerprint(typed: string): Promise<string> {
  const plain = typed.toUpperCase().replace(/[^A-Z0-9]/g, ""), subtle = globalThis.crypto?.subtle; if (plain.length < 4 || !subtle) return ""; const text = new TextEncoder(), key = await subtle.importKey("raw", text.encode(plain), "PBKDF2", false, ["deriveBits"]), bits = await subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: text.encode(SALT), iterations: ROUNDS }, key, 96); return Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, "0")).join("");
}
export async function findCheat(typed: string): Promise<Cheat | null> { const m = await fingerprint(typed); return (m && CHEATS.find(c => c.mark === m)) || null; }
/** Everything that hurts, loaded, and rounds for all of it. */
export function armed(g: GameState): GameState { const weapons = [...new Set([...g.weapons, ...ITEMS.filter(i => i.kind === "weapon").map(i => i.id)])], clip = { ...g.clip }, items = { ...g.items }; for (const i of ITEMS) { if (i.weapon?.clip) clip[i.id] = i.weapon.clip; if (i.kind === "ammo") items[i.id] = i.max ?? 200; } return { ...g, weapons, clip, items, equipped: "w_rifle" }; }
/** Clear road a few steps ahead, or the ground in front of her when there is no road. */
function roomFor(kind: VehicleKind): { x: number; z: number; yaw: number; y: number } {
  const [w, , l] = VEHICLE_SPECS[kind].size, fx = Math.sin(playerYaw.v), fz = Math.cos(playerYaw.v), ax = playerPos.x + fx * (3.5 + l / 2), az = playerPos.z + fz * (3.5 + l / 2); let best: { x: number; z: number; yaw: number; d: number } | null = null;
  for (const r of roadsNear(ax, az, 24)) { if (r.w < w + 1.4 || r.len < 6) continue; const t = Math.max(2, Math.min(r.len - 2, (ax - r.a[0]) * r.dx + (az - r.a[1]) * r.dz)), x = r.a[0] + r.dx * t, z = r.a[1] + r.dz * t, d = Math.hypot(x - ax, z - az), way = r.dx * fx + r.dz * fz >= 0 ? 1 : -1; if (Math.hypot(x - playerPos.x, z - playerPos.z) < l / 2 + 1.4) continue; if (!best || d < best.d) best = { x: x - r.nx * way * (r.oneway ? 0 : r.w * 0.2), z: z - r.nz * way * (r.oneway ? 0 : r.w * 0.2), yaw: Math.atan2(r.dx * way, r.dz * way), d }; }
  return best && best.d < 20 ? { ...best, y: 0 } : { x: ax, z: az, yaw: playerYaw.v, y: Math.max(0, playerPos.y) };
}
export function bringVehicle(kind: VehicleKind, color?: number) { const s = useStore.getState(), p = roomFor(kind), id = "gift_" + kind, snap: VehicleSnapshot = { id: s.inVehicle === id ? id + "_2" : id, kind, p: [p.x, p.y + VEHICLE_HEIGHT[kind] / 2 + 0.08, p.z], q: [0, Math.sin(p.yaw / 2), 0, Math.cos(p.yaw / 2)], v: 0, color, taken: true }, vehicles = { ...s.vehicles }, vehicleHealth = { ...s.game.vehicleHealth }; delete vehicles[snap.id]; delete vehicleHealth[snap.id]; s.set({ vehicles, game: { ...s.game, vehicleHealth } }); setTimeout(() => { const t = useStore.getState(); t.set({ vehicles: { ...t.vehicles, [snap.id]: snap } }); }, 60); return snap.id; }
/** Do what it promises, or switch it off again. Returns what to tell the player. */
export function runCheat(c: Cheat): Say {
  const s = useStore.getState(); let say = c.what; if (!s.profile) return say;
  switch (c.id) {
    case "cash": s.set({ profile: { ...s.profile, coins: s.profile.coins + 100000 } }); if (!s.inVehicle) for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; drop("cash", playerPos.x + Math.sin(a) * (2.4 + (i % 3) * 0.7), playerPos.z + Math.cos(a) * (2.4 + (i % 3) * 0.7), 500, 60, playerPos.y); } break;
    case "iron": runtime.god = !runtime.god; runtime.stamina = 100; s.set({ health: 100 }); break;
    case "guns": s.set({ game: armed(s.game) }); break;
    case "clean": forgive(); break;
    case "hot": giveStars(5); break;
    case "wind": runtime.wind = !runtime.wind; break;
    case "endless": runtime.endless = !runtime.endless; if (runtime.endless && !s.game.weapons.length) s.set({ game: armed(s.game) }); break;
    case "slow": runtime.drowsy = !runtime.drowsy; break;
    case "fists": runtime.fists = !runtime.fists; if (runtime.fists) s.set({ game: { ...s.game, equipped: undefined } }); break;
    case "dance": runtime.party = !runtime.party; runtime.partyFrom = performance.now(); break;
    case "sky": runtime.skyUntil = performance.now() + 120000; break;
    case "moon": runtime.moon = !runtime.moon; break;
    default: if (c.vehicle) bringVehicle(c.vehicle, c.color);
  }
  if (c.on && !c.on() && c.off) say = c.off; tally({ cheats: 1 }); sfx.cheat(); useStore.getState().toast(`${tl(c.name[0], c.name[1])}: ${tl(say[0], say[1])}`, "reward");
  if (c.vehicle) useStore.getState().set({ notice: { text: tl(VEHICLE_INFO[c.vehicle].nameHi, VEHICLE_INFO[c.vehicle].name), sub: tl("सामने खड़ी है", "waiting in front of you"), at: Date.now() } }); return say;
}
/** Try what was typed. Tells which cheat ran and what it says, or null. */
export async function enterCheat(typed: string): Promise<{ cheat: Cheat; say: Say } | null> {
  const c = await findCheat(typed), s = useStore.getState(); if (c && s.profile) return { cheat: c, say: runCheat(c) }; sfx.error(); if (typed.trim()) s.toast(tl("ये कोड नहीं चलता।", "That code does nothing."), "error"); return null;
}
/** Everything that is switched on just now. */
export const cheatsOn = () => CHEATS.filter(c => c.on?.());
/** Earlier versions kept the codes somebody had typed in the browser. */
export function forgetCodes() { try { localStorage.removeItem("kanpurverse.cheats.v1"); } catch { /* private window */ } }
