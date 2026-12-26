/**
 * One 250 m tile of Kanpur worked out as plain arrays: the ground mask, walls, windows, shop signs, kerbs, track, trees, and what people and
 * vehicles bump into. Nothing here draws or touches the page, so it runs in a worker (city.worker.ts) while the game keeps its frame rate.
 */
import { boards } from "./roadSigns";
import * as THREE from "three";
import { clearZones, treeSites, SPECIES_LIST, type TreeSite } from "@kanpurverse/shared";
import { buildBlocks, enclose, shopBehind, StreetIndex, type ClearSpot, type Outline, type Parts, type Soup, type TileBlocks } from "./cityBlocks";
import { buildBank, buildPlatform, isDeck, StreetNetwork, tileOf, type Paint, type StreetRoad } from "./cityStreets";
import { frontage } from "./frontage";
import { paintMask, TILE } from "./groundMask";
import { MODELLED, RESERVED } from "./landmarkSites";
import { PLANTED } from "./gardens";
import { civicZones } from "./civicSites";
import { south } from "./mallModel";
import { metroPlan, metroZones, taken } from "./metroPlan";
import { buffersOf, bytesOfColours, pack, type Packed } from "./packing";
import { drawableWater, getRoads, insideBuilding, type GeoData } from "./roads";
import { stallAt } from "./propPlacement";

type P2 = [number, number];
interface TileSource { key: string; x0: number; z0: number; outlines: Outline[]; parks: P2[][]; water: P2[][]; lakes: P2[][]; platforms: P2[][]; rails: P2[][] }
/** Many copies of one small part: a 4x4 matrix and a colour each. */
export interface PackedParts { count: number; matrix: Float32Array; colour: Uint8Array }
/** `x, z, height scale, seed 0..1, species` for every tree. */
export const TREE_STRIDE = 5;
export type Slot = "walls" | "openings" | "roofs" | "signs" | "marks" | "kerbs" | "ballast" | "steel" | "platforms" | "bank";
export interface TileData {
  key: string; x0: number; z0: number; mask: { data: Uint8Array; size: number };
  parts: [Slot, Packed][]; lakes: Packed[]; trees: Float32Array; /** `x, z, bearing of the road` for every lamp post in a planted divider. */ posts: Float32Array;
  /** `x, z, yaw, seed` for every two-wheeler parked outside a shop, and for everyone buying something in one (frontage.ts). */ bikes: Float32Array; buyers: Float32Array;
  /** Triangles people and vehicles stand on or hit, in 62.5 m squares so each piece is quick to add. */ hull: { x: number; z: number; tris: Float32Array }[];
  /** Only for tiles close by: sills, sunshades, railings, tanks, in the same squares, so those out of sight can be left undrawn. */ detail: { squares: DetailSquare[]; sleepers: Packed | null } | null;
}
export interface DetailSquare { x: number; z: number; boxes: PackedParts | null; rails: PackedParts | null; tanks: PackedParts | null }
export interface CityWorld { geo: GeoData; get: (k: string) => TileSource; net: StreetNetwork; streets: StreetIndex; clear: ClearSpot[]; trees: Map<string, TreeSite[]>; posts: Map<string, { x: number; z: number; yaw: number }[]>; around: (k: string) => StreetRoad[] }

const crosses = (x: number, z: number, p: P2[]) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
const nearLine = (x: number, z: number, p: P2[], r: number) => { for (let i = 0; i + 1 < p.length; i++) { const dx = p[i + 1][0] - p[i][0], dz = p[i + 1][1] - p[i][1], t = Math.max(0, Math.min(1, ((x - p[i][0]) * dx + (z - p[i][1]) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - p[i][0] - dx * t, z - p[i][1] - dz * t) < r) return true; } return false; };
const boxOf = (p: P2[]) => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const q of p) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); } return { x0, x1, z0, z1 }; };
/** Trees set where the real ones stand: palms before Z Square, the old banyan by the metro. */
const SPECIMENS: { x: number; z: number; species: TreeSite["species"]; scale: number }[] = [...[45, 53, 61, 69, 77, 85, 93].map((s, i) => { const p = south(s, 0, 10.6); return { x: p[0], z: p[2], species: "palm" as const, scale: 0.86 + (i % 3) * 0.09 }; }), ...[4, 13, 21].map((s, i) => { const p = south(s, 0, 11.4); return { x: p[0], z: p[2], species: "palm" as const, scale: 0.62 + (i % 2) * 0.12 }; }), { x: 479.5, z: -290.5, species: "banyan", scale: 1.22 }, { x: 516.5, z: -264, species: "neem", scale: 1.3 }, ...PLANTED];
/** Every place the street builder, the trees and the stalls must leave alone. */
export function clearSpots(geo: GeoData): ClearSpot[] {
  const clear = clearZones().map(z => ({ x: z.x, z: z.z, r: z.hard ? z.r : Math.min(z.r, 4) })); for (const s of geo.stations) if (s.name === "Kanpur Central") clear.push({ x: s.p[0] + 14, z: s.p[1] + 4, r: 24 }); clear.push(...RESERVED, ...civicZones(), ...metroZones(metroPlan(geo, taken))); return clear;
}
/** Files the whole map by tile. Done once. */
export function cityWorld(geo: GeoData): CityWorld {
  const sources = new Map<string, TileSource>(), get = (k: string) => { let t = sources.get(k); if (!t) { const [a, b] = k.split(",").map(Number); t = { key: k, x0: a * TILE, z0: b * TILE, outlines: [], parks: [], water: [], lakes: [], platforms: [], rails: [] }; sources.set(k, t); } return t; };
  const mid = (p: P2[]) => { let x = 0, z = 0; for (const q of p) { x += q[0] / p.length; z += q[1] / p.length; } return tileOf(x, z); };
  const over = (p: P2[]) => { const b = boxOf(p), out: string[] = []; for (let i = Math.floor(Math.max(b.x0, -6000) / TILE); i <= Math.floor(Math.min(b.x1, 6000) / TILE); i++) for (let j = Math.floor(Math.max(b.z0, -6000) / TILE); j <= Math.floor(Math.min(b.z1, 6000) / TILE); j++) out.push(i + "," + j); return out; };
  // Platform roofs and standing trains were traced from the air as if they were houses: leave out anything lying across the rails or a platform.
  const track = new Set<string>(); for (const r of geo.rails) for (let i = 0; i + 1 < r.pts.length; i++) { const [a, b] = [r.pts[i], r.pts[i + 1]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2); for (let k = 0; k <= n; k++) track.add(Math.round((a[0] + ((b[0] - a[0]) * k) / n) / 3) + "," + Math.round((a[1] + ((b[1] - a[1]) * k) / n) / 3)); }
  // most houses are nowhere near a railway: forty-metre squares with rails or a platform in them say which need a closer look
  const COARSE = 40, busy = new Set<number>(), square = (x: number, z: number) => Math.floor(x / COARSE) * 4096 + Math.floor(z / COARSE); for (const r of geo.rails) for (let i = 0; i + 1 < r.pts.length; i++) { const [a, b] = [r.pts[i], r.pts[i + 1]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 10); for (let k = 0; k <= n; k++) { const x = a[0] + ((b[0] - a[0]) * k) / n, z = a[1] + ((b[1] - a[1]) * k) / n; for (const [p, q] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) busy.add(square(x + p, z + q)); } }
  for (const p of geo.platforms) { const b = boxOf(p.pts); for (let x = Math.floor((b.x0 - 3) / COARSE); x <= Math.floor((b.x1 + 3) / COARSE); x++) for (let z = Math.floor((b.z0 - 3) / COARSE); z <= Math.floor((b.z1 + 3) / COARSE); z++) busy.add(x * 4096 + z); }
  const nearRail = (b: ReturnType<typeof boxOf>) => { for (let x = Math.floor(b.x0 / COARSE); x <= Math.floor(b.x1 / COARSE); x++) for (let z = Math.floor(b.z0 / COARSE); z <= Math.floor(b.z1 / COARSE); z++) if (busy.has(x * 4096 + z)) return true; return false; };
  const onTrack = (p: P2[]) => { const b = boxOf(p); if (!nearRail(b)) return false; let cells = 0, hits = 0; for (let x = b.x0 + 1; x < b.x1; x += 3) for (let z = b.z0 + 1; z < b.z1; z += 3) { if (!crosses(x, z, p)) continue; cells++; if (track.has(Math.round(x / 3) + "," + Math.round(z / 3)) || geo.platforms.some(q => q.pts.length > 3 && Math.hypot(q.pts[0][0] - x, q.pts[0][1] - z) < 900 && crosses(x, z, q.pts))) hits++; } return hits > Math.max(1, cells * 0.07); };
  for (const b of geo.buildings) if (b.pts.length > 3 && !MODELLED.has(b.name ?? "") && b.kind !== "train_station" && b.kind !== "roof" && b.kind !== "stadium") get(mid(b.pts)).outlines.push(b); for (const b of geo.outlines ?? []) if (!onTrack(b.pts)) get(mid(b.pts)).outlines.push(b);
  for (const p of geo.parks) for (const k of over(p.pts)) get(k).parks.push(p.pts); for (const p of geo.platforms) get(mid(p.pts)).platforms.push(p.pts); for (const r of geo.rails) for (const k of over(r.pts)) get(k).rails.push(r.pts);
  for (const w of drawableWater(geo)) if (w.pts.length > 3) { for (const k of over(w.pts)) get(k).water.push(w.pts); if (w.name !== "Ganga") get(mid(w.pts)).lakes.push(w.pts); }
  const net = new StreetNetwork(geo.roads, geo.rails), streets = new StreetIndex(geo.roads), clear = clearSpots(geo);
  // no tree where a cart stands
  const cellOf = (x: number, z: number) => Math.floor(x / 12) + "," + Math.floor(z / 12), stood = new Map<string, P2[]>(); for (const r of getRoads()) if (r.len > 18 && r.cls !== "service") for (let d = 22; d < r.len; d += 44) { const t = stallAt(r, d); if (t) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = cellOf(t.p[0] + i * 12, t.p[1] + j * 12), l = stood.get(k); if (l) l.push(t.p); else stood.set(k, [t.p]); } }
  const trees = new Map<string, TreeSite[]>(); for (const s of treeSites({ roads: geo.roads, buildings: [...geo.buildings, ...(geo.outlines ?? [])], rails: geo.rails, water: geo.water, parks: geo.parks, avoid: [...clear.map(c => ({ ...c, r: c.r + 1 })), ...boards(geo.roads).flatMap(b => [1, 9, 17].map(d => ({ x: b.p[0] + Math.sin(b.yaw) * d, z: b.p[1] + Math.cos(b.yaw) * d, r: 3 })))], yards: { x0: -5500, z0: -4700, x1: 2480, z1: 2660 } }, 1)) { if (stood.has(cellOf(s.x, s.z)) && stood.get(cellOf(s.x, s.z))!.some(q => Math.hypot(q[0] - s.x, q[1] - s.z) < 2.2)) continue; const k = tileOf(s.x, s.z), l = trees.get(k); if (l) l.push(s); else trees.set(k, [s]); }
  const green = net.planting(geo.roads), posts: CityWorld["posts"] = new Map(), file = <T extends { x: number; z: number }>(m: Map<string, T[]>, o: T) => { const k = tileOf(o.x, o.z), l = m.get(k); if (l) l.push(o); else m.set(k, [o]); };
  for (const s of green.shrubs) file(trees, { x: s.x, z: s.z, species: "hedge", seed: s.seed * 7919, scale: 0.86 + (s.seed % 31) / 90, where: "road" }); for (const p of green.posts) file(posts, p); for (const s of SPECIMENS) file(trees, { x: s.x, z: s.z, species: s.species, seed: Math.round(s.x * 131 + s.z * 17) + 90000, scale: s.scale, where: "park" });
  const around = (k: string) => { const [a, b] = k.split(",").map(Number), seen = new Set<StreetRoad>(); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const r of net.roadsIn(a + i + "," + (b + j))) if (!isDeck(r)) seen.add(r); return [...seen]; };
  return { geo, get, net, streets, clear, trees, posts, around };
}

const soup = (s: Soup) => pack(s.pos, s.nor, s.idx, { half: { uv: [s.uv, 2], aFace: [s.face, 4] }, paint: { aTint: s.tint } });
const roof = (s: Soup) => pack(s.pos, s.nor, s.idx, { full: { uv: [s.uv, 2] }, paint: { color: s.tint } });
const sign = (s: Soup) => pack(s.pos, s.nor, s.idx, { full: { uv: [s.uv, 2] } });
const paint = (p: Paint) => pack(p.pos, p.nor, p.idx, { paint: { color: p.col } });
const SQUARES = 4;
/** Small parts filed by the square they stand in. */
function partSquares(lists: { boxes: Parts; rails: Parts; tanks: Parts }, x0: number, z0: number): DetailSquare[] {
  const side = TILE / SQUARES, slot = (v: number, o: number) => Math.max(0, Math.min(SQUARES - 1, Math.floor((v - o) / side))), out = Array.from({ length: SQUARES * SQUARES }, (_, i): DetailSquare => ({ x: x0 + ((i % SQUARES) + 0.5) * side, z: z0 + (Math.floor(i / SQUARES) + 0.5) * side, boxes: null, rails: null, tanks: null }));
  for (const kind of ["boxes", "rails", "tanks"] as const) { const p = lists[kind], bins = out.map((): number[] => []); for (let i = 0; i < p.count; i++) bins[slot(p.m[i * 16 + 12], x0) + slot(p.m[i * 16 + 14], z0) * SQUARES].push(i); bins.forEach((bin, q) => { if (!bin.length) return; const matrix = new Float32Array(bin.length * 16), tint: number[] = []; bin.forEach((i, k) => { for (let c = 0; c < 16; c++) matrix[k * 16 + c] = p.m[i * 16 + c]; tint.push(p.c[i * 3], p.c[i * 3 + 1], p.c[i * 3 + 2]); }); out[q][kind] = { count: bin.length, matrix, colour: bytesOfColours(tint) }; }); }
  return out.filter(q => q.boxes || q.rails || q.tanks);
}
/** Triangles filed by the square their middle lies in. */
function squares(list: number[], x0: number, z0: number) {
  const n = SQUARES, side = TILE / n, bins = Array.from({ length: n * n }, (): number[] => []); for (let i = 0; i < list.length; i += 9) { const x = (list[i] + list[i + 3] + list[i + 6]) / 3, z = (list[i + 2] + list[i + 5] + list[i + 8]) / 3, a = Math.max(0, Math.min(n - 1, Math.floor((x - x0) / side))), b = Math.max(0, Math.min(n - 1, Math.floor((z - z0) / side))); const bin = bins[a + b * n]; for (let k = 0; k < 9; k++) bin.push(list[i + k]); }
  return bins.flatMap((b, i) => (b.length ? [{ x: x0 + ((i % n) + 0.5) * side, z: z0 + (Math.floor(i / n) + 0.5) * side, tris: Float32Array.from(b) }] : []));
}
/** Everything about one tile. `close` adds balconies, sunshades, coolers and roof clutter; `size` is the ground mask in pixels. */
export function buildTile(world: CityWorld, key: string, close: boolean, size: number): TileData {
  const src = world.get(key), { x0, z0 } = src, roads = world.net.roadsIn(key).filter(r => !isDeck(r)), lines = world.net.tile(key), solid: number[] = [], out: TileData["parts"] = [], add = (slot: Slot, p: Packed | null) => { if (p) out.push([slot, p]); };
  if (lines) { add("marks", paint(lines.marks)); add("kerbs", paint(lines.kerbs)); add("ballast", paint(lines.ballast)); add("steel", paint(lines.steel)); for (const v of lines.solid) solid.push(v); }
  const lakes: Packed[] = []; for (const p of src.lakes) { const flat = THREE.ShapeUtils.triangulateShape(p.map(q => new THREE.Vector2(q[0], -q[1])), []), pos = p.flatMap(q => [q[0], -0.5, q[1]]), nor = p.flatMap(() => [0, 1, 0]), idx = flat.flatMap(([a, b, c]) => { const up = (p[b][0] - p[a][0]) * (p[c][1] - p[a][1]) - (p[b][1] - p[a][1]) * (p[c][0] - p[a][0]); return up > 0 ? [a, c, b] : [a, b, c]; }), sheet = pack(pos, nor, idx); if (sheet) lakes.push(sheet); const b = buildBank(p, 1.1, (x, z) => RESERVED.some(r => Math.hypot(r.x - x, r.z - z) < r.r + 6)); add("bank", paint(b.paint)); for (const v of b.solid) solid.push(v); }
  for (const p of src.platforms) { const s = buildPlatform(p); add("platforms", paint(s.paint)); for (const v of s.solid) solid.push(v); }
  const build = (list: Outline[], only = false): TileBlocks => { const work = buildBlocks(list, world.streets, world.clear, only, src.parks); let r = work.next(); while (!r.done) r = work.next(); return r.value; }, blocks = build(src.outlines);
  const [ka, kb] = key.split(",").map(Number), next = [-1, 0, 1].flatMap(i => [-1, 0, 1].flatMap(j => (i || j ? world.get(ka + i + "," + (kb + j)).outlines : []))).filter(b => { const e = boxOf(b.pts); return e.x1 > x0 - 14 && e.x0 < x0 + TILE + 14 && e.z1 > z0 - 14 && e.z0 < z0 + TILE + 14; });
  const shopped = shopBehind([...blocks.fronts, ...build(next, true).fronts]);
  const spots = world.clear.filter(c => c.x > x0 - 80 && c.x < x0 + TILE + 80 && c.z > z0 - 80 && c.z < z0 + TILE + 80); for (const _ of enclose(blocks, roads, x0, z0, TILE, (x, z, road) => !shopped(x, z) && !insideBuilding(x, z, 0.9) && !world.net.footed(x, z, road as StreetRoad) && !spots.some(c => Math.hypot(c.x - x, c.z - z) < c.r + 5) && !src.water.some(w => crosses(x, z, w)) && !src.rails.some(p => nearLine(x, z, p, 5)))) void _;
  add("walls", soup(blocks.walls)); add("openings", soup(blocks.openings)); add("roofs", roof(blocks.roofs)); add("signs", sign(blocks.signs));
  const wood = world.trees.get(key) ?? [], trees = new Float32Array(wood.length * TREE_STRIDE); wood.forEach((s, i) => trees.set([s.x, s.z, s.scale, (s.seed % 9973) / 9973, SPECIES_LIST.indexOf(s.species)], i * TREE_STRIDE));
  const posts = Float32Array.from((world.posts.get(key) ?? []).flatMap(p => [p.x, p.z, p.yaw])), front = frontage(blocks.units, { x: x0, z: z0, size: TILE }, [...wood.map(t => ({ x: t.x, z: t.z, r: t.species === "hedge" ? 0.6 : 0.45 })), ...spots.map(c => ({ x: c.x, z: c.z, r: c.r }))]);
  return { key, x0, z0, posts, bikes: Float32Array.from(front.bikes), buyers: Float32Array.from(front.buyers), mask: { data: paintMask(size, x0, z0, world.around(key), src.parks, src.water, src.outlines, src.rails), size }, parts: out, lakes, trees, hull: squares([...blocks.hull, ...solid], x0, z0), detail: close ? { squares: partSquares(blocks, x0, z0), sleepers: lines ? paint(lines.sleepers) : null } : null };
}
/** What can be handed over to the page without copying. */
export const cargoOf = (t: TileData): ArrayBuffer[] => [t.mask.data.buffer as ArrayBuffer, t.trees.buffer as ArrayBuffer, t.posts.buffer as ArrayBuffer, t.bikes.buffer as ArrayBuffer, t.buyers.buffer as ArrayBuffer, ...t.parts.flatMap(p => buffersOf(p[1])), ...t.lakes.flatMap(p => buffersOf(p)), ...t.hull.map(h => h.tris.buffer as ArrayBuffer), ...(t.detail ? [...t.detail.squares.flatMap(q => [q.boxes, q.rails, q.tanks]).flatMap(p => (p ? [p.matrix.buffer as ArrayBuffer, p.colour.buffer as ArrayBuffer] : [])), ...buffersOf(t.detail.sleepers)] : [])];
