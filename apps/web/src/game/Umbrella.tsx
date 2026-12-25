"use client";
/** Her umbrella: opened in mid-air with the jump key, it brings her down from any height as gently as a leaf. The plain one comes out by itself when it rains, for her and for people in the street. */
import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Mesher, modelMaterial } from "./mesher";
import { drawnPos, playerYaw } from "./refs";
import { runtime } from "./playerStatus";

let shape: THREE.BufferGeometry | null = null;
function umbrella() {
  if (shape) return shape; const k = new Mesher(), N = 8, R = 1.15; k.paint(0x2a2c30, 0.35, 0.8); k.cyl(0, -0.75, 0, 0.012, 1.5, 8); k.tube([[0, -0.75, 0], [0, -0.86, 0], [0.05, -0.9, 0], [0.09, -0.85, 0]], 0.016, 7); k.paint(0xd9a93a, 0.3, 0.8); k.cyl(0, 0.74, 0, 0.014, 0.1, 8, 0.004);
  for (let i = 0; i < N; i++) { const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2, rows: [number, number, number][][] = []; for (let r = 0; r <= 6; r++) { const t = r / 6, row: [number, number, number][] = []; for (let c = 0; c <= 6; c++) { const u = c / 6, a = a0 + (a1 - a0) * u, q = R * t * (1 - 0.07 * Math.sin(u * Math.PI) * t); row.push([Math.cos(a) * q, 0.72 - 0.42 * t * t - 0.03 * Math.sin(u * Math.PI) * (1 - t), Math.sin(a) * q]); } rows.push(row); } k.paint(i % 2 ? 0xb3261e : 0xf2c23a, 0.75); k.skin(rows); k.skin(rows, false, true); k.paint(0x8f9498, 0.35, 0.8); k.tube([[0, 0.7, 0], [Math.cos(a0) * R * 0.5, 0.6, Math.sin(a0) * R * 0.5], [Math.cos(a0) * R, 0.29, Math.sin(a0) * R]], 0.006, 5); }
  return (shape = k.geometry());
}
const brollies = new Map<number, THREE.BufferGeometry>();
/** An ordinary umbrella, its handle at the origin. */
export function brolly(cloth = 0xffffff) {
  const had = brollies.get(cloth); if (had) return had; const k = new Mesher(), N = 8, R = 0.56; k.paint(cloth, 0.7); for (let i = 0; i < N; i++) { const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2, rows: [number, number, number][][] = [0, 0.45, 0.8, 1].map(t => [0, 0.5, 1].map(u => { const a = a0 + (a1 - a0) * u, q = R * t * (1 - (u === 0.5 ? 0.06 * t : 0)); return [Math.cos(a) * q, 0.84 - 0.24 * t * t, Math.sin(a) * q]; })); k.skin(rows); k.skin(rows, false, true); }
  k.paint(0x9a9a9a, 0.4, 0.6); k.cyl(0, -0.16, 0, 0.007, 1.04, 6); k.cyl(0, 0.83, 0, 0.006, 0.07, 6, 0.002); const g = k.geometry(); brollies.set(cloth, g); return g;
}
/** Held up against the rain. */
function InHand() {
  const g = useRef<THREE.Mesh>(null), open = useRef(0); useFrame(({ clock }, dt) => { const m = g.current; if (!m) return; open.current += ((runtime.brolly ? 1 : 0) - open.current) * (1 - Math.exp(-dt * 7)); const o = open.current; m.visible = o > 0.04; if (!m.visible) return; const s = Math.sin(playerYaw.v), c = Math.cos(playerYaw.v), t = clock.elapsedTime; m.position.set(drawnPos.x - 0.09 * c + 0.19 * s, drawnPos.y + 1.235, drawnPos.z + 0.09 * s + 0.19 * c); m.rotation.set(0.1 * c + 0.02 * Math.sin(t * 1.7), playerYaw.v, -0.1 * s + 0.02 * Math.cos(t * 1.3)); m.scale.set(o, 0.55 + 0.45 * o, o); });
  return <mesh ref={g} visible={false} geometry={brolly(0xa32a3a)} material={modelMaterial(true)} castShadow />;
}
export function Umbrella() {
  const g = useRef<THREE.Mesh>(null), open = useRef(0); useFrame(({ clock }, dt) => { const m = g.current; if (!m) return; open.current += ((runtime.glide ? 1 : 0) - open.current) * (1 - Math.exp(-dt * 9)); m.visible = open.current > 0.04; if (!m.visible) return; const o = open.current, t = clock.elapsedTime; m.position.set(drawnPos.x, drawnPos.y + 2.35, drawnPos.z); m.scale.set(o, 0.6 + 0.4 * o, o); m.rotation.set(0.09 * Math.sin(t * 2.1), t * 0.12, 0.09 * Math.cos(t * 1.7)); });
  return <><mesh ref={g} visible={false} geometry={umbrella()} material={modelMaterial(true)} castShadow /><InHand /></>;
}
