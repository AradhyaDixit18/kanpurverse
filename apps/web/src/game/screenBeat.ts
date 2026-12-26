/**
 * How often the screen itself changes. Most do it sixty times a second, good phones and some laptops up to a hundred and twenty, and any of
 * them thirty while it saves its battery. Listened for while the menu comes up, before there is any work that could hold it back; what the
 * game asks of a machine (Pace.tsx) is measured against it.
 */
export const screen = { /** Milliseconds from one change to the next. */ beat: 1000 / 60, known: false };
/** The usual gap when nothing is in the way: some come late, none come early. */
export const beatOf = (gaps: number[]) => { const s = gaps.filter(g => g > 2 && g < 200).sort((a, b) => a - b); return s.length < 20 ? null : s[Math.floor(s.length * 0.25)]; };
/** Sixty pictures a second are plenty: on a screen twice as fast every other change is drawn for, or a phone would only get hot. */
export const every = (beat: number) => Math.max(1, Math.floor(1000 / 60 / beat + 0.08));
let begun = false;
export function listenToScreen() {
  if (begun || typeof requestAnimationFrame === "undefined") return; begun = true; let last = 0, best = Infinity, rounds = 0; let gaps: number[] = [];
  const tick = (t: number) => { if (last) gaps.push(t - last); last = t; if (gaps.length >= 40) { const b = beatOf(gaps); gaps = []; rounds++; if (b !== null && b < best) { best = b; screen.beat = b; screen.known = true; } } if (rounds < 8) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}
