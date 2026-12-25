/** What is underfoot, for the sound of a step. */
import { roadsNear } from "./roads";
import { kerbDistance } from "./propPlacement";
import { sfx } from "../audio/sfx";
export type Surface = "tarmac" | "stone" | "earth" | "grass" | "wood";
export function surfaceAt(x: number, y: number, z: number): Surface { if (y > 0.12) return "stone"; const d = kerbDistance(x, z, roadsNear(x, z, 24)); return d < 0 ? "tarmac" : d < 2.4 ? "stone" : "earth"; }
export function stepSurface(x: number, y: number, z: number, speed: number, quiet: boolean) { sfx.tread(surfaceAt(x, y, z), quiet ? 0.25 : 0.55 + Math.min(0.6, speed / 11)); }
