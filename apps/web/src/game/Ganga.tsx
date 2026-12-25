"use client";
/**
 * The Ganga along Kanpur's ghats. The river comes from the map (the channel below the barrage and the reservoir above it), lies half a
 * metre under the streets, and is edged by a mud bank and an unseen wall so nobody walks or drives in. Parmat Ghat stands on the real
 * bank beside Baba Anandeshwar Temple.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { RigidBody, CuboidCollider, interactionGroups } from "@react-three/rapier";
import * as THREE from "three";
import { GEO_WORLD_SIZE, DEFAULT_APPEARANCE } from "@kanpurverse/shared";
import { getGeo, onRoadsChange, roadsVersion } from "./roads";
import { nightFactor } from "./NightLights";
import { Avatar } from "./Avatar";
import { SignText } from "./SignText";
import { Mesher, modelMaterial } from "./mesher";
import { bajra, parmatGhat, rowBoat } from "./riverModels";
import { WATER_Y, waterMaterial, waterSheet } from "./water";
import { surfaceTexture } from "./proceduralTextures";
import { playerPos } from "./refs";

type P2 = [number, number];
const HALF = GEO_WORLD_SIZE / 2, EDGE = HALF - 60; export const RIVER_Y = WATER_Y;
/** Walls that keep people and cars out of the water belong to this group, so boats can ignore them. */
export const SHORE_GROUP = 6;
/** Steps that run on under the surface: solid for a hull, no place to stand. */
export const SHALLOWS_GROUP = 7;
/** Parmat Ghat frame: centre on the bank, along-bank unit vector and the unit normal pointing into the river. */
export const GHAT = { c: [-314.4, -1942.2] as P2, along: [0.86, 0.51] as P2, into: [0.51, -0.86] as P2, width: 110 };
/** Ghat-local (x along the bank, z toward the water) → world, matching the group rotation below. */
export const ghatToWorld = (lx: number, lz: number): P2 => [GHAT.c[0] - GHAT.along[0] * lx + GHAT.into[0] * lz, GHAT.c[1] - GHAT.along[1] * lx + GHAT.into[1] * lz];
const ghatYaw = Math.atan2(GHAT.into[0], GHAT.into[1]); // local +Z → into the river

/** Cut a polygon to the playable square (Sutherland–Hodgman), so land stays land. */
export function clip(pts: P2[], L = HALF + 200): P2[] {
  let out: P2[] = pts.slice();
  const edges: [(p: P2) => boolean, (a: P2, b: P2) => P2][] = [
    [p => p[0] >= -L, (a, b) => { const t = (-L - a[0]) / (b[0] - a[0]); return [-L, a[1] + t * (b[1] - a[1])]; }],
    [p => p[0] <= L, (a, b) => { const t = (L - a[0]) / (b[0] - a[0]); return [L, a[1] + t * (b[1] - a[1])]; }],
    [p => p[1] >= -L, (a, b) => { const t = (-L - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), -L]; }],
    [p => p[1] <= L, (a, b) => { const t = (L - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), L]; }],
  ];
  for (const [inside, cut] of edges) { const src = out; out = []; for (let i = 0; i < src.length; i++) { const cur = src[i], prev = src[(i + src.length - 1) % src.length]; if (inside(cur)) { if (!inside(prev)) out.push(cut(prev, cur)); out.push(cur); } else if (inside(prev)) out.push(cut(prev, cur)); } }
  return out;
}
/** The bank: polygon edges inside the playable square. */
export function bankSegments(poly: P2[]) { const out: [P2, P2][] = [], inside = (p: P2) => Math.abs(p[0]) < EDGE && Math.abs(p[1]) < EDGE; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; if (inside(a) && inside(b) && Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.05) out.push([a, b]); } return out; }
const landward = (a: P2, b: P2, poly: P2[]): P2 => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; if (inPoly([(a[0] + b[0]) / 2 + nx * 2, (a[1] + b[1]) / 2 + nz * 2], poly)) { nx = -nx; nz = -nz; } return [nx, nz]; };
/** Wet sand along the bank, on the land side only. */
export function shoreStrip(bank: [P2, P2][], poly: P2[], width = 7, y = 0.1): number[] {
  const sp: number[] = []; for (const [a, b] of bank) { const [nx, nz] = landward(a, b, poly), a2: P2 = [a[0] + nx * width, a[1] + nz * width], b2: P2 = [b[0] + nx * width, b[1] + nz * width]; sp.push(a[0], y, a[1], a2[0], y, a2[1], b[0], y, b[1], a2[0], y, a2[1], b2[0], y, b2[1], b[0], y, b[1]); } return sp;
}
/** Mud slope from the edge of the land down under the water. */
function mudBank(bank: [P2, P2][], poly: P2[]) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = []; for (const [a, b] of bank) { const [nx, nz] = landward(a, b, poly), n = pos.length / 3; [[0.6, 0.015], [0, 0], [-1.1, -0.34], [-3.6, -1]].forEach(([d, y]) => { for (const p of [a, b]) { const x = p[0] + nx * d, z = p[1] + nz * d; pos.push(x, y, z); nor.push(-nx * 0.35, 0.93, -nz * 0.35); uv.push(x / 5, z / 5); } }); for (let r = 0; r < 3; r++) { const k = n + r * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}

export function Ganga() {
  const [ver, setVer] = useState(roadsVersion()); useEffect(() => onRoadsChange(() => setVer(roadsVersion())), []);
  const river = useMemo(() => { void ver; const list = getGeo()?.water.filter(w => w.name === "Ganga") ?? []; if (!list.length) return null; const water = list.map(w => waterSheet(clip(w.pts))), bank = list.flatMap(w => bankSegments(w.pts).map(s => ({ s, poly: w.pts })));
    const mud = list.map(w => mudBank(bankSegments(w.pts), w.pts)); return { water, bank, mud }; }, [ver]);
  const mud = useMemo(() => new THREE.MeshStandardMaterial({ map: surfaceTexture("dirt", "color"), normalMap: surfaceTexture("dirt", "normal"), color: 0x8d7f68, roughness: 0.75, side: THREE.DoubleSide }), []);
  useEffect(() => () => { river?.water.forEach(g => g.dispose()); river?.mud.forEach(g => g.dispose()); }, [river]);
  const [near, setNear] = useState<number[]>([]), at = useRef(0);
  useFrame(({ clock }) => { if (!river || clock.elapsedTime - at.current < 0.6) return; at.current = clock.elapsedTime; const n: number[] = []; river.bank.forEach(({ s: [a, b] }, i) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((playerPos.x - a[0]) * dx + (playerPos.z - a[1]) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(playerPos.x - a[0] - dx * t, playerPos.z - a[1] - dz * t) < 160) n.push(i); }); if (n.join() !== near.join()) setNear(n); });
  if (!river) return null;
  return <group name="ganga">
    {river.water.map((g, i) => <mesh key={i} geometry={g} material={waterMaterial("river", 0x44493a, [0.42, 0.24])} receiveShadow />)}
    {river.mud.map((g, i) => <mesh key={"m" + i} geometry={g} material={mud} receiveShadow />)}
    {near.map(i => { const { s: [a, b], poly } = river.bank[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), [nx, nz] = landward(a, b, poly); return <RigidBody key={i} type="fixed" colliders={false}><CuboidCollider collisionGroups={interactionGroups(SHORE_GROUP)} args={[l / 2 + 0.3, 2.5, 0.4]} position={[(a[0] + b[0]) / 2 - nx * 0.5, 2.5, (a[1] + b[1]) / 2 - nz * 0.5]} rotation={[0, Math.atan2(b[0] - a[0], b[1] - a[1]) + Math.PI / 2, 0]} /></RigidBody>; })}
    <ParmatGhat />
  </group>;
}

const TOP = 1.6, STEPS = 8, STEP_D = 0.75; // promenade height, ghat steps toward the water
/** Box whose texture coordinates are in metres (one tile every `tile` m), so any size of step shows blocks of the same size. */
export function tiledBox(w: number, h: number, d: number, tile = 2.4) {
  const g = new THREE.BoxGeometry(w, h, d); const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  const dims: P2[] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; // +x, −x, +y, −y, +z, −z
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tile); }
  uv.needsUpdate = true; return g;
}
/** Floating diyas: fixed, repeatable positions on the water in front of the steps (ghat-local metres). */
export function diyaField(count = 54, width = GHAT.width) {
  const out: P2[] = []; let seed = 41; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < count; i++) out.push([(rnd() - 0.5) * (width - 14), 1.9 + rnd() * rnd() * 15]);
  return out;
}
const clay = new THREE.MeshStandardMaterial({ color: 0x9a5a34, roughness: 0.9 }), flame = new THREE.MeshBasicMaterial({ color: 0xffb24a, toneMapped: false });
const MOORED: [x: number, z: number, turn: number, kind: 0 | 1, paint: number][] = [[-50, 7.4, 0.3, 0, 0x2f5f86], [-38, 9.6, 1.7, 1, 0x1c1d20], [-27, 6.6, -0.3, 0, 0x8a3a26], [2, 10.4, 1.5, 1, 0x20242a], [28, 7.4, 0.35, 0, 0xb07a2a], [48, 9.4, 1.75, 1, 0x1a1c1e]];

function ParmatGhat() {
  const W = GHAT.width, boats = useRef<THREE.Group>(null), afloat = useRef<THREE.Group>(null);
  const model = useMemo(() => { const k = new Mesher(); parmatGhat(k, W); return { ghat: k.geometry(), boats: MOORED.map(([, , , kind, paint]) => { const b = new Mesher(); if (kind) bajra(b, paint, [0xd8b32a, 0xb23a2e, 0x2f8a57]); else rowBoat(b, paint, 0xe8e2d2, false); return b.geometry(); }) }; }, [W]);
  const diyas = useMemo(() => { const pts = diyaField(), bowl = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.06, 0.05, 8), clay, pts.length), fire = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 6, 5), flame, pts.length), m = new THREE.Matrix4(); pts.forEach(([x, z], i) => { m.makeTranslation(x, 0.03, z + 3); bowl.setMatrixAt(i, m); m.makeTranslation(x, 0.1, z + 3); fire.setMatrixAt(i, m); }); bowl.frustumCulled = fire.frustumCulled = false; return { bowl, fire }; }, []);
  useEffect(() => () => { model.ghat.dispose(); model.boats.forEach(g => g.dispose()); diyas.bowl.geometry.dispose(); diyas.fire.geometry.dispose(); diyas.bowl.dispose(); diyas.fire.dispose(); }, [model, diyas]);
  useFrame(({ clock }) => { const t = clock.elapsedTime, k = nightFactor(); flame.color.setRGB(1 + k * 1.6, 0.62 + k * 0.7, 0.22 + k * 0.1); if (afloat.current) { afloat.current.position.y = RIVER_Y + Math.sin(t * 1.1) * 0.012; afloat.current.position.x = Math.sin(t * 0.07) * 0.6; } boats.current?.children.forEach((b, i) => { b.position.y = RIVER_Y + 0.06 + Math.sin(t * 1.3 + i) * 0.045; b.rotation.z = Math.sin(t * 0.9 + i * 2) * 0.03; b.rotation.x = Math.sin(t * 0.7 + i) * 0.012; }); });
  return <group position={[GHAT.c[0], 0, GHAT.c[1]]} rotation={[0, ghatYaw, 0]} name="parmat-ghat">
    <RigidBody type="fixed" colliders={false}>
      <CuboidCollider collisionGroups={interactionGroups(SHALLOWS_GROUP)} args={[W / 2, 0.3, 1.35]} position={[0, 0.3, 1.45]} />
      <CuboidCollider args={[W / 2, TOP / 2, 5]} position={[0, TOP / 2, -STEPS * STEP_D - 5]} />
      {Array.from({ length: STEPS }, (_, i) => { const y = TOP - ((i + 1) * (TOP - 0.22)) / STEPS; return <CuboidCollider key={i} args={[W / 2, y / 2, STEP_D / 2]} position={[0, y / 2, -STEPS * STEP_D + i * STEP_D + STEP_D / 2]} />; })}
      {Array.from({ length: 6 }, (_, i) => { const y = ((i + 1) * TOP) / 7; return <CuboidCollider key={"l" + i} args={[W / 2, y / 2, 0.25]} position={[0, y / 2, -19 + i * 0.5]} />; })}
      <CuboidCollider collisionGroups={interactionGroups(SHORE_GROUP)} args={[W / 2, 2, 0.4]} position={[0, 2, 0.9]} />
      {[-46, -16, 16, 40].map(x => <CuboidCollider key={x} args={[2.4, 1.2, 2.4]} position={[x, 1.2, -0.8]} />)}
      <CuboidCollider args={[2, 2.4, 2]} position={[49, TOP + 2.4, -11]} />{[-4.6, 4.6].map(x => <CuboidCollider key={x} args={[0.7, 3, 0.7]} position={[x, 3, -17.6]} />)}<CuboidCollider args={[1.3, 0.8, 0.6]} position={[8, TOP + 0.8, -8.2]} />
    </RigidBody>
    <mesh geometry={model.ghat} material={modelMaterial()} castShadow receiveShadow />
    <group ref={afloat} position={[0, RIVER_Y, 0]}><primitive object={diyas.bowl} /><primitive object={diyas.fire} /></group>
    <group ref={boats}>{MOORED.map(([x, z, turn], i) => <group key={x} position={[x, RIVER_Y, z]} rotation={[0, turn, 0]}><mesh geometry={model.boats[i]} material={modelMaterial()} castShadow receiveShadow /></group>)}</group>
    <group position={[8, TOP, -9.4]}><Avatar appearance={{ ...DEFAULT_APPEARANCE, body: "f", skin: 3, hair: 2, top: 3, bottom: 2 }} anim="idle" name="दीये वाली अम्मा" nameColor="#ffd23f" /></group>
    <SignText position={[0, 5.42, -18.05]} rotation={[0, Math.PI, 0]} fontSize={0.72} color="#fff1c8">॥ परमट घाट ॥</SignText><SignText position={[0, 5.42, -17.15]} fontSize={0.72} color="#fff1c8">हर हर गंगे</SignText>
  </group>;
}

export function inPoly(p: P2, poly: P2[]) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > p[1]) !== (zj > p[1]) && p[0] < ((xj - xi) * (p[1] - zi)) / (zj - zi) + xi) c = !c; } return c; }
