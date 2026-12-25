"use client";
/** A building or stand made as one model, drawn plainer while the player is some way off (coarsen.ts). Both copies are ready from the start. */
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { coarsen } from "./coarsen";
import { modelMaterial } from "./mesher";
import { slim } from "./packing";
import { graphicsNow } from "../state/store";

const _at = new THREE.Vector3(), plainer = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
const WIDE = { wide: true };
/** The plainer copy, worked out once for each model. */
export function plainOf(model: THREE.BufferGeometry, cell = 0.09) { let p = plainer.get(model); if (!p) { p = slim(coarsen(model, cell, true)); plainer.set(model, p); } return p; }
/** A plainer copy made elsewhere (rooms.ts). */
export const knowPlain = (model: THREE.BufferGeometry, p: THREE.BufferGeometry) => { plainer.set(model, p); };
/** `reach`: metres within which every detail is shown on High. */
export function Standing({ model, reach = 42, cell = 0.09 }: { model: THREE.BufferGeometry; reach?: number; cell?: number }) {
  const ref = useRef<THREE.Mesh>(null), plain = useMemo(() => plainOf(model, cell), [model, cell]);
  useFrame(({ camera }) => { const m = ref.current; if (!m) return; const want = m.getWorldPosition(_at).distanceTo(camera.position) > reach * graphicsNow().near ? plain : model; if (m.geometry !== want) m.geometry = want; });
  return <mesh ref={ref} geometry={model} material={modelMaterial()} userData={WIDE} castShadow receiveShadow />;
}
