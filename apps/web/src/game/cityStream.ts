/** Orders map tiles from the worker, and builds them here, one at a time, on the rare browser that cannot run one. */
import type { CityWorld, TileData } from "./cityTile";
import type { Packed } from "./packing";
import type { RoomKit } from "./roomModels";

export type TileRequest = { type: "start" } | { type: "tile"; id: number; key: string; close: boolean; size: number } | { type: "place"; id: number; name: string } | { type: "room"; id: number; name: string };
export type TileAnswer = { type: "up" } | { type: "ready" } | { type: "tile"; id: number; data: TileData } | { type: "place"; id: number; data: Packed | null } | { type: "room"; id: number; data: RoomKit } | { type: "failed"; why: string; id?: number };

/** How long a worker may take to say its first word (ms). One whose code cannot run in there often dies without a sound. */
const FIRST_WORD = 15000;
export class CityStream {
  private watch: ReturnType<typeof setTimeout> | undefined;
  private worker: Worker | null = null; private next = 1; private waiting = new Map<number, { key: string; done: (d: TileData | null) => void; ask: { close: boolean; size: number }; early: boolean }>(); private early = new Map<string, Promise<TileData | null>>(); private places = new Map<number, { name: string; done: (p: Packed | null) => void }>(); private rooms = new Map<number, { name: string; done: (p: RoomKit | null) => void }>(); private here: Promise<CityWorld | null> | null = null;
  /** Without `map` it knows only shops and houses, which need none. */
  constructor(map = true) { try { this.worker = new Worker(new URL("./city.worker.ts", import.meta.url)); this.worker.onmessage = (e: MessageEvent<TileAnswer>) => this.answer(e.data); this.worker.onerror = e => { e.preventDefault?.(); this.fallBack(e.message || "worker stopped"); }; this.watch = setTimeout(() => this.fallBack("it never answered"), FIRST_WORD); if (map) this.send({ type: "start" }); } catch (e) { this.fallBack(String(e)); } }
  /** Tiles somebody is waiting for just now. */
  get busy() { let n = 0; for (const w of this.waiting.values()) if (!w.early) n++; return n; }
  /** Have these built while the page is busy with other things; whoever asks for one of them later gets what has been made. */
  ahead(list: { key: string; close: boolean }[], size: number) { for (const { key, close } of list) { const id = key + "|" + close + "|" + size; if (!this.early.has(id)) this.early.set(id, this.order(key, close, size, true)); } }
  /** The rest will not be wanted. */
  forgetEarly() { this.early.clear(); }
  private send(m: TileRequest) { this.worker?.postMessage(m); }
  private answer(m: TileAnswer) { clearTimeout(this.watch); if (m.type === "place") { const w = this.places.get(m.id); this.places.delete(m.id); w?.done(m.data); } else if (m.type === "room") { const w = this.rooms.get(m.id); this.rooms.delete(m.id); w?.done(m.data); } else if (m.type === "tile") { const w = this.waiting.get(m.id); this.waiting.delete(m.id); w?.done(m.data); } else if (m.type === "failed") { console.warn("map worker:", m.why); if (m.id === undefined) this.fallBack(m.why); else { const w = this.waiting.get(m.id); this.waiting.delete(m.id); w?.done(null); const q = this.places.get(m.id); this.places.delete(m.id); q?.done(null); const r = this.rooms.get(m.id); this.rooms.delete(m.id); r?.done(null); } } }
  /** Carry on without the worker: slower, but the city still appears. */
  private fallBack(why: string) { if (this.here) return; clearTimeout(this.watch); console.warn("map worker unavailable, building on the page:", why); this.worker?.terminate(); this.worker = null; this.here = Promise.all([import("./cityTile"), import("./roads")]).then(async ([t, r]) => { const g = await r.loadGeo(true); return g ? t.cityWorld(g) : null; }); for (const [id, w] of this.waiting) void this.local(id, w.key, w.ask.close, w.ask.size); for (const [id, w] of this.places) void this.localPlace(id, w.name); for (const [id, w] of this.rooms) void this.localRoom(id, w.name); }
  private async local(id: number, key: string, close: boolean, size: number) { const [t, w] = await Promise.all([import("./cityTile"), this.here]); await new Promise(r => setTimeout(r, 0)); const job = this.waiting.get(id); this.waiting.delete(id); job?.done(w ? t.buildTile(w, key, close, size) : null); }
  private async localPlace(id: number, name: string) { const [t, w] = await Promise.all([import("./landmarkPlaces"), this.here]), job = this.places.get(id); this.places.delete(id); job?.done(w ? t.buildPlace(w.geo, name) : null); }
  private async localRoom(id: number, name: string) { const m = await import("./roomModels"); await new Promise(r => setTimeout(r, 0)); const job = this.rooms.get(id); this.rooms.delete(id); job?.done(m.makeRoom(name)); }
  /** A shop or a house she can walk into (roomModels.ts). */
  room(name: string): Promise<RoomKit | null> { const id = this.next++; return new Promise(done => { this.rooms.set(id, { name, done }); if (this.worker) this.send({ type: "room", id, name }); else void this.localRoom(id, name); }); }
  /** The model of a famous place (landmarkPlaces.ts). */
  place(name: string): Promise<Packed | null> { const id = this.next++; return new Promise(done => { this.places.set(id, { name, done }); if (this.worker) this.send({ type: "place", id, name }); else void this.localPlace(id, name); }); }
  tile(key: string, close: boolean, size: number): Promise<TileData | null> { const id = key + "|" + close + "|" + size, had = this.early.get(id); if (had) { this.early.delete(id); return had; } return this.order(key, close, size, false); }
  private order(key: string, close: boolean, size: number, early: boolean): Promise<TileData | null> { const id = this.next++; return new Promise(done => { this.waiting.set(id, { key, done, ask: { close, size }, early }); if (this.worker) this.send({ type: "tile", id, key, close, size }); else void this.local(id, key, close, size); }); }
  stop() { clearTimeout(this.watch); this.worker?.terminate(); this.worker = null; this.waiting.clear(); this.places.clear(); this.rooms.clear(); this.early.clear(); }
}
let one: CityStream | null = null;
/** The page's one map worker. The menu's view of the city starts it, and the game finds it with the whole map already worked out. */
export const cityStream = () => (one ??= new CityStream());
