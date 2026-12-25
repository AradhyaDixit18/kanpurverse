"use client";
/** Procedural audio (WebAudio) — no external files: engine hum, horn, footsteps, UI blips, coin, and a soft ambient music bed. */
import { useStore } from "../state/store";

let ctx: AudioContext | null = null; let master: GainNode; let musicGain: GainNode; let engineOsc: OscillatorNode | null = null; let engineGain: GainNode | null = null; let engineFilter: BiquadFilterNode | null = null; let musicStarted = false;
function ac() { if (!ctx) { ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)(); master = ctx.createGain(); master.connect(ctx.destination); musicGain = ctx.createGain(); musicGain.connect(master); } if (ctx.state === "suspended") ctx.resume(); return ctx; }
export function unlockAudio() { ac(); if (!musicStarted) startMusic(); }
function vol() { return useStore.getState().settings.sfx; }
function amb() { return useStore.getState().settings.ambience; }

function blip(freq: number, dur = 0.08, type: OscillatorType = "sine", gain = 0.2) {
  const c = ac(); const o = c.createOscillator(); const g = c.createGain(); o.type = type; o.frequency.value = freq; g.gain.value = gain * vol(); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur); o.connect(g); g.connect(master); o.start(); o.stop(c.currentTime + dur);
}
/** A burst of filtered noise: impacts, cloth, gravel. */
function noise(long: number, cut: number, gain: number, fall = 3) { const c = ac(), n = Math.max(1, Math.floor(c.sampleRate * long)), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** fall; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; f.type = "lowpass"; f.frequency.value = cut; g.gain.value = gain * vol(); s.connect(f); f.connect(g); g.connect(master); s.start(); }
export const sfx = {
  packet: () => { blip(1800, .08, "triangle", .06); setTimeout(() => blip(2200, .07, "triangle", .05), 90); },
  spit: () => blip(260, .12, "triangle", .07),
  ui: () => blip(880, 0.06), back: () => blip(440, 0.08), coin: () => { blip(1318, 0.1, "square", 0.12); setTimeout(() => blip(1760, 0.15, "square", 0.12), 80); },
  checkpoint: () => { blip(660, 0.1, "triangle"); setTimeout(() => blip(990, 0.15, "triangle"), 100); }, error: () => blip(160, 0.2, "sawtooth", 0.15),
  horn: () => { const c = ac(); const g = c.createGain(); g.gain.value = 0.25 * vol(); g.connect(master); for (const f of [392, 494]) { const o = c.createOscillator(); o.type = "square"; o.frequency.value = f; o.connect(g); o.start(); o.stop(c.currentTime + 0.4); } g.gain.setValueAtTime(0.25 * vol(), c.currentTime + 0.3); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.45); },
  /** Somebody else's horn, `d` metres away and to one side (-1 left, 1 right). Every vehicle has its own pitch. */
  hornAt: (d: number, side = 0, pitch = 1) => { const c = ac(), g = c.createGain(), p = c.createStereoPanner(), f = c.createBiquadFilter(), t = c.currentTime, long = 0.12 + Math.random() * 0.4, loud = (0.16 * vol()) / (1 + d / 9); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.015); g.gain.setValueAtTime(loud, t + long); g.gain.linearRampToValueAtTime(0, t + long + 0.05); p.pan.value = Math.max(-1, Math.min(1, side)); f.type = "lowpass"; f.frequency.value = 3600 / (1 + d / 40); f.connect(g); g.connect(p); p.connect(master); const base = 360 * pitch * (0.92 + Math.random() * 0.16); for (const k of [1, 1.26]) { const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = base * k; o.connect(f); o.start(t); o.stop(t + long + 0.1); } },
  step: () => { const c = ac(); const b = c.createBuffer(1, 800, c.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3; const s = c.createBufferSource(); s.buffer = b; const g = c.createGain(); g.gain.value = 0.08 * vol(); const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 900; s.connect(f); f.connect(g); g.connect(master); s.start(); },
  /** A shoe on something: `kind` decides how sharp and how gritty it sounds. */
  tread(kind: "tarmac" | "stone" | "earth" | "grass" | "wood", loud = 1) { const r = 0.88 + Math.random() * 0.24, k = kind === "stone" ? [0.045, 2900, 0.16, 5] : kind === "tarmac" ? [0.055, 2100, 0.14, 4] : kind === "wood" ? [0.06, 1300, 0.2, 4] : kind === "grass" ? [0.11, 3300, 0.075, 2] : [0.09, 1500, 0.13, 2.6]; noise(k[0] * r, k[1] * r, k[2] * loud, k[3]); if (kind === "wood" || kind === "stone") blip((kind === "wood" ? 130 : 210) * r, 0.05, "sine", 0.05 * loud); },
  doorOpen: () => { blip(300, 0.12, "triangle", 0.15); setTimeout(() => blip(220, 0.15, "triangle", 0.12), 90); },
  camera: () => { blip(2400, 0.03, "square", 0.1); setTimeout(() => blip(1800, 0.05, "square", 0.08), 40); },
  trainHorn: () => { const c = ac(); const g = c.createGain(); g.gain.value = 0.3 * amb(); g.connect(master); for (const f of [220, 277, 330]) { const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 900; o.connect(lp); lp.connect(g); o.start(); o.stop(c.currentTime + 1.6); } g.gain.setValueAtTime(0.3 * amb(), c.currentTime + 1.2); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 1.7); },
  /** An oar catching the water. */
  oar: () => { const c = ac(), n = Math.floor(c.sampleRate * 0.5), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) { const t = i / n; d[i] = (Math.random() * 2 - 1) * Math.sin(Math.min(1, t * 9) * Math.PI * 0.5) * (1 - t) ** 2.4; } const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; f.type = "bandpass"; f.Q.value = 0.8; f.frequency.setValueAtTime(420, c.currentTime); f.frequency.exponentialRampToValueAtTime(1500, c.currentTime + 0.45); g.gain.value = 0.22 * amb(); s.connect(f); f.connect(g); g.connect(master); s.start(); },
  crossingBell: () => { blip(1760, 0.25, "triangle", 0.12); setTimeout(() => blip(1760, 0.25, "triangle", 0.12), 500); },
  /** Engine voice per vehicle family: pitch rises with road speed (gear-like steps), volume with throttle load. */
  engine(on: boolean, speed = 0, cls: "car" | "two" | "three" | "heavy" | "pedal" | string = "car", voice: string = "std", load = 0) {
    if (!on && !engineOsc) return;
    if (on && cls === "pedal") { if (engineGain && ctx) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1); return; }
    const c = ac();
    if (on && !engineOsc) { engineOsc = c.createOscillator(); engineGain = c.createGain(); engineFilter = c.createBiquadFilter(); engineFilter.type = "lowpass"; engineFilter.frequency.value = 400; engineOsc.connect(engineFilter); engineFilter.connect(engineGain); engineGain.connect(master); engineGain.gain.value = 0; engineOsc.start(); }
    if (engineOsc && engineGain && engineFilter) {
      const p = ENGINE[voice] ?? ENGINE[cls] ?? ENGINE.car; engineOsc.type = p.type;
      const gearSpan = p.gear; const inGear = (speed % gearSpan) / gearSpan; const gear = Math.floor(speed / gearSpan);
      const f = p.base + (voice === "electric" ? speed * 28 : (inGear * p.rise + gear * p.rise * 0.18));
      engineOsc.frequency.setTargetAtTime(on ? f : p.base * 0.7, c.currentTime, 0.08); engineFilter.frequency.setTargetAtTime(p.cutoff * (1 + load * 0.8), c.currentTime, 0.1);
      engineGain.gain.setTargetAtTime(on ? (p.vol + Math.min(0.08, speed * 0.003) + load * p.vol) * Math.max(amb(), vol() * 0.6) : 0, c.currentTime, 0.15);
    }
    if (!on && engineOsc) { const o = engineOsc; engineOsc = null; engineFilter = null; setTimeout(() => { try { o.stop(); } catch { /* already */ } }, 500); }
  },
  shot() { const c = ac(); const n = Math.floor(c.sampleRate * 0.12); const b = c.createBuffer(1, n, c.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 4; const s2 = c.createBufferSource(); s2.buffer = b; const f = c.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 900; const g = c.createGain(); g.gain.value = 0.22 * vol(); s2.connect(f); f.connect(g); g.connect(master); s2.start(); blip(320, 0.05, "square", 0.08); },
  spray() { const c = ac(); const n = Math.floor(c.sampleRate * 0.45); const b = c.createBuffer(1, n, c.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * 0.5; const s2 = c.createBufferSource(); s2.buffer = b; const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 4200; const g = c.createGain(); g.gain.value = 0.07 * vol(); s2.connect(f); f.connect(g); g.connect(master); s2.start(); },
  swing() { const c = ac(); const o = c.createOscillator(); const g = c.createGain(); o.type = "triangle"; o.frequency.setValueAtTime(500, c.currentTime); o.frequency.exponentialRampToValueAtTime(140, c.currentTime + 0.16); g.gain.value = 0.05 * vol(); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.18); o.connect(g); g.connect(master); o.start(); o.stop(c.currentTime + 0.2); },
  /** Wood on wood, or a blow caught on the arms. */
  tear() { noise(0.16, 5200, 0.26, 1.2); setTimeout(() => noise(0.12, 3600, 0.2, 1.6), 90); }, pick() { blip(740, 0.07, "triangle", 0.12); setTimeout(() => blip(1110, 0.09, "triangle", 0.1), 60); }, pop() { noise(0.035, 6500, 0.5, 5); blip(190, 0.06, "sine", 0.22); }, knock() { noise(0.03, 2400, 0.4, 5); blip(330, 0.07, "triangle", 0.3); blip(210, 0.12, "sine", 0.25); },
  /** A small crowd: voices swelling and dying away. */ cheer(k = 1) { for (let i = 0; i < 7; i++) setTimeout(() => { noise(0.55, 1500 + i * 130, 0.09 * k, 1.3); blip(420 + Math.random() * 380, 0.35, "sawtooth", 0.012 * k); }, i * 110); },
  boom(k = 1) { noise(0.06, 2200, 0.5 * k, 4); noise(0.9, 420, 0.55 * k, 2.2); setTimeout(() => noise(0.8, 2600, 0.05 * k, 1.4), 260); },
  clack() { noise(0.07, 2600, 0.22, 3); blip(620, 0.05, "square", 0.06); blip(410, 0.09, "triangle", 0.1); },
  /** A firecracker: a crack, a thump, and the street answering. */
  bang() { noise(0.05, 7000, 0.9, 6); noise(0.5, 900, 0.7, 2.5); blip(62, 0.5, "sine", 0.6); setTimeout(() => noise(0.7, 500, 0.12, 2), 170); },
  /** Rubber let go. */
  twang() { const c = ac(), o = c.createOscillator(), g = c.createGain(); o.type = "triangle"; o.frequency.setValueAtTime(420, c.currentTime); o.frequency.exponentialRampToValueAtTime(130, c.currentTime + 0.18); g.gain.value = 0.14 * vol(); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.2); o.connect(g); g.connect(master); o.start(); o.stop(c.currentTime + 0.22); noise(0.04, 3800, 0.1, 4); },
  zap() { for (let i = 0; i < 5; i++) setTimeout(() => noise(0.03, 5200, 0.2, 2), i * 38); },
  hit() { noise(0.09, 1500, 0.34, 3.5); blip(118, 0.13, "sine", 0.34); setTimeout(() => blip(74, 0.12, "sine", 0.2), 22); },
  crash(k = 0.5) { const c = ac(); const n = Math.floor(c.sampleRate * 0.35); const b = c.createBuffer(1, n, c.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2; const s2 = c.createBufferSource(); s2.buffer = b; const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 700 + k * 900; const g = c.createGain(); g.gain.value = (0.15 + k * 0.35) * vol(); s2.connect(f); f.connect(g); g.connect(master); s2.start(); blip(90, 0.25, "triangle", 0.2 * k); },
  skid(k = 0.5) { const c = ac(); const n = Math.floor(c.sampleRate * 0.28); const b = c.createBuffer(1, n, c.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((i / n) * Math.PI); const s2 = c.createBufferSource(); s2.buffer = b; const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 1700; f.Q.value = 3; const g = c.createGain(); g.gain.value = 0.06 * k * vol(); s2.connect(f); f.connect(g); g.connect(master); s2.start(); },
};
const ENGINE: Record<string, { type: OscillatorType; base: number; rise: number; gear: number; cutoff: number; vol: number }> = {
  car: { type: "sawtooth", base: 38, rise: 60, gear: 8, cutoff: 420, vol: 0.045 },
  std: { type: "sawtooth", base: 38, rise: 60, gear: 8, cutoff: 420, vol: 0.045 },
  two: { type: "square", base: 55, rise: 90, gear: 6, cutoff: 900, vol: 0.035 },
  thump: { type: "square", base: 28, rise: 40, gear: 8, cutoff: 260, vol: 0.06 },
  rev: { type: "sawtooth", base: 70, rise: 160, gear: 9, cutoff: 1500, vol: 0.04 },
  putt: { type: "square", base: 32, rise: 55, gear: 5, cutoff: 500, vol: 0.05 },
  three: { type: "square", base: 32, rise: 55, gear: 5, cutoff: 500, vol: 0.05 },
  electric: { type: "sine", base: 180, rise: 0, gear: 100, cutoff: 1800, vol: 0.018 },
  heavy: { type: "sawtooth", base: 24, rise: 30, gear: 5, cutoff: 260, vol: 0.07 },
};

/** Ambient bed: slow pentatonic arpeggio (raga Bhupali-ish: C D E G A) with a tanpura-like drone. Volume from settings.music. */
function startMusic() {
  musicStarted = true; const c = ac(); const notes = [261.6, 293.7, 329.6, 392, 440, 523.3];
  const drone = c.createOscillator(); drone.type = "triangle"; drone.frequency.value = 130.8; const dg = c.createGain(); dg.gain.value = 0.05; drone.connect(dg); dg.connect(musicGain); drone.start();
  const drone2 = c.createOscillator(); drone2.type = "sine"; drone2.frequency.value = 196; const dg2 = c.createGain(); dg2.gain.value = 0.03; drone2.connect(dg2); dg2.connect(musicGain); drone2.start();
  let i = 0; const step = () => { if (!ctx) return; const n = notes[(i * 3 + (i >> 2)) % notes.length] * (i % 7 === 0 ? 0.5 : 1); i++; const o = c.createOscillator(); o.type = "sine"; o.frequency.value = n; const g = c.createGain(); g.gain.value = 0; g.gain.linearRampToValueAtTime(0.08, c.currentTime + 0.1); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 1.6); o.connect(g); g.connect(musicGain); o.start(); o.stop(c.currentTime + 1.7); setTimeout(step, 900 + (i % 3) * 300); };
  step();
  const tick = () => { if(ctx) master.gain.setTargetAtTime(useStore.getState().settings.master,ctx.currentTime,.1); if (ctx) musicGain.gain.setTargetAtTime(useStore.getState().settings.music * (useStore.getState().paused ? 0.4 : 1), ctx.currentTime, 0.3); requestAnimationFrame(tick); }; tick();
}
