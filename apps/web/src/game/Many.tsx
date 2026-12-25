"use client";
/** Many copies of one object on the ground, each drawn as finely as its distance deserves: as made, lighter, a silhouette in the right colours, and a hint. */
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { coarsen } from "./coarsen";
import { modelMaterial } from "./mesher";
import { playerPos } from "./refs";
import { graphicsNow } from "../state/store";

export interface Spot { x: number; z: number; yaw: number }
/** Where each lighter copy takes over (m, at full quality). */
const GRADES = [30, 72, 125] as const;
export const levelsOf = (g: THREE.BufferGeometry) => [g, coarsen(g, 0.08, true), coarsen(g, 0.16, true), coarsen(g, 0.34, true)];
export function Many({ name, levels, spots, shadow }: { name: string; levels: THREE.BufferGeometry[]; spots: Spot[]; shadow: boolean }) {
  const sets = useMemo(() => levels.map((g, i) => { const m = new THREE.InstancedMesh(g, modelMaterial(), Math.max(1, spots.length)); m.name = name; m.castShadow = shadow && i < 2; m.receiveShadow = true; m.count = 0; m.visible = false; return m; }), [name, levels, spots, shadow]), at = useRef({ x: 1e9, z: 1e9, sets: null as THREE.InstancedMesh[] | null });
  useEffect(() => () => sets.forEach(m => m.dispose()), [sets]); const places = useMemo(() => { const o = new THREE.Object3D(); return spots.map(s => { o.position.set(s.x, 0, s.z); o.rotation.y = s.yaw; o.updateMatrix(); return o.matrix.clone(); }); }, [spots]);
  useFrame(() => { const a = at.current; if (a.sets === sets && Math.hypot(playerPos.x - a.x, playerPos.z - a.z) < 4) return; at.current = { x: playerPos.x, z: playerPos.z, sets }; const n = [0, 0, 0, 0], { near } = graphicsNow(); spots.forEach((s, i) => { const d = Math.hypot(s.x - playerPos.x, s.z - playerPos.z) / near, k = d < GRADES[0] ? 0 : d < GRADES[1] ? 1 : d < GRADES[2] ? 2 : 3; sets[k].setMatrixAt(n[k]++, places[i]); }); sets.forEach((m, k) => { m.count = n[k]; m.visible = n[k] > 0; if (n[k]) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); } }); });
  return <>{sets.map((m, i) => <primitive key={i} object={m} />)}</>;
}
