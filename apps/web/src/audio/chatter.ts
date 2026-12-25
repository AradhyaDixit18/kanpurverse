"use client";
/** Things people say while play goes on, one after another: name, words, and the voice when it is on. */
import type { Line } from "@kanpurverse/shared";
import { useStore } from "../state/store";
import { speak, stopVoice } from "./voice";

const queue: Line[] = []; let talking = false;
export function chatter(lines: readonly Line[] | undefined) { if (!lines?.length) return; queue.push(...lines); if (!talking) void next(); }
/** Nobody has anything more to say: a cutscene begins, or the mission is over. */
export function hush() { queue.length = 0; if (talking) { stopVoice(); useStore.getState().set({ subtitle: undefined }); } }
async function next(): Promise<void> {
  talking = true; for (let l = queue.shift(); l; l = queue.shift()) { const [who, hi, en] = l; await speak({ id: "step." + who, npc: who, text: useStore.getState().settings.lang === "english" ? en : hi, category: "social", emotion: "warm" }, who); } talking = false;
}
