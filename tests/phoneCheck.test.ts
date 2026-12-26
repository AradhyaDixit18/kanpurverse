import { afterEach, describe, expect, it, vi } from "vitest";
import { paceOf, verdictOf, whichPhone } from "../apps/web/src/ui/PhoneCheck";
import { runtime } from "../apps/web/src/game/playerStatus";
import { net } from "../apps/web/src/net/client";

afterEach(() => { vi.unstubAllGlobals(); runtime.trial = false; });
const even = (n: number, ms: number) => Array.from({ length: n }, () => ms);
describe("the phone check", () => {
  it("counts pictures, the worst moments and the stops", () => {
    const p = paceOf([...even(380, 1000 / 60), ...even(20, 50), 400]); expect(p.fps).toBeGreaterThan(48); expect(p.fps).toBeLessThan(56); expect(p.low).toBeLessThan(20); expect(p.worst).toBe(400); expect(p.stops).toBe(1); expect(p.usual).toBeCloseTo(1000 / 60); expect(paceOf([]).fps).toBe(0);
  });
  it("calls sixty a second good, thirty fair and twenty too slow", () => { expect(verdictOf(paceOf(even(600, 1000 / 60)))).toBe("good"); expect(verdictOf(paceOf(even(600, 1000 / 30)))).toBe("fair"); expect(verdictOf(paceOf(even(600, 50)))).toBe("slow"); expect(verdictOf(paceOf([...even(600, 1000 / 60), ...even(9, 220)]))).toBe("fair"); });
  it("names the phone from what its browser says", async () => {
    vi.stubGlobal("navigator", { maxTouchPoints: 5 }); expect(await whichPhone("Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15")).toBe("iPhone, iOS 18.5"); expect(await whichPhone("Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36")).toBe("SM-S911B, Android 14"); expect(await whichPhone("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15")).toBe("iPad");
    vi.stubGlobal("navigator", { maxTouchPoints: 5, userAgentData: { getHighEntropyValues: async () => ({ model: "Pixel 8", platform: "Android", platformVersion: "15.0.0" }) } }); expect(await whichPhone("Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36")).toBe("Pixel 8, Android 15.0.0");
  });
  it("writes nothing over the game kept on the phone", () => {
    const kept = new Map<string, string>([["kanpurverse.solo.v1", "mine"]]), box = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); }, removeItem: (k: string) => { kept.delete(k); } }; vi.stubGlobal("localStorage", box);
    runtime.trial = true; net.newGame(); expect(net.save()).toBe(true); net.disconnect(); expect([...kept]).toEqual([["kanpurverse.solo.v1", "mine"]]);
  });
});
