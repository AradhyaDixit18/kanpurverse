/**
 * Work she can pick up whenever she likes, outside the story: carrying fares in anything that carries people, running down wanted thieves
 * in a police car, and races against the clock through the real streets. One job at a time; Jobs.tsx puts the people and marks in the
 * street. Rules only, tested in tests/jobs.test.ts.
 */
import type { Say, VehicleKind } from "@kanpurverse/shared";
import { useStore, tl } from "../state/store";
import { sfx } from "../audio/sfx";
import { tally } from "./combatRuntime";

type P2 = [number, number];
export type JobKind = "fare" | "chase" | "race";
export interface Race { id: string; name: Say; start: P2; gates: P2[]; /** Seconds for gold, silver and bronze. */ par: [number, number, number]; prize: number }
/** Loops and sprints between places everybody in the city knows. */
export const RACES: Race[] = [
  { id: "mall", name: ["मॉल रोड ग्रां प्री", "Mall Road Grand Prix"], start: [-147.8, -452.2], gates: [[-115, -822.1], [324.8, -811.8], [493.1, -409.2], [-147.8, -452.2]], par: [170, 210, 270], prize: 1500 },
  { id: "station", name: ["आख़िरी ट्रेन", "The last train"], start: [1101.7, 697.4], gates: [[1236.3, 1104.1], [1103.2, 1551.8], [440, 1780]], par: [150, 185, 240], prize: 1800 },
  { id: "ganga", name: ["गंगा किनारे फ़र्राटा", "The Ganga dash"], start: [-282.3, -1485.2], gates: [[128.6, -1485.8], [427.1, -1177], [706.4, -923], [996.3, -507.6]], par: [175, 215, 275], prize: 2000 },
];
export interface Job { kind: JobKind; /** Fares: "pick" on the way to somebody, "carry" with them on board. Races: "ready", then "run". */ stage: "pick" | "carry" | "ready" | "run"; from: P2; to: P2; place: Say; /** Seconds left, or run so far. */ clock: number; pay: number; n: number; race?: Race; gate: number; seed: number; mood: number }
export const jobs: { now: Job | null; version: number; streak: number } = { now: null, version: 0, streak: 0 };
const change = (j: Job | null) => { jobs.now = j; jobs.version++; };

export const CABS: VehicleKind[] = ["taxi", "auto", "erickshaw", "cyclerickshaw", "rocketauto", "khatola"];
/** What a ride is worth: by the metre, more for a hurry, less for a rough one. */
export const farePay = (metres: number, secondsLeft: number, limit: number, mood: number, streak: number) => Math.round((40 + metres * 0.16) * (0.7 + 0.6 * Math.max(0, secondsLeft / limit)) * (0.5 + 0.5 * mood) * (1 + Math.min(10, streak) * 0.06));
export const fareLimit = (metres: number, top: number) => Math.round(25 + (metres * 1.45) / Math.max(4, top * 0.42));
export const medal = (r: Race, seconds: number): 0 | 1 | 2 | 3 => (seconds <= r.par[0] ? 3 : seconds <= r.par[1] ? 2 : seconds <= r.par[2] ? 1 : 0);

/** A job that begins where she stands on foot. */
export const jobAt = (x: number, z: number): { id: string; label: Say } | null => { if (jobs.now) return null; const r = RACES.find(q => Math.hypot(q.start[0] - x, q.start[1] - z) < 7); return r ? { id: "race:" + r.id, label: [`गाड़ी लेके आओ: ${r.name[0]}`, `Bring a vehicle: ${r.name[1]}`] } : null; };
export function startJob(id: string) { if (id.startsWith("race:")) useStore.getState().toast(tl("किसी गाड़ी में बैठके इसी जगह आओ, रेस शुरू हो जाएगी।", "Come back to this spot in a vehicle and the race begins.")); }

export function offerFare(from: P2, to: P2, place: Say, seed: number) { change({ kind: "fare", stage: "pick", from, to, place, clock: 0, pay: 0, n: (jobs.now?.n ?? 0) + 1, gate: 0, seed, mood: 1 }); }
export function boardFare(top: number) { const j = jobs.now; if (!j) return; const m = Math.hypot(j.to[0] - j.from[0], j.to[1] - j.from[1]); change({ ...j, stage: "carry", clock: fareLimit(m, top), pay: m }); sfx.doorOpen(); }
export function payFare(top: number) { const j = jobs.now, s = useStore.getState(); if (!j || !s.profile) return 0; const won = farePay(j.pay, j.clock, fareLimit(j.pay, top), j.mood, jobs.streak); jobs.streak++; s.set({ profile: { ...s.profile, coins: s.profile.coins + won } }); tally({ fares: 1, earned: won }); sfx.cash(); s.toast(tl(`सवारी उतरी: +₹${won}${jobs.streak > 1 ? ` · लगातार ${jobs.streak}` : ""}`, `Fare paid: +₹${won}${jobs.streak > 1 ? ` · ${jobs.streak} in a row` : ""}`), "reward"); return won; }
export function startRace(r: Race) { change({ kind: "race", stage: "run", from: r.start, to: r.gates[0], place: r.name, clock: 0, pay: 0, n: 1, race: r, gate: 0, seed: 0, mood: 1 }); sfx.checkpoint(); useStore.getState().toast(tl(`${r.name[0]}: भागो!`, `${r.name[1]}: go!`), "reward"); }
/** Through a gate; after the last one the race is over. */
export function passGate() {
  const j = jobs.now, s = useStore.getState(); if (!j?.race) return; const next = j.gate + 1; sfx.checkpoint(); if (next < j.race.gates.length) { change({ ...j, gate: next, to: j.race.gates[next] }); return; }
  const m = medal(j.race, j.clock), won = Math.round(j.race.prize * [0.15, 0.5, 0.75, 1][m]); change(null); if (s.profile) s.set({ profile: { ...s.profile, coins: s.profile.coins + won } }); tally(m ? { races: 1, earned: won } : { earned: won }); if (m) sfx.stunt(); s.toast(tl(`${["बिना मेडल", "काँसा", "चाँदी", "सोना"][m]} · ${j.clock.toFixed(1)} सेकंड · +₹${won}`, `${["No medal", "Bronze", "Silver", "Gold"][m]} · ${j.clock.toFixed(1)} s · +₹${won}`), m ? "reward" : "info");
}
export function quitJob(why?: Say) { if (!jobs.now) return; change(null); jobs.streak = 0; if (why) useStore.getState().toast(tl(why[0], why[1]), "error"); }
