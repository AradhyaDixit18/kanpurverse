"use client";
/**
 * Draws the scooters and motorbikes outside the shops (parking.ts): one instanced mesh for each kind and distance, filled with whatever
 * is in front of the camera. Those close by are solid, can be shot at, and go over like skittles when a car ploughs into the row.
 */
import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { useRapier } from "@react-three/rapier";
import * as THREE from "three";
import type { Collider, RigidBody } from "@dimforge/rapier3d-compat";
import { VEHICLE_SPECS, type VehicleKind } from "@kanpurverse/shared";
import { coarsen } from "./coarsen";
import { Mesher } from "./mesher";
import { kitGeometry, kitSkin, wheelLayout, wheelMesh } from "./vehicleKit";
import { inView } from "./inView";
import { parking, type ParkedBike } from "./parking";
import { city } from "./tileYard";
import { playerPos, playerYaw, vehicleTelemetry } from "./refs";
import { SPECS } from "./vehicleSpecs";
import { shells, toughness, type Shell } from "./damage";
import { slowCar } from "./vehicleHits";
import { graphicsNow, useGraphics, useStore } from "../state/store";
import { sfx } from "../audio/sfx";

export const PARKED: VehicleKind[] = ["bike", "scooter", "cruiser", "sportbike"];
/** Metres at which each plainer copy takes over (full quality), how coarse it is, and how many of a kind there may be. */
const GRADES = [5.5, 16, 42, 85, 150] as const, CELLS = [0, 0.05, 0.1, 0.2, 0.34] as const, ROOM = [14, 40, 90, 150, 260] as const;
const models = new Map<VehicleKind, THREE.BufferGeometry[]>();
/** A whole two-wheeler as one mesh, and its plainer copies. */
export function parkedModels(kind: VehicleKind) { let l = models.get(kind); if (!l) { const s = VEHICLE_SPECS[kind], k = new Mesher(); k.model(kitGeometry(kind)); for (const w of wheelLayout(kind)) k.at([w.x, s.wheelR - s.size[1] / 2, w.z], () => k.model(wheelMesh(s.wheelR, w.width, w.style))); const g = k.geometry(); l = CELLS.map(c => (c ? coarsen(g, c, true) : g)); models.set(kind, l); } return l; }

class Rank {
  readonly root = new THREE.Group(); private sets: { mesh: THREE.InstancedMesh; tint: THREE.InstancedBufferAttribute }[][]; private skin = kitSkin(0xffffff, undefined, true); private near: ParkedBike[] = []; private spots = new Map<ParkedBike, THREE.Matrix4>(); private solid = new Map<ParkedBike, Collider>(); private body: RigidBody | null = null; private hit = new Map<ParkedBike, Shell>();
  private seen = { yard: -1, list: -1, x: 1e9, z: 1e9 }; private view = { p: new THREE.Vector3(1e9, 0, 0), q: new THREE.Quaternion() }; private o = new THREE.Object3D(); private lift = new THREE.Matrix4(); private c = new THREE.Color();
  constructor(shadow: boolean, private physics: Pick<ReturnType<typeof useRapier>, "world" | "rapier">) {
    this.root.name = "parked"; this.sets = PARKED.map(kind => parkedModels(kind).map((g, i) => { const own = new THREE.BufferGeometry(), tint = new THREE.InstancedBufferAttribute(new Uint8Array(ROOM[i] * 4), 4, true); for (const [n, a] of Object.entries(g.attributes)) own.setAttribute(n, a); own.setIndex(g.getIndex()); own.setAttribute("aBody", tint); const mesh = new THREE.InstancedMesh(own, this.skin.mat, ROOM[i]); mesh.name = "parked:" + kind; mesh.castShadow = shadow && i < 3; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 200); mesh.count = 0; mesh.visible = false; tint.setUsage(THREE.DynamicDrawUsage); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.root.add(mesh); return { mesh, tint }; }));
  }
  /** Where one stands, wheels on the ground whichever way it leans. */
  private place(b: ParkedBike) { let m = this.spots.get(b); if (!m) this.spots.set(b, (m = new THREE.Matrix4())); else if (!b.live) return m; const half = SPECS[b.kind].size[1] / 2, over = Math.abs(b.lean) > 0.5 ? (Math.abs(b.lean) - 0.5) * 0.28 : 0; this.o.position.set(b.x, over, b.z); this.o.rotation.set(0, b.yaw, b.lean, "YXZ"); this.o.updateMatrix(); return m.multiplyMatrices(this.o.matrix, this.lift.makeTranslation(0, half, 0)); }
  update(camera: THREE.Camera, frame: number, dt: number) {
    const yard = city.yard, S = this.seen, { near: g, viewDistance } = graphicsNow(), reach = Math.min(GRADES[4] * Math.max(0.6, g), viewDistance * 0.5), x = playerPos.x, z = playerPos.z; if (yard && yard.version !== S.yard) { S.yard = yard.version; parking.sync(yard.bikes()); }
    if (S.list !== parking.version || Math.hypot(x - S.x, z - S.z) > 6) { Object.assign(S, { list: parking.version, x, z }); this.near = parking.list.filter(b => Math.abs(b.x - x) < reach + 12 && Math.hypot(b.x - x, b.z - z) < reach + 12); for (const b of this.spots.keys()) if (!this.near.includes(b)) this.spots.delete(b); this.touch(); this.view.p.x = 1e9; }
    if (vehicleTelemetry.kind && Math.abs(vehicleTelemetry.speed) > 2.5) this.plough(); const moving = this.near.some(b => b.live); if (moving) { for (const b of this.near) if (b.live && b.down) this.loosen(b); parking.step(Math.min(dt, 0.05), this.near); }
    const p = camera.position, q = camera.quaternion; if (!moving && p.distanceToSquared(this.view.p) < 0.06 && Math.abs(q.dot(this.view.q)) > 0.99995) return; this.view.p.copy(p); this.view.q.copy(q);
    const n = PARKED.map(() => [0, 0, 0, 0, 0]); for (const b of this.near) {
      const d = Math.hypot(b.x - p.x, b.z - p.z); if (d > reach || (d > 12 && !inView(camera, frame, b.x, 0.6, b.z, 4))) continue; const far = d / g; let i = far < GRADES[0] ? 0 : far < GRADES[1] ? 1 : far < GRADES[2] ? 2 : far < GRADES[3] ? 3 : 4; const k = PARKED.indexOf(b.kind); while (i < 4 && n[k][i] >= ROOM[i]) i++; const at = n[k][i]; if (at >= ROOM[i]) continue; n[k][i]++;
      const s = this.sets[k][i]; s.mesh.setMatrixAt(at, this.place(b)); this.c.setHex(b.color); s.tint.setXYZW(at, this.c.r, this.c.g, this.c.b, 1); }
    this.sets.forEach((l, k) => l.forEach((s, i) => { const c = n[k][i]; s.mesh.count = c; s.mesh.visible = c > 0; if (!c) return; s.mesh.instanceMatrix.clearUpdateRanges(); s.mesh.instanceMatrix.addUpdateRange(0, c * 16); s.mesh.instanceMatrix.needsUpdate = true; s.tint.clearUpdateRanges(); s.tint.addUpdateRange(0, c * 4); s.tint.needsUpdate = true; }));
  }
  /** What stands in front of her wheels goes over before they reach it, and costs her a little speed. */
  private plough() {
    const spec = SPECS[vehicleTelemetry.kind as VehicleKind]; if (!spec || spec.cls === "boat" || spec.cls === "air" || playerPos.y > 2.2) return; const yaw = playerYaw.v, fx = Math.sin(yaw), fz = Math.cos(yaw), v = Math.abs(vehicleTelemetry.speed), way = vehicleTelemetry.reverse ? -1 : 1, [w, , l] = spec.size;
    for (const b of this.near) { if (b.down && !b.live && Math.hypot(b.x - playerPos.x, b.z - playerPos.z) > l) continue; const dx = b.x - playerPos.x, dz = b.z - playerPos.z, along = (dx * fx + dz * fz) * way, side = dx * fz - dz * fx, turn = Math.abs(Math.sin(b.yaw - yaw)), long = 0.32 + 0.62 * (1 - turn), wide = 0.32 + 0.62 * turn; if (along < -0.4 || along > l / 2 + long + 0.15 + v * 0.05 || Math.abs(side) > w / 2 + wide * 0.86) continue; if (b.down) { if (Math.abs(b.vx) + Math.abs(b.vz) < 1) { b.vx += fx * way * v * 0.4; b.vz += fz * way * v * 0.4; b.live = true; } continue; } parking.topple(b, fx * way + (side > 0 ? fz : -fz) * 0.35, fz * way - (side > 0 ? fx : -fx) * 0.35, Math.min(9, v)); this.loosen(b); slowCar(spec.cls === "two" ? 0.62 : spec.cls === "heavy" ? 0.97 : 0.88); sfx.crash(Math.min(0.7, 0.2 + v * 0.03)); }
  }
  private loosen(b: ParkedBike) { const c = this.solid.get(b); if (c) { this.physics.world.removeCollider(c, false); this.solid.delete(b); } }
  /** Solid to her and to other vehicles, and known to shots and blasts, while it is close. */
  private touch() {
    const { world, rapier } = this.physics, keep = new Set<ParkedBike>(); for (const b of this.near) { if (Math.hypot(b.x - playerPos.x, b.z - playerPos.z) > 46) continue; keep.add(b); const [, h] = SPECS[b.kind].size;
      if (!this.hit.has(b)) { const full = toughness(b.kind), s: Shell = { id: b.id, kind: b.kind, color: b.color, x: b.x, y: 0, z: b.z, yaw: b.yaw, halfW: 0.36, halfL: 0.95, tall: h, hp: full, full, fuse: null, by: "them", gone: () => { this.loosen(b); parking.take(b.id); }, knock: (_d, dx, dz, shove) => { if (shove > 0.9) { parking.topple(b, dx, dz, shove); this.loosen(b); } } }; this.hit.set(b, s); shells.set(b.id, s); }
      if (b.down || this.solid.has(b)) continue; this.body ??= world.createRigidBody(rapier.RigidBodyDesc.fixed()); this.solid.set(b, world.createCollider(rapier.ColliderDesc.cuboid(0.27, 0.5, 0.9).setTranslation(b.x, 0.5, b.z).setRotation({ x: 0, y: Math.sin(b.yaw / 2), z: 0, w: Math.cos(b.yaw / 2) }), this.body)); }
    for (const b of [...this.solid.keys()]) if (!keep.has(b)) this.loosen(b); for (const [b, s] of this.hit) { if (keep.has(b)) { s.x = b.x; s.z = b.z; continue; } if (shells.get(b.id) === s) shells.delete(b.id); this.hit.delete(b); }
  }
  dispose() { for (const s of this.hit.values()) if (shells.get(s.id) === s) shells.delete(s.id); this.hit.clear(); for (const l of this.sets) for (const s of l) { s.mesh.geometry.dispose(); s.mesh.dispose(); } this.skin.mat.dispose(); if (this.body) this.physics.world.removeRigidBody(this.body); this.body = null; this.solid.clear(); }
}

export function ParkedBikes() {
  const g = useGraphics(), shadow = g.shadows !== "off" && g.smallShadows, { world, rapier } = useRapier(), rank = useMemo(() => new Rank(shadow, { world, rapier }), [shadow, world, rapier]); useEffect(() => () => rank.dispose(), [rank]); useEffect(() => () => parking.reset(), []);
  useFrame(({ camera, clock }, dt) => rank.update(camera, clock.elapsedTime, useStore.getState().paused ? 0 : dt)); return <primitive object={rank.root} />;
}
