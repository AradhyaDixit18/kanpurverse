import { describe, it, expect } from "vitest";
import { LAND_KINDS, SPECIAL_KINDS, VEHICLE_SPECS, VEHICLE_SPAWNS, vehicleSeatPose, type VehicleKind } from "@kanpurverse/shared";
import { plateText } from "../apps/web/src/game/vehicleModels";
import { kitGeometry, wheelLayout, wheelMesh } from "../apps/web/src/game/vehicleKit";
import { carField, carGeometry, DESIGNS } from "../apps/web/src/game/carBody";

const kinds = LAND_KINDS as VehicleKind[];
describe("vehicle detail", () => {
  it("registration plates use the Kanpur Nagar code in the Indian layout", () => {
    const seen = new Set<string>(); for (const v of VEHICLE_SPAWNS) { const t = plateText(v.kind, v.color); expect(t).toMatch(/^UP 78 [A-HJ-NPR-Z]{2} \d{4}$/); seen.add(t); }
    expect(seen.size).toBeGreaterThan(VEHICLE_SPAWNS.length * 0.7); expect(plateText("hatchback", 0xc8102e)).toBe(plateText("hatchback", 0xc8102e));
  });
  it("every wheel turns on an axle along x and its tread is at the wheel radius", () => {
    for (const k of kinds) { const R = VEHICLE_SPECS[k].wheelR, w = wheelLayout(k)[0], p = wheelMesh(R, w.width, w.style).getAttribute("position"); let max = 0, side = 0; for (let i = 0; i < p.count; i++) { max = Math.max(max, Math.hypot(p.getY(i), p.getZ(i))); side = Math.max(side, Math.abs(p.getX(i))); } expect(max, k).toBeGreaterThan(R * 0.985); expect(max, k).toBeLessThan(R * 1.015); expect(side, k).toBeLessThan(w.width * 0.7); }
  });
  it("wheels stand within the body, front ones ahead of the rear, the right wheelbase apart", () => {
    for (const k of kinds) { const l = wheelLayout(k), s = VEHICLE_SPECS[k], f = l.filter(w => w.front), r = l.filter(w => !w.front); expect(f.length && r.length, k).toBeTruthy(); expect(f[0].z - r[0].z, k).toBeGreaterThan(s.wheelBase * 0.88); expect(f[0].z - r[0].z, k).toBeLessThan(s.wheelBase * 1.12); for (const w of l) { expect(Math.abs(w.x) + w.width / 2, k).toBeLessThanOrEqual(s.size[0] / 2 + 0.02); expect(Math.abs(w.z), k).toBeLessThan(s.size[2] / 2); } }
  });
  it("trim and bodywork are finite and stay close to the collision box", () => {
    for (const k of kinds) { const g = kitGeometry(k), b = g.boundingBox!, [w, h, l] = VEHICLE_SPECS[k].size; for (const v of g.getAttribute("position").array) expect(Number.isFinite(v)).toBe(true); const odd = SPECIAL_KINDS.includes(k); expect(b.max.x, k).toBeLessThan(w / 2 + (odd ? 0.75 : 0.32)); expect(b.min.y, k).toBeGreaterThan(-h / 2 - 0.001); expect(b.max.y, k).toBeLessThan(h / 2 + (odd ? 0.8 : 0.24)); expect(Math.max(b.max.z, -b.min.z), k).toBeLessThan(l / 2 + (odd ? 0.9 : 0.3)); expect(g.getIndex()!.count / 3, k).toBeLessThan(k === "monster" ? 19000 : 18000); }
  });
  it("sculpted car skins are closed, face outwards, and leave the wheels clear", () => {
    for (const k of Object.keys(DESIGNS) as VehicleKind[]) {
      const g = carGeometry(k, 0.1), p = g.getAttribute("position"), idx = g.getIndex()!, edges = new Map<string, number>(); let vol = 0; for (let i = 0; i < idx.count; i += 3) { const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)], [a, b, c] = t.map(j => [p.getX(j), p.getY(j), p.getZ(j)]); vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; for (let e = 0; e < 3; e++) { const u = t[e], v = t[(e + 1) % 3], key = Math.min(u, v) + ":" + Math.max(u, v); edges.set(key, (edges.get(key) ?? 0) + (u < v ? 1 : -1)); } }
      expect(vol, k).toBeGreaterThan(4); expect([...edges.values()].filter(n => n !== 0).length, k).toBe(0); const f = carField(k), s = VEHICLE_SPECS[k]; for (const w of wheelLayout(k)) for (let q = 0; q < 12; q++) { const a = (q / 12) * Math.PI * 2; expect(f(Math.abs(w.x) + w.width / 2, s.wheelR + Math.sin(a) * s.wheelR, w.z + Math.cos(a) * s.wheelR), k).toBeGreaterThan(0); }
    }
  });
  it("people in cars keep their feet on the floor and their heads under the roof", () => {
    for (const k of kinds) { const s = VEHICLE_SPECS[k], d = DESIGNS[k]; if (!d) continue; for (const seat of ["driver", "passenger"] as const) { const p = vehicleSeatPose(k, seat), base = p.p[1] + s.size[1] / 2; expect(base + p.hold.feet[0][1] * p.scale - 0.08, k).toBeGreaterThan(d.gc + 0.08); expect(p.eye[1] + s.size[1] / 2 + 0.13, k).toBeLessThan(d.peak[1] - 0.08); } }
  });
});
