/**
 * Businesses she can buy. Each stands at a real place in the city, fills its till while she plays, and pays when she comes by to empty
 * it. Pure arithmetic apart from the store; tested in tests/business.test.ts.
 */
import type { Say } from "@kanpurverse/shared";
import { useStore, tl } from "../state/store";
import { sfx } from "../audio/sfx";
import { tally } from "./combatRuntime";

export interface Business { id: string; name: Say; line: Say; /** Where its till is. */ p: [number, number]; price: number; /** Rupees a minute of play, and the most its till holds. */ rate: number; most: number }
export const BUSINESSES: Business[] = [
  { id: "chai", name: ["गुप्ता जी की चाय", "Gupta-ji's tea stall"], line: ["कुल्हड़, अदरक और गपशप", "Clay cups, ginger and gossip"], p: [498.1, -331.2], price: 4000, rate: 45, most: 900 },
  { id: "laddoo", name: ["लड्डू की दुकान", "The laddoo shop"], line: ["देसी घी, लंबी कतार", "Pure ghee, a long queue"], p: [649.8, -470.6], price: 15000, rate: 140, most: 2800 },
  { id: "auto", name: ["ऑटो स्टैंड", "The auto stand"], line: ["बीस ऑटो, एक मालकिन", "Twenty autos, one owner"], p: [406.9, -290], price: 26000, rate: 230, most: 4600 },
  { id: "chaat", name: ["परेड की चाट", "Parade chaat corner"], line: ["तीखा, मीठा, भीड़", "Hot, sweet and crowded"], p: [829.1, -573.2], price: 42000, rate: 340, most: 6800 },
  { id: "leather", name: ["चमड़े का कारख़ाना", "The leather works"], line: ["कानपुर का नाम, दुनिया के पैर", "Kanpur's name on the world's feet"], p: [-216.2, 155.4], price: 90000, rate: 680, most: 13600 },
  { id: "cinema", name: ["सिंगल स्क्रीन सिनेमा", "The old single screen"], line: ["सीटी, समोसा और हाउसफुल", "Whistles, samosas, house full"], p: [1013.9, -378.8], price: 160000, rate: 1150, most: 23000 },
];
/** What a till holds after `seconds` more of play. */
export const fill = (b: Business, held: number, seconds: number) => Math.min(b.most, held + (b.rate * seconds) / 60);
export const tillNear = (x: number, z: number): Business | null => BUSINESSES.find(b => Math.hypot(b.p[0] - x, b.p[1] - z) < 2.6) ?? null;
/** Every few seconds of play. */
export function trade(seconds: number) { const s = useStore.getState(), own = Object.keys(s.game.biz); if (!own.length) return; const biz = { ...s.game.biz }; let full: Business | null = null; for (const b of BUSINESSES) { if (!(b.id in biz)) continue; const was = biz[b.id]; biz[b.id] = fill(b, was, seconds); if (was < b.most && biz[b.id] >= b.most) full = b; } s.set({ game: { ...s.game, biz } }); if (full) s.toast(tl(`${full.name[0]}: गल्ला भर गया, जाके निकाल लो।`, `${full.name[1]}: the till is full. Go and empty it.`), "reward"); }
export const business = {
  label: (b: Business) => { const held = Math.floor(useStore.getState().game.biz[b.id] ?? -1); return held < 0 ? tl(`${b.name[0]} ख़रीदो · ₹${b.price.toLocaleString("en-IN")}`, `Buy ${b.name[1]} · ₹${b.price.toLocaleString("en-IN")}`) : tl(`${b.name[0]}: गल्ला निकालो · ₹${held.toLocaleString("en-IN")}`, `${b.name[1]}: empty the till · ₹${held.toLocaleString("en-IN")}`); },
  use(id: string) {
    const b = BUSINESSES.find(q => q.id === id), s = useStore.getState(); if (!b || !s.profile) return; const held = s.game.biz[id];
    if (held === undefined) { if (s.profile.coins < b.price) { s.toast(tl(`₹${(b.price - s.profile.coins).toLocaleString("en-IN")} और चाहिए।`, `You need ₹${(b.price - s.profile.coins).toLocaleString("en-IN")} more.`), "error"); sfx.error(); return; } s.set({ profile: { ...s.profile, coins: s.profile.coins - b.price }, game: { ...s.game, biz: { ...s.game.biz, [id]: 0 } } }); tally({ spent: b.price }); sfx.cheat(); s.toast(tl(`${b.name[0]} अब आपका! हर मिनट ₹${b.rate}।`, `${b.name[1]} is yours! ₹${b.rate} a minute.`), "reward"); return; }
    const won = Math.floor(held); if (won < 1) { s.toast(tl("गल्ला अभी खाली है।", "The till is empty for now.")); return; } s.set({ profile: { ...s.profile, coins: s.profile.coins + won }, game: { ...s.game, biz: { ...s.game.biz, [id]: held - won } } }); tally({ earned: won }); sfx.cash();
  },
};
