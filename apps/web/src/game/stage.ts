"use client";
/**
 * What the current task needs from her and from the screen: the thing within reach and how long to hold the key, a camera raised to her
 * eye, a place she must keep to, and the counts and bars the HUD shows. Changed in place by Stage.tsx and its parts, read by the player,
 * the marker and the HUD.
 */
import type { Say } from "@kanpurverse/shared";

export interface Offer { /** Changes with every new thing. */ key: string; label: Say; x: number; z: number; r: number; /** Seconds to hold the key; 0 acts at once. */ secs: number; pose?: "drink" | "take" | "sit"; done: () => void }
export interface Finder { target: [number, number, number]; what: Say; far: number; /** At her eye right now; the subject sits well in the frame; a picture has just been asked for. */ on: boolean; ok: boolean; shoot: boolean; done: () => void }
export interface Board { line: Say; sub?: Say; warn?: boolean }
export const stage = {
  offer: null as Offer | null, /** 0..1 while the key is held. */ held: 0,
  finder: null as Finder | null,
  /** She has clicked, struck or tapped while something other than a fight is listening. */ tap: false,
  /** She stands here and faces this way until it is taken away. */ pin: null as { x: number; z: number; yaw: number } | null,
  /** Where the marker points instead of the checkpoint, and whether the road guide should stay quiet. */ mark: null as { x: number; y?: number; z: number } | null, offRoad: false,
  tally: null as { n: number; of: number } | null, bar: null as { label: Say; v: number; warn?: boolean } | null, board: null as Board | null, /** Seconds left on a clock of its own. */ clock: null as number | null,
  /** How sure the watchmen are of her, 0..1. */ alarm: 0,
  /** Lines of shots fired, for balloons and other targets: from, direction, reach. */ shots: [] as { x: number; y: number; z: number; dx: number; dy: number; dz: number; far: number }[], listening: false,
  /** Vehicles in a hurry: traffic ahead of them pulls over. */ rush: null as { x: number; z: number; yaw: number; v: number } | null,
  /** Whoever she is speaking with in a cutscene is this way. */ face: null as number | null, /** The hands that go with her line. */ says: undefined as string | undefined,
};
export function clearStage() { Object.assign(stage, { offer: null, held: 0, finder: null, tap: false, pin: null, mark: null, offRoad: false, tally: null, bar: null, board: null, clock: null, alarm: 0, listening: false, rush: null }); stage.shots.length = 0; }
/** The offer, if she stands where it can be taken. */
export const inReach = (x: number, z: number) => (stage.offer && Math.hypot(stage.offer.x - x, stage.offer.z - z) < stage.offer.r ? stage.offer : null);
