import { beforeEach, describe, expect, it, vi } from "vitest";
import { ITEMS, newGameState, VEHICLE_SPECS } from "@kanpurverse/shared";
import { armed, CHEATS, enterCheat, findCheat } from "../apps/web/src/game/cheats";
import { useStore } from "../apps/web/src/state/store";
import { runtime } from "../apps/web/src/game/playerStatus";
import { giveStars, law } from "../apps/web/src/game/law";
import { checkTrophies, forgetTrophies, TROPHIES, trophies } from "../apps/web/src/game/trophies";

vi.mock("../apps/web/src/audio/sfx", () => ({ sfx: new Proxy({}, { get: () => () => undefined }), unlockAudio: () => undefined }));
const box = new Map<string, string>(); vi.stubGlobal("localStorage", { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => { box.set(k, v); }, removeItem: (k: string) => { box.delete(k); } });
const fresh = () => useStore.setState({ profile: { name: "T", coins: 100, missionsCompleted: [], xp: 0, level: 1, playtimeSec: 0 } as never, game: newGameState(), health: 40, vehicles: {}, wanted: 0, dead: undefined, arrest: undefined, toasts: [] });
describe("cheat codes", () => {
  beforeEach(() => { fresh(); runtime.god = runtime.wind = false; box.clear(); forgetTrophies(); });
  it("there are ten, all different, in plain letters, each with words in both languages", () => { expect(CHEATS).toHaveLength(10); expect(new Set(CHEATS.map(c => c.code)).size).toBe(10); for (const c of CHEATS) { expect(c.code).toMatch(/^[A-Z]{5,14}$/); expect(c.name[0] && c.name[1] && c.what[0] && c.what[1]).toBeTruthy(); if (c.vehicle) expect(VEHICLE_SPECS[c.vehicle]).toBeTruthy(); } });
  it("are forgiving about case and spaces, and nothing else works", () => { expect(findCheat(" paisa barsao ")?.code).toBe("PAISABARSAO"); expect(findCheat("money")).toBeNull(); expect(enterCheat("nonsense")).toBeNull(); expect(useStore.getState().profile!.coins).toBe(100); });
  it("money, health, weapons", () => { enterCheat("PAISABARSAO"); expect(useStore.getState().profile!.coins).toBe(100100); enterCheat("AMARBABA"); expect(useStore.getState().health).toBe(100); expect(runtime.god).toBe(true); enterCheat("AMARBABA"); expect(runtime.god).toBe(false); enterCheat("HATHIYAAR"); const g = useStore.getState().game; for (const i of ITEMS.filter(q => q.kind === "weapon")) { expect(g.weapons).toContain(i.id); if (i.weapon?.clip) expect(g.clip[i.id]).toBe(i.weapon.clip); } expect(armed(g).weapons).toHaveLength(g.weapons.length); });
  it("the police: all of them, then none", () => { enterCheat("ANDHERNAGRI"); expect(useStore.getState().wanted).toBe(5); enterCheat("SABMAAF"); expect(useStore.getState().wanted).toBe(0); giveStars(2); expect(law.w.stars).toBe(2); giveStars(0); });
  it("crazy vehicles turn up in front of her", () => { vi.useFakeTimers(); for (const c of CHEATS.filter(q => q.vehicle)) { enterCheat(c.code); vi.advanceTimersByTime(100); expect(Object.values(useStore.getState().vehicles).some(v => v.kind === c.vehicle)).toBe(true); } vi.useRealTimers(); });
  it("achievements are won once and kept in the browser", () => { expect(new Set(TROPHIES.map(t => t.id)).size).toBe(TROPHIES.length); enterCheat("PAISABARSAO"); const first = checkTrophies().map(t => t.id); expect(first).toContain("lakh"); expect(first).toContain("cheat"); expect(checkTrophies()).toHaveLength(0); fresh(); forgetTrophies(); expect(Object.keys(trophies())).toContain("lakh"); });
});
