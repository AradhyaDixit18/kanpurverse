/** Orders map tiles from the worker, and builds them here, one at a time, on the rare browser that cannot run one. */
import type { CityWorld, TileData } from "./cityTile";
import type { Packed } from "./packing";

export type TileRequest = { type: "start" } | { type: "tile"; id: number; key: string; close: boolean; size: number } | { type: "place"; id: number; name: string };
export type TileAnswer = { type: "ready" } | { type: "tile"; id: number; data: TileData } | { type: "place"; id: number; data: Packed | null } | { type: "failed"; why: string; id?: number };

export class CityStream {
  private worker: Worker | null = null; private next = 1; private waiting = new Map<number, { key: string; done: (d: TileData | null) => void; ask: { close: boolean; size: number } }>(); private places = new Map<number, { name: string; done: (p: Packed | null) => void }>(); private here: Promise<CityWorld | null> | null = null;
  constructor() { try { this.worker = new Worker(new URL("./city.worker.ts", import.meta.url)); this.worker.onmessage = (e: MessageEvent<TileAnswer>) => this.answer(e.data); this.worker.onerror = e => { e.preventDefault?.(); this.fallBack(e.message || "worker stopped"); }; this.send({ type: "start" }); } catch (e) { this.fallBack(String(e)); } }
  get busy() { return this.waiting.size; }
  private send(m: TileRequest) { this.worker?.postMessage(m); }
  private answer(m: TileAnswer) { if (m.type === "place") { const w = this.places.get(m.id); this.places.delete(m.id); w?.done(m.data); } else if (m.type === "tile") { const w = this.waiting.get(m.id); this.waiting.delete(m.id); w?.done(m.data); } else if (m.type === "failed") { console.warn("map worker:", m.why); if (m.id === undefined) this.fallBack(m.why); else { const w = this.waiting.get(m.id); this.waiting.delete(m.id); w?.done(null); const q = this.places.get(m.id); this.places.delete(m.id); q?.done(null); } } }
  /** Carry on without the worker: slower, but the city still appears. */
  private fallBack(why: string) { if (this.here) return; console.warn("map worker unavailable, building on the page:", why); this.worker?.terminate(); this.worker = null; this.here = Promise.all([import("./cityTile"), import("./roads")]).then(async ([t, r]) => { const g = await r.loadGeo(true); return g ? t.cityWorld(g) : null; }); for (const [id, w] of this.waiting) void this.local(id, w.key, w.ask.close, w.ask.size); for (const [id, w] of this.places) void this.localPlace(id, w.name); }
  private async local(id: number, key: string, close: boolean, size: number) { const [t, w] = await Promise.all([import("./cityTile"), this.here]); await new Promise(r => setTimeout(r, 0)); const job = this.waiting.get(id); this.waiting.delete(id); job?.done(w ? t.buildTile(w, key, close, size) : null); }
  private async localPlace(id: number, name: string) { const [t, w] = await Promise.all([import("./landmarkPlaces"), this.here]), job = this.places.get(id); this.places.delete(id); job?.done(w ? t.buildPlace(w.geo, name) : null); }
  /** The model of a famous place (landmarkPlaces.ts). */
  place(name: string): Promise<Packed | null> { const id = this.next++; return new Promise(done => { this.places.set(id, { name, done }); if (this.worker) this.send({ type: "place", id, name }); else void this.localPlace(id, name); }); }
  tile(key: string, close: boolean, size: number): Promise<TileData | null> { const id = this.next++; return new Promise(done => { this.waiting.set(id, { key, done, ask: { close, size } }); if (this.worker) this.send({ type: "tile", id, key, close, size }); else void this.local(id, key, close, size); }); }
  stop() { this.worker?.terminate(); this.worker = null; this.waiting.clear(); this.places.clear(); }
}
let one: CityStream | null = null;
/** The page's one map worker. The menu's view of the city starts it, and the game finds it with the whole map already worked out. */
export const cityStream = () => (one ??= new CityStream());
