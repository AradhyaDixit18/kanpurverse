/** What she can do in a house: sleep the night away, eat, and change. The police forget her while she sleeps. */
import { HOMES, homeAt, SPEAKERS, wakeAt, worldToHome, type HomeSite } from "@kanpurverse/shared";
import { useStore, tl } from "../state/store";
import { net } from "../net/client";
import { sfx } from "../audio/sfx";
import { speak } from "../audio/voice";
import { forgive, law } from "./law";
import { HOME_USES, ROOF } from "./homeModels";
import { playerPos } from "./refs";
import { runtime } from "./playerStatus";

export const indoors = { home: null as HomeSite | null, /** Inside one of the shops. */ shop: false, fedAt: 0, asleep: false };
/** Which house she is inside of now, below its roof. */
export function lookIndoors() { const h = homeAt(playerPos.x, playerPos.z, -0.1) ?? null; indoors.home = h && playerPos.y < ROOF - 1 ? h : null; return indoors.home; }
/** The thing within reach, if she is indoors. */
export function homeSpot(x: number, z: number): { id: string; label: string } | null {
  const h = indoors.home; if (!h) return null; const [a, b] = worldToHome(h, x, z); let best: (typeof HOME_USES)[number] | null = null, d = 9; for (const u of HOME_USES) { const q = Math.hypot(u.x - a, u.z - b); if (q < u.r && q < d) { d = q; best = u; } } if (!best) return null;
  return { id: best.id + ":" + h.id, label: best.id === "bed" ? tl("सो जाओ: सेहत पूरी, खेल सेव", "Sleep: full health, game saved") : best.id === "clothes" ? tl("अलमारी से कपड़े बदलो", "Change clothes") : tl("कुछ खा लो", "Eat something") };
}
for (const h of HOMES) if (h.host) SPEAKERS[h.id] ??= { hi: h.host.nameHi, en: h.host.name, voice: h.host.body === "f" ? "female_local" : "shopkeeper", female: h.host.body === "f" };
/** Whoever lives here has something to say. */
export function welcome(h: HomeSite, n: number) { const s = useStore.getState(); if (!h.host || s.dialogue || s.cutscene || s.mission) return; const l = h.host.say[n % h.host.say.length]; void speak({ id: h.id + "." + n, npc: h.id, text: tl(l[0], l[1]), category: "social", emotion: "happy" }, h.id); }
/** Black over everything, and back again. `middle` runs while nothing can be seen. */
export function blink(text: string, middle: () => void, hold = 1500) {
  const el = document.createElement("div"); el.className = "nap"; el.textContent = text; document.body.appendChild(el); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("on"))); setTimeout(() => { middle(); setTimeout(() => { el.classList.remove("on"); setTimeout(() => el.remove(), 900); }, hold); }, 850);
}
export function atHome(id: string) {
  const s = useStore.getState(), [what, where] = id.split(":"), h = HOMES.find(q => q.id === where); if (!h || !s.profile) return;
  if (what === "clothes") { s.set({ shop: "wardrobe:" + h.id }); sfx.doorOpen(); return; }
  if (what === "food") { const wait = 90_000 - (performance.now() - indoors.fedAt); if (indoors.fedAt && wait > 0) { s.toast(tl("पेट भरा है। थोड़ी देर बाद।", "You are full. Later.")); return; } indoors.fedAt = performance.now(); s.set({ health: Math.min(100, s.health + 35) }); Object.assign(runtime, { stamina: 100, exhausted: false }); sfx.packet(); s.toast(tl("घर का खाना: +35 सेहत, पूरा दम।", "Home cooking: +35 health, full stamina."), "reward"); return; }
  if (indoors.asleep) return; if (s.mission) { s.toast(tl("मिशन के बीच में नींद नहीं आती।", "No sleeping in the middle of a mission.")); return; } if (law.w.stars && law.w.seen) { s.toast(tl("पुलिस पीछे लगी है। पहले नज़रों से बचो।", "The police can see you. Lose them first."), "error"); return; }
  const w = wakeAt(s.worldTime), n = Math.round(w.hours); indoors.asleep = true; blink(w.time < 0.3 ? tl("सुबह हो गई...", "Morning...") : tl(`${n} घंटे बाद...`, `${n} hours later...`), () => { net.wake(w.time); forgive(); const q = useStore.getState(); q.set({ health: 100 }); Object.assign(runtime, { stamina: 100, exhausted: false }); net.save(); indoors.asleep = false; q.toast(tl("नींद पूरी, सेहत पूरी। खेल सेव हो गया।", "Rested and healed. Game saved."), "reward"); });
}
