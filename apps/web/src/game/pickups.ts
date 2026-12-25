/** Things lying in the street for her to walk over: money from a pocket, rounds, a bandage. Pickups.tsx draws them. */
export type PickupKind = "cash" | "ammo" | "health" | "star";
export interface Pickup { id: number; kind: PickupKind; x: number; z: number; y: number; amount: number; born: number; /** Seconds until it is gone; 0 stays. */ life: number }
export const pickups: { list: Pickup[]; version: number } = { list: [], version: 0 };
let next = 1;
export function drop(kind: PickupKind, x: number, z: number, amount: number, life = 60, y = 0) { pickups.list.push({ id: next++, kind, x, z, y, amount: Math.round(amount), born: performance.now(), life }); if (pickups.list.length > 24) pickups.list.shift(); pickups.version++; }
