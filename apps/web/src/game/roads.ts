"use client";
/** Road network used by traffic, crowds, props and the minimap. Starts as the hand-authored fallback grid; replaced by OSM segments when the extract loads. */
import { RoadIndex } from "./roadIndex";
import { ROADS } from "@kanpurverse/shared";

export interface Seg { a: [number, number]; b: [number, number]; w: number; pw?: number; name?: string; cls?: string; len: number; dx: number; dz: number; nx: number; nz: number }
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
let index = new RoadIndex(segs); let decks: Seg[] = [];
let geo: GeoData | null = null; let version = 0; const listeners = new Set<() => void>();
export const getRoads = () => segs; /** Streets plus flyovers, for route finding. */ export const getRoutes = () => (decks.length ? [...segs, ...decks] : segs); export const getGeo = () => geo; export const roadsVersion = () => version;
export function onRoadsChange(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }

export function setGeo(g: GeoData) {
  geo = g; const out: Seg[] = [], up: Seg[] = []; footprints = new Footprints([...g.buildings, ...(g.outlines ?? [])]);
  for (const r of g.roads) { if (r.cls === "service" && r.pts.length < 3) continue; for (let i = 0; i + 1 < r.pts.length; i++) { const s = mk(r.pts[i], r.pts[i + 1], r.w, r.name, r.cls); s.pw = r.pw; if (s.len >= 6) (raised(r) ? up : out).push(s); } }
  segs = out; decks = up; index = new RoadIndex(segs); version++; listeners.forEach(f => f());
}
/** Segments near a point (cheap filter; callers memoise). */
export function roadsNear(x: number, z: number, r: number) { return index.near(x, z, r); }
/** Point along a segment with lateral lane offset. */
export function segPoint(s: Seg, t: number, lateral: number): [number, number] { return [s.a[0] + s.dx * t + s.nx * lateral, s.a[1] + s.dz * t + s.nz * lateral]; }
export const segYaw = (s: Seg, forward: boolean) => Math.atan2(forward ? s.dx : -s.dx, forward ? s.dz : -s.dz);

/** Which building, if any, stands on a spot. Filed by 25 m squares. */
class Footprints {
  private grid = new Map<string, { pts: [number, number][]; x0: number; x1: number; z0: number; z1: number }[]>();
  constructor(list: { pts: [number, number][] }[]) { for (const { pts } of list) { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); } const b = { pts, x0, x1, z0, z1 }; for (let a = Math.floor((x0 - 3) / 25); a <= Math.floor((x1 + 3) / 25); a++) for (let c = Math.floor((z0 - 3) / 25); c <= Math.floor((z1 + 3) / 25); c++) { const k = a + "," + c, l = this.grid.get(k); if (l) l.push(b); else this.grid.set(k, [b]); } } }
  hit(x: number, z: number, m: number) {
    for (const b of this.grid.get(Math.floor(x / 25) + "," + Math.floor(z / 25)) ?? []) { if (x < b.x0 - m || x > b.x1 + m || z < b.z0 - m || z > b.z1 + m) continue; let c = false; const p = b.pts;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [ax, az] = p[i], [bx, bz] = p[j]; if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) c = !c; if (m > 0) { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - ax - dx * t, z - az - dz * t) < m) return true; } } if (c) return true; }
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
export function loadGeo(): Promise<GeoData | null> {
  if (geo) return Promise.resolve(geo); if (loading) return loading;
  // Plain caching: the browser asks the server whether its copy is current, so an updated map is never missed.
  const get = (file: string) => fetch("/geo/" + file).then(r => (r.ok ? r.json() : null)).catch(() => null);
  loading = Promise.all([get("kanpur.json"), get("buildings.json")]).then(([g, b]: [GeoData | null, { b: number[][] } | null]) => { if (!g?.roads?.length) return null; if (b?.b) g.outlines = unpackOutlines(b); setGeo(g); return g; });
  return loading;
}

/**
 * Water polygons safe to draw. The OSM extract contains one unnamed multipolygon (183 points, spanning ~8 km) whose
 * outer ring was assembled across land; it painted Parmat Ghat's streets blue on the minimap. The Ganga is drawn by
 * Ganga.tsx; small named/unnamed water bodies remain.
 */
export function drawableWater(g: GeoData | null) { if (!g) return []; return g.water.filter(w => { const xs = w.pts.map(p => p[0]), zs = w.pts.map(p => p[1]); const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)); return (w as { name?: string }).name === "Ganga" || span < 2500; }); }

