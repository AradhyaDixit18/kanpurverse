"use client";
/**
 * Spoken lines use the device's own speech engine (hi-IN or en-IN), so no recordings are downloaded. Every character gets
 * a steady pitch and pace of their own. Subtitles always show, with or without sound.
 */
import { VOICE_PROFILES, NPCS, SPEAKERS, type DialogueLine, type Language } from "@kanpurverse/shared";
import { useStore } from "../state/store";

let voicesReady = false;
if (typeof window !== "undefined" && "speechSynthesis" in window) { const load = () => { if (speechSynthesis.getVoices().length) voicesReady = true; }; load(); speechSynthesis.onvoiceschanged = load; }

function pickVoice(lang: Language, gender: "male" | "female"): SpeechSynthesisVoice | undefined {
  const voices = speechSynthesis.getVoices(), want = lang === "english" ? ["en-IN", "en-GB", "en-US"] : ["hi-IN", "hi"];
  const pool = voices.filter(v => want.some(w => v.lang.replace("_", "-").startsWith(w)));
  const byGender = pool.find(v => (gender === "female" ? /female|swara|neerja|kalpana|lekha|veena|samantha|zira/i : /\bmale|madhur|prabhat|hemant|rishi|daniel/i).test(v.name));
  return byGender ?? pool[0] ?? voices.find(v => v.lang.startsWith(want[0].slice(0, 2)));
}
/** A small, repeatable offset (-1..1) that makes one speaker sound different from the next. */
export function speakerTone(id: string) { let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 997; return h / 498 - 1; }

export function stopVoice() { if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel(); }

/** Speak a line: shows the subtitle (always) and says it aloud when voice is on. Resolves when the line is over. */
export async function speak(line: DialogueLine, npcId: string): Promise<void> {
  const s = useStore.getState(), lang = s.settings.lang, other = SPEAKERS[npcId], npc = NPCS.find(n => n.id === npcId) ?? (other && { name: other.en, nameHi: other.hi, voice: other.voice }), dur = Math.max(2500, Math.min(9000, 1200 + line.text.length * 65));
  s.set({ subtitle: { speaker: lang === "english" ? npc?.name ?? "" : npc?.nameHi ?? npc?.name ?? "", text: line.text, roman: lang !== "english" ? line.roman : undefined, until: Date.now() + dur } });
  if (!s.settings.voice || typeof speechSynthesis === "undefined") return new Promise(r => setTimeout(r, dur));
  stopVoice();
  return new Promise(res => {
    const prof = VOICE_PROFILES[line.voice ?? npc?.voice ?? "male_young"], tone = speakerTone(npcId), u = new SpeechSynthesisUtterance(line.text);
    u.lang = lang === "english" ? "en-IN" : "hi-IN"; u.rate = Math.min(1.3, Math.max(0.75, 0.97 + (parseInt(prof?.rate ?? "0") || 0) / 100 + tone * 0.05)); u.pitch = Math.min(1.6, Math.max(0.5, 1 + (parseInt(prof?.pitch ?? "0") || 0) / 40 + tone * 0.14)); u.volume = s.settings.dialogue * s.settings.master;
    const v = voicesReady ? pickVoice(lang, prof?.browserGender ?? "male") : undefined; if (v) u.voice = v;
    u.onend = () => res(); u.onerror = () => res(); speechSynthesis.speak(u); setTimeout(res, 12000); // some engines never report the end
  });
}
