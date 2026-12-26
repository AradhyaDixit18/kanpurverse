/** The map worker: files the whole city once, then builds tiles and famous places to order while the page keeps drawing. */
import { buildTile, cargoOf, cityWorld, type CityWorld } from "./cityTile";
import { buildPlace } from "./landmarkPlaces";
import { buffersOf } from "./packing";
import { loadGeo } from "./roads";
import { makeRoom } from "./roomModels";
import type { TileAnswer, TileRequest } from "./cityStream";

const post = (m: TileAnswer, cargo: Transferable[] = []) => (self as unknown as { postMessage: (m: unknown, t: Transferable[]) => void }).postMessage(m, cargo);
let world: Promise<CityWorld | null> | null = null;
const ready = () => (world ??= loadGeo(true).then(g => (g ? cityWorld(g) : null)));
self.onmessage = async (e: MessageEvent<TileRequest>) => {
  try { if (e.data.type === "room") { const kit = makeRoom(e.data.name); post({ type: "room", id: e.data.id, data: kit }, kit.flatMap(([, p]) => buffersOf(p))); return; } const w = await ready(); if (!w) { post({ type: "failed", why: "no map" }); return; } if (e.data.type === "start") { post({ type: "ready" }); return; } if (e.data.type === "place") { const made = buildPlace(w.geo, e.data.name); post({ type: "place", id: e.data.id, data: made }, buffersOf(made)); return; } const { id, key, close, size } = e.data, data = buildTile(w, key, close, size); post({ type: "tile", id, data }, cargoOf(data)); }
  catch (err) { post({ type: "failed", why: String((err as Error)?.stack ?? err).slice(0, 400), id: e.data.type === "start" ? undefined : e.data.id }); }
};
post({ type: "up" });
