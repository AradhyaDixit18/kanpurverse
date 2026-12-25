/**
 * Street cricket, one ball at a time. The bowler lets go eighteen metres away, the ball pitches, and she has one swing: how well it is
 * timed decides how far it goes and which way. Distances are in the pitch's own frame: +z to the bowler, +x to the leg side. Pure, tested
 * in tests/chase.test.ts.
 */
export type V3 = [number, number, number];
export interface Ball { /** Seconds since it left the hand; when it pitches and when it reaches the bat. */ t: number; bounce: number; reach: number; line: number; length: number; rise: number; /** Once hit: where it is and how it moves. */ p: V3; v: V3; hit: boolean; rest: boolean }
/** Seconds between the click and the bat meeting the ball. */
export const SWING = 0.17;
const G = 9.8, HAND = 2.05, FROM = 17.4, BAT = 0.45;
export function bowl(rnd: () => number, hurry = 0): Ball {
  const pace = 15.5 + rnd() * 5 + hurry, length = 3 + rnd() * 3.4, bounce = (FROM - length) / pace, reach = bounce + (length - BAT) / (pace * 0.84);
  return { t: 0, bounce, reach, line: (rnd() - 0.45) * 0.5, length, rise: 0.5 + rnd() * 0.42, p: [0, HAND, FROM], v: [0, 0, 0], hit: false, rest: false };
}
/** Where an unplayed ball is, `t` seconds after it was let go. */
export function flight(b: Ball, t: number): V3 {
  if (t <= b.bounce) { const k = t / b.bounce, up = (0.04 - HAND + 0.5 * G * b.bounce * b.bounce) / b.bounce; return [b.line * k * 0.6, HAND + up * t - 0.5 * G * t * t, FROM + (b.length - FROM) * k]; }
  const long = b.reach - b.bounce, q = t - b.bounce, up = (b.rise + 0.5 * G * long * long) / long, k = q / long; return [b.line * (0.6 + 0.4 * k), Math.max(0.04, 0.04 + up * q - 0.5 * G * q * q), b.length + (BAT - b.length) * k];
}
export type Shot = "six" | "four" | "two" | "one" | "edge" | "miss";
export const RUNS: Record<Shot, number> = { six: 6, four: 4, two: 2, one: 1, edge: 0, miss: 0 };
/** What a swing begun `t` seconds into the ball's flight comes to. */
export function judgeShot(b: Ball, t: number, luck: number): { shot: Shot; off: number } {
  const off = t + SWING - b.reach, e = Math.abs(off); return { off, shot: e < 0.05 ? (luck < 0.62 ? "six" : "four") : e < 0.095 ? (luck < 0.6 ? "four" : "two") : e < 0.15 ? (luck < 0.5 ? "two" : "one") : e < 0.21 ? (luck < 0.6 ? "one" : "edge") : "miss" };
}
/** Sends the ball off. Early swings drag it to the leg side, late ones slice it off; `aim` (-1..1) is where she leans. */
export function strike(b: Ball, shot: Shot, off: number, aim: number, luck: number) {
  const [fast, high] = { six: [25, 0.66], four: [23, 0.2], two: [15, 0.1], one: [9, 0.06], edge: [13, 0.95], miss: [0, 0] }[shot], way = Math.max(-1.25, Math.min(1.25, -off * 7 + aim * 0.7 + (luck - 0.5) * 0.35)); b.p = flight(b, b.reach); b.hit = true;
  b.v = [Math.sin(way) * fast * Math.cos(high), fast * Math.sin(high), Math.cos(way) * fast * Math.cos(high)];
}
/** Moves a ball that has been hit or has gone by: falls, bounces and rolls to a stop. */
export function roll(b: Ball, dt: number) {
  if (b.rest) return; b.v[1] -= G * dt; for (let i = 0; i < 3; i++) b.p[i] += b.v[i] * dt; if (b.p[1] < 0.04) { b.p[1] = 0.04; b.v[1] = Math.abs(b.v[1]) > 1.2 ? Math.abs(b.v[1]) * 0.5 : 0; const k = Math.exp(-dt * 0.9) * (b.v[1] > 0 ? 0.86 : 1); b.v[0] *= k; b.v[2] *= k; } if (Math.hypot(b.v[0], b.v[2]) < 0.35 && b.p[1] < 0.06) b.rest = true;
}
/** A straight ball she misses takes the bricks. */
export const bowled = (b: Ball) => Math.abs(b.line) < 0.15 && b.rise < 0.78;
export interface Score { runs: number; balls: number; out: number }
export const newScore = (): Score => ({ runs: 0, balls: 0, out: 0 });
export function result(s: Score, need: { runs: number; balls: number; wickets: number }): "won" | "lost" | null { return s.runs >= need.runs ? "won" : s.out >= need.wickets || s.balls >= need.balls ? "lost" : null; }
