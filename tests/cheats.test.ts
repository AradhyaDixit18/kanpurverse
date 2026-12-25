import { beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { ITEMS, newGameState, VEHICLE_SPECS } from "@kanpurverse/shared";
import { armed, CHEATS, cheatsOn, enterCheat, findCheat, fingerprint, forgetCodes, runCheat, type CheatId } from "../apps/web/src/game/cheats";
import { useStore } from "../apps/web/src/state/store";
import { calmDown, DANCE, danceAt, runtime, weight } from "../apps/web/src/game/playerStatus";
import { spendRound } from "../apps/web/src/game/combatRuntime";
import { steadyClock } from "../apps/web/src/game/Pace";
import { giveStars, law } from "../apps/web/src/game/law";
import { poses, STRIPS } from "../apps/web/src/game/crowdMoves";
import { StreetFolk } from "../apps/web/src/game/streetFolk";
import { checkTrophies, forgetTrophies, TROPHIES, trophies } from "../apps/web/src/game/trophies";

vi.mock("../apps/web/src/audio/sfx", () => ({ sfx: new Proxy({}, { get: () => () => undefined }), unlockAudio: () => undefined }));
const box = new Map<string, string>(); vi.stubGlobal("localStorage", { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => { box.set(k, v); }, removeItem: (k: string) => { box.delete(k); } });
const fresh = () => useStore.setState({ profile: { name: "T", coins: 100, missionsCompleted: [], xp: 0, level: 1, playtimeSec: 0 } as never, game: newGameState(), health: 40, vehicles: {}, wanted: 0, dead: undefined, arrest: undefined, toasts: [] });
const cheat = (id: CheatId) => CHEATS.find(c => c.id === id)!, run = (id: CheatId) => runCheat(cheat(id));
describe("cheat codes", () => {
  beforeEach(() => { fresh(); calmDown(); box.clear(); forgetTrophies(); });
  it("are kept only as fingerprints: nothing here can be typed", () => {
    expect(CHEATS).toHaveLength(16); expect(new Set(CHEATS.map(c => c.id)).size).toBe(16); expect(new Set(CHEATS.map(c => c.mark)).size).toBe(16);
    for (const c of CHEATS) { expect(c.mark).toMatch(/^[0-9a-f]{24}$/); expect(Object.keys(c).every(k => ["id", "mark", "name", "what", "on", "off", "vehicle", "color"].includes(k))).toBe(true); expect(c.name[0] && c.name[1] && c.what[0] && c.what[1]).toBeTruthy(); expect(!!c.on).toBe(!!c.off); if (c.vehicle) expect(VEHICLE_SPECS[c.vehicle]).toBeTruthy(); }
  });
  it("take no notice of case, spaces and dots, and no other word works, not even a cheat's own name", async () => {
    expect(await fingerprint(" some.thing long ")).toBe(await fingerprint("SOMETHINGLONG")); expect(await fingerprint("somethinglonG!")).not.toBe(await fingerprint("SOMETHINGLONGER")); expect(await fingerprint("ab")).toBe(""); for (const c of CHEATS) for (const w of [c.id, c.name[1], c.mark]) expect(await findCheat(w)).toBeNull(); expect(await enterCheat("nonsense")).toBeNull(); expect(useStore.getState().profile!.coins).toBe(100);
  });
  it("leave nothing behind in the browser, and clear away what earlier versions kept", () => { box.set("kanpurverse.cheats.v1", "[]"); forgetCodes(); run("cash"); expect([...box.keys()].filter(k => /cheat/.test(k))).toHaveLength(0); });
  it("money, health, weapons", () => { run("cash"); expect(useStore.getState().profile!.coins).toBe(100100); run("iron"); expect(useStore.getState().health).toBe(100); expect(runtime.god).toBe(true); expect(run("iron")).toEqual(cheat("iron").off); expect(runtime.god).toBe(false); run("guns"); const g = useStore.getState().game; for (const i of ITEMS.filter(q => q.kind === "weapon")) { expect(g.weapons).toContain(i.id); if (i.weapon?.clip) expect(g.clip[i.id]).toBe(i.weapon.clip); } expect(armed(g).weapons).toHaveLength(g.weapons.length); });
  it("the police: all of them, then none", () => { run("hot"); expect(useStore.getState().wanted).toBe(5); run("clean"); expect(useStore.getState().wanted).toBe(0); giveStars(2); expect(law.w.stars).toBe(2); giveStars(0); });
  it("crazy vehicles turn up in front of her", () => { vi.useFakeTimers(); for (const c of CHEATS.filter(q => q.vehicle)) { runCheat(c); vi.advanceTimersByTime(100); expect(Object.values(useStore.getState().vehicles).some(v => v.kind === c.vehicle)).toBe(true); } vi.useRealTimers(); });
  it("what is switched on is listed until it is switched off", () => { expect(cheatsOn()).toHaveLength(0); const lasting = CHEATS.filter(c => c.on); expect(lasting.length).toBeGreaterThan(6); lasting.forEach(runCheat); expect(cheatsOn().map(c => c.id)).toEqual(lasting.map(c => c.id)); lasting.forEach(runCheat); expect(cheatsOn()).toHaveLength(0); });
  it("rounds never run out", () => { run("guns"); const clip = () => useStore.getState().game.clip.w_rifle, full = clip(); expect(spendRound()).toBe("ok"); expect(clip()).toBe(full - 1); run("endless"); for (let i = 0; i < 200; i++) expect(spendRound()).toBe("ok"); expect(clip()).toBe(full); });
  it("the world slows down, and things weigh less", () => { let t = 0; const clock = { getDelta: () => { t++; return 1 / 60; } }; steadyClock(clock); for (let i = 0; i < 60; i++) clock.getDelta(); expect(clock.getDelta()).toBeCloseTo(1 / 60, 4); run("slow"); for (let i = 0; i < 60; i++) clock.getDelta(); expect(clock.getDelta()).toBeLessThan(0.5 / 60); expect(t).toBeGreaterThan(100); expect(weight()).toBe(1); run("moon"); expect(weight()).toBeLessThan(0.3); });
  it("everyone dances in step, and stands still for it", () => {
    run("dance"); const now = performance.now(), a = danceAt(now), b = danceAt(now + 1000); expect(((b - a + DANCE.time) % DANCE.time)).toBeCloseTo(DANCE.rate, 3); const p = poses(), s = STRIPS.dance; expect(p.height).toBe(Object.values(STRIPS).reduce((n, q) => n + q.rows, 0)); let moved = 0; for (let i = 0; i < p.width * 4; i++) moved = Math.max(moved, Math.abs(p.data[s.row * p.width * 4 + i] - p.data[(s.row + s.rows / 4) * p.width * 4 + i])); expect(moved).toBeGreaterThan(0.15);
    const f = new StreetFolk(4, 10, 100, () => 0.5), seg = { a: [0, 0], b: [100, 0], len: 100, dx: 1, dz: 0, nx: 0, nz: 1, w: 8, cls: "residential" } as never, e = { look: 0, way: { seg, side: 1, d: 10, dir: 1 }, x: 30, z: 6, yaw: 1.57, pace: 1.2, move: "walk", phase: 0, stop: 0, post: null, flee: 0, real: false, away: 30 } as never as StreetFolk["list"][number]; f.list.push(e); f.want = () => 1; f.step(0.1, 0, 0, 0.5, { x: 0, z: 0, dx: 1, dz: 0 }); expect(e.x).toBe(30); run("dance"); f.step(0.1, 0, 0, 0.5, { x: 0, z: 0, dx: 1, dz: 0 }); expect(e.x).not.toBe(30); expect(new THREE.Vector3(e.x, 0, e.z).distanceTo(new THREE.Vector3(30, 0, 6))).toBeLessThan(0.3);
  });
  it("achievements are won once and kept in the browser", () => { expect(new Set(TROPHIES.map(t => t.id)).size).toBe(TROPHIES.length); run("cash"); const first = checkTrophies().map(t => t.id); expect(first).toContain("lakh"); expect(first).toContain("cheat"); expect(checkTrophies()).toHaveLength(0); fresh(); forgetTrophies(); expect(Object.keys(trophies())).toContain("lakh"); });
});
