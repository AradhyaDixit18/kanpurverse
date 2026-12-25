"use client";
/**
 * Keeps play smooth. After a hitch the game carries on from where it was, or the catching up would cause the next one. When frames run
 * late the picture is drawn a little smaller; if that is not enough and the player has not picked a graphics level, the level goes down
 * one step.
 */
import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useRapier } from "@react-three/rapier";
import { useGraphics, useStore, tl } from "../state/store";
import { lowerQuality } from "../state/restart";
import { picture, sharpest } from "./graphics";
import { thriftyPhysics, thriftyScene, thriftyShaders } from "./thrift";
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

export interface Beat { /** Middle frame time of the last two seconds, in ms, and the share of late frames. */ mid: number; late: number }
export interface PaceState { scale: number; slow: number; clean: number; since: number; hold: number; tried: { mid: number; from: number } | null; stuck: boolean; /** Seconds since the picture was last made sharper, and for how long that is not to be tried again. */ raised: number; content: number }
export const newPace = (scale: number): PaceState => ({ scale, slow: 0, clean: 0, since: 0, hold: 0, tried: null, stuck: false, raised: Infinity, content: 0 });
/** One decision every two seconds: "lower" asks for a lighter graphics level. `rise` is how much sharper the picture gets at a time, after `wait` seconds without a late frame. */
export function judge(p: PaceState, b: Beat, min: number, max: number, rise = 0.1, wait = 14): "lower" | null {
  const bad = b.mid > 30; // under thirty pictures a second nobody should have to wait
  p.since += 2; p.raised += 2; p.hold = Math.max(0, p.hold - 2); p.content = Math.max(0, p.content - 2); p.slow = b.late > 0.3 ? p.slow + (bad ? 2 : 1) : 0; p.clean = b.late < 0.03 ? p.clean + 2 : 0;
  if (p.tried) { // two windows after a smaller picture: did it help? If not, the graphics card was never the trouble.
    if (p.since < 4) return null; const helped = b.mid < p.tried.mid * 0.93; if (!helped) { p.scale = p.tried.from; p.stuck = true; p.hold = 60; } p.tried = null; p.since = 0; p.slow = 0; return null;
  }
  if (p.slow >= 3 && p.since >= (bad ? 4 : 6)) {
    if (p.scale > min + 0.01 && !p.hold) { p.tried = { mid: b.mid, from: p.scale }; p.scale = Math.max(min, p.scale - (bad ? 0.35 : 0.15)); p.since = 0; if (p.raised < 30) p.content = 150; return null; } // it had just been made sharper: this is as sharp as it goes
    if (b.mid > (p.stuck ? 36 : 25) && p.since >= (bad ? 6 : 10)) { p.since = 0; p.slow = 0; return "lower"; }
  }
  if (p.clean >= wait && p.scale < max - 0.01 && p.since >= wait && !p.content) { p.scale = Math.min(max, p.scale + rise); p.since = 0; p.clean = 0; p.raised = 0; }
  return null;
}
/** Mounted inside the physics: neither the scene nor the physics goes over what stands still or is out of sight. */
export function Thrift() { const scene = useThree(s => s.scene), gl = useThree(s => s.gl), { world, rigidBodyStates } = useRapier(); useEffect(() => { thriftyScene(scene); thriftyShaders(gl); thriftyPhysics(world, rigidBodyStates); }, [scene, gl, world, rigidBodyStates]); return null; }
export function Pace() {
  const setDpr = useThree(s => s.setDpr), size = useThree(s => s.size), g = useGraphics(), top = Math.round(sharpest(g, size.width, size.height, window.devicePixelRatio) * 100) / 100, low = Math.min(g.dpr[0], top), state = useRef(newPace(top)), times = useRef<number[]>([]), last = useRef(0);
  useEffect(() => { state.current = newPace(top); times.current = []; picture.scale = 1; setDpr(top); useStore.getState().set({ renderScale: top }); }, [top, low, setDpr, g.post]);
  useFrame(() => {
    const now = performance.now(), dt = now - last.current; last.current = now; const s = useStore.getState(); if (!g.adaptive || !s.worldReady || document.visibilityState !== "visible") { times.current.length = 0; return; } const t = times.current; if (dt > 250) return; t.push(dt); let sum = 0; for (const x of t) sum += x; if (sum < 2000) return;
    const order = [...t].sort((a, b) => a - b), beat = { mid: order[Math.floor(order.length / 2)], late: t.filter(x => x > 21).length / t.length }; t.length = 0; const p = state.current, was = p.scale, ask = g.post ? judge(p, beat, low, top) : judge(p, beat, low, top, 0.25, 30);
    if (p.scale !== was) { if (g.post) picture.scale = p.scale / top; else setDpr(p.scale); s.set({ renderScale: p.scale }); }
    if (ask && s.settings.autoQuality && s.settings.quality !== "low") { s.setSettings({ quality: lowerQuality(s.settings.quality) }); s.toast(tl("गेम को हल्का किया, ताकि स्मूद चले।", "Graphics lowered a step so play stays smooth.")); }
  });
  return null;
}
