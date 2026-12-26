"use client";
/**
 * Keeps play smooth. After a hitch the game carries on from where it was, or the catching up would cause the next one. When pictures come
 * late the next ones are worked out a little smaller and laid over the same canvas (finish.ts), so the eye misses the dropped picture and not
 * the detail; when all has run evenly for a while they grow again. A laptop or a phone that has been busy for a few minutes gets hot and
 * slower, so this never stops looking. Only if a smaller picture is not enough, and the player has not picked a graphics level, does the
 * level itself go down a step. When the time goes on the game's own sums, because something else keeps the computer busy or it is hot, a
 * smaller picture would only be a blurred one: that is waited out.
 */
import { useEffect, useRef } from "react";
import { addAfterEffect, addEffect, advance, useFrame, useThree } from "@react-three/fiber";
import { useGraphics, useStore, tl } from "../state/store";
import { lowerQuality } from "../state/restart";
import { EASY, picture, sharpest } from "./graphics";
import { every, screen } from "./screenBeat";
import { runtime } from "./playerStatus";

/** How fast the world runs: 1 is real time. The weapon wheel and the last blow of a fight slow it down. */
export const tempo = { v: 1, until: 0, slow: 1, /** Slow the world for a moment (seconds of real time). */ dip(rate: number, seconds: number) { this.slow = rate; this.until = performance.now() + seconds * 1000; } };
/**
 * No frame, however late, moves the game on by more than four steps of physics. Time is read off the picture and not off the moment the
 * code happens to run: frames appear at even intervals even when the work before them does not start on time, and what moves should
 * move by the interval one sees. Give it the clock of the canvas.
 */
export function steadyClock(clock: { getDelta: () => number; elapsedTime?: number }) { const tick = clock.getDelta.bind(clock); let rate = 1, seen: number | null = null; clock.getDelta = () => { const raw = tick(), shown = pictureTime(), gap = shown !== null && seen !== null ? (shown - seen) / 1000 : -1; seen = shown; const dt = Math.min(gap > 0.001 && Math.abs(gap - raw) < 0.04 ? gap : raw, 1 / 15), want = Math.min(tempo.v, performance.now() < tempo.until ? tempo.slow : 1, runtime.drowsy ? 0.42 : 1); rate += (want - rate) * Math.min(1, dt * 14); if (clock.elapsedTime !== undefined) clock.elapsedTime += dt * rate - raw; return dt * rate; }; }

/** When the picture now being drawn is due (ms), if the browser tells. */
const pictureTime = () => { const t = typeof document === "undefined" ? null : document.timeline?.currentTime; return typeof t === "number" ? t : null; };

/** Sixty pictures a second is what is aimed for (ms), or as many as the screen shows if that is fewer. */
export const WANT = 1000 / 60;
/** The last second of play: how long from picture to picture (ms), the share of them that came a whole beat late, whether they came as evenly as if somebody were counting to two between them, and what there should be. */
export interface Beat { avg: number; late: number; even?: boolean; want?: number; /** What the game's own sums take of `avg`; the rest is spent waiting for the card or the screen. */ own?: number }
/** What a second of gaps between pictures amounts to. One or two bad ones in a second are a door being opened somewhere, not a card that is too slow. */
export function beatIn(gaps: number[], want = WANT, own = 0): Beat {
  const s = [...gaps].sort((a, b) => a - b), n = Math.max(1, s.length - 2); let sum = 0; for (let i = 0; i < n; i++) sum += s[i]; const twice = gaps.filter(g => Math.abs(g - 2 * WANT) < 3).length;
  return { avg: sum / n, late: Math.max(0, gaps.filter(g => g > want * 1.5).length - 1) / gaps.length, even: twice > gaps.length * 0.9, want, own };
}
/** Pictures come late because the sums do, and no smaller picture will change that. */
export const sums = (b: Beat) => (b.own ?? 0) > b.avg * 0.76;
/** Seconds of late sums after which a smaller picture is tried all the same: on some browsers a card that cannot keep up holds up the sums too. */
const DOUBT = 12;
/** How far the size moves at a time and how many even seconds it takes before it grows; canvases that have to be made anew are changed seldom and by a lot. */
export interface Stride { rise: number; calm: number; least: number }
export const GENTLE: Stride = { rise: 0.05, calm: 9, least: 0 };
export const COARSE: Stride = { rise: 0.25, calm: 40, least: 0.2 };
export interface PaceState { /** Size of the picture now. */ scale: number; /** Seconds since it last changed, spent late, even and crawling. */ t: number; poor: number; calm: number; slog: number; /** Smaller pictures being tried out: what it was like before, and how many sizes there have been. */ trial: { avg: number; late: number; from: number; steps: number } | null; /** Grown so many seconds ago, from this size. */ raised: number; from: number; /** Seconds until it may grow, or shrink, again; both waits double each time they turn out to be needed. */ rest: number; again: number; hold: number; next: number }
export const newPace = (scale: number): PaceState => ({ scale, t: 0, poor: 0, calm: 0, slog: 0, trial: null, raised: 1e9, from: scale, rest: 0, again: 60, hold: 0, next: 45 });
/** One decision a second; "lower" asks for a lighter graphics level. */
export function judge(p: PaceState, b: Beat, min: number, max: number, s: Stride = GENTLE): "lower" | null {
  const want = b.want ?? WANT, poor = b.late > 0.045 || b.avg > want * 1.042; p.t++; p.raised++; p.rest = Math.max(0, p.rest - 1); p.hold = Math.max(0, p.hold - 1); p.poor = poor ? p.poor + 1 : 0; p.calm = b.late < 0.012 && b.avg < want * 1.02 ? p.calm + 1 : 0; p.slog = b.avg > want * 1.56 ? p.slog + 1 : 0;
  if (p.trial) { // a second to settle, a second to look: did it help? A card that is just getting hot may need more than one step; if none of three helps, the card was never the trouble
    if (p.t < 2) return null; const w = p.trial, helped = !poor || b.avg < w.avg - Math.max(0.35, (w.avg - want) * 0.25) || b.late < w.late * 0.6; p.t = 0;
    if (!helped && w.steps < 3 && p.scale > min + 0.01) { w.steps++; p.scale = Math.max(min, Math.min(p.scale * 0.84, p.scale - s.least)); return null; }
    if (!helped) { p.scale = w.from; p.hold = p.next; p.next = Math.min(600, p.next * 2); } p.trial = null; if (helped && poor) p.t = 1; else p.poor = 0; return null;
  }
  if (p.poor >= (sums(b) ? DOUBT : b.avg > want * 1.32 ? 1 : 2) && p.t >= 2 && p.scale > min + 0.01 && !p.hold) {
    if (p.raised < 12) { p.scale = p.from; p.rest = p.again; p.again = Math.min(600, p.again * 2); } // it had just grown: this is as sharp as it goes for now
    else { const avg = Math.max(b.avg, want * 1.06), spare = (avg - want * 0.9) / (0.65 * avg), k = Math.min(0.93, Math.max(0.68, Math.sqrt(Math.max(0.2, 1 - spare)))); p.trial = { avg: b.avg, late: b.late, from: p.scale, steps: 1 }; p.scale = Math.max(min, Math.min(p.scale * k, p.scale - s.least)); p.rest = Math.max(p.rest, 20); }
    p.raised = 1e9; p.t = 0; p.poor = 0; p.calm = 0; return null;
  }
  if (p.slog >= 6 && (p.scale <= min + 0.01 || ((p.hold > 0 || sums(b)) && !b.even))) { p.slog = -10; return "lower"; }
  if (p.calm >= s.calm && p.t >= s.calm && !p.rest && p.scale < max - 0.005) { p.from = p.scale; p.scale = Math.min(max, p.scale + Math.max(s.rise, (max - p.scale) * 0.2)); p.raised = 0; p.t = 0; } // the further it had to come down, the bigger the first steps back
  return null;
}
/** On a screen much faster than sixty a second the pictures are called for by hand, one for every so many changes. */
function useBeat() {
  const get = useThree(s => s.get);
  useEffect(() => {
    let id = 0, n = 0, by = false;
    const tick = () => { id = requestAnimationFrame(tick); const k = screen.known ? every(screen.beat) : 1; if (k < 2) return; if (get().frameloop !== "never") { by = true; get().setFrameloop("never"); } if (n++ % k === 0) advance(undefined as unknown as number); /* without a time of its own the canvas goes by its clock, as always */ };
    id = requestAnimationFrame(tick); return () => { cancelAnimationFrame(id); if (by) get().setFrameloop("always"); };
  }, [get]);
}
/** How long the game's own sums take for each picture: the time between the first and the last thing done for it. */
function useOwn() {
  const own = useRef({ from: 0, sum: 0, n: 0 });
  useEffect(() => { const o = own.current, off = addEffect(() => { o.from = performance.now(); }), end = addAfterEffect(() => { if (!o.from) return; o.sum += performance.now() - o.from; o.n++; o.from = 0; }); return () => { off(); end(); }; }, []);
  return () => { const o = own.current, ms = o.n ? o.sum / o.n : 0; o.sum = 0; o.n = 0; return ms; };
}
/** Seconds after the curtain goes up in which nothing is judged: the last shaders and the first people are still coming in. */
const SETTLE = 4;
export function Pace() {
  const setDpr = useThree(s => s.setDpr), size = useThree(s => s.size), g = useGraphics(), top = Math.round(sharpest(g, size.width, size.height, window.devicePixelRatio) * 100) / 100, low = Math.min(g.dpr[0], top), eased = g.post && g.adaptive, most = eased && window.devicePixelRatio > 1.4 ? Math.max(low, top * EASY) : top, begin = eased ? Math.max(low, top * Math.min(EASY, picture.proven)) : top; // on a fine screen nobody sees the last tenth, and a laptop stays cooler without it
  const state = useRef(newPace(begin)), times = useRef<number[]>([]), last = useRef(0), open = useRef(0), own = useOwn(); useBeat();
  useEffect(() => { state.current = newPace(begin); times.current = []; open.current = 0; picture.scale = begin / top; setDpr(top); useStore.getState().set({ renderScale: begin }); }, [top, low, begin, setDpr, g.post]);
  useFrame(() => {
    const now = performance.now(), dt = now - last.current; last.current = now; const s = useStore.getState(), t = times.current; if (!g.adaptive || !s.worldReady || document.visibilityState !== "visible") { t.length = 0; return; } if (dt > 250) return; if ((open.current += dt / 1000) < SETTLE) return;
    t.push(dt); let sum = 0; for (const x of t) sum += x; if (sum < 1000) return; const p = state.current, was = p.scale, ask = judge(p, beatIn(t, Math.max(WANT, screen.beat), own()), low, most, g.post ? GENTLE : COARSE); t.length = 0;
    if (p.scale !== was) { if (g.post) picture.scale = p.scale / top; else setDpr(p.scale); s.set({ renderScale: p.scale }); }
    if (ask && s.settings.autoQuality && s.settings.quality !== "low") { s.setSettings({ quality: lowerQuality(s.settings.quality) }); s.toast(tl("गेम को हल्का किया, ताकि स्मूद चले।", "Graphics lowered a step so play stays smooth.")); }
  });
  return null;
}
/** What engineLoader.ts reports when the people, clothes and vehicles of the game have been made, which goes on behind the menu and holds up pictures there. */
const READY = 78;
/** The same care for the view of the city behind the menu, which is the first thing anybody sees of the game: once it stands its picture is made smaller until it runs evenly. What that takes is what play begins with. */
export function EasyPace({ on }: { on: boolean }) {
  const setDpr = useThree(s => s.setDpr), size = useThree(s => s.size), g = useGraphics(), top = Math.min(1.5, sharpest(g, size.width, size.height, window.devicePixelRatio)), eased = g.post && g.adaptive, state = useRef(newPace(EASY)), times = useRef<number[]>([]), last = useRef(0), open = useRef(0), own = useOwn();
  useEffect(() => { setDpr(top); picture.scale = eased ? picture.proven : 1; state.current = newPace(picture.scale); times.current = []; open.current = 0; }, [top, eased, setDpr]);
  useFrame(() => {
    const now = performance.now(), dt = now - last.current, t = times.current; last.current = now; if (!on || !eased || (useStore.getState().loadProgress ?? 0) < READY || document.visibilityState !== "visible") { t.length = 0; own(); return; } if (dt > 250 || (open.current += dt / 1000) < 1.5) return;
    t.push(dt); let sum = 0; for (const x of t) sum += x; if (sum < 1000) return; const p = state.current; judge(p, beatIn(t, Math.max(WANT, screen.beat), own()), 0.55, EASY); t.length = 0; picture.scale = p.scale; if (!p.trial) picture.proven = p.scale;
  });
  return null;
}
