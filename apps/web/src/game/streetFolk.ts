/**
 * Everybody in the streets round about, and what each is doing: on the way somewhere along the footpath, at a counter, talking to a friend.
 * Most of them are only a place and a pose, drawn all together by Throng.tsx. Whoever comes near her is handed to a person with a body and
 * a mind of his own (Crowd.tsx) and handed back when she has gone by. Bazaars are full, lanes quiet, and at night hardly anyone is about.
 */
import { MARKETS } from "./cityBlocks";
import { STRIPS, type Move } from "./crowdMoves";
import { weatherNow } from "./weather";
import { frightAt } from "./folk";
import { wrap } from "./footwork";
import { PLACE } from "./frontage";
import { runtime } from "./playerStatus";
import { footLine, kerbRoom } from "./kerb";
import { clearOfReserved, kerbDistance, streetPoles, streetStalls } from "./propPlacement";
import { insideBuilding, roadsNear, roadsVersion, segPoint, type Seg } from "./roads";

/** Along one side of a street. `aside`: metres to the wall's side of the line people walk on. */
export interface Way { seg: Seg; side: number; d: number; dir: 1 | -1; aside?: number }
export const offOf = (w: Way) => (w.seg.w / 2 + footLine(w.seg) + (w.aside ?? 0)) * w.side;
/** Where the footpath goes on from the end of a street: the nearest beginning of another one. */
export function onward(w: Way, rnd = Math.random): Way { const e = w.dir > 0 ? w.seg.len : 0, [x, z] = segPoint(w.seg, e, offOf(w)); let best: Way | null = null, bd = 13; for (const seg of roadsNear(x, z, 26)) { if (seg === w.seg || seg.len < 8 || seg.cls === "service") continue; for (const side of [1, -1]) for (const end of [0, 1]) { const n: Way = { seg, side, d: end ? seg.len - 0.5 : 0.5, dir: end ? -1 : 1, aside: w.aside }, [a, b] = segPoint(seg, n.d, offOf(n)), q = Math.hypot(a - x, b - z) * (0.7 + rnd() * 0.6); if (q < bd) { bd = q; best = n; } } } return best ?? { ...w, dir: w.dir > 0 ? -1 : 1, d: w.dir > 0 ? w.seg.len - 0.5 : 0.5 }; }
/** The nearest stretch of footpath, for somebody who is off it. */
export function nearestWay(x: number, z: number, reach = 45): Way | null { let best: Way | null = null, bd = reach - 5; for (const seg of roadsNear(x, z, reach)) { if (seg.len < 10 || seg.cls === "service") continue; for (const side of [1, -1]) { const n: Way = { seg, side, d: Math.max(0.5, Math.min(seg.len - 0.5, (x - seg.a[0]) * seg.dx + (z - seg.a[1]) * seg.dz)), dir: 1 }, [a, b] = segPoint(seg, n.d, offOf(n)), q = Math.hypot(a - x, b - z); if (q < bd) { bd = q; best = n; } } } return best; }

/** Ways to stand at a counter, to wait at the kerb, and to talk and be talked to; the ones named more than once are commoner. */
const AT_COUNTER: Move[] = ["talk", "talkB", "talkC", "talk", "back", "hips", "idle", "idle", "text", "chai"], WAITING: Move[] = ["text", "text", "back", "hips", "idle", "chai", "squat"], TALKING: Move[] = ["talk", "talkB", "talkC"], LISTENING: Move[] = ["listen", "listen", "back", "hips", "chai"];
export const oneOf = <T,>(l: readonly T[], r: number): T => l[Math.min(l.length - 1, Math.floor(r * l.length))];
/** Who has thought of an umbrella. The rest cover their heads and hurry. */
export const hasBrolly = (look: number) => (look * 7 + 3) % 5 < 3;
/** The movement drawn for somebody in the distance: as he is, or with an umbrella up when it rains. */
export const shownAs = (e: Extra): Move => (weatherNow.rain > 0.3 && e.move === "walk" ? (hasBrolly(e.look) ? "brolly" : "cover") : e.move);
/** One of them. */
export interface Extra { look: number; way: Way; x: number; z: number; yaw: number; pace: number; move: Move; /** Through the round of his movement, 0..1. */ phase: number; /** Seconds he goes on standing. */ stop: number; /** At a counter. */ post: Post | null; /** Seconds of running for his life. */ flee: number; /** Somebody with a body is him just now. */ real: boolean; /** Metres from her, when last looked. */ away: number }
interface Post { x: number; z: number; yaw: number; taken: boolean }

/** How many are about at each hour, as a share of the busiest. */
const HOURS: [number, number][] = [[0, 0.1], [4.5, 0.06], [5.5, 0.3], [7, 0.7], [9.5, 1], [13, 0.9], [15.5, 0.85], [17.5, 1], [20.5, 0.95], [22, 0.45], [23, 0.18], [24, 0.1]];
export function aboutAt(day: number) { const h = (((day % 1) + 1) % 1) * 24; for (let i = 1; i < HOURS.length; i++) if (h <= HOURS[i][0]) { const [a, p] = HOURS[i - 1], [b, q] = HOURS[i]; return p + ((q - p) * (h - a)) / (b - a); } return 0.1; }
/** People to a metre of street, both sides together. */
const BUSY: Record<string, number> = { trunk: 0.05, primary: 0.055, secondary: 0.055, tertiary: 0.05, residential: 0.022, living_street: 0.03, pedestrian: 0.09, unclassified: 0.03 };
export function bustle(s: Seg) { const x = (s.a[0] + s.b[0]) / 2, z = (s.a[1] + s.b[1]) / 2, market = MARKETS.some(m => Math.hypot(m[0] - x, m[1] - z) < m[2]); return (BUSY[s.cls ?? ""] ?? 0.03) * (market ? 2.6 : 1); }

export interface Look { /** The camera, and the way it looks over the ground. */ x: number; z: number; dx: number; dz: number }
/** Is a spot in front of the camera and near enough for somebody to be seen turning up? */
const inSight = (v: Look, x: number, z: number, far = 104) => { const a = x - v.x, b = z - v.z, d = Math.hypot(a, b); return d < 4 || (d < far && (a * v.dx + b * v.dz) / d > 0.34); };

export class StreetFolk {
  list: Extra[] = []; /** Nearest of each look inside the ring, waiting for a body. */ readonly due: (Extra | null)[]; /** Metres within which people have bodies. */ ring = 34;
  private pool: { seg: Seg; sum: number }[] = []; private total = 0; private at = { x: 1e9, z: 1e9, roads: -1 }; private posts = new Map<string, Post[]>(); private free: Post[] = []; private shy = 0;
  constructor(/** How many different people there are. */ readonly looks: number, readonly most: number, readonly reach: number, private rnd: () => number = Math.random) { this.due = Array.from({ length: looks }, () => null); }
  /** The counters in the tiles that are standing. */
  counters(up: { key: string; list: Float32Array }[]) {
    const keep = new Set(up.map(t => t.key)); for (const k of this.posts.keys()) if (!keep.has(k)) this.posts.delete(k); for (const t of up) if (!this.posts.has(t.key)) { const l: Post[] = []; for (let i = 0; i + PLACE <= t.list.length; i += PLACE) l.push({ x: t.list[i], z: t.list[i + 1], yaw: t.list[i + 2], taken: false }); this.posts.set(t.key, l); } this.at.x = 1e9;
  }
  /** How many there should be here at this hour. */
  want(day: number) { return Math.round(Math.min(this.most, this.total) * aboutAt(day)); }
  private survey(x: number, z: number) {
    if (Math.hypot(x - this.at.x, z - this.at.z) < 24 && this.at.roads === roadsVersion()) return; this.at = { x, z, roads: roadsVersion() }; this.pool = []; this.total = 0; for (const seg of roadsNear(x, z, this.reach)) { if (seg.len < 14 || seg.cls === "service") continue; this.total += seg.len * bustle(seg); this.pool.push({ seg, sum: this.total }); }
    this.free = []; for (const l of this.posts.values()) for (const p of l) if (Math.abs(p.x - x) < this.reach && Math.hypot(p.x - x, p.z - z) < this.reach) this.free.push(p);
  }
  /** Whoever of the cast has not been seen round here lately. */
  private cast(x: number, z: number) { let best = 0, gap = -1; for (let t = 0; t < 6; t++) { const look = Math.floor(this.rnd() * this.looks); let near = 1e9; for (const e of this.list) if (e.look === look) near = Math.min(near, Math.hypot(e.x - x, e.z - z)); if (near > gap) { gap = near; best = look; } if (gap > 80) break; } return best; }
  private add(way: Way, x: number, z: number, yaw: number, more: Partial<Extra> = {}): Extra { const e: Extra = { look: this.cast(x, z), way, x, z, yaw, pace: 1.05 + this.rnd() * 0.42, move: "walk", phase: this.rnd(), stop: 0, post: null, flee: 0, real: false, away: 1e9, ...more }; this.list.push(e); return e; }
  /** Somebody turns up: at a counter, with a friend, or on the way. False when there was no good place. */
  private arrive(from: number, px: number, pz: number, view: Look, open: boolean): boolean {
    const r = this.rnd, fits = (x: number, z: number) => { const d = Math.hypot(x - px, z - pz); return d >= from && d <= this.reach && (open || !inSight(view, x, z)); };
    if (this.free.length && r() < 0.42) for (let t = 0; t < 8; t++) { const p = this.free[Math.floor(r() * this.free.length)]; if (p.taken || !fits(p.x, p.z)) continue; const way = nearestWay(p.x, p.z); if (!way) continue; p.taken = true; this.add(way, p.x, p.z, p.yaw, { post: p, stop: 14 + r() * 70, move: oneOf(AT_COUNTER, r()) }); return true; }
    for (let t = 0; t < 10 && this.pool.length; t++) {
      const q = r() * this.total, seg = (this.pool.find(p => p.sum >= q) ?? this.pool[0]).seg, dir: 1 | -1 = r() < 0.5 ? 1 : -1, w: Way = { seg, side: r() < 0.5 ? 1 : -1, d: 3 + r() * (seg.len - 6), dir, aside: dir * 0.2 + (r() - 0.5) * 0.3 }, [x, z] = segPoint(seg, w.d, offOf(w)); if (!fits(x, z) || insideBuilding(x, z, 0.5) || !clearOfReserved(x, z, 0.5) || roadsNear(x, z, 26).some(s => s !== seg && kerbDistance(x, z, [s]) < 0.3)) continue;
      if (r() < 0.13 && this.chat(w)) return true; if (r() < 0.12 && this.wait(w)) return true; this.add(w, x, z, Math.atan2(seg.dx * dir, seg.dz * dir)); return true;
    } return false;
  }
  /** Somebody waiting: at the kerb with an arm out for an auto, or at the back of the footpath with a phone, a cup of tea, or nothing at all. */
  private wait(w: Way): boolean {
    const r = this.rnd, main = w.seg.w >= 9 && r() < 0.4, line = footLine(w.seg), aside = main ? 0.62 - line : Math.min(0.95, kerbRoom(w.seg) - 0.34 - line); if (!main && aside < 0.4) return false; const at = { ...w, aside }, [x, z] = segPoint(w.seg, w.d, offOf(at)); if (insideBuilding(x, z, 0.5) || streetStalls.list.some(s => Math.hypot(s.p[0] - x, s.p[1] - z) < 2.2) || streetPoles.list.some(s => Math.hypot(s.p[0] - x, s.p[1] - z) < 0.9) || this.list.some(e => Math.hypot(e.x - x, e.z - z) < 1.1)) return false;
    this.add({ ...w, aside: w.dir * 0.2 }, x, z, Math.atan2(-w.seg.nx * w.side, -w.seg.nz * w.side) + (r() - 0.5) * (main ? 0.3 : 1), { stop: 18 + r() * 60, move: main ? "hail" : oneOf(WAITING, r()) }); return true;
  }
  /** Two who have met, out of everyone's way at the back of the footpath. */
  private chat(w: Way): boolean {
    const line = footLine(w.seg), back = Math.min(0.95, kerbRoom(w.seg) - 0.34 - line); if (back < 0.58) return false; const at = { ...w, aside: back }, [x, z] = segPoint(w.seg, w.d, offOf(at)); if (insideBuilding(x, z, 0.6) || streetStalls.list.some(s => Math.hypot(s.p[0] - x, s.p[1] - z) < 2.5) || streetPoles.list.some(s => Math.hypot(s.p[0] - x, s.p[1] - z) < 1.1)) return false;
    const a = this.rnd() * 0.7 - 0.35, ux = w.seg.dx * Math.cos(a) + w.seg.nx * Math.sin(a), uz = w.seg.dz * Math.cos(a) + w.seg.nz * Math.sin(a), stop = 25 + this.rnd() * 80; for (const s of [1, -1]) this.add({ ...w, dir: s as 1 | -1, aside: s * 0.2 }, x + ux * 0.46 * s, z + uz * 0.46 * s, Math.atan2(-ux * s, -uz * s) + (this.rnd() - 0.5) * 0.3, { stop: stop + s, move: oneOf(s > 0 ? TALKING : LISTENING, this.rnd()) }); return true;
  }
  drop(e: Extra) { if (e.post) e.post.taken = false; const i = this.list.indexOf(e); if (i >= 0) this.list.splice(i, 1); }
  /** He is needed as he is: from now on somebody else decides what he does. */
  claim(look: number): Extra | null { const e = this.due[look]; if (!e || e.real) return null; e.real = true; this.due[look] = null; return e; }
  /** She has gone by. */
  giveBack(e: Extra, x: number, z: number, yaw: number, way: Way, phase: number, stop: number, how?: Move) { Object.assign(e, { real: false, x, z, yaw, way: { ...way, aside: way.dir * 0.2 + (this.rnd() - 0.5) * 0.3 }, phase, stop, flee: 0, move: stop > 0 ? how ?? (e.move === "walk" ? "idle" : e.move) : "walk" }); if (!stop && e.post) { e.post.taken = false; e.post = null; } }
  /** A moment goes by. `most` caps the number out of doors, `open` lets people turn up in plain view: the curtain is down, or she has just been put somewhere else. */
  step(dt: number, px: number, pz: number, day: number, view: Look, cap = Infinity, open = false) {
    this.survey(px, pz); this.due.fill(null); const want = Math.min(cap, this.want(day)); let extra = this.list.length - want; this.shy = (this.shy + 1) % 5;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i]; if (e.real) { e.away = Math.hypot(e.x - px, e.z - pz); continue; } const d = (e.away = Math.hypot(e.x - px, e.z - pz)); if (d > this.reach + 22 || (extra > 0 && !inSight(view, e.x, e.z))) { this.drop(e); extra--; continue; }
      if (d < this.ring) { const o = this.due[e.look]; if (!o || d < o.away) this.due[e.look] = e; }
      if (i % 5 === this.shy && !e.flee) { const f = frightAt(e.x, e.z); if (f) { e.flee = 7 + this.rnd() * 6; e.stop = 0; if (e.post) { e.post.taken = false; e.post = null; } const w = e.way, along = (e.x - f.x) * w.seg.dx + (e.z - f.z) * w.seg.dz; w.dir = along >= 0 ? 1 : -1; } }
      if (runtime.party && !e.flee) continue; // everybody is dancing
      if (e.stop > 0) { e.stop -= dt; e.phase = (e.phase + dt / STRIPS[e.move].time) % 1; if (e.stop <= 0) { e.stop = 0; if (e.post) { e.post.taken = false; e.post = null; } } continue; }
      if (e.flee) e.flee = Math.max(0, e.flee - dt); e.move = e.flee ? "run" : "walk"; const w = e.way, s = w.seg, v = e.flee ? 4.5 : e.pace, u = (e.x - s.a[0]) * s.dx + (e.z - s.a[1]) * s.dz; w.d = u; if (w.dir > 0 ? u > s.len - 0.4 : u < 0.4) { e.way = onward(w, this.rnd); continue; }
      const [tx, tz] = segPoint(s, u + w.dir * 2.4, offOf(w)), dx = tx - e.x, dz = tz - e.z, turn = wrap(Math.atan2(dx, dz) - e.yaw); e.yaw = wrap(e.yaw + turn * Math.min(1, dt * 4)); const go = v * Math.max(0.15, Math.cos(Math.min(1.5, Math.abs(turn)))); e.x += Math.sin(e.yaw) * go * dt; e.z += Math.cos(e.yaw) * go * dt; e.phase = (e.phase + (go * dt) / STRIPS[e.move].stride) % 1;
    }
    for (let n = open ? 60 : 2; n > 0 && this.list.length < want; n--) if (!this.arrive(open ? 7 : 40, px, pz, view, open) && !open) break;
  }
}
/** The people about just now. */
export const about: { now: StreetFolk | null } = { now: null };
