"use client";
/**
 * Music, played by the game itself: four stations on the vehicle's radio, a slow piece for the menu, and drums that close in while the
 * police are after her. Patterns, scales and phrases are original and written here; a clock a fifth of a second ahead hands notes to the
 * desk. The writing of a tune is plain and tested (tests/bank.test.ts).
 */
import { useStore } from "../state/store";
import { awake, buffer, mixer } from "./bus";
import { runtime } from "../game/playerStatus";
import type { Say } from "@kanpurverse/shared";

/** Sixteen steps a bar: "x" is a stroke, "o" a softer one. */
type Hits = Record<string, string>;
export interface Station { id: string; name: Say; line: Say; bpm: number; swing: number; /** Semitones of the scale above the key, and the key itself (MIDI). */ scale: number[]; key: number; /** Chord roots as steps of the scale, one a bar. */ roots: number[]; drums: Hits[]; lead: string; leadGain: number; bass: string; pad?: "strings" | "organ" | "drone"; /** Notes of a phrase in sixteen steps, how busy it is and how far it leaps. */ busy: number; leap: number; seed: number }
export const STATIONS: Station[] = [
  { id: "dhol", name: ["कानपुर बीट्स 91.9", "Kanpur Beats 91.9"], line: ["ढोल, तुंबी और धमाल", "Dhol, tumbi and trouble"], bpm: 98, swing: 0.16, scale: [0, 2, 3, 5, 7, 9, 10], key: 60, roots: [0, 0, 3, 0, 5, 3, 0, 0], drums: [{ "dhol.dha": "x..o..x...x.x...", "dhol.na": "..x.x..xx.x..x.x", clap: "....x.......x...", kick: "x.....x...x....." }, { "dhol.dha": "x..o..x...x.x.x.", "dhol.na": "..x.x..xx.xxxxxx", clap: "....x.......x..x", kick: "x.....x...x....." }], lead: "tumbi", leadGain: 0.2, bass: "bass", busy: 0.62, leap: 2, seed: 11 },
  { id: "ganga", name: ["गंगा लहर 98.3", "Ganga Lehar 98.3"], line: ["शाम का राग, धीमा तबला", "An evening raga over a slow tabla"], bpm: 72, swing: 0.05, scale: [0, 2, 4, 7, 9], key: 60, roots: [0, 0, 0, 0], drums: [{ "tabla.dha": "x.......x.......", "tabla.tin": "......x.......x.", "tabla.na": "..x.x.....x.x...", "tabla.te": ".......o.o....o." }, { "tabla.dha": "x.......x...x...", "tabla.tin": "......x.........", "tabla.na": "..x.x.....x..xx.", "tabla.te": ".....o.o.o.o...." }], lead: "sitar", leadGain: 0.24, bass: "", pad: "drone", busy: 0.4, leap: 2, seed: 23 },
  { id: "retro", name: ["रेट्रो कानपुर 104.8", "Retro Kanpur 104.8"], line: ["वो डिस्को वाले दिन", "Back to the disco days"], bpm: 116, swing: 0, scale: [0, 2, 3, 5, 7, 8, 10], key: 57, roots: [0, 0, 5, 5, 3, 3, 6, 4], drums: [{ kick: "x...x...x...x...", hat: "..x...x...x...x.", snare: "....x.......x...", shaker: "xoxoxoxoxoxoxoxo" }, { kick: "x...x...x...x...", hat: "..x...x...x...x.", snare: "....x.......x.xx", open: "..............x." }], lead: "reed", leadGain: 0.13, bass: "bass", pad: "strings", busy: 0.5, leap: 3, seed: 37 },
  { id: "lofi", name: ["चौराहा लो-फ़ाई", "Chauraha Lo-Fi"], line: ["देर रात की चाय के लिए", "For tea late at night"], bpm: 78, swing: 0.22, scale: [0, 2, 4, 7, 9], key: 58, roots: [0, 3, 1, 4], drums: [{ kick: "x......x..x.....", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", shaker: "...o...o...o...o" }, { kick: "x......x..x..x..", snare: "....x.......x...", hat: "x.x.x.xxx.x.x.x." }], lead: "guitar", leadGain: 0.2, bass: "bass", pad: "organ", busy: 0.34, leap: 2, seed: 51 },
];
const dice = (n: number) => { let s = (n * 2654435761) >>> 0; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0; return s / 4294967296; }; };
/** A phrase of one bar: which steps sound, and which degree of the scale each one takes. It never leaps further than it is told and comes home at the end. */
export function phrase(st: Pick<Station, "busy" | "leap" | "scale">, seed: number, home: number): { step: number; degree: number; long: number }[] {
  const r = dice(seed), out: { step: number; degree: number; long: number }[] = []; let d = home + Math.floor(r() * 3); for (let s = 0; s < 16; s++) { const strong = s % 4 === 0 ? 0.32 : s % 2 === 0 ? 0.1 : -0.18; if (r() > st.busy + strong) continue; d += Math.round((r() * 2 - 1) * st.leap); const top = home + st.scale.length + 2; if (d > top) d = top - 1; if (d < home - 2) d = home - 1; out.push({ step: s, degree: d, long: 1 }); } if (!out.length) out.push({ step: 0, degree: home, long: 4 }); out.forEach((n, i) => { n.long = (out[i + 1]?.step ?? 16) - n.step; }); out[out.length - 1].degree = home; return out;
}
/** A tune is said, said again, answered, and said once more: bars A A B A, the answer new each time round. */
export const barSeed = (st: Pick<Station, "seed">, bar: number) => { const round = Math.floor(bar / 16), part = Math.floor(bar / 4) % 4, in4 = bar % 4; return st.seed * 1000 + (part === 2 ? 500 + round * 7 : 0) + in4 + (part === 2 ? 40 : 0); };
export const pitch = (st: Pick<Station, "scale" | "key">, degree: number) => { const n = st.scale.length, o = Math.floor(degree / n); return st.key + o * 12 + st.scale[((degree % n) + n) % n]; };
const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);
/** Notes at which the plucked and blown sounds were made. */
const MADE: Record<string, number> = { tumbi: 523.25, sitar: 261.63, guitar: 261.63, bass: 65.41, reed: 523.25, tanpura: 130.81 };

class Player {
  private at = 0; private step = 0; private timer: ReturnType<typeof setInterval> | null = null; private out: GainNode | null = null; private tone: BiquadFilterNode | null = null; private heat = 0;
  constructor(private st: Station | null, private kind: "radio" | "menu" | "chase") {}
  get on() { return !!this.timer; }
  start(gain: number) { if (this.timer || !awake()) return; const { ctx, music } = mixer(); this.out = ctx.createGain(); this.out.gain.value = 0; this.tone = ctx.createBiquadFilter(); this.tone.type = "highpass"; this.tone.frequency.value = this.kind === "radio" ? 90 : 30; this.out.connect(this.tone); this.tone.connect(music); this.level(gain); this.at = ctx.currentTime + 0.08; this.step = 0; this.timer = setInterval(() => this.fill(), 60); }
  level(gain: number) { if (this.out) this.out.gain.setTargetAtTime(gain, mixer().ctx.currentTime, 0.35); }
  /** How hot the chase is, 0..1. */
  warm(k: number) { this.heat = k; }
  stop() { if (!this.timer) return; clearInterval(this.timer); this.timer = null; const o = this.out!, t = this.tone!; o.gain.setTargetAtTime(0, mixer().ctx.currentTime, 0.25); setTimeout(() => { o.disconnect(); t.disconnect(); }, 1600); this.out = null; }
  private hit(name: string, t: number, gain: number, rate = 1, long?: number) { const { ctx } = mixer(), s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buffer(name); s.playbackRate.value = rate; g.gain.setValueAtTime(gain, t); if (long) { g.gain.setValueAtTime(gain, t + long * 0.8); g.gain.exponentialRampToValueAtTime(0.0008, t + long + 0.1); } s.connect(g); g.connect(this.out!); s.start(t); if (long) s.stop(t + long + 0.12); }
  private chord(midi: number[], t: number, long: number, kind: "strings" | "organ" | "drone") { const { ctx } = mixer(), f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = "lowpass"; f.frequency.value = kind === "strings" ? 1700 : kind === "organ" ? 900 : 700; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(kind === "strings" ? 0.032 : 0.04, t + 0.18); g.gain.setValueAtTime(kind === "strings" ? 0.032 : 0.04, t + long - 0.12); g.gain.linearRampToValueAtTime(0, t + long + 0.16); f.connect(g); g.connect(this.out!); for (const m of midi) for (const cent of kind === "organ" ? [0] : [-7, 6]) { const o = ctx.createOscillator(); o.type = kind === "organ" ? "triangle" : "sawtooth"; o.frequency.value = hz(m); o.detune.value = cent; o.connect(f); o.start(t); o.stop(t + long + 0.2); } }
  private fill() {
    if (!awake() || !this.out) return; const { ctx } = mixer(); if (this.at < ctx.currentTime) this.at = ctx.currentTime + 0.03; while (this.at < ctx.currentTime + 0.22) { const st = this.st ?? CHASE, beat = 60 / st.bpm / 4, s = this.step % 16, bar = Math.floor(this.step / 16), t = this.at + (s % 2 ? beat * st.swing : 0); if (this.kind === "chase") this.chase(t, s, bar, beat); else this.play(st, t, s, bar, beat); this.at += beat; this.step++; }
  }
  private play(st: Station, t: number, s: number, bar: number, beat: number) {
    const set = st.drums[bar % 4 === 3 ? 1 : 0]; if (this.kind !== "menu" || bar > 1) for (const [name, row] of Object.entries(set)) { const c = row[s]; if (c === "x" || c === "o") this.hit(name, t, (c === "x" ? 0.42 : 0.17) * (name === "hat" || name === "shaker" ? 0.34 : name === "clap" ? 0.6 : 1) * (0.9 + 0.1 * Math.sin(this.step * 7)), 1); }
    const root = st.roots[bar % st.roots.length], quiet = bar % 32 < 4 && bar > 0; if (st.bass && !quiet && (st.id === "retro" ? s % 2 === 0 : s === 0 || s === 6 || s === 10)) { const m = pitch(st, root) - 24 + (st.id === "retro" && s % 4 === 2 ? 12 : 0); this.hit("bass", t, 0.44, hz(m) / MADE.bass, beat * (st.id === "retro" ? 1.7 : 3.4)); }
    if (s === 0 && st.pad === "drone") { this.hit("tanpura", t, 0.2, hz(st.key - 12) / MADE.tanpura); this.hit("tanpura", t + beat * 5, 0.15, hz(st.key - 5) / MADE.tanpura); this.hit("tanpura", t + beat * 10, 0.17, hz(st.key) / MADE.tanpura); } else if (s === 0 && st.pad) this.chord([0, 2, 4].map(d => pitch(st, root + d) - (st.pad === "organ" ? 0 : 12)), t, beat * 16, st.pad);
    if (quiet) return; for (const n of phrase(st, barSeed(st, bar), root)) if (n.step === s) this.hit(st.lead, t, st.leadGain * (s % 4 === 0 ? 1 : 0.78), hz(pitch(st, n.degree)) / MADE[st.lead], st.lead === "reed" ? beat * Math.min(4, n.long) : st.lead === "tumbi" ? undefined : beat * n.long + 0.3);
  }
  /** Drums that come closer, and one low note that will not settle. */
  private chase(t: number, s: number, bar: number, beat: number) { const h = this.heat; if ("x..x..x.x..x.xx."[s] === "x") this.hit("taiko", t, 0.34 + 0.2 * h, 1); if (h > 0.35 && s % 2 === 0) this.hit("tom", t, 0.14 + 0.12 * h * (s % 8 === 6 ? 1.6 : 1), 1 + ((s * 3) % 5) * 0.06); if (h > 0.6) this.hit("shaker", t, 0.07 + 0.05 * (s % 4 === 0 ? 1 : 0)); if (s % 8 === 4) this.hit("snare", t, 0.1 + 0.18 * h, 0.8); if (s === 0) this.chord([38 + (bar % 4 === 3 ? 1 : 0), 45, ...(h > 0.5 ? [50 + (bar % 2)] : [])], t, beat * 16, "strings"); if (h > 0.3 && s % 2 === 0) { const m = [50, 50, 53, 50, 51, 50, 56, 55][(s / 2 + bar * 2) % 8]; this.hit("bass", t, 0.2 + 0.12 * h, hz(m - 12) / MADE.bass, beat * 1.4); } }
}
const CHASE: Station = { ...STATIONS[0], id: "chase", bpm: 132, swing: 0 };
const sets = STATIONS.map(s => new Player(s, "radio")), menu = new Player(STATIONS[1], "menu"), hunt = new Player(null, "chase");
/** What is on, in the vehicle she drives. -1 is off. */
export const radio = { station: 0, changedAt: 0 };
const KEY = "kanpurverse.radio.v1"; let read = false;
export function tune(by = 1) { if (!read) recall(); radio.station = ((radio.station + 1 + by + STATIONS.length + 1) % (STATIONS.length + 1)) - 1; radio.changedAt = performance.now(); try { localStorage.setItem(KEY, String(radio.station)); } catch { /* private window */ } return radio.station < 0 ? null : STATIONS[radio.station]; }
function recall() { read = true; try { const n = Number(localStorage.getItem(KEY) ?? 0); if (Number.isInteger(n) && n >= -1 && n < STATIONS.length) radio.station = n; } catch { /* private window */ } }
/** Several times a second: who should be playing, and how loud. */
export function conduct(scene: { menu: boolean; riding: boolean; stars: number; near: number; quiet: boolean }) {
  if (!awake()) return; if (!read) recall(); const s = useStore.getState(), want = scene.menu ? -1 : scene.riding ? radio.station : runtime.party ? 0 : -1, hot = scene.stars >= 2 && !scene.menu && !s.dead && !s.arrest; sets.forEach((p, i) => { if (i === want) { if (!p.on) p.start(0.8); p.level(scene.quiet ? 0.22 : hot ? 0.34 : 0.8); } else if (p.on) p.stop(); });
  if (scene.menu) { if (!menu.on) menu.start(0.7); } else if (menu.on) menu.stop(); if (hot) { if (!hunt.on) hunt.start(0.5); hunt.warm(Math.min(1, (scene.stars - 1) / 4 + Math.max(0, 1 - scene.near / 40) * 0.35)); hunt.level(scene.quiet ? 0.2 : 0.62); } else if (hunt.on) hunt.stop();
}
