/**
 * Where the things of yardModels.ts stand: one try per seven-metre square of open ground, always the same for the same square, never on a
 * street, a railway, a park, water or a spot the story uses. Beside a wall go things people keep by a wall; in the open, the rest.
 */
import { civicZones } from "./civicSites";
import { wallGap } from "./kerb";
import { clearZones } from "@kanpurverse/shared";
import { clearOfParkedVehicles, clearOfReserved, distToRoad } from "./propPlacement";
import { rnd } from "./cityBlocks";
import { getGeo, insideBuilding, roadsNear, roadsVersion } from "./roads";
import { waterAt } from "./waterMap";
import { RESERVED } from "./landmarkSites";

export interface Yard { name: string; x: number; z: number; yaw: number }
type P2 = [number, number];
const CIVIC_ZONES = civicZones();
/** Side of the squares (m). */
export const YARD_CELL = 7;
const CELL = YARD_CELL, BY_WALL = ["bikeBlack", "bikeRed", "scooterGrey", "bikeBlue", "scooterMaroon", "cruiser", "drums", "bricks", "pots", "cot", "crates", "sacks", "wood", "bed", "bikeBlack"], OPEN = ["washingA", "sand", "washingB", "cart", "rubbish", "cot", "bricks", "sand", "washingA", "rubbish"];
/** Half depth of the things that stand with their back to the wall, and of those that stand along it. */
const DEEP: Record<string, number> = { drums: 0.36, bricks: 0.34, pots: 0.36, crates: 0.26, sacks: 0.5, wood: 0.5 };

interface Shape { pts: P2[]; x0: number; x1: number; z0: number; z1: number }
let shapes: { parks: Shape[]; rails: Shape[] } = { parks: [], rails: [] }, seen = -1;
const framed = (pts: P2[], m = 0): Shape => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); } return { pts, x0: x0 - m, x1: x1 + m, z0: z0 - m, z1: z1 + m }; };
function mapped() { const v = roadsVersion(); if (v !== seen) { seen = v; const g = getGeo(); shapes = { parks: (g?.parks ?? []).filter(p => p.pts.length > 3).map(p => framed(p.pts)), rails: [...(g?.rails ?? []), ...(g?.platforms ?? [])].filter(r => r.pts.length > 1).map(r => framed(r.pts, 6)) }; } return shapes; }
const within = (x: number, z: number, s: Shape) => { if (x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) return false; let c = false; const p = s.pts; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
const beside = (x: number, z: number, s: Shape, r: number) => { if (x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) return false; for (let i = 0; i + 1 < s.pts.length; i++) if (distToRoad(x, z, { a: s.pts[i], b: s.pts[i + 1], w: 0 }) < r) return true; return false; };

/** Nothing of radius `r` here would stand in anybody's way. `kerb` is how far from the carriageway it has to be. */
function free(x: number, z: number, r: number, kerb: number) {
  for (const s of roadsNear(x, z, 30)) { const d = distToRoad(x, z, s) - s.w / 2; if (d < kerb + r || (s.cls !== "service" && s.cls !== "pedestrian" && Math.abs(d - wallGap(s) - 0.1) < r + 0.35)) return false; } const m = mapped(); // clear of the street, and of the compound walls behind its footpath
  return !insideBuilding(x, z, Math.min(3, r)) && !waterAt(x, z) && clearOfReserved(x, z, r) && clearOfParkedVehicles(x, z, r, 1.2) && !clearZones().some(c => Math.hypot(c.x - x, c.z - z) < Math.min(c.r, 16) + r) && !RESERVED.some(c => Math.hypot(c.x - x, c.z - z) < c.r + r + 2) && !CIVIC_ZONES.some(c => Math.hypot(c.x - x, c.z - z) < c.r + r + 1) && !m.parks.some(p => within(x, z, p)) && !m.rails.some(s => beside(x, z, s, 5 + r));
}
/** What stands in one square, if anything. */
export function yardIn(i: number, j: number): Yard | null {
  if (rnd(i, j, 71) > 0.62) return null; let x = (i + 0.2 + 0.6 * rnd(i, j, 72)) * CELL, z = (j + 0.2 + 0.6 * rnd(i, j, 73)) * CELL; if (insideBuilding(x, z, 0.3)) return null; const pick = rnd(i, j, 74);
  // which way the nearest wall lies
  let wx = 0, wz = 0; if (insideBuilding(x, z, 2.6)) for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; for (const d of [1.2, 2.4]) if (insideBuilding(x + Math.cos(a) * d, z + Math.sin(a) * d)) { wx += Math.cos(a) / d; wz += Math.sin(a) / d; } }
  const l = Math.hypot(wx, wz); if (l > 0.25) {
    wx /= l; wz /= l; const name = BY_WALL[Math.floor(pick * BY_WALL.length)], deep = DEEP[name], two = /^(bike|scoot|cruis)/.test(name), gap = deep ?? (two ? 1.12 : 0.62); let k = 0; while (k < 22 && !insideBuilding(x + wx * 0.12, z + wz * 0.12, gap)) { x += wx * 0.12; z += wz * 0.12; k++; } while (k > 0 && insideBuilding(x, z, gap)) { x -= wx * 0.06; z -= wz * 0.06; k--; }
    if (!free(x, z, Math.max(0.3, gap - 0.1), two ? 0.5 : 2.6)) return null; const face = Math.atan2(-wx, -wz); return { name, x, z, yaw: deep !== undefined ? face : two ? face + Math.PI + (rnd(i, j, 75) - 0.5) * 0.5 : face + Math.PI / 2 };
  }
  if (rnd(i, j, 76) > 0.36) return null; const name = OPEN[Math.floor(pick * OPEN.length)], r = name.startsWith("washing") ? 2.1 : name === "sand" || name === "cart" ? 1.5 : 1.1; return free(x, z, r, 3.4) ? { name, x, z, yaw: rnd(i, j, 77) * Math.PI * 2 } : null;
}
/** Everything within `r` metres. */
export function yardsNear(x: number, z: number, r: number): Yard[] {
  const out: Yard[] = [], n = Math.ceil(r / CELL), a = Math.floor(x / CELL), b = Math.floor(z / CELL); for (let i = a - n; i <= a + n; i++) for (let j = b - n; j <= b + n; j++) { if (Math.hypot((i + 0.5) * CELL - x, (j + 0.5) * CELL - z) > r) continue; const y = yardIn(i, j); if (y) out.push(y); } return out;
}
