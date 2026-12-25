"use client";
/**
 * Puts up the things that stand about between the houses (yardModels.ts) at the places yardPlacement.ts gives them. One instanced mesh per
 * kind and distance, filled again as she moves; squares are worked out a few at a time and remembered. Those close by are solid.
 */
import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { useRapier } from "@react-three/rapier";
import * as THREE from "three";
import type { Collider, RigidBody } from "@dimforge/rapier3d-compat";
import { coarsen } from "./coarsen";
import { modelMaterial } from "./mesher";
import { YARD } from "./yardModels";
import { yardIn, YARD_CELL, type Yard } from "./yardPlacement";
import { parking } from "./parking";
import { streetPoles, streetStalls } from "./propPlacement";
import { city } from "./tileYard";
import { TILE } from "./groundMask";
import { TREE_STRIDE } from "./cityTile";
import { roadsVersion } from "./roads";
import { playerPos } from "./refs";
import { graphicsNow, useGraphics, useStore } from "../state/store";

/** As made, lighter, and a silhouette in the right colours; the distances (m) are for full quality. Cloth has two sides, which must not be averaged away. */
const GRADES = [15, 40] as const, MOST = 40, graded = new Map<string, THREE.BufferGeometry[]>();
export const yardGrades = (name: string) => { let l = graded.get(name); if (!l) { const g = YARD[name].make(); l = name.startsWith("washing") ? [g, g, coarsen(g, 0.1)] : [g, coarsen(g, 0.05, true), coarsen(g, 0.12, true)]; graded.set(name, l); } return l; };

class Field {
  readonly root = new THREE.Group(); private sets = new Map<string, THREE.InstancedMesh[]>(); private known = new Map<string, Yard | null>(); private at = { x: 1e9, z: 1e9 }; private done = false; private roads = -1; private solid = new Map<Yard, Collider>(); private body: RigidBody | null = null; private o = new THREE.Object3D();
  constructor(private shadow: boolean, private physics: Pick<ReturnType<typeof useRapier>, "world" | "rapier">) { this.root.name = "yards"; }
  private meshes(name: string) { let l = this.sets.get(name); if (!l) { l = yardGrades(name).map((g, i) => { const m = new THREE.InstancedMesh(g, modelMaterial(), MOST); m.name = "yard:" + name; m.castShadow = this.shadow && i < 2; m.receiveShadow = true; m.count = 0; m.visible = false; this.root.add(m); return m; }); this.sets.set(name, l); } return l; }
  update(x: number, z: number, reach: number, near: number) {
    const v = roadsVersion(); if (v !== this.roads) { this.roads = v; this.known.clear(); this.done = false; } if (this.done && Math.hypot(x - this.at.x, z - this.at.z) < 4) return;
    const n = Math.ceil(reach / YARD_CELL), a = Math.floor(x / YARD_CELL), b = Math.floor(z / YARD_CELL), list: { y: Yard; d: number }[] = []; let budget = useStore.getState().worldReady ? 14 : 400; this.done = true;
    for (let i = a - n; i <= a + n; i++) for (let j = b - n; j <= b + n; j++) { const d = Math.hypot((i + 0.5) * YARD_CELL - x, (j + 0.5) * YARD_CELL - z); if (d > reach) continue; const k = i + "," + j; let y = this.known.get(k); if (y === undefined) { if (budget-- <= 0) { this.done = false; continue; } y = yardIn(i, j); this.known.set(k, y); } if (y) list.push({ y, d }); }
    // a trunk, a pole or a stall that is there already stays, and this goes
    const woods = new Map((city.yard?.trees() ?? []).map(t => [t.key, t.list])), rides = parking.list.filter(b => Math.abs(b.x - x) < reach + 3 && Math.abs(b.z - z) < reach + 3), clash = (y: Yard) => { const r = y.name.startsWith("washing") ? 2.2 : 1; if (rides.some(b => Math.hypot(b.x - y.x, b.z - y.z) < 1 + r)) return true; if (streetStalls.list.some(s => Math.hypot(s.p[0] - y.x, s.p[1] - y.z) < 1.5 + r) || streetPoles.list.some(s => Math.hypot(s.p[0] - y.x, s.p[1] - y.z) < r)) return true; const t = woods.get(Math.floor(y.x / TILE) + "," + Math.floor(y.z / TILE)); if (t) for (let i = 0; i < t.length; i += TREE_STRIDE) if (Math.abs(t[i] - y.x) < r && Math.abs(t[i + 1] - y.z) < r) return true; return false; };
    for (let i = list.length - 1; i >= 0; i--) if (clash(list[i].y)) list.splice(i, 1);
    this.at = { x, z }; if (this.known.size > 6000) this.known.clear(); const count = new Map<THREE.InstancedMesh, number>();
    for (const { y, d } of list) { const m = this.meshes(y.name)[d < GRADES[0] * near ? 0 : d < GRADES[1] * near ? 1 : 2], c = count.get(m) ?? 0; if (c >= MOST) continue; this.o.position.set(y.x, 0, y.z); this.o.rotation.y = y.yaw; this.o.updateMatrix(); m.setMatrixAt(c, this.o.matrix); count.set(m, c + 1); }
    for (const l of this.sets.values()) for (const m of l) { const c = count.get(m) ?? 0; m.count = c; m.visible = c > 0; if (c) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); } } this.touch(list);
  }
  /** What she or a car can bump into. */
  private touch(list: { y: Yard; d: number }[]) {
    const { world, rapier } = this.physics, keep = new Set<Yard>(); for (const { y, d } of list) { const h = YARD[y.name].half; if (d > 34 || !h[1]) continue; keep.add(y); if (this.solid.has(y)) continue; this.body ??= world.createRigidBody(rapier.RigidBodyDesc.fixed()); this.solid.set(y, world.createCollider(rapier.ColliderDesc.cuboid(...h).setTranslation(y.x, h[1], y.z).setRotation({ x: 0, y: Math.sin(y.yaw / 2), z: 0, w: Math.cos(y.yaw / 2) }), this.body)); }
    for (const [y, c] of this.solid) if (!keep.has(y)) { world.removeCollider(c, false); this.solid.delete(y); }
  }
  dispose() { for (const l of this.sets.values()) for (const m of l) m.dispose(); this.sets.clear(); this.root.clear(); if (this.body) this.physics.world.removeRigidBody(this.body); this.body = null; this.solid.clear(); }
}

export function Yards() {
  const g = useGraphics(), shadow = g.shadows !== "off" && g.smallShadows, { world, rapier } = useRapier(), field = useMemo(() => new Field(shadow, { world, rapier }), [shadow, world, rapier]); useEffect(() => () => field.dispose(), [field]);
  useFrame(() => { const { near } = graphicsNow(); field.update(playerPos.x, playerPos.z, near < 0.5 ? 38 : near < 1 ? 62 : 84, near); });
  return <primitive object={field.root} />;
}
