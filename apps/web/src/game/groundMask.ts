/**
 * What the ground is made of, tile by tile: how far each spot lies inside a carriageway or a footpath, where parks are, and where there is
 * water, a building or a railway. Worked out as true distances, so the shader can cut clean kerbs and ragged tarmac edges from a small
 * image. Plain arithmetic; runs in the map worker.
 */
export const TILE = 250;
export interface MaskRoad { w: number; pw?: number; cls: string; pts: [number, number][] }
type P2 = [number, number];
/** Metres inside the kerb and the value stored there; 0.5 is the kerb itself. */
const STEPS: [number, number][] = [[-1.75, 0], [-1.3, 0.12], [-0.85, 0.25], [-0.4, 0.38], [0, 0.5], [0.45, 0.63], [0.95, 0.75], [1.6, 0.88], [2.4, 1]];
const LOOK = (() => { const t = new Uint8Array(420); for (let i = 0; i < t.length; i++) { const d = i / 100 - 1.75; let k = 0; while (k < STEPS.length - 2 && d > STEPS[k + 1][0]) k++; const [a, u] = STEPS[k], [b, v] = STEPS[k + 1]; t[i] = Math.round(Math.max(0, Math.min(1, u + ((v - u) * (d - a)) / (b - a))) * 255); } return t; })();
const value = (inside: number) => (inside <= -1.75 ? 0 : LOOK[Math.min(LOOK.length - 1, Math.floor((inside + 1.75) * 100))]);
/** Stored in the alpha channel. */
export const GROUND = { water: 0, building: 160, track: 200, open: 255 } as const;

/** Red: into the carriageway. Green: into the footpath. Blue: parkland. Alpha: see GROUND. */
export function paintMask(size: number, x0: number, z0: number, roads: MaskRoad[], parks: P2[][], water: P2[][], buildings: { pts: P2[] }[], rails: P2[][]): Uint8Array {
  const out = new Uint8Array(size * size * 4), k = size / TILE, red = new Float32Array(size * size).fill(-9), green = new Float32Array(size * size).fill(-9); for (let i = 3; i < out.length; i += 4) out[i] = GROUND.open;
  /** Largest distance inside a band of half width `half` round a line. */
  const band = (into: Float32Array, a: P2, b: P2, half: number) => {
    const m = half + 1.8, i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - m - x0) * k)), i1 = Math.min(size - 1, Math.ceil((Math.max(a[0], b[0]) + m - x0) * k)), j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - m - z0) * k)), j1 = Math.min(size - 1, Math.ceil((Math.max(a[1], b[1]) + m - z0) * k)); if (i0 > i1 || j0 > j1) return;
    const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1; for (let j = j0; j <= j1; j++) { const pz = z0 + (j + 0.5) / k - a[1]; for (let i = i0; i <= i1; i++) { const px = x0 + (i + 0.5) / k - a[0], t = Math.max(0, Math.min(1, (px * dx + pz * dz) / l2)), ox = px - dx * t, oz = pz - dz * t, d2 = ox * ox + oz * oz; if (d2 > m * m) continue; const d = half - Math.sqrt(d2), o = j * size + i; if (d > into[o]) into[o] = d; } }
  };
  for (const r of roads) { const pave = r.cls === "service" ? 0 : (r.pw ?? 2.2); for (let i = 0; i + 1 < r.pts.length; i++) { band(red, r.pts[i], r.pts[i + 1], r.w / 2); if (pave > 0.3) band(green, r.pts[i], r.pts[i + 1], r.w / 2 + pave); } }
  /** Runs `hit` on every pixel whose middle lies inside a polygon. */
  const fill = (p: P2[], hit: (o: number) => void) => {
    let lo = Infinity, hi = -Infinity; for (const q of p) { lo = Math.min(lo, q[1]); hi = Math.max(hi, q[1]); } const cut: number[] = [];
    for (let j = Math.max(0, Math.floor((lo - z0) * k)); j <= Math.min(size - 1, Math.ceil((hi - z0) * k)); j++) { const z = z0 + (j + 0.5) / k; cut.length = 0; for (let i = 0, q = p.length - 1; i < p.length; q = i++) if (p[i][1] > z !== p[q][1] > z) cut.push(p[i][0] + ((p[q][0] - p[i][0]) * (z - p[i][1])) / (p[q][1] - p[i][1])); cut.sort((a, b) => a - b);
      for (let c = 0; c + 1 < cut.length; c += 2) for (let i = Math.max(0, Math.ceil((cut[c] - x0) * k - 0.5)); i <= Math.min(size - 1, Math.floor((cut[c + 1] - x0) * k - 0.5)); i++) hit(j * size + i); }
  };
  for (const p of parks) fill(p, o => { out[o * 4 + 2] = 255; }); for (const b of buildings) fill(b.pts, o => { out[o * 4 + 3] = GROUND.building; });
  const rail = new Float32Array(size * size).fill(-9); for (const p of rails) for (let i = 0; i + 1 < p.length; i++) band(rail, p[i], p[i + 1], 2.6);
  for (let o = 0; o < red.length; o++) { out[o * 4] = value(red[o]); out[o * 4 + 1] = value(green[o]); if (rail[o] > 0) out[o * 4 + 3] = GROUND.track; } for (const p of water) fill(p, o => { out[o * 4 + 3] = GROUND.water; });
  return out;
}
