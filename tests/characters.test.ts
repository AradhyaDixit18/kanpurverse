import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { BONE_NAMES, HAIR_STYLES, JOINTS, SHIN_LEN, THIGH_LEN, bodyField, bodyPatch, humanHair, weigh } from "../apps/web/src/game/proceduralHuman";
import { GAITS, STRIKES, footPath, humanClips, legFor } from "../apps/web/src/game/motionClips";
import { TOP_CUTS, bandGeometry, bottomGeometry, hides, shoeGeometry, topGeometry, trim, type BottomCut, type TopCut } from "../apps/web/src/game/proceduralClothes";
import { buildCharacter, clipFor, locomotion } from "../apps/web/src/game/HumanAvatar";
import { FOOTING, stepVelocity } from "../apps/web/src/game/characterPhysics";
import { kitFor } from "../apps/web/src/game/peopleKit";

const finite = (a: ArrayLike<number>) => Array.from(a).every(Number.isFinite);
/** Every vertex's bone weights add up to 1 and point at real bones. */
function checkSkin(g: THREE.BufferGeometry) {
  const w = g.getAttribute("skinWeight"), b = g.getAttribute("skinIndex");
  for (let v = 0; v < w.count; v++) { expect(w.getX(v) + w.getY(v) + w.getZ(v) + w.getW(v)).toBeCloseTo(1, 4); expect(Math.max(b.getX(v), b.getY(v), b.getZ(v), b.getW(v))).toBeLessThan(BONE_NAMES.length); }
}

describe("bodies sculpted in code", () => {
  it("skeleton bones are unique and every parent is defined before its children", () => {
    expect(new Set(BONE_NAMES).size).toBe(BONE_NAMES.length);
    JOINTS.forEach(([, parent], i) => { if (parent) expect(BONE_NAMES.slice(0, i)).toContain(parent); });
  });
  for (const f of [false, true]) it((f ? "woman" : "man") + ": human height, feet on the ground, surface on the sculpt, full weights", () => {
    const p = bodyPatch(f, 0.55), d = bodyField(f), n = p.pos.length / 3; let lo = 9, hi = -9, off = 0; expect(finite(p.pos)).toBe(true); expect(finite(p.nor)).toBe(true);
    for (let v = 0; v < n; v++) { const x = p.pos[v * 3], y = p.pos[v * 3 + 1], z = p.pos[v * 3 + 2]; lo = Math.min(lo, y); hi = Math.max(hi, y); if (Math.abs(d(x, y, z)) > 0.003) off++; const w = weigh(x, y, z); expect(w.length).toBeLessThanOrEqual(4); expect(w.reduce((s, e) => s + e[1], 0)).toBeCloseTo(1, 6); }
    expect(lo).toBeGreaterThan(-0.005); expect(lo).toBeLessThan(0.03); expect(hi).toBeGreaterThan(1.78); expect(hi).toBeLessThan(1.83); expect(off / n).toBeLessThan(0.02);
  });
  it("hair grows on the head", () => {
    for (const name of Object.keys(HAIR_STYLES)) { const g = (humanHair(name, 0.8).scene.getObjectByName(name) as THREE.SkinnedMesh).geometry; g.computeBoundingBox(); const b = g.boundingBox!; expect(g.getAttribute("position").count, name).toBeGreaterThan(40); expect(b.max.y, name).toBeLessThan(1.87); expect(Math.max(b.max.x, -b.min.x), name).toBeLessThan(0.13); checkSkin(g); }
  });
});

describe("walking and running", () => {
  it("a planted foot moves back at exactly the ground speed, so shoes never slide", () => {
    for (const [name, g] of Object.entries(GAITS)) for (let q = 0.2; q < 0.9; q += 0.1) { const p = q * g.stance, e = 0.001; expect((footPath(g, p + e).ballZ - footPath(g, p).ballZ) / (e * g.time), name).toBeCloseTo(-g.speed, 3); }
  });
  it("no foot goes through the ground", () => { for (const g of Object.values(GAITS)) for (let p = 0; p < 1; p += 0.02) { const f = footPath(g, p); expect(f.ballY).toBeGreaterThan(0.034); expect(f.y).toBeGreaterThan(0.05); } });
  it("hip and knee angles put the ankle where it was asked to go", () => {
    for (const [dy, dz] of [[-0.8, 0.2], [-0.7, -0.3], [-0.6, 0.1], [-0.82, 0]]) { const l = legFor(dy, dz, 0); expect(-THIGH_LEN * Math.cos(l.hip) - SHIN_LEN * Math.cos(l.hip - l.knee)).toBeCloseTo(dy, 5); expect(THIGH_LEN * Math.sin(l.hip) + SHIN_LEN * Math.sin(l.hip - l.knee)).toBeCloseTo(dz, 5); expect(l.knee).toBeGreaterThanOrEqual(0); }
  });
  it("stride rate times stride length is the ground speed, and faster means a quicker step", () => {
    const stride = (n: string) => GAITS[n].speed * GAITS[n].time; let last = 0;
    for (let v = 0.3; v < 9.5; v += 0.2) { const l = locomotion(v); expect(l.cadence * (stride(l.a) * (1 - l.mix) + stride(l.b) * l.mix)).toBeCloseTo(v, 6); expect(l.mix).toBeGreaterThanOrEqual(0); expect(l.mix).toBeLessThanOrEqual(1); expect(l.cadence).toBeGreaterThan(last - 0.02); last = l.cadence; }
  });
  it("every gameplay state has a movement, and movements only turn real bones", () => {
    const clips = new Map(humanClips().map(c => [c.name, c]));
    for (const s of ["idle", "walk", "run", "sprint", "jump", "fall", "sit", "drive", "wave", "dance", "laugh", "celebrate", "talk", "highfive", "punch", "packet", "openpacket", "consume", "spit"] as const) for (const ride of ["car", "bike", "boat"] as const) expect(clips.has(clipFor(s, ride).clip), s).toBe(true);
    for (const c of clips.values()) { expect(c.duration).toBeGreaterThan(0.2); for (const t of c.tracks) { expect(BONE_NAMES).toContain(t.name.split(".")[0]); expect(finite(t.values)).toBe(true); } }
  });
  it("momentum: a step to get going, a step or two to stop, and no turning in mid-air", () => {
    const run = (from: number, want: number, grounded: boolean) => { let v = { x: 0, z: from }, t = 0; while (Math.abs(v.z - want) > 0.01 && t < 5) { v = stepVelocity(v, { x: 0, z: want }, grounded, 1 / 60); t += 1 / 60; } return t; };
    expect(run(0, 4.8, true)).toBeGreaterThan(0.25); expect(run(0, 4.8, true)).toBeLessThan(0.6); expect(run(7.8, 0, true)).toBeLessThan(0.6); expect(run(4.8, -4.8, false)).toBeGreaterThan(9.6 / FOOTING.air - 0.1);
  });
});

describe("clothes cut in code", () => {
  const tops: [TopCut, boolean][] = [["tee", false], ["shirt", false], ["fullshirt", false], ["tucked", false], ["kurta", false], ["kurti", true], ["blouse", true], ["jacket", true]];
  for (const [cut, f] of tops) it(cut + " hangs clear of the skin and ends at its hem", () => {
    const g = topGeometry(cut, f, 0.6), p = g.getAttribute("position"), skin = bodyField(f); let lo = 9, close = 9; checkSkin(g); expect(finite(p.array)).toBe(true);
    for (let v = 0; v < p.count; v++) { lo = Math.min(lo, p.getY(v)); close = Math.min(close, skin(p.getX(v), p.getY(v), p.getZ(v))); }
    expect(lo).toBeGreaterThan(TOP_CUTS[cut].hem - 0.002); expect(lo).toBeLessThan(TOP_CUTS[cut].hem + 0.02); expect(close).toBeGreaterThan(0.001);
  });
  const bottoms: [BottomCut, boolean][] = [["jeans", false], ["leggings", true], ["cargo", true], ["salwar", true], ["palazzo", true], ["saree", true]];
  for (const [cut, f] of bottoms) it(cut + " reaches from the waist to the ankle without touching the leg", () => {
    const g = bottomGeometry(cut, f, 0.6), p = g.getAttribute("position"), skin = bodyField(f); let lo = 9, hi = -9, close = 9; checkSkin(g);
    for (let v = 0; v < p.count; v++) { const y = p.getY(v); lo = Math.min(lo, y); hi = Math.max(hi, y); if (y > 0.15) close = Math.min(close, skin(p.getX(v), y, p.getZ(v))); }
    expect(lo).toBeGreaterThan(0.02); expect(lo).toBeLessThan(0.1); expect(hi).toBeGreaterThan(1.02); expect(close).toBeGreaterThan(0.001);
  });
  it("shoes stand on the ground, scarves and belts are real pieces of cloth", () => {
    for (const s of ["std", "boots", "juttis"] as const) { const g = shoeGeometry(s, 0.8); g.computeBoundingBox(); expect(g.boundingBox!.min.y).toBeGreaterThan(-0.005); expect(g.boundingBox!.min.y).toBeLessThan(0.02); checkSkin(g); }
    for (const [b, over, f] of [["dupatta", "kurti", true], ["pallu", "blouse", true], ["belt", "tucked", false], ["strap", "shirt", false], ["straps", "tee", false]] as const) { const g = bandGeometry(b, over, f, 0.7); expect(g.getAttribute("position").count, b).toBeGreaterThan(60); checkSkin(g); }
  });
  it("hems are cut exactly along the line, keeping the cloth on one side", () => {
    const pos: number[] = [], nor: number[] = [], idx: number[] = [], n = 11; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { pos.push(i / 10, j / 10, 0); nor.push(0, 0, 1); }
    for (let i = 0; i + 1 < n; i++) for (let j = 0; j + 1 < n; j++) { const a = i * n + j; idx.push(a, a + n, a + n + 1, a, a + n + 1, a + 1); }
    const cut = trim({ pos, nor, idx }, (x, y) => x + y - 0.93); let area = 0; for (let v = 0; v < cut.pos.length; v += 3) expect(cut.pos[v] + cut.pos[v + 1]).toBeLessThan(0.93 + 1e-9);
    for (let i = 0; i < cut.idx.length; i += 3) { const [a, b, c] = [0, 1, 2].map(k => cut.idx[i + k] * 3); area += ((cut.pos[b] - cut.pos[a]) * (cut.pos[c + 1] - cut.pos[a + 1]) - (cut.pos[c] - cut.pos[a]) * (cut.pos[b + 1] - cut.pos[a + 1])) / 2; }
    expect(area).toBeCloseTo(0.93 ** 2 / 2, 6);
  });
  it("skin under cloth is hidden; face, hands and bare forearms are not", () => {
    const half = hides("shirt", false), full = hides("fullshirt", false), forearm: [number, number, number] = [0.448, 1.157, -0.01];
    expect(half(0, 1.25, 0.11)).toBe(true); expect(half(0.09, 0.6, 0.07)).toBe(true); expect(half(0, 1.65, 0.09)).toBe(false); expect(half(0.09, 0.05, 0.1)).toBe(false); expect(half(...forearm)).toBe(false); expect(full(...forearm)).toBe(true);
  });
  it("a dressed person has one skeleton and a bounded number of pieces", () => {
    for (const f of [false, true]) for (const seed of [3, 8, 21]) {
      const { root, head } = buildCharacter({ body: f ? "f" : "m", skin: 2, hair: f ? 2 : 1, hairColor: 0, top: 0, bottom: 0, shoes: 0, accessory: 0 }, false, undefined, kitFor(seed, "pedestrian", f)); expect(head).toBeTruthy();
      const skeletons = new Set<THREE.Skeleton>(); let pieces = 0; root.traverse(o => { const m = o as THREE.SkinnedMesh; if (m.isMesh) pieces++; if (m.isSkinnedMesh) skeletons.add(m.skeleton); }); expect(skeletons.size).toBe(1); expect(pieces).toBeLessThanOrEqual(15);
    }
  }, 30_000);
});
