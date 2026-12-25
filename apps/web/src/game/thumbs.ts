/**
 * What two thumbs mean. The stick has a dead middle, fine control around it, and running past the rim; its base comes along when the thumb
 * wanders off. A drag on the other side is played out over the next few frames, so the picture never jerks however unevenly the phone
 * reports the finger; a quick drag turns further than a slow one, and a flick glides on for a moment. Pure, tested in tests/thumbs.test.ts.
 */
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Radius in CSS pixels at size 1, and shares of it: where nothing happens yet, where running starts and stops, how far the thumb may get from the base. */
export const STICK = { radius: 54, dead: 0.11, run: 1.34, walk: 1.16, leash: 1.8, /** Pushed this far up from where it landed (px), she keeps running when it is let go. */ lock: 112 };
export interface Stick { /** Where the thumb came down, and where the base is now. */ sx: number; sy: number; bx: number; by: number; /** What is asked for, -1..1 each way, and whether to run. */ x: number; y: number; run: boolean; lock: boolean; /** Where to draw the knob, from the base (px). */ kx: number; ky: number }
export const touchDown = (x: number, y: number): Stick => ({ sx: x, sy: y, bx: x, by: y, x: 0, y: 0, run: false, lock: false, kx: 0, ky: 0 });
export function slide(s: Stick, x: number, y: number, size = 1, onFoot = true): Stick {
  const R = STICK.radius * size; let dx = x - s.bx, dy = y - s.by, l = Math.hypot(dx, dy) / R, { bx, by } = s; if (l > STICK.leash) { const k = 1 - STICK.leash / l; bx += dx * k; by += dy * k; dx = x - bx; dy = y - by; l = STICK.leash; }
  const m = Math.pow(clamp((l - STICK.dead) / (1 - STICK.dead), 0, 1), 1.25), ux = l ? dx / (l * R) : 0, uy = l ? dy / (l * R) : 0, rim = Math.min(1, l) * R * 0.72, up = s.sy - y;
  return { ...s, bx, by, x: ux * m, y: uy * m, run: onFoot && l > (s.run ? STICK.walk : STICK.run), lock: onFoot && up > STICK.lock * size && Math.abs(x - s.sx) < up * 0.7, kx: ux * rim, ky: uy * rim };
}
/** Sideways only, for steering: gentle about the middle, full lock at the rim. */
export function steerOf(s: Stick, x: number, size = 1): Stick { const R = STICK.radius * 1.25 * size; let dx = x - s.bx, { bx } = s; if (Math.abs(dx) > R * 1.35) { bx += dx - Math.sign(dx) * R * 1.35; dx = x - bx; } const l = clamp(dx / R, -1, 1), a = Math.max(0, Math.abs(l) - 0.05) / 0.95; return { ...s, bx, x: Math.sign(l) * Math.pow(a, 1.35), y: 0, run: false, lock: false, kx: clamp(dx, -R, R) * 0.72, ky: 0 }; }

/** Looking about. Give it every movement of the finger with its time in ms; take from it once a frame. */
export class Gaze {
  /** Camera units (as a mouse would send) for one pixel of a slow drag; how much more for a quick one. */ static GAIN = 2.05; static QUICK = 0.95;
  private x = 0; private y = 0; private vx = 0; private vy = 0; private gx = 0; private gy = 0; private at = 0; /** When it last moved (ms). */ last = -1e9; /** 0..1: how much a mark in the sights slows it. */ grip = 0;
  down(t: number) { this.vx = this.vy = this.gx = this.gy = 0; this.at = t; }
  move(dx: number, dy: number, t: number) {
    if (!dx && !dy) return; const dt = clamp((t - this.at) / 1000, 0.004, 0.06), k = 1 - Math.exp(-dt / 0.04); this.at = this.last = t; this.vx += (dx / dt - this.vx) * k; this.vy += (dy / dt - this.vy) * k;
    const g = Gaze.GAIN * (1 + Gaze.QUICK * clamp((Math.hypot(this.vx, this.vy) - 260) / 1300, 0, 1)) * (1 - 0.5 * this.grip); this.x += dx * g; this.y += dy * g * 0.8;
  }
  up(t: number) { const v = Math.hypot(this.vx, this.vy); if (t - this.at < 55 && v > 420 && !this.grip) { const k = Gaze.GAIN * 0.62 * Math.min(1, 2200 / v); this.gx = this.vx * k; this.gy = this.vy * k * 0.45; } this.vx = this.vy = 0; }
  /** This frame's share. */
  take(dt: number) {
    const share = 1 - Math.exp(-dt * 36), dx = this.x * share + this.gx * dt, dy = this.y * share + this.gy * dt, slow = Math.exp(-dt * 7.5); this.x -= this.x * share; this.y -= this.y * share; this.gx *= slow; this.gy *= slow; if (Math.hypot(this.gx, this.gy) < 26) this.gx = this.gy = 0; return { dx, dy };
  }
  still() { this.x = this.y = this.gx = this.gy = this.vx = this.vy = 0; }
}

export interface Eye { x: number; y: number; z: number; /** The way the camera hangs behind her (camYaw): it looks the opposite way. */ yaw: number; pitch: number }
const wrap = (a: number) => { let d = a % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
/**
 * A thumb is no mouse: the sights are drawn to whoever is nearest the middle of the picture. For a moment after she raises them it reaches
 * wide and turns quickly; after that it only holds on. Returns how far to turn (rad) and how close the mark is to the middle, 0..1.
 */
export function drawTo(eye: Eye, marks: { x: number; y: number; z: number }[], dt: number, since: number): { yaw: number; pitch: number; grip: number } {
  const fresh = since < 0.28, cone = fresh ? 0.5 : 0.13; let best = cone, a = 0, b = 0; for (const m of marks) { const dx = m.x - eye.x, dy = m.y - eye.y, dz = m.z - eye.z, d = Math.hypot(dx, dy, dz); if (d < 0.8) continue; const yaw = wrap(Math.atan2(-dx, -dz) - eye.yaw), pitch = Math.asin(clamp(-dy / d, -1, 1)) - eye.pitch, off = Math.hypot(yaw * Math.cos(eye.pitch), pitch); if (off < best) { best = off; a = yaw; b = pitch; } }
  if (best >= cone) return { yaw: 0, pitch: 0, grip: 0 }; const k = 1 - Math.exp(-dt * (fresh ? 15 : 3.2)); return { yaw: a * k, pitch: b * k, grip: 1 - best / cone };
}
