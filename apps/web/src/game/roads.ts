"use client";
/** Road network used by traffic, crowds, props and the minimap. Starts as the hand-authored fallback grid; replaced by OSM segments when the extract loads. */
import { dividers } from "./dividers";
import { civicOutlines, civicZones } from "./civicSites";
import { layHumps } from "./humps";
import { mallHull } from "./mallModel";
import { RoadIndex } from "./roadIndex";
import { ROADS } from "@kanpurverse/shared";
import { LAWNS, WALKS } from "./gardens";
import { RESERVED } from "./landmarkSites";

export interface Seg { a: [number, number]; b: [number, number]; w: number; pw?: number; oneway?: boolean; /** Up on a flyover or the barrage. */ deck?: boolean; /** Divided by a planted strip, with its own lamp posts. */ planted?: boolean; name?: string; cls?: string; len: number; dx: number; dz: number; nx: number; nz: number }
export interface GeoData {
  /** `w` is the carriageway and `pw` the footpath on each side, both measured between the real building fronts. */
  roads: { id: number; name?: string; nameHi?: string; cls: string; w: number; pw?: number; lanes: number; oneway: boolean; bridge: boolean; pts: [number, number][] }[];
  rails: { id: number; name?: string; pts: [number, number][]; tracks: number }[];
  platforms: { id: number; pts: [number, number][] }[];
  buildings: { id: number; name?: string; kind?: string; levels: number; pts: [number, number][] }[];
  water: { id: number; name?: string; pts: [number, number][]; river: boolean }[];
  parks: { id: number; name?: string; kind: string; pts: [number, number][] }[];
  pois: { id: number; name: string; nameHi?: string; kind: string; p: [number, number] }[];
  crossings: { id: number; p: [number, number]; kind: string }[];
  stations: { id: number; name?: string; nameHi?: string; p: [number, number] }[];
  metro?: { id: number; name?: string; pts: [number, number][]; bridge: boolean; tunnel: boolean }[];
  signals?: [number, number][]; towers?: [number, number][]; trees?: [number, number][]; walls?: { id: number; kind: string; pts: [number, number][] }[];
  /** Building outlines traced from imagery (buildings.json). OpenStreetMap's own buildings stay in `buildings`. */
  outlines?: { id: number; levels: number; pts: [number, number][]; traced: true; name?: undefined; kind?: undefined }[];
  source: string; fetchedAt: string;
}

function mk(a: [number, number], b: [number, number], w: number, name?: string, cls?: string): Seg { const dx = b[0] - a[0], dz = b[1] - a[1]; const len = Math.hypot(dx, dz) || 1; return { a, b, w, name, cls, len, dx: dx / len, dz: dz / len, nx: -dz / len, nz: dx / len }; }

/** A flyover or the barrage: real streets for driving and routing, but not places to stand a lamp post or a tea stall. */
const raised = (r: { bridge?: boolean; name?: string }) => !!r.bridge && /flyover|barrage/i.test(r.name ?? "");
let segs: Seg[] = ROADS.map(r => mk(r.a, r.b, r.w, r.name));
let index = new RoadIndex(segs); let decks: Seg[] = [], links: Seg[] = [];
let geo: GeoData | null = null; let version = 0; const listeners = new Set<() => void>();
export const getRoads = () => segs; /** Streets plus flyovers and the few metres that join them at roundabouts and crossings, for route finding. */ export const getRoutes = () => (decks.length || links.length ? [...segs, ...decks, ...links] : segs); export const getGeo = () => geo; export const roadsVersion = () => version;
export function onRoadsChange(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }

/** Those not cleared away for a school, a hospital or the like. */
function standing<T extends { pts: [number, number][] }>(list: T[]): T[] { const zones = [...civicZones(), ...RESERVED]; return list.filter(b => { let x = 0, z = 0; for (const p of b.pts) { x += p[0] / b.pts.length; z += p[1] / b.pts.length; } return !zones.some(c => Math.abs(c.x - x) < c.r && Math.abs(c.z - z) < c.r && Math.hypot(c.x - x, c.z - z) < c.r); }); }
/** Grounds the open map leaves out: the wooded acres of the zoo at Azad Nagar, traced along the roads that run round them. */
const ZOO: GeoData["parks"][number] = { id: 900000001, name: "Kanpur Zoological Park", kind: "zoo", pts: [[-4400, -3900], [-4372, -3760], [-4378, -3690], [-4378, -3560], [-4345, -3330], [-4290, -3165], [-4330, -2910], [-4480, -2870], [-4640, -2900], [-4800, -2960], [-4960, -3000], [-5060, -3160], [-5100, -3330], [-5080, -3520], [-5000, -3680], [-4880, -3790], [-4760, -3850], [-4600, -3900], [-4400, -3900]] };
export function setGeo(g: GeoData) {
  geo = g; if (g.parks && !g.parks.some(p => p.id === ZOO.id)) g.parks.push(ZOO, ...LAWNS); if (!g.roads.some(r => r.id === WALKS[0].id)) g.roads.push(...WALKS); const out: Seg[] = [], up: Seg[] = [], short: Seg[] = []; footprints = new Footprints([...standing([...g.buildings.map(b => (b.name === "Z Square Mall" ? { ...b, pts: mallHull(b.pts) } : b)), ...(g.outlines ?? [])]), ...civicOutlines()]);
  const share = dividers(g.roads); for (const r of g.roads) { const planted = share.get(r.id)?.planted; if (r.cls === "service" && r.pts.length < 3) continue; for (let i = 0; i + 1 < r.pts.length; i++) { const s = mk(r.pts[i], r.pts[i + 1], r.w, r.name, r.cls); s.pw = r.pw; if (r.oneway) s.oneway = true; if (planted) s.planted = true; if (raised(r)) s.deck = true; if (s.len >= 6) (raised(r) ? up : out).push(s); else if (s.a[0] !== s.b[0] || s.a[1] !== s.b[1]) short.push(s); /* too short for a lamp post or a tea stall, but without them the ring at Nana Rao Park was no way through, and the line on the road led a mile round by the lanes */ } }
  segs = out; decks = up; links = short; index = new RoadIndex(segs); layHumps(g.roads.filter(r => !raised(r))); version++; listeners.forEach(f => f());
}
/** Segments near a point (cheap filter; callers memoise). */
export function roadsNear(x: number, z: number, r: number) { return index.near(x, z, r); }
/** Point along a segment with lateral lane offset. */
export function segPoint(s: Seg, t: number, lateral: number): [number, number] { return [s.a[0] + s.dx * t + s.nx * lateral, s.a[1] + s.dz * t + s.nz * lateral]; }
export const segYaw = (s: Seg, forward: boolean) => Math.atan2(forward ? s.dx : -s.dx, forward ? s.dz : -s.dz);

/** Which building, if any, stands on a spot. Every outline lives in one flat list, filed by 25 m squares, so the whole city takes a few megabytes. */
class Footprints {
  private static CELL = 25; private static SPAN = 560; private static HALF = 7000;
  private xy: Float32Array; private from: Uint32Array; private box: Float32Array; private start: Uint32Array; private items: Uint32Array;
  constructor(list: { pts: [number, number][] }[]) {
    const { CELL, SPAN, HALF } = Footprints; let n = 0; for (const b of list) n += b.pts.length; this.xy = new Float32Array(n * 2); this.from = new Uint32Array(list.length + 1); this.box = new Float32Array(list.length * 4); let o = 0;
    list.forEach((b, i) => { this.from[i] = o; let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of b.pts) { this.xy[o * 2] = x; this.xy[o * 2 + 1] = z; o++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } this.box.set([x0, x1, z0, z1], i * 4); }); this.from[list.length] = o;
    const at = (v: number) => Math.max(0, Math.min(SPAN - 1, Math.floor((v + HALF) / CELL))), each = (f: (cell: number, i: number) => void) => { for (let i = 0; i < list.length; i++) for (let a = at(this.box[i * 4] - 3); a <= at(this.box[i * 4 + 1] + 3); a++) for (let b = at(this.box[i * 4 + 2] - 3); b <= at(this.box[i * 4 + 3] + 3); b++) f(a * SPAN + b, i); };
    this.start = new Uint32Array(SPAN * SPAN + 1); each(c => { this.start[c + 1]++; }); for (let c = 0; c < SPAN * SPAN; c++) this.start[c + 1] += this.start[c]; this.items = new Uint32Array(this.start[SPAN * SPAN]); const fill = this.start.slice(); each((c, i) => { this.items[fill[c]++] = i; });
  }
  hit(x: number, z: number, m: number) {
    const { CELL, SPAN, HALF } = Footprints, a = Math.floor((x + HALF) / CELL), b = Math.floor((z + HALF) / CELL); if (a < 0 || b < 0 || a >= SPAN || b >= SPAN) return false; const c = a * SPAN + b, P = this.xy;
    for (let k = this.start[c]; k < this.start[c + 1]; k++) { const i = this.items[k]; if (x < this.box[i * 4] - m || x > this.box[i * 4 + 1] + m || z < this.box[i * 4 + 2] - m || z > this.box[i * 4 + 3] + m) continue; let inside = false; const f = this.from[i], e = this.from[i + 1];
      for (let p = f, q = e - 1; p < e; q = p++) { const ax = P[p * 2], az = P[p * 2 + 1], bx = P[q * 2], bz = P[q * 2 + 1]; if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside; if (m > 0) { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - ax - dx * t, z - az - dz * t) < m) return true; } } if (inside) return true; }
    return false;
  }
}
let footprints: Footprints | null = null;
/** True where a mapped building stands, or within `margin` metres (up to 3) of one. */
export const insideBuilding = (x: number, z: number, margin = 0) => footprints?.hit(x, z, margin) ?? false;
/** buildings.json packs each outline as [height, x, z, dx, dz, ...] in decimetres. */
export function unpackOutlines(raw: { b: number[][] }): NonNullable<GeoData["outlines"]> {
  return raw.b.map((b, i) => { let x = b[1], z = b[2]; const pts: [number, number][] = [[x / 10, z / 10]]; for (let k = 3; k + 1 < b.length; k += 2) { x += b[k]; z += b[k + 1]; pts.push([x / 10, z / 10]); } return { id: i + 1, levels: b[0] > 0 ? Math.max(1, Math.round(b[0] / 32)) : 0, pts, traced: true as const }; });
}
let loading: Promise<GeoData | null> | null = null;
/**
 * The map, loaded once per thread. The page only needs to know where buildings stand (`insideBuilding`), so it lets go of the thirty
 * thousand outlines after filing them; the map worker, which builds from them, keeps them.
 */
export function loadGeo(keepOutlines = false): Promise<GeoData | null> {
  if (geo && (!keepOutlines || geo.outlines)) return Promise.resolve(geo); if (loading && !keepOutlines) return loading;
  // Plain caching: the browser asks the server whether its copy is current, so an updated map is never missed.
  const get = (file: string) => fetch("/geo/" + file).then(r => (r.ok ? r.json() : null)).catch(() => null);
  return (loading = Promise.all([get("kanpur.json"), get("buildings.json")]).then(([g, b]: [GeoData | null, { b: number[][] } | null]) => { if (!g?.roads?.length) { loading = null; return null; } if (b?.b) g.outlines = unpackOutlines(b); setGeo(g); if (!keepOutlines) g.outlines = undefined; return g; }));
}

/**
 * Water polygons safe to draw. The OSM extract contains one unnamed multipolygon (183 points, spanning ~8 km) whose
 * outer ring was assembled across land; it painted Parmat Ghat's streets blue on the minimap. The Ganga is drawn by
 * Ganga.tsx; small named/unnamed water bodies remain.
 */
export function drawableWater(g: GeoData | null) { if (!g) return []; return g.water.filter(w => { const xs = w.pts.map(p => p[0]), zs = w.pts.map(p => p[1]); const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)); return (w as { name?: string }).name === "Ganga" || span < 2500; }); }
