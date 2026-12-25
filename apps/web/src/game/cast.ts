/** Who is who on the street: the looks of the named characters, of the passers-by who stay all game long, and of the people at the stalls. */
import type { Appearance, NpcDef } from "@kanpurverse/shared";
import { kitFor, type PersonKit, type PersonRole } from "./peopleKit";

export interface Look { app: Appearance; kit: PersonKit }
export function appearanceFor(seed: number, role: NpcDef["role"] | "vendor", female: boolean): Appearance {
  const r = (n: number) => (seed * 9301 + n * 49297) % 233280 / 233280;
  // Hair: women long or in a bun; men cropped or parted. One in eight has gone grey. Tops 5 (kurta) and 7 (jacket) set the cut.
  const street = role === "pedestrian" || role === "vendor"; const acc = r(7);
  return { body: female ? "f" : "m", skin: 1 + Math.floor(r(1) * 4), hair: female ? (r(2) < 0.42 ? 5 : r(2) < 0.72 ? 3 : 2) : role === "police" ? 0 : Math.floor(r(2) * 2), hairColor: r(8) < 0.13 ? 3 : Math.floor(r(3) * 2),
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

/** Whoever opens the door at home: grey-haired, in a saree or a white kurta. */
export function elder(seed: number, female: boolean): Look { const key = "e:" + seed; let l = company.get(key); if (!l) { const c = [0x8a2f4a, 0x2f5f6a, 0x6a4a8a, 0xb0662a, 0x3f6f3a][seed % 5], app = appearanceFor(700 + seed, "pedestrian", female), kit = kitFor(700 + seed, "pedestrian", female); l = { app: { ...app, hair: female ? 3 : 1, hairColor: 3, accessory: 0 }, kit: { ...kit, ...(female ? { cut: "blouse" as const, legs: "saree" as const, top: c, bottom: c } : { cut: "kurta" as const, legs: "salwar" as const, top: 0xeee6d2, bottom: 0xeee6d2, moustache: seed % 2 === 0 }), bag: "none" as const, glasses: seed % 3 !== 0, height: 0.95, build: 1.08 } }; company.set(key, l); } return l; }
/** People who only turn up in missions: who they are, and how to tell them apart at a glance. */
const EXTRAS: Record<string, { seed: number; role: PersonRole; female?: boolean; app?: Partial<Appearance>; kit?: Partial<PersonKit> }> = {
  seth: { seed: 411, role: "shopkeeper", app: { hair: 1, hairColor: 3, accessory: 0, skin: 2 }, kit: { cut: "kurta", legs: "salwar", top: 0xf1ead8, bottom: 0xf1ead8, weave: "silk", build: 1.2, height: 0.97, moustache: true, beard: false, glasses: true } },
  boy: { seed: 422, role: "pedestrian", app: { hair: 1, accessory: 2 }, kit: { cut: "tee", legs: "jeans", top: 0xd9541e, bottom: 0x25324d, bag: "jhola", bagColor: 0x6b2f2f, build: 0.92, height: 0.95, glasses: false, moustache: false, beard: false } },
  courier: { seed: 433, role: "pedestrian", app: { hair: 0, accessory: 1 }, kit: { cut: "jacket", legs: "jeans", top: 0x24262b, bag: "none", glasses: false, build: 1.02 } }, thief: { seed: 444, role: "pedestrian", app: { hair: 1, accessory: 2 }, kit: { cut: "tee", legs: "jeans", top: 0x2c2f34, bottom: 0x3a3d42, bag: "none", glasses: false, beard: true, build: 0.95 } },
  guard: { seed: 455, role: "auto", app: { accessory: 3, hair: 0 }, kit: { cut: "fullshirt", legs: "salwar", top: 0x6b6f5a, bottom: 0xcfc6ae, uniform: null, moustache: true, build: 1.1 } }, brother: { seed: 466, role: "vendor", app: { accessory: 3, hair: 1 }, kit: { cut: "tee", legs: "salwar", top: 0x2f8a8f, bottom: 0xe9e6dc, bag: "none" } },
  porter: { seed: 477, role: "vendor", app: { accessory: 3, hair: 0 }, kit: { cut: "fullshirt", legs: "salwar", top: 0xc21f22, bottom: 0xe9e6dc, bag: "none", moustache: true } }, fare: { seed: 488, role: "pedestrian", app: { hair: 1, accessory: 0 }, kit: { cut: "fullshirt", legs: "jeans", top: 0x8fb4d9, bag: "thaila", bagColor: 0x8a3f6b, glasses: true } },
  stall: { seed: 499, role: "vendor", app: { hair: 1, accessory: 0 }, kit: { cut: "fullshirt", legs: "jeans", top: 0xe8b52a, bag: "none", moustache: true, build: 1.12 } }, bowler: { seed: 510, role: "pedestrian", app: { hair: 1, accessory: 0 }, kit: { cut: "tee", legs: "jeans", top: 0x2f62a8, bottom: 0x1c1d22, bag: "none", glasses: false, height: 0.92, build: 0.9, moustache: false, beard: false } },
  fielder: { seed: 521, role: "pedestrian", app: { hair: 0, accessory: 2 }, kit: { cut: "tee", legs: "jeans", top: 0xf2efe6, bag: "none", glasses: false, height: 0.9, build: 0.9, moustache: false, beard: false } }, keeper: { seed: 532, role: "pedestrian", app: { hair: 1, accessory: 0 }, kit: { cut: "tee", legs: "jeans", top: 0x2e8b57, bag: "none", glasses: false, height: 0.93, build: 0.94, moustache: false, beard: false } },
};
export const STRANGERS = Object.keys(EXTRAS);
export function stranger(id: string): Look { const key = "x:" + id; let l = company.get(key); if (!l) { const e = EXTRAS[id] ?? EXTRAS.fare, f = !!e.female; l = { app: { ...appearanceFor(e.seed, e.role, f), ...e.app }, kit: { ...kitFor(e.seed, e.role, f), ...e.kit } }; company.set(key, l); } return l; }
/** Constables in khaki, and the squad that comes when things have gone too far. Six of each. */
export const POLICE: Look[] = [0, 1, 2, 3, 4, 5].map(i => ({ app: appearanceFor(610 + i * 3, "police", false), kit: { ...kitFor(610 + i * 3, "police", false), height: 0.99 + (i % 3) * 0.02, build: 1 + (i % 2) * 0.06, bag: "none" as const, glasses: false } }));
export const SQUAD: Look[] = POLICE.map(l => ({ app: l.app, kit: { ...l.kit, top: 0x262b31, bottom: 0x1f2328, shoes: 0x111111 } }));
