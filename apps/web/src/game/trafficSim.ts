/**
 * Street traffic on the real map. Vehicles keep left, follow the mapped streets and turn through junctions on smooth curves; they queue
 * behind each other, pull out round slow rickshaws and parked cars, slow for bends, stop for people, the player, red signals and closed
 * level crossings, and climb the flyovers. Pure simulation with no rendering, so it is unit-tested (tests/traffic.test.ts).
 */
import { deckHeight, flyovers, isDeck, type Deck, type StreetRoad } from "./cityStreets";
import { dividers, lanesIn, type Share } from "./dividers";
import { MARKETS } from "./cityBlocks";

type P2 = [number, number];
export interface Lane { id: number; pts: P2[]; cum: number[]; len: number; w: number; /** How far right of its middle a one-way street can be used: up to the divider. */ right: number; oneway: boolean; cls: string; a: string; b: string; limit: number; /** How much of the traffic wants to be here, against other streets of its width: more in the bazaars. */ busy: number; deck: Deck | null }
export interface Exit { lane: Lane; dir: 1 | -1 }
const LIMIT: Record<string, number> = { trunk: 13, primary: 12, secondary: 11, tertiary: 9, unclassified: 7, residential: 5.5, living_street: 4 };
const key = (p: P2) => Math.round(p[0] * 5) + "," + Math.round(p[1] * 5);

/** Streets cut at their junctions, with who connects to whom. */
export class RoadNet {
  lanes: Lane[] = []; exits = new Map<string, Exit[]>(); clearance = new Map<string, number>(); private grid = new Map<string, Lane[]>(); private share: Map<number, Share>;
  constructor(roads: StreetRoad[]) {
    this.share = dividers(roads);
    const use = roads.filter(r => LIMIT[r.cls] && r.pts.length > 1), arms = new Map<string, number>(), decks = flyovers(roads); for (const r of use) r.pts.forEach((p, i) => arms.set(key(p), (arms.get(key(p)) ?? 0) + (i === 0 || i === r.pts.length - 1 ? 1 : 2)));
    for (const r of use) { let cur: P2[] = [r.pts[0]]; for (let i = 1; i < r.pts.length; i++) { cur.push(r.pts[i]); if (i === r.pts.length - 1 || arms.get(key(r.pts[i])) !== 2) { this.add(r, cur, isDeck(r) ? decks.find(d => d.name === r.name && d.pts.some(q => Math.hypot(q[0] - cur[0][0], q[1] - cur[0][1]) < 1.6)) ?? null : null); cur = [r.pts[i]]; } } }
  }
  private add(r: StreetRoad, pts: P2[], deck: Deck | null) {
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); const len = cum[cum.length - 1]; if (len < 1) return; const l: Lane = { id: this.lanes.length, pts, cum, len, w: deck ? deck.w : r.w, right: (deck ? undefined : this.share.get(r.id)?.right) ?? (deck ? deck.w : r.w) / 2, oneway: !!r.oneway, cls: r.cls, a: key(pts[0]), b: key(pts[pts.length - 1]), limit: LIMIT[r.cls], busy: MARKETS.some(m => Math.hypot(pts[0][0] - m[0], pts[0][1] - m[1]) < m[2]) ? 2.4 : 1, deck }; this.lanes.push(l);
    const out = (n: string, e: Exit) => { const q = this.exits.get(n); if (q) q.push(e); else this.exits.set(n, [e]); }; out(l.a, { lane: l, dir: 1 }); if (!l.oneway) out(l.b, { lane: l, dir: -1 }); for (const n of [l.a, l.b]) this.clearance.set(n, Math.max(this.clearance.get(n) ?? 0, l.w / 2));
    const seen = new Set<string>(); for (let s = 0; s <= len; s += 40) { const p = this.at(l, s); seen.add(Math.floor(p.x / 100) + "," + Math.floor(p.z / 100)); } for (const k of seen) { const q = this.grid.get(k); if (q) q.push(l); else this.grid.set(k, [l]); }
  }
  /** Centre line position and direction at distance s, softened across corners. */
  at(l: Lane, s: number) { const f = (d: number) => { const t = Math.max(0, Math.min(l.len, d)); let i = 1; while (i < l.cum.length - 1 && l.cum[i] < t) i++; const u = (t - l.cum[i - 1]) / Math.max(1e-6, l.cum[i] - l.cum[i - 1]); return [l.pts[i - 1][0] + (l.pts[i][0] - l.pts[i - 1][0]) * u, l.pts[i - 1][1] + (l.pts[i][1] - l.pts[i - 1][1]) * u]; }, r = Math.min(3, l.len / 3), a = f(s - r), b = f(s + r), m = f(s), d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { x: m[0] * 0.5 + (a[0] + b[0]) * 0.25, z: m[1] * 0.5 + (a[1] + b[1]) * 0.25, tx: (b[0] - a[0]) / d, tz: (b[1] - a[1]) / d }; }
  near(x: number, z: number, r: number) { const out = new Set<Lane>(); for (let a = Math.floor((x - r) / 100); a <= Math.floor((x + r) / 100); a++) for (let b = Math.floor((z - r) / 100); b <= Math.floor((z + r) / 100); b++) for (const l of this.grid.get(a + "," + b) ?? []) out.add(l); return [...out]; }
  height(l: Lane, x: number, z: number) { if (!l.deck) return 0; const d = l.deck; let best = Infinity, y = 0, s = 0; for (let i = 0; i + 1 < d.pts.length; i++) { const a = d.pts[i], b = d.pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], q = Math.hypot(dx, dz) || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (q * q))), e = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); if (e < best) { best = e; y = deckHeight(d, s + q * t); } s += q; } return y; }
}

export interface Body { halfW: number; halfL: number; top: number; accel: number; heavy: boolean; slim: boolean }
export interface Obstacle { x: number; z: number; r: number; v?: number }
/** A signalled junction: arms within `r` share two phases by compass direction. */
export interface Signal { x: number; z: number; r: number; axis: number; /** Where each approach stops: the kerb on the left and the direction of travel. */ arms?: { x: number; z: number; tx: number; tz: number; w: number }[] }
export const PHASE = { green: 14, amber: 2.5 };
/** Colour shown to traffic arriving with direction (tx, tz) at time t. */
export function signalColour(s: Signal, tx: number, tz: number, t: number): "green" | "amber" | "red" { const along = Math.abs(Math.cos(Math.atan2(tz, tx) - s.axis)) > Math.SQRT1_2, cycle = (PHASE.green + PHASE.amber) * 2, u = ((t + s.x) % cycle + cycle) % cycle, mine = along ? u : (u + cycle / 2) % cycle; return mine < PHASE.green ? "green" : mine < PHASE.green + PHASE.amber ? "amber" : "red"; }

export interface Mover { body: Body; lane: Lane; dir: 1 | -1; s: number; off: number; v: number; x: number; y: number; z: number; yaw: number; pitch: number; brake: boolean; turn: number; next: Exit | null; bend: { p: P2[]; len: number; t: number } | null; stuck: number; fresh: number; wander: number; live: boolean; /** Metres pulled out to the right of its usual line. */ shift: number; /** Kept where it is: somebody has a hand on the door. */ held?: boolean; /** Seconds of driving for dear life. */ panic?: number; /** Its driver has gone. */ empty?: boolean; /** Drawn as one of many just now (FarTraffic.tsx). */ far?: boolean; /** Knocked this far out of its place, and turned. */ kx?: number; kz?: number; ka?: number }
const wrap = (a: number) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
export class TrafficSim {
  movers: Mover[]; time = 0; /** Direction the player is looking, so nothing appears in plain sight. */ look: P2 | null = null; /** Someone tearing along whom the traffic makes way for. */ rush: { x: number; z: number; yaw: number; v: number } | null = null; /** What people are fleeing from, and how many vehicles may be about (the streets empty when things get bad). */ frights: { x: number; z: number; r: number }[] = []; most = Infinity; /** Metres from her at which a vehicle is taken off the road, to turn up again nearer. */ reach = 330; signals: Signal[] = []; gates: { x: number; z: number; closed: boolean }[] = []; private seed: number;
  constructor(readonly net: RoadNet, bodies: Body[], seed = 7) { this.seed = seed; this.movers = bodies.map(body => ({ body, lane: net.lanes[0], dir: 1, s: 0, off: 0, v: 0, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, brake: false, turn: 0, next: null, bend: null, stuck: 0, fresh: 1, wander: this.rnd() * 9, live: false, shift: 0 })); }
  private rnd() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0; return (this.seed >>> 0) / 4294967296; }
  /** How far left of the centre line a vehicle keeps. */
  private offset(l: Lane, b: Body) { if (l.oneway) { const n = lanesIn(l.w, l.right), k = Math.floor(this.rnd() * n); return l.w / 2 - ((k + 0.5) * (l.w / 2 + l.right)) / n; } if (l.w < 5.2) return Math.max(0, l.w / 2 - b.halfW - 0.5); return Math.min(l.w / 2 - b.halfW - 0.45, l.w * 0.27 + (b.slim ? l.w * 0.09 : 0)); }
  private fits(l: Lane, b: Body) { return b.heavy ? l.w >= 8.5 : b.slim ? l.w >= 3 : l.w >= 4.8; }
  /** Point on a lane for a direction of travel, `off` metres to the driver's left. */
  private place(l: Lane, dir: 1 | -1, s: number, off: number) { const p = this.net.at(l, dir > 0 ? s : l.len - s), tx = p.tx * dir, tz = p.tz * dir; return { x: p.x + tz * off, z: p.z - tx * off, tx, tz }; }
  /** Distance kept clear at the end of a lane so the turn has room. */
  private trim(l: Lane, dir: 1 | -1, end: boolean) { const n = (end ? dir > 0 : dir < 0) ? l.b : l.a; return (this.net.exits.get(n)?.length ?? 0) + 0 > 2 || end ? Math.min(l.len * 0.4, (this.net.clearance.get(n) ?? 3) + 1.4) : Math.min(l.len * 0.3, 1.5); }
  private choose(m: Mover): Exit | null {
    const n = m.dir > 0 ? m.lane.b : m.lane.a, here = this.place(m.lane, m.dir, m.lane.len - 0.5, 0); let total = 0; const list: { e: Exit; w: number }[] = [];
    for (const e of this.net.exits.get(n) ?? []) { if (e.lane === m.lane || !this.fits(e.lane, m.body) || e.lane.len < 7) continue; const p = this.place(e.lane, e.dir, 2, 0), c = p.tx * here.tx + p.tz * here.tz; if (c < -0.8) continue; const w = (0.25 + 2.6 * Math.max(0, c) ** 3) * Math.pow(e.lane.w / 7, m.body.slim ? 0.9 : 1.4) * Math.sqrt(e.lane.busy); total += w; list.push({ e, w }); }
    if (!list.length) return null; let r = this.rnd() * total; for (const q of list) { r -= q.w; if (r <= 0) return q.e; } return list[list.length - 1].e;
  }
  /** Take a vehicle off the road; it turns up again somewhere else later. */
  remove(m: Mover) { m.live = false; m.held = m.empty = false; m.panic = 0; m.v = 0; m.fresh++; }
  /** The streets within reach that suit a kind of vehicle, with a running total of how likely each is; good until she has gone twenty metres. */
  private pools: ({ x: number; z: number; far: number; list: Lane[]; sum: number[]; total: number } | undefined)[] = [];
  private streets(x: number, z: number, far: number, b: Body) {
    const kind = b.heavy ? 2 : b.slim ? 0 : 1, old = this.pools[kind]; if (old && old.far === far && Math.hypot(old.x - x, old.z - z) < 20) return old;
    const list = this.net.near(x, z, far - 15).filter(l => l.len > 24 && this.fits(l, b)), sum: number[] = []; let total = 0; for (const l of list) sum.push((total += Math.min(l.len, 260) * (l.w / 7) ** (b.slim ? 0.9 : 1.6) * l.busy)); // wide streets get most of the cars, two-wheelers go everywhere
    return (this.pools[kind] = { x, z, far, list, sum, total });
  }
  /** Put a vehicle on a street at least `near` metres from (x, z) and within reach, clear of others. Returns false when no place was found. */
  spawn(m: Mover, x: number, z: number, near = 45) {
    const far = this.reach - 55, sight = Math.min(190, this.reach * 0.62), { list: pool, sum, total } = this.streets(x, z, far, m.body);
    for (let t = 0; t < 16 && pool.length; t++) { const q = this.rnd() * total; let lo = 0, hi = sum.length - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (sum[mid] >= q) hi = mid; else lo = mid + 1; } const l = pool[lo], dir: 1 | -1 = l.oneway || this.rnd() < 0.5 ? 1 : -1, s = 6 + this.rnd() * (l.len - 14), off = this.offset(l, m.body), p = this.place(l, dir, s, off), d = Math.hypot(p.x - x, p.z - z); if (d < near || d > far || (this.look && t < 12 && d < sight && ((p.x - x) * this.look[0] + (p.z - z) * this.look[1]) / d > 0.35) || this.movers.some(o => o !== m && o.live && Math.hypot(o.x - p.x, o.z - p.z) < o.body.halfL + m.body.halfL + 5)) continue;
      Object.assign(m, { lane: l, dir, s, off, v: l.limit * 0.5, x: p.x, z: p.z, y: this.net.height(l, p.x, p.z), yaw: Math.atan2(p.tx, p.tz), pitch: 0, next: null, bend: null, stuck: 0, live: true, turn: 0, brake: false, shift: 0, held: false, empty: false, panic: 0 }); m.fresh++; return true; }
    m.live = false; return false;
  }
  step(dt: number, px: number, pz: number, obstacles: Obstacle[]) {
    this.time += dt; let n = 0, asked = 0; for (const m of this.movers) { if (m.held || m.empty) { m.v = 0; m.brake = true; if (m.empty && Math.hypot(m.x - px, m.z - pz) > 170) { m.empty = m.live = false; } continue; } if (!m.live && ++n > 0 && this.movers.filter(o => o.live).length >= this.most) continue; for (const f of this.frights) if (Math.hypot(m.x - f.x, m.z - f.z) < f.r) m.panic = 6; if (m.panic) m.panic = Math.max(0, m.panic - dt); if (!m.live || Math.hypot(m.x - px, m.z - pz) > this.reach || m.stuck > 26) { if ((this.rnd() < 0.05 || m.live) && (this.time < 3 || ++asked <= 2)) /* looking for a place takes time: two of them a step */ this.spawn(m, px, pz, m.live || this.time > 3 ? Math.min(90, this.reach * 0.4) : 30); if (!m.live) continue; } this.drive(m, dt, obstacles); }
  }
  private drive(m: Mover, dt: number, obstacles: Obstacle[]) {
    const b = m.body, fx = Math.sin(m.yaw), fz = Math.cos(m.yaw), end = m.lane.len - this.trim(m.lane, m.dir, true), left = end - m.s; if (!m.next && !m.bend && left < 45) m.next = this.choose(m);
    const wild = (m.panic ?? 0) > 0; let want = wild ? Math.min(b.top * 1.25, m.lane.limit * 1.7 + 2) : Math.min(b.top, m.lane.limit * (b.slim ? 1.08 : 1)), gap = Infinity, lead = 0; const see = 7 + m.v * 2.4;
    const block = (d: number, v: number) => { if (d < gap) { gap = d; lead = v; } };
    // Room to pull out: across the centre line a little on a two-way street, to the far kerb on a one-way one, and never into oncoming traffic.
    let out = 0; const room = m.bend || left < 9 ? 0 : m.off + (m.lane.oneway ? m.lane.right - b.halfW - 0.35 : m.lane.w >= 6.5 ? 1.5 : 0.7), rightOf = (dx: number, dz: number) => dz * fx - dx * fz;
    const oncoming = () => !m.lane.oneway && this.movers.some(o => { if (o === m || !o.live || Math.abs(wrap(o.yaw - m.yaw)) < 2.2) return false; const dx = o.x - m.x, dz = o.z - m.z, f = dx * fx + dz * fz; return f > -4 && f < 42 && Math.abs(rightOf(dx, dz)) < 6; });
    /** True when it can go round something `half` metres wide each side, `f` ahead and `r` to its right. */
    const around = (f: number, r: number, half: number, long: number) => { const need = r + b.halfW + half + 0.42 + m.shift; if (r > half * 0.6 + b.halfW || need > room || (m.shift < 0.3 && oncoming())) return false; if (need > out) out = need; return f - b.halfL - long > 1.4 || Math.abs(r) > b.halfW + half + 0.1; };
    if (!m.bend && m.next) { const q = this.place(m.next.lane, m.next.dir, 3, 0), h = this.place(m.lane, m.dir, m.lane.len - 0.5, 0), c = q.tx * h.tx + q.tz * h.tz, slow = c > 0.93 ? want : 3.2 + 4.5 * Math.max(0, c); want = Math.min(want, Math.sqrt(slow * slow + 2 * 2.2 * Math.max(0, left))); m.turn = left < 28 && c < 0.8 ? (h.tx * q.tz - h.tz * q.tx > 0 ? 1 : -1) : 0; } else if (!m.next && !m.bend) want = Math.min(want, Math.sqrt(2 * 2 * Math.max(0, left)));
    if (m.bend) want = Math.min(want, 5.2 + (m.turn === 0 ? 5 : 0));
    // junction signals and level crossings
    if (!wild && !m.bend && left < see + 6 && left > -1) for (const g of this.signals) { const p = this.place(m.lane, m.dir, m.lane.len, 0); if (Math.hypot(p.x - g.x, p.z - g.z) > g.r || (g.x - m.x) * fx + (g.z - m.z) * fz < 0) continue; const colour = signalColour(g, p.tx, p.tz, this.time); if (colour === "red" || (colour === "amber" && left > m.v * 1.1)) block(Math.max(0, left - 2.5 - b.halfL), 0); }
    for (const g of this.gates) { if (!g.closed) continue; const f = (g.x - m.x) * fx + (g.z - m.z) * fz, l = Math.abs((g.x - m.x) * fz - (g.z - m.z) * fx); if (f > 4 && f < see + 12 && l < 9) block(Math.max(0, f - 9.5 - b.halfL), 0); }
    // whoever is ahead in the space this vehicle is about to use
    for (const o of this.movers) { if (o === m || !o.live) continue; const dx = o.x - m.x, dz = o.z - m.z, f = dx * fx + dz * fz, slow = o.body.top < b.top * 0.62 && Math.abs(wrap(o.yaw - m.yaw)) < 0.6; if (f < (slow ? -b.halfL - o.body.halfL - 1 : 0) || f > see + 9 || Math.abs(o.y - m.y) > 2.5) continue; if (slow && around(f, rightOf(dx, dz), o.body.halfW, o.body.halfL)) { if (f > 0) want = Math.min(want, Math.max(o.v + 2.5, 5)); continue; } if (f < 0) continue; const l = Math.abs(dx * fz - dz * fx), a = Math.abs(wrap(o.yaw - m.yaw)), across = Math.abs(Math.sin(a)), hw = o.body.halfW * (1 - across) + o.body.halfL * across, hl = o.body.halfL * (1 - across) + o.body.halfW * across; if (l > b.halfW + hw + (a > 2.2 ? -0.05 : 0.28)) continue; if (a > 2.2 && m.stuck > 3) continue; if (across > 0.5 && m.stuck > 5 && o.v < 0.3 && m.lane.id < o.lane.id) continue; block(Math.max(0, f - b.halfL - hl), a < 1.2 ? o.v : 0); }
    for (const o of obstacles) { const dx = o.x - m.x, dz = o.z - m.z, f = dx * fx + dz * fz; if (f < -b.halfL - o.r - 1 || f > see + 4) continue; if (o.v === undefined && Math.abs(rightOf(dx, dz)) < b.halfW + o.r + 0.4 + m.shift && around(f, rightOf(dx, dz), o.r, o.r)) { want = Math.min(want, 4.5); continue; } if (f < 0) continue; if (Math.abs(dx * fz - dz * fx) > b.halfW + o.r + 0.4) continue; block(Math.max(0, f - b.halfL - o.r), o.v ?? 0); }
    // somebody in a hurry coming up behind: hug the kerb and ease off until they are past
    const q = this.rush; let give = 0; if (q && Math.abs(wrap(q.yaw - m.yaw)) < 0.7) { const f = (q.x - m.x) * fx + (q.z - m.z) * fz; if (f < 8 && f > -48 && Math.abs(rightOf(q.x - m.x, q.z - m.z)) < 7) { give = Math.max(0, Math.min(1.5, m.lane.w / 2 - m.off - b.halfW - 0.15)); want = Math.min(want, 4.5); } }
    const star = 1.6 + Math.max(0, m.v * 0.9 + (m.v * (m.v - lead)) / (2 * Math.sqrt(b.accel * 3.2))), acc = b.accel * (1 - Math.pow(m.v / Math.max(0.5, want), 4) - (gap < Infinity ? (star / Math.max(0.25, gap)) ** 2 : 0)), v0 = m.v; m.v = Math.max(0, Math.min(want + 0.4, m.v + Math.max(-7.5, acc) * dt)); if (gap < 0.5) m.v = Math.min(m.v, lead * 0.5); m.brake = v0 - m.v > 1.1 * dt || m.v < 0.15; m.stuck = m.v < 0.3 && gap < Infinity ? m.stuck + dt : Math.max(0, m.stuck - dt * 3);
    const go = m.v * dt, px = m.x, pz = m.z, py = m.y; let dir: P2;
    if (m.bend) { const q = m.bend; q.t = Math.min(1, q.t + go / q.len); const t = q.t, u = 1 - t, [a, c, d, e] = q.p, B = (i: 0 | 1) => u * u * u * a[i] + 3 * u * u * t * c[i] + 3 * u * t * t * d[i] + t * t * t * e[i], D = (i: 0 | 1) => 3 * u * u * (c[i] - a[i]) + 6 * u * t * (d[i] - c[i]) + 3 * t * t * (e[i] - d[i]); m.x = B(0); m.z = B(1); dir = [D(0), D(1)]; if (q.t >= 1) { m.bend = null; m.turn = 0; } }
    else { m.s += go; m.wander += dt * 0.35; if (m.s >= end) { if (m.next) this.turnInto(m, end); else { if (left < -0.5 || m.v < 0.2) m.stuck = 99; } } const drift = b.slim ? 0.32 : 0.12, step = Math.max(-1, Math.min(1, (give ? -give : out) - m.shift)) * Math.min(1, m.v / 3) * 1.5 * dt; m.shift += step; const p = this.place(m.lane, m.dir, Math.min(m.s, m.lane.len), m.off - m.shift + (m.bend ? 0 : Math.sin(m.wander) * drift)); if (go > 1e-3 && !m.bend) { const k = Math.max(-0.35, Math.min(0.35, step / go)); [p.tx, p.tz] = [p.tx - p.tz * k, p.tz + p.tx * k]; } if (!m.bend) { m.x = p.x; m.z = p.z; } dir = [p.tx, p.tz]; if (m.bend) dir = [Math.sin(m.yaw), Math.cos(m.yaw)]; }
    const yaw = Math.atan2(dir[0], dir[1]); if (m.v > 0.05) m.yaw += wrap(yaw - m.yaw) * Math.min(1, dt * 7); m.y = m.lane.deck ? this.net.height(m.lane, m.x, m.z) : m.y * Math.max(0, 1 - dt * 6); const run = Math.hypot(m.x - px, m.z - pz); if (run > 0.002) m.pitch += (-Math.atan2(m.y - py, run) - m.pitch) * Math.min(1, dt * 5);
  }
  private turnInto(m: Mover, end: number) {
    const e = m.next!, a = this.place(m.lane, m.dir, end, m.off - m.shift), s1 = this.trim(e.lane, e.dir, false), off = this.offset(e.lane, m.body), b = this.place(e.lane, e.dir, s1, off), d = Math.hypot(b.x - a.x, b.z - a.z), c = a.tx * b.tx + a.tz * b.tz, k = d * (c > 0.9 ? 0.34 : 0.42);
    m.bend = { p: [[a.x, a.z], [a.x + a.tx * k, a.z + a.tz * k], [b.x - b.tx * k, b.z - b.tz * k], [b.x, b.z]], len: Math.max(1.5, d * (1 + 0.14 * (1 - c))), t: 0 }; m.lane = e.lane; m.dir = e.dir; m.s = s1; m.off = off; m.shift = 0; m.next = null; m.x = a.x; m.z = a.z;
  }
}
/** Groups mapped traffic lights into junctions and finds each one's main axis. */
export function signalJunctions(points: P2[], net: RoadNet): Signal[] {
  const out: { x: number; z: number; n: number }[] = []; for (const p of points) { const g = out.find(o => Math.hypot(o.x / o.n - p[0], o.z / o.n - p[1]) < 45); if (g) { g.x += p[0]; g.z += p[1]; g.n++; } else out.push({ x: p[0], z: p[1], n: 1 }); }
  return out.map(g => {
    const x = g.x / g.n, z = g.z / g.n; let best: { w: number; axis: number } | null = null; const arms: NonNullable<Signal["arms"]> = [];
    for (const l of net.near(x, z, 60)) {
      for (let s = 0; s < l.len; s += 8) { const p = net.at(l, s); if (Math.hypot(p.x - x, p.z - z) < 45 && (!best || l.w > best.w)) best = { w: l.w, axis: Math.atan2(p.tz, p.tx) }; }
      if (l.w < 6 || l.len < 20) continue; for (const dir of l.oneway ? [1] : [1, -1]) { const e = net.at(l, dir > 0 ? l.len : 0), p = net.at(l, dir > 0 ? l.len - 5 : 5), tx = p.tx * dir, tz = p.tz * dir; if (Math.hypot(e.x - x, e.z - z) > 34 || (x - p.x) * tx + (z - p.z) * tz < 0) continue; const same = arms.findIndex(a => a.tx * tx + a.tz * tz > 0.85), arm = { x: p.x + tz * (l.w / 2 + 0.7), z: p.z - tx * (l.w / 2 + 0.7), tx, tz, w: l.w }; if (same < 0) arms.push(arm); else if (arms[same].w < l.w) arms[same] = arm; }
    }
    return { x, z, r: 34, axis: best?.axis ?? 0, arms };
  });
}
