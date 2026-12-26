/**
 * Player status rules (pure + one runtime record). Stamina gates sprinting; falls and crashes hurt; at zero health the
 * player is knocked out and wakes at City Hospital. The live stamina value is mutated here every physics tick and
 * mirrored to the store four times a second, so React never re-renders per frame.
 */
export const STAMINA = { sprintDrain: 16, regen: 14, regenDelay: 0.8, exhaustedUntil: 25 };
export const FALL = { safeSpeed: 11, perMs: 6.5, max: 100 };
export const runtime = { stamina: 100, exhausted: false, sinceSprint: 99, lastHit: 0, invulnerableUntil: 0, /** Nothing can hurt her (a cheat). */ god: false, /** Coming down under her umbrella. */ /** Her umbrella is up against the rain. */ brolly: false, glide: false, /** Runs like the wind and jumps over roofs (a cheat). */ wind: false,
  /** More cheats: rounds that never run out, the world in slow motion, punches that go off, everybody dancing, fireworks until this moment, hardly any weight. */ /** Only a try-out (ui/PhoneCheck.tsx): nothing of it is written down. */ trial: false, endless: false, drowsy: false, fists: false, party: false, /** When the dancing began (ms). */ partyFrom: 0, skyUntil: 0, moon: false };
/** Every cheat that can be on is off again. */
export function calmDown() { Object.assign(runtime, { god: false, wind: false, endless: false, drowsy: false, fists: false, party: false, skyUntil: 0, moon: false }); }
/** How hard the ground pulls, as a share of the usual. */
export const weight = () => (runtime.moon ? 0.26 : 1);
/** The bhangra in step with the dhol: clip seconds to a second, and how far into the clip everybody is. */
export const DANCE = { rate: 0.776, time: 1.9 };
export const danceAt = (now: number) => (((now - runtime.partyFrom) / 1000) * DANCE.rate) % DANCE.time;

export function stepStamina(st: { stamina: number; exhausted: boolean; sinceSprint: number }, wantsSprint: boolean, moving: boolean, dt: number) {
  if (runtime.wind) return { stamina: 100, exhausted: false, sinceSprint: st.sinceSprint + dt, sprinting: wantsSprint && moving };
  const sprinting = wantsSprint && moving && !st.exhausted && st.stamina > 0;
  const sinceSprint = sprinting ? 0 : st.sinceSprint + dt; let stamina = st.stamina, exhausted = st.exhausted;
  if (sprinting) stamina = Math.max(0, stamina - STAMINA.sprintDrain * dt);
  else if (sinceSprint > STAMINA.regenDelay) stamina = Math.min(100, stamina + STAMINA.regen * dt * (moving ? 0.6 : 1));
  if (stamina <= 0) exhausted = true; if (exhausted && stamina >= STAMINA.exhaustedUntil) exhausted = false;
  return { stamina, exhausted, sinceSprint, sprinting };
}
/** Bruises go by themselves: a while after the last knock health comes back, slowly and only so far. The rest takes something to eat, a night's sleep or a doctor. */
export const MEND = { after: 6, rate: 2, upTo: 60 };
/** What `dt` seconds bring when the last knock was `calm` seconds ago. */
export const mend = (health: number, calm: number, dt: number) => (health <= 0 || health >= MEND.upTo || calm < MEND.after ? 0 : Math.min(MEND.upTo - health, MEND.rate * dt));
/** Damage from landing at `impactSpeed` m/s (downward). */
export const fallDamage = (impactSpeed: number) => impactSpeed <= FALL.safeSpeed ? 0 : Math.min(FALL.max, Math.round((impactSpeed - FALL.safeSpeed) * FALL.perMs));
/** Damage to the driver from a crash that removed `impact` m/s in one tick (seat belts: gentle). */
export const crashDamage = (impact: number) => impact < 9 ? 0 : Math.min(35, Math.round((impact - 9) * 2.5));
