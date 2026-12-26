/**
 * Achievements. Earned once, kept in the player's own browser apart from any one saved game, so a new game never takes them away. The
 * conditions read the running counts that every save carries. Tested in tests/trophies.test.ts.
 */
import { runtime } from "./playerStatus";
import { MISSIONS, STORY_CHAPTERS, type GameState, type Say } from "@kanpurverse/shared";
import { useStore, tl } from "../state/store";
import { sfx } from "../audio/sfx";

export interface Facts { game: GameState; coins: number; done: string[]; level: number; playtime: number }
export interface Trophy { id: string; name: Say; how: Say; tier: 1 | 2 | 3; /** How far along, and how far it goes. */ at: (f: Facts) => [number, number] }
const story = STORY_CHAPTERS.map(c => c.missionId), n = (v: number, of: number): [number, number] => [Math.min(v, of), of];
export const TROPHIES: Trophy[] = [
  { id: "home", tier: 1, name: ["घर वापसी", "Homecoming"], how: ["अध्याय 1 पूरा करो", "Finish chapter 1"], at: f => n(f.done.includes(story[0]) ? 1 : 0, 1) },
  { id: "half", tier: 2, name: ["आधी कहानी", "Halfway there"], how: ["कहानी के चार अध्याय पूरे करो", "Finish four chapters"], at: f => n(story.filter(m => f.done.includes(m)).length, 4) },
  { id: "hero", tier: 3, name: ["कानपुर की कनुप्रिया", "The pride of Kanpur"], how: ["पूरी कहानी ख़त्म करो", "Finish the whole story"], at: f => n(story.filter(m => f.done.includes(m)).length, story.length) },
  { id: "all", tier: 3, name: ["सबका काम", "Everybody's friend"], how: ["हर मिशन पूरा करो", "Finish every mission"], at: f => n(f.done.length, MISSIONS.length) },
  { id: "lakh", tier: 1, name: ["लखपति", "Lakhpati"], how: ["एक साथ ₹1,00,000 रखो", "Have ₹1,00,000 at one time"], at: f => n(f.coins, 100000) },
  { id: "tenlakh", tier: 2, name: ["सेठ जी", "Seth-ji"], how: ["एक साथ ₹10,00,000 रखो", "Have ₹10,00,000 at one time"], at: f => n(f.coins, 1000000) },
  { id: "till", tier: 1, name: ["पहला गल्ला", "First till"], how: ["एक धंधा ख़रीदो", "Buy a business"], at: f => n(Object.keys(f.game.biz).length, 1) },
  { id: "empire", tier: 3, name: ["कानपुर की मालकिन", "Owner of Kanpur"], how: ["सारे धंधे ख़रीदो", "Buy every business"], at: f => n(Object.keys(f.game.biz).length, 6) },
  { id: "jack1", tier: 1, name: ["उधार की गाड़ी", "Borrowed wheels"], how: ["किसी की गाड़ी छीनो", "Take somebody's vehicle"], at: f => n(f.game.stats.stolen, 1) },
  { id: "jack50", tier: 2, name: ["चोर बाज़ार", "Thieves' market"], how: ["पचास गाड़ियाँ छीनो", "Take fifty vehicles"], at: f => n(f.game.stats.stolen, 50) },
  { id: "star5", tier: 2, name: ["पूरा थाना पीछे", "The whole force"], how: ["पाँच सितारे पाओ", "Reach five stars"], at: f => n(f.game.stats.topStars, 5) },
  { id: "escape1", tier: 1, name: ["चकमा", "Gave them the slip"], how: ["पुलिस से पीछा छुड़ाओ", "Lose the police"], at: f => n(f.game.stats.escapes, 1) },
  { id: "escape25", tier: 3, name: ["हाथ न आने वाली", "Never caught"], how: ["पच्चीस बार पुलिस को चकमा दो", "Lose the police twenty-five times"], at: f => n(f.game.stats.escapes, 25) },
  { id: "bars", tier: 1, name: ["थाने की चाय", "Tea at the station"], how: ["एक बार पकड़ी जाओ", "Be arrested once"], at: f => n(f.game.stats.busted, 1) },
  { id: "boom", tier: 1, name: ["दिवाली जल्दी आई", "Early Diwali"], how: ["दस धमाके करो", "Set off ten explosions"], at: f => n(f.game.stats.booms, 10) },
  { id: "boom100", tier: 2, name: ["बारूद", "Gunpowder"], how: ["सौ धमाके करो", "Set off a hundred explosions"], at: f => n(f.game.stats.booms, 100) },
  { id: "goons", tier: 2, name: ["सेठ का सिरदर्द", "The Seth's headache"], how: ["सेठ के पचास गुंडे गिराओ", "Lay out fifty of the Seth's men"], at: f => n(f.game.stats.knockouts, 50) },
  { id: "arsenal", tier: 2, name: ["पूरा असलहा", "Full armoury"], how: ["दस हथियार रखो", "Own ten weapons"], at: f => n(f.game.weapons.length, 10) },
  { id: "drift", tier: 1, name: ["तिरछी चाल", "Sideways"], how: ["2000 अंक का ड्रिफ़्ट करो", "Drift for 2000 points"], at: f => n(f.game.stats.driftBest, 2000) },
  { id: "air", tier: 2, name: ["हवा में बातें", "Talking to the wind"], how: ["गाड़ी को दो सेकंड हवा में रखो", "Keep a vehicle in the air for two seconds"], at: f => n(f.game.stats.airBest, 2) },
  { id: "fare", tier: 1, name: ["बोहनी", "First fare"], how: ["एक सवारी छोड़ो", "Drop off a fare"], at: f => n(f.game.stats.fares, 1) },
  { id: "fare50", tier: 2, name: ["ऑटो वाली दीदी", "Auto didi"], how: ["पचास सवारियाँ छोड़ो", "Drop off fifty fares"], at: f => n(f.game.stats.fares, 50) },
  { id: "race", tier: 1, name: ["फ़र्राटा", "Quick on the draw"], how: ["किसी रेस में मेडल जीतो", "Win a medal in a race"], at: f => n(f.game.stats.races, 1) },
  { id: "road", tier: 2, name: ["सड़क की रानी", "Queen of the road"], how: ["100 किलोमीटर चलाओ", "Drive 100 kilometres"], at: f => n(f.game.stats.driven / 1000, 100) },
  { id: "walk", tier: 1, name: ["पैदल सैर", "On foot"], how: ["10 किलोमीटर पैदल चलो", "Walk 10 kilometres"], at: f => n(f.game.stats.walked / 1000, 10) },
  { id: "cheat", tier: 1, name: ["जुगाड़", "Jugaad"], how: ["कोई चीट कोड चलाओ", "Use a cheat code"], at: f => n(f.game.stats.cheats, 1) },
];
const KEY = "kanpurverse.trophies.v1"; let won: Record<string, number> | null = null;
export function trophies(): Record<string, number> { if (won) return won; try { const v = JSON.parse(localStorage.getItem(KEY) ?? "{}"); won = v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch { won = {}; } return won!; }
/** For tests. */
export const forgetTrophies = () => { won = null; };
export const factsNow = (): Facts => { const s = useStore.getState(); return { game: s.game, coins: s.profile?.coins ?? 0, done: s.profile?.missionsCompleted ?? [], level: s.profile?.level ?? 1, playtime: s.profile?.playtimeSec ?? 0 }; };
export interface Won { t: Trophy; at: number }
export const lately: { list: Won[] } = { list: [] };
/** Every couple of seconds of play. */
export function checkTrophies() {
  if (runtime.trial) return [];
  const have = trophies(), f = factsNow(), fresh = TROPHIES.filter(t => { if (have[t.id]) return false; const [a, b] = t.at(f); return a >= b; }); if (!fresh.length) return [];
  for (const t of fresh) have[t.id] = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(have)); } catch { /* private window */ } lately.list.push(...fresh.map(t => ({ t, at: Date.now() }))); if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("kv:trophy")); sfx.trophy(); void tl; return fresh;
}
