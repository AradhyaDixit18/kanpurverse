/** Who is who on the street: the looks of the named characters, of the passers-by who stay all game long, and of the people at the stalls. */
import type { Appearance, NpcDef } from "@kanpurverse/shared";
import { kitFor, type PersonKit } from "./peopleKit";

export interface Look { app: Appearance; kit: PersonKit }
export function appearanceFor(seed: number, role: NpcDef["role"] | "vendor", female: boolean): Appearance {
  const r = (n: number) => (seed * 9301 + n * 49297) % 233280 / 233280;
  // Hair: women long or in a bun; men cropped or parted. One in eight has gone grey. Tops 5 (kurta) and 7 (jacket) set the cut.
  const street = role === "pedestrian" || role === "vendor"; const acc = r(7);
  return { body: female ? "f" : "m", skin: 1 + Math.floor(r(1) * 4), hair: female ? (r(2) < 0.62 ? 2 : 3) : role === "police" ? 0 : Math.floor(r(2) * 2), hairColor: r(8) < 0.13 ? 3 : Math.floor(r(3) * 2),
    top: role === "police" ? 1 : role === "shopkeeper" || role === "cafe" ? 5 : role === "auto" ? 3 : role === "vendor" ? (r(4) < 0.4 ? 5 : Math.floor(r(4) * 5)) : Math.floor(r(4) * 8), bottom: role === "police" ? 1 : Math.floor(r(5) * 4), shoes: Math.floor(r(6) * 3),
    accessory: role === "auto" ? 3 : role === "police" ? 0 : street && !female ? (acc < 0.1 ? 1 : acc < 0.2 ? 2 : acc < 0.34 ? 3 : 0) : street && acc < 0.08 ? 1 : 0 };
}

/** The same passers-by all game long. */
export const passers = (n: number): (Look & { pace: number })[] => Array.from({ length: n }, (_, i) => ({ app: appearanceFor(100 + i, "pedestrian", i % 2 === 1), kit: kitFor(100 + i, "pedestrian", i % 2 === 1), pace: 1.05 + ((i * 37) % 10) * 0.045 }));
export const npcLook = (def: NpcDef): Look => { const female = /priya|sunita|rekha/.test(def.id); return { app: appearanceFor(def.appearanceSeed, def.role, female), kit: kitFor(def.appearanceSeed, def.role, female) }; };
/** Vendors and their customers come from a small company of players, dressed once and used all over the city. */
export const COMPANY = 9;
const company = new Map<string, Look>();
export function stallLook(role: "vendor" | "customer", seed: number): Look {
  const n = seed % COMPANY, key = role + n; let l = company.get(key); if (!l) { const who = 300 + n * 17 + (role === "vendor" ? 5 : 0), female = role === "customer" ? n % 5 < 2 : n % 7 === 0, part = role === "vendor" ? "vendor" as const : "pedestrian" as const; l = { app: appearanceFor(who, part, female), kit: kitFor(who, part, female) }; company.set(key, l); } return l;
}
