/**
 * Has the shops and houses made before she gets to them: asks the map worker for the next one she is coming near, and keeps what comes
 * back for good. Whoever needs one at once gets it made on the spot.
 */
import type * as THREE from "three";
import { CityStream, cityStream } from "./cityStream";
import { unpack } from "./packing";
import { makeRoom, type RoomKit, type RoomPart } from "./roomModels";
import { knowPlain } from "./Standing";

export type Room = Partial<Record<RoomPart, THREE.BufferGeometry>>;
const kept = new Map<string, Room>(); let asked = "";
function keep(id: string, kit: RoomKit): Room { const r: Room = {}; for (const [part, p] of kit) r[part] = unpack(p); if (r.shell && r.plain) knowPlain(r.shell, r.plain); kept.set(id, r); return r; }
/** Is it standing by? */
export const roomReady = (id: string) => kept.has(id);
/** The models of a shop or a house, now. */
export const roomNow = (id: string): Room => kept.get(id) ?? keep(id, makeRoom(id));
/** Have these made beside the page while everything else is being got ready, by a worker of their own that goes home afterwards; on a phone, where memory is short, by the one that builds the streets. */
export async function roomsAhead(ids: string[], alone: boolean) { const want = ids.filter(id => !kept.has(id)); if (!want.length) return; const hand = alone ? new CityStream(false) : cityStream(); await Promise.all(want.map(id => hand.room(id).then(kit => { if (kit && !kept.has(id)) keep(id, kit); }).catch(() => undefined))); if (alone) hand.stop(); }
/** Have it made in the background; one at a time, the first asked for first. */
export function roomSoon(id: string) { if (asked || kept.has(id)) return; asked = id; void cityStream().room(id).then(kit => { if (kit && !kept.has(id)) keep(id, kit); }).catch(() => undefined).finally(() => { asked = ""; }); }
