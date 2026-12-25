/** Is there water here? Looks up the mapped river and lakes. */
import { drawableWater, getGeo, roadsVersion } from "./roads";

type Pool = { pts: [number, number][]; x0: number; x1: number; z0: number; z1: number; river: boolean };
let pools: Pool[] = [], seen = -1;
function load() { const v = roadsVersion(); if (v === seen) return pools; seen = v; pools = drawableWater(getGeo()).filter(w => w.pts.length > 3).map(w => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const p of w.pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); } return { pts: w.pts, x0, x1, z0, z1, river: w.name === "Ganga" }; }); return pools; }
/** The piece of water at a point, or null on land. */
export function waterAt(x: number, z: number): Pool | null {
  for (const w of load()) { if (x < w.x0 || x > w.x1 || z < w.z0 || z > w.z1) continue; let c = false; const p = w.pts; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; if (c) return w; } return null;
}
