/**
 * Divided roads. Where a one-way street has its opposite number close beside it, a divider runs between the two halves: a plain wall where
 * there is little room, a planted strip between striped barriers where there is more, as along The Mall. This says how far right of its own
 * middle each half can be driven on. Pure, tested in tests/dividers.test.ts.
 */
type P2 = [number, number];
export interface Half { id: number; w: number; oneway?: boolean; bridge?: boolean; name?: string; pts: P2[] }
export interface Share { /** Metres from this street's middle to the divider, on the driver's right. */ right: number; planted: boolean; /** Middle to middle. */ apart: number }
/** Half the width of a planted strip and of a plain wall, with a hand's breadth to spare. */
export const STRIP = 0.95, PLAIN = 0.36;
const CELL = 30, SIDE = 27;
export function dividers(roads: readonly Half[]): Map<number, Share> {
  const grid = new Map<string, { a: P2; tx: number; tz: number; l: number; road: Half }[]>(), out = new Map<number, Share>(), one = roads.filter(r => r.oneway && r.w >= 7 && !r.bridge);
  for (const r of one) for (let i = 0; i + 1 < r.pts.length; i++) { const a = r.pts[i], b = r.pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.1) continue; const e = { a, tx: (b[0] - a[0]) / l, tz: (b[1] - a[1]) / l, l, road: r }; for (let x = Math.floor((Math.min(a[0], b[0]) - SIDE) / CELL); x <= Math.floor((Math.max(a[0], b[0]) + SIDE) / CELL); x++) for (let z = Math.floor((Math.min(a[1], b[1]) - SIDE) / CELL); z <= Math.floor((Math.max(a[1], b[1]) + SIDE) / CELL); z++) { const k = x + "," + z, q = grid.get(k); if (q) q.push(e); else grid.set(k, [e]); } }
  for (const r of one) {
    const found: { d: number; w: number }[] = []; let n = 0; for (let i = 0; i + 1 < r.pts.length; i++) { const a = r.pts[i], b = r.pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.1) continue; const tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l;
      for (let s = Math.min(4, l / 2); s < l; s += 10) { n++; const x = a[0] + tx * s, z = a[1] + tz * s; let best: { d: number; w: number } | null = null; for (const e of grid.get(Math.floor(x / CELL) + "," + Math.floor(z / CELL)) ?? []) { if (e.road === r || tx * e.tx + tz * e.tz > -0.85) continue; const px = x - e.a[0], pz = z - e.a[1], t = px * e.tx + pz * e.tz; if (t < -1 || t > e.l + 1) continue; const d = (px - e.tx * t) * tz - (pz - e.tz * t) * tx; if (d > 3 && d < SIDE && (!best || d < best.d)) best = { d, w: e.road.w }; } if (best) found.push(best); } }
    if (!n || found.length < n * 0.35) continue; found.sort((p, q) => p.d - q.d); const m = found[found.length >> 1], half = r.w / 2; if (m.d - half - m.w / 2 >= 2.6) continue; const planted = m.d >= 9 && r.w >= 9; out.set(r.id, { right: Math.min(half, Math.max(2.4, m.d / 2 - (planted ? STRIP : PLAIN))), planted, apart: m.d });
  }
  return out;
}
/** Lanes that fit between the kerb and the divider. */
export const lanesIn = (w: number, right: number) => Math.max(1, Math.round((w / 2 + right - 0.4) / 3.35));
