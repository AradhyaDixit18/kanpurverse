"use client";
import { SPAWN_POINT } from "@kanpurverse/shared";
import type { BodyCues } from "./bodyCues";
/** Lightweight shared runtime refs (no three.js import) so UI code can read game state without pulling the 3D bundle. */
export const playerPos = { x: SPAWN_POINT[0], y: SPAWN_POINT[1], z: SPAWN_POINT[2], set(x: number, y: number, z: number) { this.x = x; this.y = y; this.z = z; } };
export const playerYaw = { v: 0 };
/** Where she was last drawn, between two physics steps. */
export const drawnPos = { x: 0, y: 0, z: 0 };
/** What her body is doing right now, read by her model every frame. */
export const playerMotion: BodyCues = { speed: 0 };
export const vehicleTelemetry = { speed: 0, kind: "" as string, name: "", reverse: false, indicator: 0 as -1 | 0 | 1 | 2 };
export const npcPositions = new Map<string, { x: number; z: number }>();
/** Level-crossing barriers, kept current by the railway and obeyed by the traffic. */
export const crossingGates = new Map<string, { x: number; z: number; /** The way the street runs, and its width. */ yaw: number; w: number; closed: boolean }>();
/** Signalled junctions and the clock they run on, shared by the lamps and the traffic. */
export const trafficSignals: { list: { x: number; z: number; r: number; axis: number }[]; time: number } = { list: [], time: 0 };
/** Metro stations and the spot on the street where their entrance is. */
export interface MetroStop { id: string; name: string; nameHi: string; p: [number, number] }
export const metroStops: MetroStop[] = [];

/** Predicted transforms and collider handles, independent of delayed network snapshots. */
export const vehicleRuntime = new Map<string, { x: number; y: number; z: number; handle: number }>();

/** Where the player's own vehicle was last drawn (render-interpolated), for the chase camera. `at` is performance.now(). */
export const drivenRender = { id: "", x: 0, y: 0, z: 0, at: 0 };

/** Fireworks go up over the river until this moment (performance.now()). */
export const party = { until: 0 };

export const playerPhysicsTelemetry = { bodyY: 0, colliderY: 0, halfHeight: 0, radius: 0, grounded: false };
