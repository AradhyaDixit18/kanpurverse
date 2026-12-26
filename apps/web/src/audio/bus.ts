"use client";
/**
 * The mixing desk. Four faders (effects, city, music, engines) into one limiter, with a street's echo to send to, and a way to play any
 * sound of the bank where it happens: quieter and duller with distance, to the left or right of where she looks.
 */
import { useStore } from "../state/store";
import { RATE, sound } from "./bank";
import { playerPos } from "../game/refs";
import { camYaw } from "../game/input";

export interface Desk { ctx: AudioContext; out: GainNode; sfx: GainNode; city: GainNode; music: GainNode; motor: GainNode; echo: ConvolverNode }
let desk: Desk | null = null;
/** An echo as between houses: a few hard returns, then a short tail. */
function street(ctx: AudioContext) { const n = Math.floor(ctx.sampleRate * 1.5), b = ctx.createBuffer(2, n, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let low = 0; for (let i = 0; i < n; i++) { const t = i / ctx.sampleRate; low += ((Math.random() * 2 - 1) - low) * (0.55 * Math.exp(-t * 2.2) + 0.06); d[i] = low * Math.exp(-t / 0.32) * 0.5; } for (const [t, a] of [[0.043, 0.6], [0.079, 0.42], [0.131, 0.3], [0.207, 0.2]]) d[Math.floor((t + c * 0.006) * ctx.sampleRate)] += a; } return b; }
export function mixer(): Desk {
  if (!desk) {
    // an iPhone whose silent switch is on keeps a page quiet unless the page says that sound is what it is for; the game has faders of its own
    try { const own = (navigator as Navigator & { audioSession?: { type: string } }).audioSession; if (own) own.type = "playback"; } catch { /* an older one */ }
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext, ctx = new Ctx({ latencyHint: "interactive" }), limit = ctx.createDynamicsCompressor(), g = (v = 1) => { const n = ctx.createGain(); n.gain.value = v; return n; }, out = g(); limit.threshold.value = -13; limit.ratio.value = 7; limit.knee.value = 14; limit.attack.value = 0.002; limit.release.value = 0.16; out.connect(limit); limit.connect(ctx.destination);
    const [sfx, city, music, motor] = [g(), g(), g(), g()], echo = ctx.createConvolver(), wet = g(0.5); echo.buffer = street(ctx); for (const n of [sfx, city, music, motor]) n.connect(out); echo.connect(wet); wet.connect(sfx); desk = { ctx, out, sfx, city, music, motor, echo }; faders();
  }
  if (desk.ctx.state !== "running" && desk.ctx.state !== "closed") void desk.ctx.resume().catch(() => undefined); return desk; // a phone call leaves it "interrupted"
}
/** Is there a desk, and may it make a sound? */
export const awake = () => !!desk && desk.ctx.state === "running";
/** Put the faders where the settings say; called a few times a second. */
export function faders() { if (!desk) return; const s = useStore.getState(), q = s.settings, t = desk.ctx.currentTime, set = (n: GainNode, v: number) => n.gain.setTargetAtTime(v, t, 0.08), quiet = s.paused || s.dead || s.arrest; set(desk.out, q.master * 0.92); set(desk.sfx, q.sfx); set(desk.city, q.ambience * (quiet ? 0.25 : 1)); set(desk.motor, Math.max(q.ambience, q.sfx * 0.7) * (quiet ? 0 : 1)); set(desk.music, q.music * (s.paused ? 0.6 : 1)); }
const ready = new Map<string, AudioBuffer>();
export function buffer(name: string): AudioBuffer { const { ctx } = mixer(); let b = ready.get(name); if (!b) { const raw = sound(name); b = ctx.createBuffer(1, raw.length, RATE); b.getChannelData(0).set(raw); ready.set(name, b); } return b; }

export interface Place { /** Loudness and side for something at (x, z). */ gain: number; pan: number; dist: number; /** Highest frequency that still arrives. */ cut: number }
/** How something at (x, z) reaches her ears. `reach` is the distance at which it is half as loud. */
export function hear(x: number, z: number, reach = 12, y = playerPos.y): Place { const dx = x - playerPos.x, dz = z - playerPos.z, dist = Math.hypot(dx, dz, y - playerPos.y), a = camYaw.v, side = (dx * Math.cos(a) - dz * Math.sin(a)) / Math.max(3, dist); return { gain: 1 / (1 + (dist / reach) ** 1.6), pan: Math.max(-0.9, Math.min(0.9, side)), dist, cut: 16000 / (1 + dist / 45) }; }
export interface Shot { gain?: number; rate?: number; /** Semitones by which it may differ each time. */ vary?: number; at?: { x: number; z: number; y?: number }; reach?: number; /** Share sent to the echo. */ echo?: number; bus?: "sfx" | "city" | "music" | "motor"; delay?: number }
let busy = 0;
/** One sound, once. */
export function play(name: string, o: Shot = {}): void {
  if (typeof window === "undefined" || !desk && !unlocked) return; const { ctx, echo } = mixer(); if (ctx.state !== "running" || busy > 46) return; const p = o.at ? hear(o.at.x, o.at.z, o.reach ?? 12, o.at.y) : null; if (p && p.gain < 0.012) return;
  const s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime + (o.delay ?? 0) + (p ? Math.min(0.5, p.dist / 343) : 0); s.buffer = buffer(name); s.playbackRate.value = (o.rate ?? 1) * Math.pow(2, ((Math.random() - 0.5) * (o.vary ?? 0.6)) / 12); g.gain.value = (o.gain ?? 0.5) * (p?.gain ?? 1); let last: AudioNode = s; if (p && p.cut < 9000) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = p.cut; last.connect(f); last = f; } last.connect(g); let end: AudioNode = g; if (p) { const n = ctx.createStereoPanner(); n.pan.value = p.pan; g.connect(n); end = n; } end.connect(desk![o.bus ?? "sfx"]); if (o.echo) { const e = ctx.createGain(); e.gain.value = o.echo * (p ? 0.4 + 0.9 * Math.min(1, p.dist / 40) : 1); end.connect(e); e.connect(echo); }
  busy++; s.onended = () => { busy--; }; s.start(t);
}
/** A sound that goes round until it is told otherwise. */
export class Loop {
  private s: AudioBufferSourceNode | null = null; private g: GainNode | null = null; private f: BiquadFilterNode | null = null; private p: StereoPannerNode | null = null; private name = "";
  constructor(private bus: "sfx" | "city" | "music" | "motor" = "city") {}
  /** Loudness 0 stops it after it has faded. */
  set(name: string, gain: number, rate = 1, pan = 0, cut = 16000, quick = 0.09) {
    if (!awake()) return; const { ctx } = desk!, t = ctx.currentTime; if (gain > 0.0015 && (!this.s || this.name !== name)) { this.stop(); this.name = name; const s = (this.s = ctx.createBufferSource()), f = (this.f = ctx.createBiquadFilter()), g = (this.g = ctx.createGain()), p = (this.p = ctx.createStereoPanner()); s.buffer = buffer(name); s.loop = true; f.type = "lowpass"; f.frequency.value = cut; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(p); p.connect(desk![this.bus]); s.start(t, Math.random() * s.buffer.duration); }
    if (!this.s) return; this.g!.gain.setTargetAtTime(gain, t, quick); this.s.playbackRate.setTargetAtTime(Math.max(0.05, rate), t, quick * 0.7); this.p!.pan.setTargetAtTime(pan, t, 0.06); this.f!.frequency.setTargetAtTime(cut, t, quick); if (gain <= 0.0015) { const s = this.s; this.s = null; setTimeout(() => { try { s.stop(); s.disconnect(); } catch { /* already over */ } }, 600); }
  }
  /** Something going round out in the street. */
  at(name: string, x: number, z: number, gain: number, rate = 1, reach = 14, y?: number) { const p = hear(x, z, reach, y); this.set(name, gain * p.gain < 0.006 ? 0 : gain * p.gain, rate, p.pan, p.cut); }
  stop() { if (!this.s) return; const s = this.s, g = this.g!; this.s = null; if (desk) g.gain.setTargetAtTime(0, desk.ctx.currentTime, 0.05); setTimeout(() => { try { s.stop(); s.disconnect(); } catch { /* already over */ } }, 350); }
}
let unlocked = false;
/** From a click or a key: browsers let nothing sound before that. */
export function unlock() { unlocked = true; mixer(); }
/** A plain note, for the buttons. */
export function note(f: number, long = 0.08, type: OscillatorType = "sine", gain = 0.2, to = f, delay = 0) { if (!desk && !unlocked) return; const { ctx, sfx } = mixer(); if (ctx.state !== "running") return; const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + delay; o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + long); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + long); o.connect(g); g.connect(sfx); o.start(t); o.stop(t + long + 0.02); }
