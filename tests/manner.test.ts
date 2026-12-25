import { describe, expect, it } from "vitest";
import { fidget, ROLL, rollSpeed, SIGNS } from "../apps/web/src/game/gestures";
import { habitOf, seedOf, standsAs } from "../apps/web/src/game/habits";
import { mannerOf, talkLoop } from "../apps/web/src/game/manner";
import { CLIP_NAMES, halfClips } from "../apps/web/src/game/motionClips";
import { STANCE } from "../apps/web/src/game/crowdMoves";
import { ANSWERS } from "../apps/web/src/game/refs";
import { NPCS } from "../packages/shared/src/index";

const known = new Set(CLIP_NAMES);
describe("hands that go with the words", () => {
  it("folds the palms for a greeting, throws up an arm in a warning and opens the hands for a question", () => {
    expect(mannerOf("नमस्ते दीदी, कइसी हो?").act).toBe("Namaste"); expect(mannerOf("अरे रुको!").act).toBe("Arre"); expect(mannerOf("पता नहीं भइया").act).toBe("Shrug"); expect(mannerOf("ऊ सामने वाली गली में").act).toBe("Point_Way");
    expect(mannerOf("का हाल है?").loop).toBe("Talk_B_Loop"); expect(mannerOf("मौसम बढ़िया है").act).toBeUndefined();
  });
  it("does not say two lines running with the same hands", () => { for (let n = 0; n < 9; n++) expect(mannerOf("मौसम बढ़िया है", n).loop).not.toBe(mannerOf("मौसम बढ़िया है", n + 1).loop); expect(new Set([0, 7, 14].map(t => talkLoop(t))).size).toBe(3); });
  it("only asks for movements that exist", () => {
    const asked = [...["नमस्ते", "अरे", "पता नहीं", "उधर", "हाँ", "आओ", "x"].flatMap(t => [mannerOf(t).act, mannerOf(t).loop]), ...SIGNS.map(s => s.clip), ...Object.values(ANSWERS).flat().map(a => a[0]), ...Object.values(STANCE).map(s => s!.clip), ...NPCS.flatMap(n => [0, 11, 22, 33].map(t => standsAs(n.id, t, 0))), "Roll", "Catch_Breath_Loop", "Listen_Loop", "Umbrella_Loop", "Cover_Head_Loop"].filter((v): v is string => !!v);
    for (const a of asked) expect(known.has(a), a).toBe(true);
  });
});
describe("small things she does by herself", () => {
  it("never the same twice running, no phone in a full hand, no wiping her brow at night", () => {
    let last = ""; for (let i = 0; i < 200; i++) { const f = fidget(last, i % 2 === 0, i % 3 === 0, (i * 0.137) % 1); expect(known.has(f), f).toBe(true); expect(f).not.toBe(last); if (i % 2) expect(f).not.toBe("Check_Phone"); if (i % 3) expect(f).not.toBe("Wipe_Brow"); last = f; }
  });
  it("gives every gesture its own key", () => { expect(new Set(SIGNS.map(s => s.key)).size).toBe(SIGNS.length); for (const s of SIGNS) expect(!!s.clip !== !!s.anim).toBe(true); });
});
describe("a roll", () => {
  it("carries her about three metres and slows down as she comes up", () => {
    expect(halfClips().get("Roll")!.time).toBeCloseTo(ROLL.time, 2); for (const v of [0, 4.8, 7.8]) { let far = 0, was = Infinity; for (let t = 0; t < ROLL.time; t += 1 / 60) { const s = rollSpeed(t, v); expect(s).toBeLessThanOrEqual(was + 1e-9); was = s; far += s / 60; } expect(far).toBeGreaterThan(2.7); expect(far).toBeLessThan(4.7); expect(was).toBeLessThan(2.7); }
  });
});
describe("ways of carrying oneself", () => {
  it("are the same for the same person and stoop with age", () => {
    const app = { body: "m", skin: 2, hair: 1, hairColor: 0, top: 0, bottom: 0, shoes: 0, accessory: 0 } as never, old = { ...(app as object), hairColor: 3 } as never;
    expect(habitOf({ app }, 5)).toEqual(habitOf({ app }, 5)); for (let s = 0; s < 30; s++) { expect(habitOf({ app: old }, s).bow).toBeGreaterThan(habitOf({ app }, s).bow); expect(Math.abs(habitOf({ app }, s).tip)).toBeLessThan(0.05); } expect(seedOf("ped_aman")).not.toBe(seedOf("ped_vikas"));
  });
});
