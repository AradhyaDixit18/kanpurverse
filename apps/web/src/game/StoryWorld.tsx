"use client";
/**
 * The story's own sets on the south footpath of The Mall Road: the Sunehri Mithai sweet shop, Munna's tea stall, the corner paan
 * kiosk, Chowk Vishram (the rest house where the game is saved) and the auto stand. Every one of them is invented.
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { RigidBody, CuboidCollider } from "@react-three/rapier";
import * as THREE from "three";
import { DEFAULT_APPEARANCE, SETS } from "@kanpurverse/shared";
import { Mesher, archOutline, modelMaterial } from "./mesher";
import { Standing } from "./Standing";
import { column, cornice, GOLD, IRON, STONE } from "./shapes";
import { SignText } from "./SignText";
import { Avatar, NameTag } from "./Avatar";
import { nightFactor } from "./NightLights";
import { useStore, tl } from "../state/store";
import { net } from "../net/client";
import { playerPos } from "./refs";
import { useLamp } from "./lampPool";

type V3 = [number, number, number];
/** A point in a set's own frame (+z is its front) as a place in the city. */
export function setPoint(s: { x: number; z: number; yaw: number }, [x, y, z]: V3): V3 { return [s.x + x * Math.cos(s.yaw) + z * Math.sin(s.yaw), y, s.z - x * Math.sin(s.yaw) + z * Math.cos(s.yaw)]; }

/** Sweet shop, 10 m square: arcaded front in teal and brass, glass counter, trays of sweets, shelves to the ceiling. */
function mithai(k: Mesher) {
  const teal = 0x1f4f4a, cream = 0xeadfc4, wood = 0x5a3823; k.paint(STONE, 0.85); k.box(0, 0.06, 0, 10.6, 0.12, 10.6); k.box(0, 0.1, 5.7, 10.6, 0.08, 1.2); for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) { k.paint((i + j) % 2 ? 0xd9cdb6 : 0x7c3b2c, 0.35); k.box(-4.5 + i, 0.125, -4.5 + j, 0.985, 0.012, 0.985); }
  k.paint(cream, 0.85); for (const s of [-1, 1]) k.box(s * 5, 2.6, 0, 0.3, 5, 10); k.box(0, 2.6, -5, 10, 5, 0.3); k.paint(0xf3ecdc, 0.9); k.box(0, 5, 0, 10.2, 0.2, 10.2); k.paint(0xa69c8c, 0.95); k.box(0, 5.16, 0, 10.3, 0.12, 10.3); cornice(k, 0, 5.1, 0, 10.3, 10.3, cream, 0.8);
  for (const x of [-4.7, -2.35, 2.35, 4.7]) column(k, x, 0.12, 4.85, 3.35, 0.16, GOLD); k.paint(teal, 0.55); k.box(0, 4.3, 5.06, 10.4, 1.35, 0.34, 0.03); k.paint(GOLD, 0.3, 0.8); k.box(0, 3.6, 5.14, 10.5, 0.07, 0.42); k.box(0, 5, 5.14, 10.5, 0.07, 0.42);
  for (const [x, w] of [[-3.52, 2.1], [0, 4.4], [3.52, 2.1]]) { const o = archOutline(x, 2.4, w, 1.2), out: [number, number][] = [[x - w / 2 - 0.1, 3.62], [x - w / 2 - 0.1, 2.4], ...o.slice(2).reverse(), [x + w / 2 + 0.1, 2.4], [x + w / 2 + 0.1, 3.62]]; k.paint(teal, 0.55); k.slab(out, 0.14, [], 4.78); }
  k.paint(wood, 0.6); k.box(0, 0.52, 0.4, 7.4, 0.8, 1.2, 0.02); k.paint(GOLD, 0.3, 0.85); k.box(0, 0.95, 0.4, 7.6, 0.06, 1.3, 0.02); k.box(0, 1.56, 0.12, 7.6, 0.05, 0.74, 0.02); for (let i = 0; i <= 6; i++) k.box(-3.75 + i * 1.25, 1.25, 1, 0.04, 0.6, 0.04);
  const kinds: [number, number][] = [[0xd98a1e, 0], [0xc46a1a, 0], [0xe9dcbc, 1], [0xf0ead8, 2], [0x8a4a1e, 0], [0x9a7b3a, 1], [0xd9661a, 0], [0x6f8a3f, 2], [0xe7c25a, 1], [0xb8481f, 0], [0xf3ead2, 2], [0x7a3a16, 0]]; for (let t = 0; t < 12; t++) { const x = -3.35 + (t % 6) * 1.34, y = t < 6 ? 1.02 : 1.6, z = t < 6 ? 0.62 : 0.12, [c, shape] = kinds[t]; k.paint(0xc9ccd0, 0.25, 0.8); k.box(x, y, z, 1.14, 0.05, 0.62, 0.01); k.paint(c, 0.6); for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { const px = x - 0.45 + i * 0.18, pz = z - 0.2 + j * 0.2, py = y + 0.08; if (shape === 0) { k.ball(px, py, pz, 0.075, 0.07, 0.075, 13); if ((i + j) % 2) k.ball(px + 0.08, py + 0.11, pz + 0.06, 0.07, 0.065, 0.07, 13); } else if (shape === 1) k.box(px, py, pz, 0.13, 0.07, 0.13, 0.015); else k.cyl(px, py - 0.03, pz, 0.075, 0.06, 10); } }
  k.paint(wood, 0.65); k.box(0, 2.4, -4.72, 9.4, 4.5, 0.12); for (let y = 0; y < 5; y++) { k.paint(wood, 0.6); k.box(0, 0.7 + y * 0.82, -4.46, 9.4, 0.06, 0.5); for (let i = 0; i < 26; i++) { const q = (i * 7 + y * 13) % 5; k.paint([0xb3121a, 0xe7b52c, 0x1f4f4a, 0xd9cdb6, 0x7a2d5a][q], 0.5); if ((i + y) % 4 === 3) k.cyl(-4.5 + i * 0.36, 0.73 + y * 0.82, -4.42, 0.13, 0.4, 10); else k.box(-4.5 + i * 0.36, 0.73 + y * 0.82 + 0.13 + (q % 2) * 0.06, -4.42, 0.31, 0.26 + (q % 2) * 0.12, 0.3, 0.01); } }
  for (const [x, z] of [[-2.8, 2.6], [2.8, 2.6]]) { k.paint(0xd9cdb6, 0.3); k.cyl(x, 0.8, z, 0.46, 0.05, 20); k.paint(IRON, 0.5, 0.6); k.cyl(x, 0.12, z, 0.05, 0.7, 8); k.cyl(x, 0.12, z, 0.28, 0.03, 14); for (const a of [0.6, 2.7, 4.7]) { const px = x + Math.cos(a) * 0.85, pz = z + Math.sin(a) * 0.85; k.paint(wood, 0.65); k.cyl(px, 0.5, pz, 0.19, 0.05, 14); for (const b of [0, 1.57, 3.14, 4.71]) k.box(px + Math.cos(b) * 0.12, 0.31, pz + Math.sin(b) * 0.12, 0.035, 0.38, 0.035); } }
  k.paint(GOLD, 0.3, 0.85); for (const x of [-3.1, 0, 3.1]) { k.cyl(x, 3.9, 1.4, 0.012, 1, 6); k.lathe(x, 3.66, 1.4, [[0.28, 0], [0.24, 0.1], [0.1, 0.2], [0.03, 0.26]], 18); } k.paint(0xffe0a8, 0.3, 0, -2.6); for (const x of [-3.1, 0, 3.1]) k.ball(x, 3.68, 1.4, 0.1); for (let i = 0; i < 44; i++) { k.paint(i % 3 ? 0xe8941a : 0xb3261e, 0.85); const u = i / 43; k.ball(-4.9 + u * 9.8, 3.5 - 0.26 * Math.abs(Math.sin(u * Math.PI * 4)), 5.32, 0.075, 0.07, 0.075, 6); }
}
/** A brass stand on the counter for the shop's pride. */
function pedestal(k: Mesher) { k.paint(0x5a3823, 0.5); k.box(0, 0.1, 0, 0.17, 0.2, 0.17, 0.012); k.paint(GOLD, 0.24, 0.9); k.lathe(0, 0.2, 0, [[0.085, 0], [0.09, 0.012], [0.05, 0.03], [0.02, 0.05], [0.018, 0.1], [0.05, 0.125], [0.135, 0.138], [0.147, 0.15], [0.141, 0.158], [0, 0.152]], 36); k.paint(0xb3121a, 0.85); k.cyl(0, 0.353, 0, 0.125, 0.006, 30); }
/** The golden laddoo: grains of fried gram, some of them under gold leaf, slivers of pistachio, and the shop's seal. */
function goldenLaddoo(k: Mesher) {
  const R = 0.105; k.paint(0xb8620a, 0.6, 0.1); k.ball(0, R, 0, R * 0.97, R * 0.94, R * 0.97, 20); for (let i = 0; i < 230; i++) { const h = 1 - (2 * (i + 0.5)) / 230, a = i * 2.39996, r = Math.sqrt(1 - h * h), leaf = (i * 11) % 7 < 3; k.paint(leaf ? 0xe89a12 : [0xd9780c, 0xc8640a, 0xe08c1a][i % 3], leaf ? 0.24 : 0.45, leaf ? 0.9 : 0.02); k.ball(Math.cos(a) * r * R, R + h * R * 0.97, Math.sin(a) * r * R, 0.0128, 0.0128, 0.0128, 6); }
  for (let i = 0; i < 9; i++) { const a = i * 2.4, d = 0.018 + (i % 4) * 0.011; k.paint(0x7c9a3a, 0.6); k.at([Math.cos(a) * d, R * 2.04 - d * 0.32, Math.sin(a) * d], () => k.box(0, 0, 0, 0.022, 0.005, 0.006), [0.2, a * 1.7, 0.1]); } k.paint(0xf5efdf, 0.6); k.at([0, R * 1.02, R * 1.06], () => k.cyl(0, 0, 0, 0.03, 0.004, 20, 0.03, "z")); k.paint(0xa8182a, 0.5); k.at([0, R * 1.02, R * 1.06 + 0.004], () => k.cyl(0, 0, 0, 0.021, 0.004, 18, 0.021, "z"));
}
/** Corner paan kiosk: a raised painted cabin with a counter, jars, packets in strips and a striped awning. */
function paan(k: Mesher) {
  const g = 0x2c5f50; k.paint(0x6b5a48, 0.85); for (const x of [-1.6, 1.6]) for (const z of [-0.55, 0.55]) k.box(x, 0.2, z, 0.14, 0.4, 0.14); k.paint(g, 0.6); k.box(0, 0.72, 0, 3.6, 0.64, 1.4, 0.02); k.box(0, 1.75, -0.66, 3.6, 1.7, 0.08); for (const s of [-1, 1]) k.box(s * 1.76, 1.75, -0.05, 0.08, 1.7, 1.3); k.box(0, 2.62, 0.02, 3.8, 0.1, 1.56, 0.02); k.paint(0xd8c08a, 0.55); k.box(0, 1.07, 0.5, 3.7, 0.06, 0.66, 0.01); k.paint(0xd9a326, 0.6); k.box(0, 2.46, 0.72, 3.7, 0.36, 0.06); k.paint(0x173a30, 0.6); k.box(0, 0.72, 0.72, 3.3, 0.46, 0.02);
  for (let i = 0; i < 10; i++) { k.paint([0x8a3a1e, 0xd8b32a, 0x3f7a4a, 0xb9a27a, 0x7a2d22][i % 5], 0.35); k.cyl(-1.55 + i * 0.2, 1.1, 0.68, 0.075, 0.2, 10); k.paint(0xc9ccd0, 0.3, 0.7); k.cyl(-1.55 + i * 0.2, 1.3, 0.68, 0.078, 0.03, 10); } for (let y = 0; y < 3; y++) { k.paint(0x5a3823, 0.7); k.box(0, 1.35 + y * 0.42, -0.5, 3.4, 0.04, 0.26); for (let i = 0; i < 17; i++) { k.paint([0xb3121a, 0x1d4e89, 0xe7b52c, 0x2c5f50, 0xe9e2d2][(i * 3 + y) % 5], 0.5); k.box(-1.6 + i * 0.2, 1.47 + y * 0.42, -0.5, 0.16, 0.2, 0.12); } }
  for (let i = 0; i < 12; i++) for (let j = 0; j < 5; j++) { k.paint([0xb3121a, 0x1d6a4a, 0xd8b32a, 0x6a2d7a][i % 4], 0.35); k.box(-1.65 + i * 0.3, 2.2 - j * 0.115, 0.78, 0.1, 0.105, 0.012); } for (let i = 0; i < 8; i++) { k.paint(i % 2 ? 0xf0e8d6 : 0xb23a2e, 0.85); k.at([-1.75 + i * 0.5, 2.62, 1.35], () => k.box(0, 0, 0, 0.5, 0.03, 1.5), [0.2, 0, 0]); } k.paint(0x6f8a3f, 0.7); k.box(0.7, 1.13, 0.4, 0.7, 0.05, 0.4); k.paint(0xb8c0c4, 0.3, 0.8); k.cyl(1.35, 1.1, 0.4, 0.16, 0.12, 14); k.paint(0xfff0cf, 0.4, 0, -1.2); k.box(0, 2.54, 0.1, 1.2, 0.04, 0.06);
}
/** Munna's tea stall: a brick stove, kettle and pans on a tin-topped cart, benches, and a tarpaulin on bamboo. */
function chai(k: Mesher) {
  k.paint(0x3b678c, 0.65); k.box(0, 0.48, 0, 2.6, 0.9, 1.1, 0.02); k.paint(0xb9bfc2, 0.35, 0.7); k.box(0, 0.95, 0, 2.7, 0.05, 1.2, 0.01); k.paint(0xf0e6cc, 0.7); k.box(0, 0.5, 0.56, 2.3, 0.6, 0.02); k.paint(0x7a4030, 0.9); k.box(-1.95, 0.4, 0, 1, 0.8, 0.9); k.paint(0xff7a2a, 0.6, 0, -2); k.box(-1.95, 0.35, 0.46, 0.4, 0.26, 0.02); k.paint(0x2a2624, 0.6, 0.4); k.cyl(-1.95, 0.8, 0, 0.36, 0.05, 18);
  k.paint(0xa9adb0, 0.3, 0.85); k.lathe(-1.95, 0.85, 0, [[0.24, 0], [0.27, 0.06], [0.24, 0.24], [0.13, 0.32], [0.05, 0.36], [0.02, 0.4]], 18); k.tube([[-1.72, 0.95, 0], [-1.6, 1.02, 0], [-1.52, 1.15, 0]], 0.025, 6); k.tube([[-2.13, 1.1, 0], [-2, 1.4, 0], [-1.78, 1.1, 0]], 0.012, 6); k.lathe(-0.75, 0.98, 0.05, [[0.2, 0], [0.25, 0.14], [0.26, 0.15]], 18); k.lathe(-0.2, 0.98, -0.15, [[0.14, 0], [0.16, 0.22], [0.17, 0.23]], 16); k.paint(0xa9713a, 0.5); k.cyl(-0.75, 1.09, 0.05, 0.23, 0.01, 18);
  k.paint(0xa35c36, 0.9); for (let i = 0; i < 15; i++) k.lathe(0.25 + (i % 5) * 0.12, 0.98 + (i > 9 ? 0.09 : 0), -0.3 + (Math.floor(i / 5) % 2) * 0.13, [[0.03, 0], [0.045, 0.08], [0.047, 0.085]], 8); k.paint(0xe6d6b0, 0.4); for (let i = 0; i < 5; i++) k.cyl(0.2 + i * 0.24, 0.98, 0.35, 0.09, 0.24, 12); k.paint(0xc8a05a, 0.6); for (let i = 0; i < 14; i++) k.ball(1, 1.03 + (i % 3) * 0.05, -0.32 + (i % 5) * 0.09, 0.05, 0.03, 0.05, 6);
  k.paint(0xb08a4c, 0.75); for (const x of [-2.6, 1.9]) for (const z of [-1.2, 1.5]) k.cyl(x, 0, z, 0.035, z > 0 ? 2.35 : 2.7, 7); k.paint(0x2f6e9c, 0.7); k.skin([0, 1, 2, 3, 4].map(r => Array.from({ length: 11 }, (_, j): V3 => [-2.9 + j * 0.51, 2.7 - r * 0.09 - 0.1 * Math.sin((j / 10) * Math.PI) * Math.sin((r / 4) * Math.PI), -1.5 + r * 0.85]))); k.skin([0, 1, 2, 3, 4].map(r => Array.from({ length: 11 }, (_, j): V3 => [-2.9 + j * 0.51, 2.69 - r * 0.09 - 0.1 * Math.sin((j / 10) * Math.PI) * Math.sin((r / 4) * Math.PI), -1.5 + r * 0.85])), false, true);
  for (const [x, z, t] of [[-0.6, 2.5, 0], [2.9, 0.9, 1.57]] as V3[]) k.at([x, 0, z], () => { k.paint(0x6d4b30, 0.8); k.box(0, 0.44, 0, 2.1, 0.05, 0.36, 0.01); for (const a of [-0.9, 0.9]) for (const b of [-0.13, 0.13]) k.box(a, 0.21, b, 0.05, 0.42, 0.05); }, [0, t, 0]); for (const [x, z, c] of [[1.5, 2.3, 0xb23a2e], [2, 2.8, 0x2f62a8]] as V3[]) { k.paint(c, 0.5); k.lathe(x, 0, z, [[0.2, 0], [0.16, 0.42], [0.17, 0.44], [0, 0.44]], 12); } k.paint(0xfff0cf, 0.4, 0, -1.4); k.ball(-0.4, 2.28, 0.2, 0.07); k.paint(IRON, 0.5); k.cyl(-0.4, 2.33, 0.2, 0.008, 0.3, 5);
}
/** Chowk Vishram: a one-room guest house with a verandah, where the game is saved. */
function rest(k: Mesher) {
  const w = 0xd8c08f, t = 0x6d3a26; k.paint(STONE, 0.85); k.box(0, 0.09, 0, 5.2, 0.18, 4.4); k.paint(w, 0.85); k.box(0, 1.75, -0.7, 4.8, 3.1, 2.9); cornice(k, 0, 3.24, -0.7, 4.8, 2.9, 0xeadfc4, 0.6); for (const x of [-2.2, -0.75, 0.75, 2.2]) column(k, x, 0.18, 1.85, 2.5, 0.1, 0xeadfc4); k.paint(0x8c4a30, 0.85); for (let i = 0; i < 13; i++) k.at([-2.58 + i * 0.43, 2.92, 1.35], () => k.cyl(0, 0, 0, 0.23, 1.7, 8, 0.23, "z"), [0.17, 0, 0]);
  k.paint(t, 0.65); k.box(0, 1.25, 0.77, 1.05, 2.1, 0.06, 0.01); k.paint(GOLD, 0.35, 0.8); k.ball(0.38, 1.2, 0.83, 0.04); for (const x of [-1.6, 1.6]) { k.paint(t, 0.65); k.box(x, 1.65, 0.77, 0.95, 1.1, 0.06); k.paint(0x18242b, 0.1, 0.1, 0.6); k.box(x, 1.65, 0.79, 0.8, 0.95, 0.05); k.paint(IRON, 0.5, 0.5); for (let i = 0; i < 5; i++) k.box(x, 1.28 + i * 0.18, 0.84, 0.8, 0.014, 0.014); } k.paint(0x6d4b30, 0.8); k.box(-1.6, 0.6, 1.3, 1.3, 0.05, 0.4); for (const x of [-2.1, -1.1]) k.box(x, 0.38, 1.3, 0.05, 0.42, 0.34); k.paint(0x9a5a34, 0.9); k.lathe(1.9, 0.18, 1.4, [[0.14, 0], [0.2, 0.24], [0.16, 0.3]], 14); k.paint(0x3f7a3a, 0.8); for (let i = 0; i < 9; i++) k.at([1.9, 0.46, 1.4], () => k.ball(0.12, 0.16, 0, 0.16, 0.05, 0.05, 6), [0, i * 0.7, 0.5]); k.paint(0x1f4f4a, 0.55); k.box(0, 2.72, 1.98, 3.3, 0.46, 0.06, 0.02); k.paint(0xffe0a8, 0.3, 0, 2.4); k.ball(0, 2.55, 1.2, 0.09);
}
/** Auto stand: a board on two posts, a bench and a water pot. */
function stand(k: Mesher) { k.paint(IRON, 0.5, 0.5); for (const x of [-1.3, 1.3]) k.box(x, 1.5, 0, 0.09, 3, 0.09); k.paint(0xf0b41e, 0.55); k.box(0, 2.75, 0, 3, 0.95, 0.08, 0.02); k.paint(0x15161a, 0.6); k.box(0, 2.75, 0.045, 2.86, 0.8, 0.01); k.paint(0xa89f8e, 0.85); k.box(0, 0.42, -0.35, 2.4, 0.09, 0.45, 0.02); for (const x of [-0.9, 0.9]) k.box(x, 0.2, -0.35, 0.3, 0.4, 0.4); }

const PARTS: { key: keyof typeof SETS; build: (k: Mesher) => void; solid: [V3, V3][] }[] = [
  { key: "mithai", build: mithai, solid: [[[0, 0.06, 0], [5.2, 0.06, 5.2]], [[-5, 2.5, 0], [0.16, 2.5, 5]], [[5, 2.5, 0], [0.16, 2.5, 5]], [[0, 2.5, -5], [5, 2.5, 0.16]], [[0, 0.7, 0.4], [3.8, 0.7, 0.65]], [[0, 1.5, -4.5], [4.7, 1.5, 0.3]]] },
  { key: "paan", build: paan, solid: [[[0, 1.3, 0], [1.85, 1.3, 0.75]]] }, { key: "chai", build: chai, solid: [[[-0.55, 0.5, 0], [1.95, 0.5, 0.62]], [[-0.6, 0.23, 2.5], [1.05, 0.23, 0.18]]] },
  { key: "rest", build: rest, solid: [[[0, 1.7, -0.7], [2.4, 1.7, 1.45]]] }, { key: "stand", build: stand, solid: [[[0, 0.25, -0.35], [1.2, 0.25, 0.23]]] },
];

export function StoryWorld() {
  const mission = useStore(s => s.mission), collected = useStore(s => s.collectibles), english = useStore(s => s.settings.lang === "english"), gem = useRef<THREE.Group>(null), lamp = useLamp(() => { const [x, y, z] = setPoint(SETS.mithai, [0, 3.5, 1.2]); return { x, y, z, color: "#ffc47d", power: 0, reach: 13 }; }, []);
  const models = useMemo(() => [...PARTS.map(p => p.build), pedestal, goldenLaddoo].map(build => { const k = new Mesher(); build(k); return k.geometry(); }), []), bell = useMemo(() => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.06, envMapIntensity: 1.5, depthWrite: false }), []); useEffect(() => () => { models.forEach(g => g.dispose()); bell.dispose(); }, [models, bell]);
  useFrame((_, dt) => { if (gem.current) gem.current.rotation.y += dt * 0.65; lamp.power = Math.hypot(playerPos.x - SETS.mithai.x, playerPos.z - SETS.mithai.z) < 36 ? 12 + 22 * nightFactor() : 0; });
  const laddoo = !mission || mission.def.id !== "laddoo_chakkar" || mission.index < 2;
  return <>
    {PARTS.map((p, i) => { const s = SETS[p.key]; return <group key={p.key} position={[s.x, 0, s.z]} rotation={[0, s.yaw, 0]} name={"set-" + p.key}>
      <Standing model={models[i]} reach={p.key === "mithai" ? 34 : 26} cell={0.07} />
      <RigidBody type="fixed" colliders={false}>{p.solid.map(([c, h], j) => <CuboidCollider key={j} position={c} args={h} />)}</RigidBody>
      {p.key === "mithai" && <><SignText position={[0, 4.46, 5.25]} fontSize={0.78} color="#f6d27a">सुनहरी मिठाई</SignText><SignText position={[0, 3.86, 5.25]} fontSize={0.24} color="#f3ead2">SUNEHRI MITHAI • KANPUR</SignText><SignText position={[0, 4.6, -4.8]} fontSize={0.3} color="#f6d27a">खुशियों का सुनहरा चक्कर</SignText>
        <group position={[2.6, 0.12, -2.4]}><Avatar appearance={{ ...DEFAULT_APPEARANCE, top: 2, accessory: 2 }} anim="talk" /></group>
        <group position={[0, 1.585, 0.3]}><mesh geometry={models[PARTS.length]} material={modelMaterial()} castShadow receiveShadow />{laddoo && <group ref={gem} position={[0, 0.359, 0]}><mesh geometry={models[PARTS.length + 1]} material={modelMaterial()} castShadow /></group>}<mesh position={[0, 0.36, 0]} scale={[0.134, 0.25, 0.134]} material={bell} renderOrder={6}><sphereGeometry args={[1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh></group></>}
      {p.key === "paan" && <SignText position={[0, 2.46, 0.77]} fontSize={0.26} color="#173a30">नुक्कड़ पान भंडार</SignText>}
      {p.key === "chai" && <SignText position={[0, 0.5, 0.58]} fontSize={0.26} color="#a3241c">{english ? "MUNNA TEA STALL • ₹10" : "मुन्ना टी स्टॉल • ₹10"}</SignText>}
      {p.key === "rest" && <><SignText position={[0, 2.72, 2.03]} fontSize={0.27} color="#f6d27a">चौक विश्राम</SignText><group position={[0, 0, 0]}><NameTag text={english ? "Safe house: save & heal" : "सेफ़ हाउस: सेव + आराम"} color="#8fe3a5" y={4} /></group></>}
      {p.key === "stand" && [0.055, -0.055].map((z, j) => <SignText key={j} position={[0, 2.75, z]} rotation={[0, j ? Math.PI : 0, 0]} fontSize={0.5} color="#f0b41e">{english ? "AUTO STAND" : "ऑटो स्टैंड"}</SignText>)}
    </group>; })}
    <Collectible id="festival-token" p={setPoint(SETS.mithai, [-7, 0.8, 5])} hidden={collected.includes("festival-token")} />
  </>;
}

function Collectible({ id, p, hidden }: { id: string; p: V3; hidden: boolean }) {
  const r = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => { if (hidden) return; if (r.current) r.current.rotation.y += dt; const s = useStore.getState(); if (Math.hypot(playerPos.x - p[0], playerPos.z - p[2]) < 1.6 && !s.collectibles.includes(id)) { s.set({ collectibles: [...s.collectibles, id], profile: s.profile && { ...s.profile, coins: s.profile.coins + 50 } }); s.toast(tl("मेले का टोकन मिला +50 🪙", "Festival token +50 🪙"), "reward"); net.save(); } });
  return hidden ? null : <mesh ref={r} position={p} castShadow><torusGeometry args={[0.3, 0.09, 12, 28]} /><meshStandardMaterial color="#d4a35c" metalness={0.8} roughness={0.25} /></mesh>;
}
