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
export const vehicleTelemetry = { speed: 0, kind: "" as string, name: "", reverse: false, indicator: 0 as -1 | 0 | 1 | 2, /** Sideways pull in a bend (m/s²). */ lat: 0 };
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
export const drivenRender = { id: "", x: 0, y: 0, z: 0, at: 0, yaw: 0, /** What is drawn, placed between two steps of physics; ask it where it is now, not where it was when somebody last looked. */ o: null as import("three").Object3D | null, /** How quickly the camera comes round behind it (1/s). */ turn: 2.2 };
/** Read the place and heading of the vehicle in hand off the model itself, after physics has set it for this frame. */
export function readDriven(id: string | null | undefined) { const d = drivenRender, o = d.o; if (!o || !id || d.id !== id) return null; o.updateWorldMatrix(true, false); const e = o.matrixWorld.elements; d.x = e[12]; d.y = e[13]; d.z = e[14]; d.yaw = Math.atan2(e[8], e[10]); d.at = performance.now(); return d; }

/** Fireworks go up over the river until this moment (performance.now()). */
export const party = { until: 0 };

export const playerPhysicsTelemetry = { bodyY: 0, colliderY: 0, halfHeight: 0, radius: 0, grounded: false };
/** The last gesture she made with her hands, and when: people near her answer it. */
export type Gesture = "namaste" | "wave" | "dance" | "clap" | "beckon" | "point" | "laugh" | "shrug" | "cheer";
export const hello: { kind: Gesture | ""; at: number } = { kind: "", at: -1e9 };
/** What somebody does when she does that to him: the clip, and for how long if it goes round. */
export const ANSWERS: Record<Gesture, [clip: string, seconds?: number][]> = { namaste: [["Namaste"], ["Namaste"], ["Head_Wobble"]], wave: [["Interact"], ["Interact"], ["Head_Wobble"]], dance: [["Clap_Loop", 6], ["Clap_Loop", 7], ["Dance_Loop", 6]], clap: [["Head_Wobble"], ["Namaste"], ["Clap_Loop", 3]], beckon: [["Shrug"], ["Head_Wobble"]], point: [["Look_Far"], ["Point_Way"]], laugh: [["Laugh_Loop", 2.4], ["Head_Wobble"]], shrug: [["Shrug"], ["Head_Wobble"]], cheer: [["Clap_Loop", 4], ["Interact"]] };
