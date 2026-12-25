"use client";
/**
 * The traffic beyond the nearest few vehicles. From a way off each one is a copy among others of its kind: body, wheels and whoever is
 * riding in one plain mesh with its own paint, so a crowded road costs no more to draw than an empty one. Traffic.tsx takes over as a
 * vehicle comes near; the two never draw it at once. The shadows of those that are near are thrown from here too, all of a kind together.
 */
import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { VEHICLE_SPECS, type VehicleKind } from "@kanpurverse/shared";
import { carGeometry, carSkin, DESIGNS } from "./carBody";
import { coarsen } from "./coarsen";
import { vehicleCullDistance } from "./graphics";
import { inView } from "./inView";
import { Mesher, modelMaterial } from "./mesher";
import { CREWS, crewOf, rider } from "./riders";
import type { TrafficSim } from "./trafficSim";
import { kitGeometry, kitSkin, wheelLayout, wheelMesh } from "./vehicleKit";
import { beam, contactShadow } from "./vehicleModels";
import { graphicsNow, useGraphics, useStore } from "../state/store";

/** Metres at which a vehicle becomes a copy, and at which the copy becomes a plainer one (full quality). */
const FAR = 31, FARTHER = 100;
/** A shadow is thrown by a slightly smaller copy inside the vehicle, so that the plain shape never darkens the fine one. */
const INSIDE = new THREE.Vector3(0.93, 0.95, 0.965);
/** Whether the people on it can be seen from far off, and so belong to the picture. */
const open = (kind: VehicleKind) => { const c = VEHICLE_SPECS[kind].cls; return c === "two" || c === "three" || c === "pedal"; };
/** Which of its kind's crews a vehicle has, as far as can be told from a distance. */
export const farCrew = (kind: VehicleKind, index: number) => (open(kind) ? index % CREWS : 0);
const bodies = new Map<string, [THREE.BufferGeometry, THREE.BufferGeometry]>(), plain = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
const plainer = (g: THREE.BufferGeometry) => { let p = plain.get(g); if (!p) plain.set(g, (p = coarsen(g, 0.1, true))); return p; };
/** A vehicle as it looks from far away, at two finenesses. Cars have their wheels apart, because their paint is worked out from where a point lies on the body. */
export function farModels(kind: VehicleKind, crew: number): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const key = kind + ":" + crew; let two = bodies.get(key); if (two) return two; const s = VEHICLE_SPECS[kind]; if (DESIGNS[kind]) two = [carGeometry(kind, 0.15), carGeometry(kind, 0.24)];
  else { const k = new Mesher(); k.model(plainer(kitGeometry(kind))); for (const w of wheelLayout(kind)) k.at([w.x, s.wheelR - s.size[1] / 2, w.z], () => k.model(plainer(wheelMesh(s.wheelR, w.width, w.style)))); if (open(kind)) for (const who of crewOf(kind, crew)) { const r = rider(kind, who); k.at(r.p, () => k.model(r.far), [0, r.turn, 0]); } const g = k.geometry(); two = [g, coarsen(g, 0.2, true)]; }
  bodies.set(key, two); return two;
}
let round: THREE.BufferGeometry | null = null;
/** Any car's wheel, one metre across the radius and the tread. */
const carWheel = () => { if (!round) { const k = new Mesher(); k.paint(0x17181a, 0.9); k.cyl(0, 0, 0, 1, 1, 16, 1, "x"); k.paint(0x9a9da1, 0.4, 0.7); for (const s of [-1, 1]) k.cyl(s * 0.5, 0, 0, 0.62, 0.06, 12, 0.62, "x"); round = k.geometry(); } return round; };

interface Set3 { meshes: THREE.InstancedMesh[]; tints: THREE.InstancedBufferAttribute[]; n: number[]; car: boolean; /** Drawn for the sun alone. */ dark: THREE.InstancedMesh | null; k: number }
const _m = new THREE.Matrix4(), _w = new THREE.Matrix4(), _l = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, "YXZ"), _p = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1), _s = new THREE.Vector3(), _c = new THREE.Color();
class Fleet {
  readonly root = new THREE.Group(); private sets = new Map<string, Set3>(); private lamp = new THREE.Vector4(); private kit = kitSkin(0xffffff, this.lamp, true); private skins: { dispose: () => void }[] = []; private wheels: THREE.InstancedMesh; private shades: THREE.InstancedMesh; private pools: THREE.InstancedMesh; private under: THREE.InstancedMesh; private treads = 0; private sun = 62;
  constructor(private kinds: VehicleKind[], private paint: (i: number) => number, shadow: boolean) {
    this.root.name = "traffic:far"; const many = new Map<string, number>(); kinds.forEach((k, i) => { const key = this.key(i); many.set(key, (many.get(key) ?? 0) + 1); void k; }); const cars = kinds.filter(k => DESIGNS[k]).length, add = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => { const o = new THREE.InstancedMesh(g, m, Math.max(1, n)); o.name = "traffic:far"; o.frustumCulled = false; o.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 400); o.count = 0; o.visible = false; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.root.add(o); return o; };
    for (const [key, n] of many) { const [kind, crew] = key.split(":") as [VehicleKind, string], car = !!DESIGNS[kind]; let mat: THREE.Material = this.kit.mat; if (car) { const s = carSkin(kind, 0xffffff, this.lamp, true); this.skins.push(s); mat = s.far; }
      const set: Set3 = { meshes: [], tints: [], n: [0, 0], car, dark: null, k: 0 }; for (const [i, g] of farModels(kind, Number(crew)).entries()) { const own = new THREE.BufferGeometry(), tint = new THREE.InstancedBufferAttribute(new Uint8Array(n * 4), 4, true); for (const [name, a] of Object.entries(g.attributes)) own.setAttribute(name, a); own.setIndex(g.getIndex()); own.setAttribute("aBody", tint); own.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 6); tint.setUsage(THREE.DynamicDrawUsage); const mesh = add(own, mat, n); mesh.castShadow = shadow && i === 0; mesh.receiveShadow = true; set.meshes.push(mesh); set.tints.push(tint); }
      if (shadow) { const dark = add(set.meshes[0].geometry, mat, n); dark.name = "traffic:shade"; dark.castShadow = true; dark.count = 0; dark.onBeforeShadow = () => { dark.count = set.k; }; dark.onAfterShadow = () => { dark.count = 0; }; set.dark = dark; } this.sets.set(key, set); }
    this.under = add(carWheel(), modelMaterial(true), cars * 4); this.under.name = "traffic:shade"; this.under.castShadow = shadow; this.under.onBeforeShadow = () => { this.under.count = this.treads; }; this.under.onAfterShadow = () => { this.under.count = 0; };
    this.wheels = add(carWheel(), modelMaterial(true), cars * 4); const blob = contactShadow(), glow = beam(); this.shades = add(blob.geo, blob.mat, kinds.length); this.shades.renderOrder = 2; this.pools = add(glow.geo, glow.mat, kinds.length); this.pools.renderOrder = 3;
  }
  private key(i: number) { return this.kinds[i] + ":" + farCrew(this.kinds[i], i); }
  draw(sim: TrafficSim, camera: THREE.Camera, frame: number) {
    const { near, viewDistance } = graphicsNow(), p = camera.position, reach = vehicleCullDistance(viewDistance), hour = useStore.getState().worldTime, dark = hour < 0.25 || hour > 0.75; this.lamp.set(dark ? 1.35 : 0, dark ? 0.7 : 0, 0, 0); for (const s of this.sets.values()) s.n[0] = s.n[1] = s.k = 0; let wheels = 0, shades = 0, pools = 0; this.treads = 0;
    sim.movers.forEach((m, i) => {
      if (!m.live || i >= this.kinds.length) { m.far = false; return; } const d = Math.hypot(m.x - p.x, m.y - p.y, m.z - p.z); m.far = !m.held && !m.empty && d > FAR * near * (m.far ? 0.95 : 1.05); const kind = this.kinds[i], s = VEHICLE_SPECS[kind], [W, H, L] = s.size, set = this.sets.get(this.key(i))!;
      if (!m.far) { if (set.dark && d < this.sun && inView(camera, frame, m.x, m.y + 1, m.z, 12)) { _m.compose(_p.set(m.x + (m.kx ?? 0), m.y + H / 2, m.z + (m.kz ?? 0)), _q.setFromEuler(_e.set(m.pitch, m.yaw + (m.ka ?? 0), 0)), INSIDE); set.dark.setMatrixAt(set.k++, _m); if (set.car) for (const w of wheelLayout(kind)) this.under.setMatrixAt(this.treads++, _w.multiplyMatrices(_m, _l.makeTranslation(w.x, s.wheelR - H / 2, w.z).scale(_s.set(w.width * 0.9, s.wheelR * 0.96, s.wheelR * 0.96)))); } return; } if (d > reach || !inView(camera, frame, m.x, m.y + 1, m.z, 7)) return;
      const k = d < FARTHER * near ? 0 : 1, at = set.n[k]++; _m.compose(_p.set(m.x, m.y + H / 2, m.z), _q.setFromEuler(_e.set(m.pitch, m.yaw, 0)), _one); set.meshes[k].setMatrixAt(at, _m); _c.setHex(this.paint(i)); set.tints[k].setXYZW(at, _c.r, _c.g, _c.b, 1);
      if (set.car) for (const w of wheelLayout(kind)) this.wheels.setMatrixAt(wheels++, _w.multiplyMatrices(_m, _l.makeTranslation(w.x, s.wheelR - H / 2, w.z).scale(_s.set(w.width, s.wheelR, s.wheelR))));
      if (d < 150) this.shades.setMatrixAt(shades++, _w.multiplyMatrices(_m, _l.makeTranslation(0, 0.02 - H / 2, 0).scale(_s.set(W * 1.55, 1, L * 1.22)))); if (dark && d < 170) this.pools.setMatrixAt(pools++, _w.multiplyMatrices(_m, _l.makeTranslation(0, 0.05 - H / 2, L / 2 + 4.4).scale(_s.set(s.cls === "two" ? 2.6 : 4.4, 1, 9))));
    });
    const put = (o: THREE.InstancedMesh, n: number) => { o.count = n; o.visible = n > 0; if (n) { o.instanceMatrix.clearUpdateRanges(); o.instanceMatrix.addUpdateRange(0, n * 16); o.instanceMatrix.needsUpdate = true; } };
    for (const s of this.sets.values()) s.meshes.forEach((o, k) => { put(o, s.n[k]); if (s.n[k]) { s.tints[k].clearUpdateRanges(); s.tints[k].addUpdateRange(0, s.n[k] * 4); s.tints[k].needsUpdate = true; } }); for (const s of this.sets.values()) if (s.dark) { put(s.dark, s.k); s.dark.count = 0; } put(this.under, this.treads); this.under.count = 0; put(this.wheels, wheels); put(this.shades, shades); put(this.pools, pools);
  }
  dispose() { for (const s of this.sets.values()) for (const o of [...s.meshes, ...(s.dark ? [s.dark] : [])]) { o.geometry.dispose(); o.dispose(); } this.wheels.dispose(); this.under.dispose(); this.shades.dispose(); this.pools.dispose(); this.kit.mat.dispose(); for (const s of this.skins) s.dispose(); }
}
export function FarTraffic({ sim, kinds, paint }: { sim: TrafficSim; kinds: VehicleKind[]; paint: (i: number) => number }) {
  const g = useGraphics(), shadow = g.shadows !== "off" && g.smallShadows, fleet = useMemo(() => new Fleet(kinds, paint, shadow), [sim, shadow]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => fleet.dispose(), [fleet]); useFrame(({ camera, clock }) => fleet.draw(sim, camera, clock.elapsedTime)); return <primitive object={fleet.root} />;
}
