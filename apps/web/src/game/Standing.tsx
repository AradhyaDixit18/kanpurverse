"use client";
/** A building or stand made as one model, drawn plainer while the player is some way off (coarsen.ts). Both copies are ready from the start. */
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { coarsen } from "./coarsen";
import { modelMaterial } from "./mesher";
import { slim } from "./packing";
import { graphicsNow } from "../state/store";

const _at = new THREE.Vector3();
/** `reach`: metres within which every detail is shown on High. */
export function Standing({ model, reach = 42, cell = 0.09 }: { model: THREE.BufferGeometry; reach?: number; cell?: number }) {
  const ref = useRef<THREE.Mesh>(null), plain = useMemo(() => slim(coarsen(model, cell, true)), [model, cell]); useEffect(() => () => plain.dispose(), [plain]);
  useFrame(({ camera }) => { const m = ref.current; if (!m) return; const want = m.getWorldPosition(_at).distanceTo(camera.position) > reach * graphicsNow().near ? plain : model; if (m.geometry !== want) m.geometry = want; });
  return <mesh ref={ref} geometry={model} material={modelMaterial()} castShadow receiveShadow />;
}
