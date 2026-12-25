/**
 * What the police know, who saw what, and what becomes of her. Officers report what they can see here; a passer-by who sees something
 * takes out a phone, and the call goes through a few seconds later unless he is stopped. wanted.ts keeps the score, Police.tsx gives the
 * officers bodies.
 */
import { arrestFine } from "@kanpurverse/shared";
import { commit, CRIMES, newWanted, setStars, stepWanted, type Crime } from "./wanted";
import { alarm, folk } from "./folk";
import { playerPos } from "./refs";
import { useStore, tl } from "../state/store";
import { sfx } from "../audio/sfx";

export interface Eye { x: number; y: number; z: number; /** A clear line to her right now. */ sees: boolean; down: boolean; air?: boolean }
export interface Report { crime: Crime; x: number; z: number; due: number; who: string }
export const law = {
  w: newWanted(), eyes: new Map<string, Eye>(), reports: [] as Report[],
  /** How nearly they have hold of her, 0..1. */ grip: 0,
  /** When she last did something violent: an arrest needs her quiet. */ lastViolence: -1e9,
  /** The nearest officer is this far away. */ near: Infinity,
};
let lastShots = -1e9, lastTheft = -1e9, lastBlast = -1e9;
const count = (add: { escapes?: number; busted?: number }, stars = 0) => { const s = useStore.getState(), t = s.game.stats; s.set({ game: { ...s.game, stats: { ...t, escapes: t.escapes + (add.escapes ?? 0), busted: t.busted + (add.busted ?? 0), topStars: Math.max(t.topStars, stars) } } }); };
const show = () => { const s = useStore.getState(), searching = law.w.stars > 0 && !law.w.seen; if (s.wanted !== law.w.stars || !!s.searching !== searching) s.set({ wanted: law.w.stars, searching }); };

/** Nobody in uniform is within earshot of it. */
export const watched = (x: number, z: number, reach = 42) => { for (const e of law.eyes.values()) if (!e.down && Math.hypot(e.x - x, e.z - z) < (e.air ? 130 : reach)) return true; return false; };
const witness = (x: number, z: number, not: string | undefined, reach: number) => { let who: string | null = null, best = reach; for (const e of folk.values()) { if (e.side !== "folk" || e.knockedAt || e.safe || e.id === not) continue; const d = Math.hypot(e.pos.x - x, e.pos.z - z); if (d < best) { best = d; who = e.id; } } return who; };
/** It has come to their notice. */
export function known(crime: Crime, x: number, z: number, seen: boolean) {
  const s = useStore.getState(), was = law.w.stars; if (s.dead || s.arrest) return; const more = commit(law.w, crime, x, z, seen); if (more) { count({}, law.w.stars); sfx.star(law.w.stars); const [hi, en] = CRIMES[crime].say; s.toast(tl(`${was ? "पुलिस और बढ़ी" : "पुलिस को ख़बर हो गई"}: ${hi}`, `${was ? "More police" : "The police know"}: ${en.toLowerCase()}`), "error"); } show();
}
/** She has done something. It counts at once when an officer is near, after a phone call when somebody else is, and not at all when nobody is. */
export function offence(crime: Crime, x: number, z: number, victim?: string) {
  const s = useStore.getState(); if (s.dead || s.arrest || s.cutscene) return; const now = performance.now(); law.lastViolence = now; if (crime === "shots") { alarm(x, z, 34, 6); if (now - lastShots < 2200) return; lastShots = now; } if (crime === "theft") { if (now - lastTheft < 600) return; lastTheft = now; } if (crime === "blast") { alarm(x, z, 60, 12); if (now - lastBlast < 2400) return; lastBlast = now; } if (crime === "wreck" && now - lastBlast < 2400) return;
  if (crime === "officer" || crime === "officerDown" || crime === "chopper" || crime === "policecar" || watched(x, z)) { known(crime, x, z, true); return; }
  const who = witness(x, z, victim, crime === "blast" ? 90 : crime === "shots" ? 48 : 34); if (!who) { if (crime !== "blast" && crime !== "shots") return; law.reports.push({ crime, x, z, due: now + 7000, who: "" }); return; } if (law.reports.some(r => r.who === who)) return; if (law.reports.length < 5) law.reports.push({ crime, x, z, due: now + 3400 + Math.random() * 2600, who });
}
/** Somebody is on the phone about her. */
export const calling = (id: string) => law.reports.find(r => r.who === id);
/** Every step of play. */
export function stepLaw(dt: number) {
  const now = performance.now(); for (let i = law.reports.length - 1; i >= 0; i--) { const r = law.reports[i], man = r.who ? folk.get(r.who) : null; if (r.who && (!man || man.knockedAt)) { law.reports.splice(i, 1); continue; } if (now < r.due) continue; law.reports.splice(i, 1); known(r.crime, r.x, r.z, false); }
  let seen = false, near = Infinity; for (const e of law.eyes.values()) { if (e.down) continue; if (e.sees) seen = true; if (!e.air) near = Math.min(near, Math.hypot(e.x - playerPos.x, e.z - playerPos.z)); } law.near = near; const stars = law.w.stars;
  if (stepWanted(law.w, dt, seen, playerPos.x, playerPos.z) === "lost") { count({ escapes: 1 }, stars); sfx.clear(); useStore.getState().toast(tl("पुलिस को चकमा दे दिया!", "You lost the police!"), "reward"); } show();
}
/** They stop looking: paint, new clothes, a mission passed, a cheat, a new day. */
export function forgive() { Object.assign(law.w, newWanted()); law.reports.length = 0; law.grip = 0; show(); }
export function giveStars(n: number) { setStars(law.w, n, playerPos.x, playerPos.z); law.w.seen = true; if (n > 0) count({}, law.w.stars); show(); }
/** One star fewer, as when she has changed what she wears out of their sight. */
export function lessKnown() { if (!law.w.stars || law.w.seen) return false; giveStars(law.w.stars - 1); return true; }
/** They have her. */
export function arrest() {
  const s = useStore.getState(); if (s.dead || s.arrest) return; const stars = law.w.stars, fine = arrestFine(stars, s.profile?.coins ?? 0), ride = s.inVehicle ? s.vehicles[s.inVehicle] : undefined; count({ busted: 1 }, stars); sfx.busted();
  s.set({ arrest: { at: Date.now(), fine, stars }, inVehicle: undefined, seat: undefined, vehicleTransition: undefined, ...(ride ? { vehicles: { ...s.vehicles, [ride.id]: { ...ride, driver: undefined } } } : {}), ...(s.mission ? { mission: undefined, missionResult: { id: s.mission.def.id, success: false, coins: 0, xp: 0 } } : {}) }); law.reports.length = 0; law.grip = 0;
  setTimeout(() => window.dispatchEvent(new CustomEvent("kv:release")), 4600);
}
export function resetLaw() { forgive(); law.eyes.clear(); law.lastViolence = -1e9; }
