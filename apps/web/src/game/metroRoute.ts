/** The line of the metro: the middle of its two mapped tracks, with the height of the rails along it. */
import { along, lineOf, nearestOn, type Line, type P2 } from "./railTraffic";

/** Rail level of the viaduct (m), and the platform and concourse floors. */
export const LEVEL = { rail: 11.2, platform: 12.3, concourse: 6.0 };

/** The middle of the double track, cut from the two mapped ones, with the height of the rails along it. */
export interface Route { line: Line; /** Distance at which the line reaches the tunnel mouth. */ portal: number; height: (s: number) => number }
export function metroRoute(ways: { id: number; pts: P2[]; bridge: boolean; tunnel: boolean }[]): Route | null {
  const over = ways.filter(w => !w.tunnel && w.pts.length > 1), long = over.filter(w => w.bridge).sort((a, b) => lineOf(b.pts).length - lineOf(a.pts).length)[0]; if (!long) return null; let pts = long.pts.slice(); if (pts[0][0] > pts[pts.length - 1][0]) pts.reverse(); const used = new Set([long.id]);
  for (let guard = 0; guard < 20; guard++) { const e = pts[pts.length - 1], w = over.find(o => !used.has(o.id) && [o.pts[0], o.pts[o.pts.length - 1]].some(q => Math.hypot(q[0] - e[0], q[1] - e[1]) < 1.6)); if (!w) break; used.add(w.id); const a = w.pts[0], fwd = Math.hypot(a[0] - e[0], a[1] - e[1]) < 1.6 ? w.pts : w.pts.slice().reverse(); pts = pts.concat(fwd.slice(1)); }
  const one = lineOf(pts), others = over.filter(o => !used.has(o.id)).map(o => lineOf(o.pts)), mid: P2[] = []; for (let s = 0; s <= one.length; s += 12) { const p = along(one, Math.min(one.length, s)); let best = { d: 6, x: p.x, z: p.z }; for (const o of others) { const n = nearestOn(o, p.x, p.z); if (n.d < best.d) { const q = along(o, n.s); best = { d: n.d, x: q.x, z: q.z }; } } mid.push([(p.x + best.x) / 2, (p.z + best.z) / 2]); }
  const line = lineOf(mid), portal = line.length - 62, foot = portal - 40; return { line, portal, height: s => { const t = Math.max(0, Math.min(1, (foot - s) / 400)); return 0.5 + (LEVEL.rail - 0.5) * t * t * (3 - 2 * t); } };
}
