import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { LAYER, OFFSET, CAMERA_NEAR, depthStep } from "../apps/web/src/game/layers";
import { snapToShadowTexels } from "../apps/web/src/game/Sky";
import { resolveGraphics } from "../apps/web/src/game/graphics";
import { buildPlatform } from "../apps/web/src/game/cityStreets";

/** How high buildPlatform makes them unless told otherwise. */
const PLATFORM = 0.4;

describe("flicker root causes stay fixed", () => {
  it("ground layers are separated by more than the depth precision across the fog distance", () => {
    const ys = [...new Set<number>(Object.values(LAYER))].sort((a, b) => a - b); const gaps = ys.slice(1).map((y, i) => y - ys[i]);
    const minGap = Math.min(...gaps); const far = resolveGraphics("high").viewDistance;
    // Geometric separation alone covers the near city; polygon offsets (next test) resolve ties beyond it.
    expect(depthStep(120)).toBeLessThan(minGap / 2); expect(minGap).toBeGreaterThanOrEqual(0.0099); expect(far).toBeGreaterThan(250);
    expect(CAMERA_NEAR).toBeGreaterThanOrEqual(0.25);
  });
  it("every layer above the ground carries a stronger polygon offset than the layer below it", () => {
    const order = (Object.keys(LAYER) as (keyof typeof LAYER)[]).filter(k => k === "ground" || LAYER[k] > 0).sort((a, b) => LAYER[a] - LAYER[b]);
    for (let i = 1; i < order.length; i++) expect(OFFSET[order[i]]).toBeLessThan(OFFSET[order[i - 1]]);
  });
  it("shadow camera moves in whole texels in the light plane (no swimming while the player walks)", () => {
    const dir = new THREE.Vector3(0.5, 0.8, 0.3).normalize(); const texel = (2 * 55) / 2048;
    const u = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize(); const v = new THREE.Vector3().crossVectors(dir, u).normalize();
    for (const x of [0, 0.004, 0.011, 13.37, 472.2]) {
      const c = snapToShadowTexels({ x, y: 1, z: -330 + x }, dir, texel).clone();
      expect(Math.abs(c.dot(u) / texel - Math.round(c.dot(u) / texel))).toBeLessThan(1e-6);
      expect(Math.abs(c.dot(v) / texel - Math.round(c.dot(v) / texel))).toBeLessThan(1e-6);
      expect(c.distanceTo(new THREE.Vector3(x, 1, -330 + x))).toBeLessThan(texel);
    }
    const a = snapToShadowTexels({ x: 10, y: 0, z: 10 }, dir, texel).clone(), b = snapToShadowTexels({ x: 10 + texel * 0.2, y: 0, z: 10 }, dir, texel).clone();
    expect(a.distanceTo(b) / texel).toBeLessThan(1.5); // a sub-texel move shifts the map by at most one whole texel
  });
});

describe("railway platforms are solid and walkable", () => {
  it("stands within the character's autostep, with kerb faces down to the ground and something to stand on", () => {
    const p = buildPlatform([[0, 0], [0, 50], [6, 50], [6, 0], [0, 0]]), high = p.solid.filter((_, i) => i % 3 === 1), pos = p.paint.pos.filter((_, i) => i % 3 === 1);
    expect(Math.max(...high)).toBeCloseTo(PLATFORM); expect(Math.min(...high)).toBe(0); expect(PLATFORM).toBeLessThanOrEqual(0.45); expect(Math.min(...pos)).toBe(0); expect(p.solid.length % 9).toBe(0);
  });
});

describe("third-person camera collision", () => {
  it("always keeps the camera on the player's side of a wall, even when her back is against it", async () => {
    const { cameraClampDistance } = await import("../apps/web/src/game/characterPhysics");
    for (const toi of [0.05, 0.2, 0.35, 0.5, 0.8, 1.2, 3, 6]) expect(cameraClampDistance(toi)).toBeLessThan(toi);
    expect(cameraClampDistance(0.4)).toBeLessThan(0.8); // the old 0.8 m floor put the camera behind the wall here
    expect(cameraClampDistance(6)).toBeCloseTo(5.75);
  });
});

describe("load position", () => {
  it("lifts saved poses above platforms/steps so a load never starts inside a collider", async () => {
    const { spawnLift } = await import("../apps/web/src/game/characterPhysics");
    expect(spawnLift([440, 0.08, 1770])[1]).toBeGreaterThan(PLATFORM); // QA: an old save at y≈0 on the platform loaded knee-deep
    expect(spawnLift([1, -3, 2])).toEqual([1, 0.6, 2]);
    expect(spawnLift([1, 0.3, 2])[0]).toBe(1);
  });
});

describe("embedded-in-geometry recovery", () => {
  it("steps her up onto a platform whose collider streamed in around her, and leaves normal ground alone", async () => {
    const { embeddedLift, EMBED_PROBE } = await import("../apps/web/src/game/characterPhysics");
    // feet at 0.03 inside a 0.4 m slab: probe from 0.58 hits the top after 0.18
    expect(embeddedLift(0.03, 0.03 + EMBED_PROBE - PLATFORM)).toBeCloseTo(PLATFORM);
    expect(embeddedLift(0.0, EMBED_PROBE)).toBeNull(); // hit exactly at her feet: already standing on it
    expect(embeddedLift(0.0, null)).toBeNull();
    expect(embeddedLift(0.0, 0)).toBeNull(); // probe origin inside something tall: never teleport up through it
    expect(EMBED_PROBE).toBeGreaterThan(PLATFORM); expect(EMBED_PROBE).toBeLessThan(0.7);
  });
});
