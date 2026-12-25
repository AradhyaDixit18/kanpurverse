/** What she can say with her hands: the number keys, or the row under the weapon wheel. People near her answer (`hello` and `ANSWERS` in refs.ts). */
import type { AnimState, Say } from "@kanpurverse/shared";
import type { Gesture } from "./refs";

export interface Sign { key: string; name: Say; /** What the others make of it. */ kind: Gesture | ""; /** A clip on the arms, or something the whole body does. */ clip?: string; anim?: AnimState; /** Goes on for this long (ms), until she walks off. */ ms?: number }
export const SIGNS: Sign[] = [
  { key: "1", name: ["हाथ हिलाओ", "Wave"], kind: "wave", clip: "Interact" },
  { key: "2", name: ["नाचो", "Dance"], kind: "dance", anim: "dance", ms: 9000 },
  { key: "3", name: ["हँसो", "Laugh"], kind: "laugh", anim: "laugh", ms: 3200 },
  { key: "4", name: ["जश्न", "Cheer"], kind: "cheer", anim: "celebrate", ms: 3000 },
  { key: "5", name: ["नमस्ते", "Namaste"], kind: "namaste", clip: "Namaste" },
  { key: "6", name: ["बैठो", "Sit"], kind: "", anim: "sit", ms: 9000 },
  { key: "7", name: ["ताली", "Clap"], kind: "clap", clip: "Clap_Loop", ms: 4200 },
  { key: "8", name: ["बुलाओ", "Call over"], kind: "beckon", clip: "Beckon" },
  { key: "9", name: ["का पता", "No idea"], kind: "shrug", clip: "Shrug" },
  { key: "0", name: ["उधर देखो", "Over there"], kind: "point", clip: "Point_Way" },
];
export const codeOf = (s: Sign) => "Digit" + s.key;
/** Small things she does by herself when nobody asks anything of her: never the same one twice running, and the phone only with an empty hand. */
const FIDGETS = ["Look_Far", "Fix_Strap", "Hair_Back", "Check_Phone", "Stretch", "Wipe_Brow", "Look_Far", "Hair_Back"];
export function fidget(last: string, free: boolean, hot: boolean, r = Math.random()): string { const all = FIDGETS.filter(f => f !== last && (free || f !== "Check_Phone") && (hot || f !== "Wipe_Brow")); return all[Math.min(all.length - 1, Math.floor(r * all.length))]; }
/** A roll: how long it takes, and how fast it carries her (m/s) after `t` seconds when she went into it at `v`. */
export const ROLL = { time: 0.78, cost: 8, safe: 430 };
export const rollSpeed = (t: number, v: number) => { const v0 = Math.min(6.6, Math.max(4.6, v * 0.9)), k = Math.max(0, (t - 0.42) / (ROLL.time - 0.42)); return v0 + (2.4 - v0) * Math.min(1, k) ** 1.4; };
