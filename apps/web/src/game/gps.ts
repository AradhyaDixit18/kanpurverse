/**
 * GPS: A* over the real OSM road graph (the same segments the city is built from), so routes follow drivable roads
 * and never cut through buildings or the Ganga. Nodes are segment endpoints welded at 0.5 m; junctions shared by OSM
 * ways become graph junctions. Pure functions plus a tiny cache; the GPS component (GpsRuntime.tsx) owns recalculation.
 */
export interface RoadSegLike { a: [number, number]; b: [number, number]; cls?: string; /** Traffic runs from a to b only. */ oneway?: boolean; /** Up on a flyover or the barrage: it passes over the streets below and meets them only at its ends. */ deck?: boolean }
export interface RoadGraph { pts: [number, number][]; adj: { to: number; w: number; /** Against the traffic of a one-way street. */ back?: boolean; deck?: boolean }[][]; grid: Map<string, number[]>; /** connected-component id per node; 0 is the largest network */ comp: Int32Array }
const key = (x: number, z: number) => `${Math.round(x * 2)}:${Math.round(z * 2)}`;
const cell = (x: number, z: number) => `${Math.floor(x / 60)}:${Math.floor(z / 60)}`;

/**
 * OSM ways often cross, or stop a few metres short of another road, without sharing a node. Left as is, the graph has
 * no junction there and routes detour (final QA: 57 m to the garage became a 1.1 km loop). Split segments at real
 * crossings and join dangling ends to a road they nearly touch. Flyovers are left alone, and so are motorway and trunk crossings: nobody
 * turns off a flyover into the street under it.
 */
export function stitchRoads(segsIn: RoadSegLike[], snap = 6): RoadSegLike[] {
  const segs = segsIn.filter(s => s.cls !== "footway" && s.cls !== "path" && s.cls !== "steps" && (s.a[0] !== s.b[0] || s.a[1] !== s.b[1]));
  const C = 60; const grid = new Map<string, number[]>(); const cuts: number[][] = segs.map(() => []); const extra: RoadSegLike[] = [];
  segs.forEach((s, i) => { const x0 = Math.floor((Math.min(s.a[0], s.b[0]) - snap) / C), x1 = Math.floor((Math.max(s.a[0], s.b[0]) + snap) / C), z0 = Math.floor((Math.min(s.a[1], s.b[1]) - snap) / C), z1 = Math.floor((Math.max(s.a[1], s.b[1]) + snap) / C); for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = `${x}:${z}`; (grid.get(k) ?? grid.set(k, []).get(k)!).push(i); } });
  const ends = new Map<string, number>(); for (const s of segs) for (const p of [s.a, s.b]) { const k = key(p[0], p[1]); ends.set(k, (ends.get(k) ?? 0) + 1); }
  const fly = (s: RoadSegLike) => !!s.deck || s.cls === "motorway" || s.cls === "trunk";
  const seen = new Set<string>();
  for (const cellList of grid.values()) for (let m = 0; m < cellList.length; m++) for (let n = m + 1; n < cellList.length; n++) {
    const i = cellList[m], j = cellList[n]; const pk = i < j ? `${i},${j}` : `${j},${i}`; if (seen.has(pk)) continue; seen.add(pk);
    const A = segs[i], B = segs[j]; const rx = A.b[0] - A.a[0], rz = A.b[1] - A.a[1], sx = B.b[0] - B.a[0], sz = B.b[1] - B.a[1]; const den = rx * sz - rz * sx;
    if (Math.abs(den) > 1e-9 && !(fly(A) || fly(B))) { const qx = B.a[0] - A.a[0], qz = B.a[1] - A.a[1]; const t = (qx * sz - qz * sx) / den, u = (qx * rz - qz * rx) / den; if (t > 0.001 && t < 0.999 && u > 0.001 && u < 0.999) { cuts[i].push(t); cuts[j].push(u); continue; } }
    // dangling end of one segment close to the interior of the other
    for (const [P, Q, qi] of [[A, B, j], [B, A, i]] as [RoadSegLike, RoadSegLike, number][]) for (const e of [P.a, P.b]) {
      if (Q.deck) continue; if ((ends.get(key(e[0], e[1])) ?? 0) > 1) continue; const dx = Q.b[0] - Q.a[0], dz = Q.b[1] - Q.a[1], l2 = dx * dx + dz * dz; if (!l2) continue;
      const t = ((e[0] - Q.a[0]) * dx + (e[1] - Q.a[1]) * dz) / l2; if (t <= 0.001 || t >= 0.999) continue; const px = Q.a[0] + t * dx, pz = Q.a[1] + t * dz; const d = Math.hypot(e[0] - px, e[1] - pz);
      if (d <= snap) { cuts[qi].push(t); if (d > 0.01) extra.push({ a: [e[0], e[1]], b: [px, pz], cls: P.cls, deck: P.deck }); } // always bridge: 0.5 m welding can still split a 0.2 m gap
    }
  }
  const out: RoadSegLike[] = [];
  segs.forEach((s, i) => { if (!cuts[i].length) { out.push(s); return; } const ts = [0, ...cuts[i].sort((x, y) => x - y), 1]; let prev: [number, number] = s.a; for (let k = 1; k < ts.length; k++) { const t = ts[k]; const p: [number, number] = k === ts.length - 1 ? s.b : [s.a[0] + (s.b[0] - s.a[0]) * t, s.a[1] + (s.b[1] - s.a[1]) * t]; if (Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 0.05) { out.push({ a: prev, b: p, cls: s.cls, oneway: s.oneway, deck: s.deck }); prev = p; } } });
  return out.concat(extra);
}

export function buildRoadGraph(segsRaw: RoadSegLike[]): RoadGraph {
  const segs = stitchRoads(segsRaw);
  const index = new Map<string, number>(); const pts: [number, number][] = []; const adj: RoadGraph["adj"] = []; const grid = new Map<string, number[]>();
  const node = (p: [number, number]) => { const k = key(p[0], p[1]); let i = index.get(k); if (i === undefined) { i = pts.length; index.set(k, i); pts.push([p[0], p[1]]); adj.push([]); const c = cell(p[0], p[1]); (grid.get(c) ?? grid.set(c, []).get(c)!).push(i); } return i; };
  for (const s of segs) { if (s.cls === "footway" || s.cls === "path" || s.cls === "steps") continue; const a = node(s.a), b = node(s.b); if (a === b) continue; const w = Math.hypot(s.a[0] - s.b[0], s.a[1] - s.b[1]); const up = s.deck ? { deck: true } : {}; adj[a].push({ to: b, w, ...up }); adj[b].push(s.oneway ? { to: a, w, back: true, ...up } : { to: a, w, ...up }); }
  // Label connected components so endpoints always snap onto the main network (OSM has many isolated stubs).
  const comp = new Int32Array(pts.length).fill(-1); const sizes: number[] = [];
  for (let i = 0; i < pts.length; i++) { if (comp[i] >= 0) continue; const id = sizes.length; let n = 0; const stack = [i]; comp[i] = id; while (stack.length) { const c = stack.pop()!; n++; for (const e of adj[c]) if (comp[e.to] < 0) { comp[e.to] = id; stack.push(e.to); } } sizes.push(n); }
  const main = sizes.indexOf(Math.max(...sizes, 0)); for (let i = 0; i < comp.length; i++) comp[i] = comp[i] === main ? 0 : comp[i] + 1;
  return { pts, adj, grid, comp };
}
export function nearestNode(g: RoadGraph, x: number, z: number, maxR = 900): number {
  let best = -1, bd = Infinity; const cx = Math.floor(x / 60), cz = Math.floor(z / 60);
  for (let r = 0; r * 60 <= maxR && best < 0; r++) for (let i = cx - r; i <= cx + r; i++) for (let j = cz - r; j <= cz + r; j++) { if (Math.max(Math.abs(i - cx), Math.abs(j - cz)) !== r) continue; for (const n of g.grid.get(`${i}:${j}`) ?? []) { if (!g.adj[n].length || g.comp[n] !== 0) continue; const d = Math.hypot(g.pts[n][0] - x, g.pts[n][1] - z); if (d < bd) { bd = d; best = n; } } }
  return best;
}
/** The sheets A* writes on, one set for each graph and used again by every search: a chase asks for several routes a second, and new maps for each were a megabyte of litter a time. */
interface Sheets { n: number; run: number; seen: Uint32Array; done: Uint32Array; cost: Float64Array; came: Int32Array; heapN: Int32Array; heapF: Float64Array; size: number }
const sheets = new WeakMap<RoadGraph, Sheets>();
function sheetsOf(g: RoadGraph): Sheets {
  let s = sheets.get(g); const n = g.pts.length; if (!s || s.n !== n) { s = { n, run: 0, seen: new Uint32Array(n), done: new Uint32Array(n), cost: new Float64Array(n), came: new Int32Array(n), heapN: new Int32Array(1024), heapF: new Float64Array(1024), size: 0 }; sheets.set(g, s); }
  if (++s.run >= 0xffffffff) { s.seen.fill(0); s.done.fill(0); s.run = 1; } s.size = 0; return s;
}
function put(s: Sheets, n: number, f: number) {
  if (s.size === s.heapN.length) { const a = new Int32Array(s.size * 2), b = new Float64Array(s.size * 2); a.set(s.heapN); b.set(s.heapF); s.heapN = a; s.heapF = b; }
  const N = s.heapN, F = s.heapF; let i = s.size++; while (i > 0) { const p = (i - 1) >> 1; if (F[p] <= f) break; N[i] = N[p]; F[i] = F[p]; i = p; } N[i] = n; F[i] = f;
}
function take(s: Sheets): number {
  const N = s.heapN, F = s.heapF, top = N[0], k = --s.size, n = N[k], f = F[k]; let i = 0; for (;;) { let m = i * 2 + 1; if (m >= k) break; if (m + 1 < k && F[m + 1] < F[m]) m++; if (F[m] >= f) break; N[i] = N[m]; F[i] = F[m]; i = m; } N[i] = n; F[i] = f; return top;
}
/** A* with a straight-line heuristic. Returns node indices or [] when unreachable. `wrong` is how much longer a metre against one-way traffic counts; nothing longer than `limit` metres is looked for. */
export function astar(g: RoadGraph, start: number, goal: number, maxVisits = 60000, wrong = 1, limit = Infinity): number[] {
  if (start < 0 || goal < 0) return []; if (start === goal) return [start];
  const s = sheetsOf(g), { run, seen, done, cost, came } = s, pts = g.pts, gx = pts[goal][0], gz = pts[goal][1]; let visits = 0;
  seen[start] = run; cost[start] = 0; came[start] = -1; put(s, start, Math.hypot(pts[start][0] - gx, pts[start][1] - gz));
  while (s.size && visits++ < maxVisits) {
    const cur = take(s); if (cur === goal) { const path: number[] = []; for (let c = cur; c >= 0; c = came[c]) path.push(c); return path.reverse(); }
    if (done[cur] === run) continue; done[cur] = run; const base = cost[cur], adj = g.adj[cur];
    for (let i = 0; i < adj.length; i++) { const e = adj[i], to = e.to, t = base + (e.back ? e.w * wrong : e.w); if (seen[to] === run && t >= cost[to]) continue; const f = t + Math.hypot(pts[to][0] - gx, pts[to][1] - gz); if (f > limit) continue; seen[to] = run; cost[to] = t; came[to] = cur; put(s, to, f); }
  }
  return [];
}
export interface Route { from: [number, number]; to: [number, number]; pts: [number, number][]; length: number; ok: boolean }
/** Route between two world points along roads; endpoints are joined to the nearest road node. Drivers keep to their own side of a divided road. With a `limit` a longer way round counts as none. */
export function route(g: RoadGraph, from: [number, number], to: [number, number], driving = false, limit = Infinity): Route {
  const a = nearestNode(g, from[0], from[1]), b = nearestNode(g, to[0], to[1]); const nodes = astar(g, a, b, 60000, driving ? 4 : 1, limit);
  if (!nodes.length) return { from, to, pts: [from, to], length: Math.hypot(to[0] - from[0], to[1] - from[1]), ok: false };
  const pts: [number, number][] = [from, ...nodes.map(n => g.pts[n]), to]; let length = 0; for (let i = 1; i < pts.length; i++) length += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return { from, to, pts, length, ok: true };
}
/** Every stretch of road of the main network, and which of them run through each square of a 60 m grid. */
interface Ways { list: { a: number; b: number; one: boolean; deck: boolean }[]; grid: Map<string, number[]> }
const ways = new WeakMap<RoadGraph, Ways>();
function waysOf(g: RoadGraph): Ways {
  let w = ways.get(g); if (w) return w; w = { list: [], grid: new Map() }; ways.set(g, w);
  g.adj.forEach((l, a) => { if (g.comp[a] !== 0) return; for (const e of l) { if (e.back) continue; const r = g.adj[e.to].find(q => q.to === a), one = !!r?.back; if (!one && a > e.to) continue; const i = w!.list.push({ a, b: e.to, one, deck: !!e.deck }) - 1, [ax, az] = g.pts[a], [bx, bz] = g.pts[e.to], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 20)); let was = ""; for (let k = 0; k <= n; k++) { const c = cell(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n); if (c === was) continue; was = c; const q = w!.grid.get(c); if (!q) w!.grid.set(c, [i]); else if (q[q.length - 1] !== i) q.push(i); } } }); return w;
}
interface Spot { way: number; d: number; x: number; z: number; /** Metres to either end. */ a: number; b: number }
/** The stretch of road somebody stands on or beside, and any other hardly further off. `up`: on a flyover, or under one; left out where there is none. */
function beside(g: RoadGraph, x: number, z: number, up?: boolean): Spot[] {
  const { list, grid } = waysOf(g), cx = Math.floor(x / 60), cz = Math.floor(z / 60), seen = new Set<number>(), out: Spot[] = []; let best = Infinity;
  for (let r = 0; r < 16 && (r - 1) * 60 < best; r++) for (let i = cx - r; i <= cx + r; i++) for (let j = cz - r; j <= cz + r; j++) { if (Math.max(Math.abs(i - cx), Math.abs(j - cz)) !== r) continue; for (const k of grid.get(`${i}:${j}`) ?? []) { if (seen.has(k)) continue; seen.add(k); if (up !== undefined && list[k].deck !== up) continue; const { a, b } = list[k], [ax, az] = g.pts[a], [bx, bz] = g.pts[b], dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1e-6, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (l * l))), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(px - x, pz - z); if (d < best) best = d; out.push({ way: k, d, x: px, z: pz, a: l * t, b: l * (1 - t) }); } }
  return out.filter(s => s.d < best + 3.5).sort((p, q) => p.d - q.d).slice(0, 4);
}
/**
 * The line painted on the road for the player. Unlike `route` it sets out from the very stretch of road she is on, on her side of the
 * divider and with the traffic, and not from the nearest crossing, which may lie behind her or beyond the barrier. `yaw` is where she is
 * heading: turning round in the road counts as thirty metres. `level` says for either end whether it is up on a flyover or beneath one.
 */
export function wayThere(g: RoadGraph, from: [number, number], to: [number, number], driving = false, yaw?: number, level: { from?: boolean; to?: boolean } = {}): Route {
  const { list } = waysOf(g), S = beside(g, from[0], from[1], level.from), E = beside(g, to[0], to[1], level.to), n = g.pts.length, wrong = driving ? 4 : 1; if (!S.length || !E.length) return route(g, from, to, driving);
  const cost = new Map<number, number>(), came = new Map<number, number>(), begin = new Map<number, Spot>(), done = new Set<number>(), heap: [number, number][] = [], h = (i: number) => (i === n ? 0 : Math.hypot(g.pts[i][0] - to[0], g.pts[i][1] - to[1])), put1 = (i: number, f: number) => { heap.push([i, f]); for (let k = heap.length - 1; k > 0; ) { const p = (k - 1) >> 1; if (heap[p][1] <= heap[k][1]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } }, take1 = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; for (let k = 0; ; ) { let m = 2 * k + 1; if (m >= heap.length) break; if (m + 1 < heap.length && heap[m + 1][1] < heap[m][1]) m++; if (heap[k][1] <= heap[m][1]) break; [heap[k], heap[m]] = [heap[m], heap[k]]; k = m; } } return top[0]; };
  const about = (w: number, forth: boolean) => { if (yaw === undefined) return 0; const [ax, az] = g.pts[list[w].a], [bx, bz] = g.pts[list[w].b], c = (Math.sin(yaw) * (bx - ax) + Math.cos(yaw) * (bz - az)) / (Math.hypot(bx - ax, bz - az) || 1); return (forth ? c : -c) < -0.3 ? 30 : 0; }, reach = (i: number, c: number, by: number, s?: Spot) => { if (c >= (cost.get(i) ?? Infinity)) return; cost.set(i, c); came.set(i, by); if (s) begin.set(i, s); else begin.delete(i); put1(i, c + h(i)); };
  let straight: { c: number; s: Spot; e: Spot } | null = null;
  for (const s of S) { const w = list[s.way], base = s.d * 2; reach(w.b, base + s.b + about(s.way, true), -1, s); reach(w.a, base + s.a * (w.one ? wrong : 1) + about(s.way, false), -1, s); for (const e of E) if (e.way === s.way) { const c = base + e.d * 2 + Math.abs(e.a - s.a) * (w.one && e.a < s.a ? wrong : 1) + about(s.way, e.a >= s.a); if (!straight || c < straight.c) straight = { c, s, e }; } }
  const last = new Map<number, { c: number; e: Spot }[]>(); for (const e of E) { const w = list[e.way]; for (const [i, c] of [[w.a, e.a], [w.b, e.b * (w.one ? wrong : 1)]] as const) (last.get(i) ?? last.set(i, []).get(i)!).push({ c: c + e.d * 2, e }); }
  let end: Spot | null = null, visits = 0; if (straight) cost.set(n, straight.c);
  while (heap.length && visits++ < 60000) { const i = take1(); if (i === n) break; if (done.has(i)) continue; done.add(i); const c = cost.get(i)!; if (c > (cost.get(n) ?? Infinity)) break; for (const q of last.get(i) ?? []) if (c + q.c < (cost.get(n) ?? Infinity)) { end = q.e; reach(n, c + q.c, i); } for (const e of g.adj[i]) if (!done.has(e.to)) reach(e.to, c + (e.back ? e.w * wrong : e.w), i); }
  if (!cost.has(n)) return route(g, from, to, driving); const mid: [number, number][] = []; let first: Spot | null = null; if (!end) { mid.push([straight!.e.x, straight!.e.z]); first = straight!.s; } else { mid.push([end.x, end.z]); for (let i = came.get(n)!; i >= 0; i = came.get(i)!) { mid.push(g.pts[i]); first = begin.get(i) ?? first; } }
  const pts: [number, number][] = [from]; for (const p of [[first!.x, first!.z] as [number, number], ...mid.reverse(), to]) if (Math.hypot(p[0] - pts[pts.length - 1][0], p[1] - pts[pts.length - 1][1]) > 0.6) pts.push(p); if (pts.length < 2) pts.push(to); let length = 0; for (let i = 1; i < pts.length; i++) length += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return { from, to, pts, length, ok: true };
}
/** Distance from a point to a polyline, and the index of the closest segment. */
export function offRoute(pts: [number, number][], x: number, z: number) {
  let best = Infinity, at = 0; for (let i = 0; i + 1 < pts.length; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1]; const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); const d = Math.hypot(x - ax - t * dx, z - az - t * dz); if (d < best) { best = d; at = i; } }
  return { dist: best, seg: at };
}
/** Remaining distance from the closest point on the route, and the next turn (≥35°) ahead. */
export function guidance(pts: [number, number][], x: number, z: number) {
  const { seg } = offRoute(pts, x, z); let remaining = Math.hypot(pts[seg + 1]?.[0] - x, pts[seg + 1]?.[1] - z) || 0;
  for (let i = seg + 1; i + 1 < pts.length; i++) remaining += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
  let along = Math.hypot(pts[seg + 1]?.[0] - x, pts[seg + 1]?.[1] - z) || 0;
  for (let i = seg + 1; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], [cx, cz] = pts[i + 1]; const ux = bx - ax, uz = bz - az, vx = cx - bx, vz = cz - bz;
    const lu = Math.hypot(ux, uz), lv = Math.hypot(vx, vz); if (lu < 0.5 || lv < 0.5) { along += lv; continue; }
    const ang = Math.acos(Math.max(-1, Math.min(1, (ux * vx + uz * vz) / (lu * lv))));
    if (ang > 0.61) { const cross = ux * vz - uz * vx; const l = Math.min(1, 18 / lv); return { remaining, turn: { in: along, dir: (cross > 0 ? "right" : "left") as "left" | "right", /** A spot a little way down the road one turns into. */ onto: [bx + vx * l, bz + vz * l] as [number, number] } }; }
    along += lv;
  }
  return { remaining, turn: undefined };
}
