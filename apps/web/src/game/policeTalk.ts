/** What the police shout, and how often: one voice at a time, never the same words twice running. */
import { useStore } from "../state/store";
import { speak } from "../audio/voice";
import { sfx } from "../audio/sfx";
import type { Say } from "@kanpurverse/shared";

const LINES: Record<"halt" | "search" | "caught", Say[]> = {
  halt: [["रुक जाओ! पुलिस!", "Stop! Police!"], ["हाथ ऊपर करो!", "Hands up!"], ["भागने की कोशिश मत करना!", "Don't try to run!"], ["पकड़ो इसको!", "Get her!"], ["बहुत हो गया, रुक जाओ!", "That's enough. Stop!"]],
  search: [["इधर ही कहीं होगी, ढूँढो!", "She's around here somewhere. Look!"], ["गली में देखो!", "Check the lane!"], ["आगे से घेरो!", "Cut her off!"]], caught: [["चलो थाने!", "Off to the station with you!"], ["अब कहाँ जाओगी?", "Where will you go now?"]],
};
let last = -1e9, said = "";
export function bark(kind: keyof typeof LINES, x: number, z: number) {
  const now = performance.now(), s = useStore.getState(); if (now - last < (kind === "caught" ? 2500 : 6500) || s.dialogue || s.cutscene || !s.settings.subtitles) return; const fresh = LINES[kind].filter(l => l[0] !== said), l = fresh[Math.floor(Math.random() * fresh.length)]; last = now; said = l[0]; sfx.shout(x, z); void speak({ id: "police." + kind, npc: "constable", text: s.settings.lang === "english" ? l[1] : l[0], category: "reaction", emotion: "annoyed" }, "constable");
}
