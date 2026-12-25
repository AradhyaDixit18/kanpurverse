/**
 * How badly the police want her. Every offence adds heat and has a least number of stars, more when an officer is watching; stars only go
 * up while they can see her. Out of sight a clock runs, longer with every star, and faster once she has left the circle they are searching;
 * when it runs out they give up. Pure, tested in tests/wanted.test.ts.
 */
import type { Say } from "@kanpurverse/shared";

export type Crime = "shots" | "assault" | "hitrun" | "theft" | "murder" | "wreck" | "blast" | "officer" | "officerDown" | "policecar" | "chopper";
/** Heat added, stars at least when it is reported, and when an officer sees it happen. */
export const CRIMES: Record<Crime, { heat: number; least: number; watched: number; say: Say }> = {
  shots: { heat: 5, least: 1, watched: 1, say: ["गोली चलाना", "Shots fired"] }, assault: { heat: 8, least: 1, watched: 1, say: ["मारपीट", "Assault"] }, hitrun: { heat: 11, least: 1, watched: 1, say: ["टक्कर मारकर भागना", "Hit and run"] },
  theft: { heat: 12, least: 1, watched: 1, say: ["गाड़ी चोरी", "Vehicle theft"] }, murder: { heat: 26, least: 1, watched: 2, say: ["क़त्ल", "Murder"] }, wreck: { heat: 14, least: 1, watched: 2, say: ["तोड़फोड़", "Destroying property"] },
  blast: { heat: 32, least: 2, watched: 2, say: ["धमाका", "Explosion"] }, officer: { heat: 20, least: 2, watched: 2, say: ["पुलिस पर हमला", "Attacking an officer"] }, officerDown: { heat: 46, least: 3, watched: 3, say: ["पुलिसवाले की हत्या", "Killing an officer"] },
  policecar: { heat: 26, least: 2, watched: 2, say: ["पुलिस की गाड़ी ले भागना", "Taking a police car"] }, chopper: { heat: 110, least: 4, watched: 4, say: ["हेलिकॉप्टर गिराना", "Bringing down the helicopter"] },
};
/** Heat from which each number of stars begins. */
export const STAR_HEAT = [0, 1, 45, 110, 210, 350] as const;
/** Seconds out of sight before they give up, and how far from where they last saw her they look (m). */
export const EVADE = [0, 14, 24, 36, 48, 60] as const;
export const SEARCH = [0, 85, 120, 165, 215, 270] as const;

export interface Wanted { stars: number; heat: number; /** Seconds nobody in uniform has seen her. */ out: number; seen: boolean; /** Where they last saw her. */ x: number; z: number; /** Seconds since the first star, and the most stars this time. */ t: number; most: number }
export const newWanted = (): Wanted => ({ stars: 0, heat: 0, out: 0, seen: false, x: 0, z: 0, t: 0, most: 0 });
const starsFor = (heat: number) => { let n = 0; for (let i = 1; i < STAR_HEAT.length; i++) if (heat >= STAR_HEAT[i]) n = i; return n; };
/** An offence has come to their notice. True when it brought another star. */
export function commit(w: Wanted, crime: Crime, x: number, z: number, watched: boolean): boolean {
  const c = CRIMES[crime], was = w.stars; w.heat = Math.min(520, Math.max(w.heat + c.heat, STAR_HEAT[watched ? c.watched : c.least])); w.stars = Math.max(was, starsFor(w.heat)); w.x = x; w.z = z; w.out = 0; w.most = Math.max(w.most, w.stars); return w.stars > was;
}
/** Set the stars outright (a cheat, or one fewer after a change of clothes). */
export function setStars(w: Wanted, stars: number, x = w.x, z = w.z) { w.stars = Math.max(0, Math.min(5, stars)); w.heat = STAR_HEAT[w.stars]; w.out = 0; w.x = x; w.z = z; w.most = Math.max(w.most, w.stars); if (!w.stars) Object.assign(w, newWanted()); }
/** Time passes. `seen` is whether an officer sees her now, at (x, z). Returns "lost" when they give up. */
export function stepWanted(w: Wanted, dt: number, seen: boolean, x: number, z: number): "lost" | null {
  if (!w.stars) return null; w.t += dt; w.seen = seen; if (seen) { w.out = 0; w.x = x; w.z = z; return null; }
  w.out += dt * (Math.hypot(x - w.x, z - w.z) > SEARCH[w.stars] ? 1.7 : 0.85); if (w.out < EVADE[w.stars]) return null; Object.assign(w, newWanted()); return "lost";
}
/** How sure they are of losing her, 0..1. */
export const fading = (w: Wanted) => (w.stars ? Math.min(1, w.out / EVADE[w.stars]) : 0);

/** What turns up for each number of stars. `few` halves it for small devices. */
export interface Force { /** Officers on foot at once, and cars. */ men: number; cars: number; /** What they carry. */ arms: "lathi" | "pistol" | "smg"; chopper: boolean; block: boolean; /** Hits per shot at ten metres, and hurt per hit. */ aim: number; hurt: number; health: number; /** Seconds between one group and the next. */ every: number }
export function force(stars: number, few = false): Force {
  const f: Force = [{ men: 0, cars: 0, arms: "lathi", chopper: false, block: false, aim: 0, hurt: 0, health: 60, every: 9 }, { men: 2, cars: 1, arms: "lathi", chopper: false, block: false, aim: 0.2, hurt: 5, health: 60, every: 8 }, { men: 4, cars: 2, arms: "pistol", chopper: false, block: false, aim: 0.3, hurt: 5, health: 70, every: 7 }, { men: 5, cars: 3, arms: "pistol", chopper: true, block: true, aim: 0.36, hurt: 6, health: 80, every: 6 }, { men: 7, cars: 4, arms: "smg", chopper: true, block: true, aim: 0.38, hurt: 5, health: 110, every: 5 }, { men: 8, cars: 5, arms: "smg", chopper: true, block: true, aim: 0.46, hurt: 6, health: 130, every: 4 }][Math.max(0, Math.min(5, stars))] as Force;
  return few ? { ...f, men: Math.min(4, Math.ceil(f.men * 0.6)), cars: Math.min(3, Math.ceil(f.cars * 0.6)) } : f;
}
