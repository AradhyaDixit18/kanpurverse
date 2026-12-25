/**
 * The electricity of Kanpur, which comes and goes. On some nights the current fails for half a minute: a pole spits sparks, windows, signs
 * and street lamps die together, and then everything flickers back on. `mains.v` is how much of the current is there, 0 to 1.
 */
export const mains = { v: 1, /** Seconds until the next cut, and seconds of it still to go. */ next: 170, left: 0, /** Counts the cuts, for whoever wants to say something about it. */ cuts: 0, back: 0 };
const LONG = [17, 30], GAP = [230, 480], DOWN = 0.7, UP = 1.1;
/** What the lamps do as the current fails (`t` seconds after) and as it returns. */
export const failing = (t: number) => (t > DOWN ? 0 : t < 0.09 ? 0.35 : t < 0.2 ? 1 : t < 0.32 ? 0.1 : t < 0.46 ? 0.75 : 0.75 * (1 - (t - 0.46) / (DOWN - 0.46)));
export const returning = (t: number) => (t > UP ? 1 : t < 0.12 ? 0.6 : t < 0.42 ? 0 : t < 0.55 ? 0.8 : t < 0.7 ? 0.25 : 0.25 + 0.75 * ((t - 0.7) / (UP - 0.7)));
let since = 99, out = false;
/** One step. Only after dark, and never while `keep` asks for light. True at the moment something changes. */
export function stepMains(dt: number, night: number, keep = false, r: () => number = Math.random): "off" | "on" | null {
  since += dt; if (out) { mains.v = failing(since); mains.left -= dt; if (mains.left > 0 && !keep && night > 0.5) return null; out = false; since = 0; mains.back++; return "on"; }
  mains.v = returning(since); if (night < 0.8 || keep) return null; mains.next -= dt; if (mains.next > 0) return null; mains.next = GAP[0] + r() * (GAP[1] - GAP[0]); mains.left = LONG[0] + r() * (LONG[1] - LONG[0]); out = true; since = 0; mains.cuts++; return "off";
}
/** Everything as new: for tests, and when a game is loaded. */
export function resetMains() { Object.assign(mains, { v: 1, next: 170, left: 0 }); since = 99; out = false; }
