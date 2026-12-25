"use client";
/**
 * Houses with an open door (homeModels.ts builds them). Only those near the player are in the world. The door swings as she comes up to it
 * and shuts behind her, and it is as solid as the walls: nobody outside can see in, which is what makes a house a place to hide.
 */
import { useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, RigidBody, type RapierCollider } from "@react-three/rapier";
import * as THREE from "three";
import { HOME_SIZE, HOMES, homeToWorld, worldToHome, type HomeSite } from "@kanpurverse/shared";
import { Avatar } from "./Avatar";
import { elder } from "./cast";
import { SignText } from "./SignText";
import { Standing } from "./Standing";
import { homeDoor, homeInside, homeShell, HOME_SOLIDS } from "./homeModels";
import { indoors, lookIndoors, welcome } from "./homeLife";
import { useLamp } from "./lampPool";
import { Mesher, modelMaterial } from "./mesher";
import { nightFactor } from "./NightLights";
import { slim } from "./packing";
import { playerPos } from "./refs";
import { shopFan } from "./shopModels";
import { useStore } from "../state/store";
import { sfx } from "../audio/sfx";

type Model = "shell" | "inside" | "door"; const made = new Map<string, THREE.BufferGeometry>();
/** One model of each style, kept for good. */
export function homeModel(what: Model, style: number) { const id = what + style; let g = made.get(id); if (!g) { const k = new Mesher(); if (what === "shell") homeShell(k, style); else if (what === "inside") homeInside(k, style); else homeDoor(k, style); g = slim(k.geometry()); made.set(id, g); } return g; }
let fan: THREE.BufferGeometry | null = null; export const homeFan = () => { if (!fan) { const k = new Mesher(); shopFan(k); fan = slim(k.geometry()); } return fan; };

/** Those of `list` within `reach` metres of her, looked up twice a second. One more at a time, so arriving somewhere never costs a whole street at once. */
export function useClose<S extends { id: string; p: [number, number] }>(list: readonly S[], reach: number): S[] {
  const [near, setNear] = useState<S[]>(() => list.filter(s => Math.hypot(s.p[0] - playerPos.x, s.p[1] - playerPos.z) < reach)), wait = useRef(0);
  useFrame((_, dt) => { wait.current -= dt; if (wait.current > 0) return; wait.current = 0.4; const d = (s: S) => Math.hypot(s.p[0] - playerPos.x, s.p[1] - playerPos.z), gone = near.filter(s => d(s) > reach + 45); if (gone.length) { setNear(near.filter(s => !gone.includes(s))); return; } const more = list.filter(s => !near.includes(s) && d(s) < reach).sort((a, b) => d(a) - d(b))[0]; if (more) setNear([...near, more]); }); return near;
}
export function Homes() { const near = useClose(HOMES, 170); useFrame(() => { lookIndoors(); }); return <>{near.map(h => <Home key={h.id} site={h} />)}</>; }

const { d: D, h: H, floor: F, wall: T, door: DOOR } = HOME_SIZE;
function Home({ site }: { site: HomeSite }) {
  const g = useMemo(() => ({ shell: homeModel("shell", site.style), inside: homeModel("inside", site.style), door: homeModel("door", site.style), fan: homeFan() }), [site.style]), en = useStore(s => s.settings.lang === "english"), who = useMemo(() => (site.host ? elder(site.host.seed, site.host.body === "f") : null), [site]);
  const at = (x: number, y: number, z: number, reach: number) => () => { const [a, b] = homeToWorld(site, x, z); return { x: a, y, z: b, color: "#fff0d8", power: 0, reach }; }, room = useLamp(at(-2.4, F + 2.5, 3.3, 10), [site]), bed = useLamp(at(3, F + 2.5, -0.35, 7), [site]), kitchen = useLamp(at(3, F + 2.4, -1.4, 6), [site]), porch = useLamp(at(DOOR.x, 2.6, D / 2 + 0.6, 7), [site]);
  const leaf = useRef<THREE.Group>(null), shut = useRef<RapierCollider>(null), inside = useRef<THREE.Group>(null), fans = useRef<THREE.Group>(null), host = useRef<THREE.Group>(null), q = useRef({ open: 0, want: false, spoke: -1e9, line: 0, solid: true });
  useFrame((_, dt) => {
    const [x, z] = worldToHome(site, playerPos.x, playerPos.z), far = Math.hypot(x, z), m = q.current, seen = far < 30, night = nightFactor(), here = indoors.home === site, lit = seen ? 1 : 0; room.power = lit * (here || far < 14 ? 17 - night * 10 : 0); bed.power = kitchen.power = lit * (here ? 9 - night * 5 : 0); porch.power = far < 45 ? night * 9 : 0; if (inside.current && inside.current.visible !== seen) inside.current.visible = seen; if (far > 60) return;
    // the door: open while she is within two paces of it, on either side
    const dx = x - DOOR.x, dz = z - (D / 2 - T / 2), want = Math.abs(dx) < 1.5 && Math.abs(dz) < 2.1 && playerPos.y < 1.6; if (want !== m.want) { m.want = want; sfx.doorOpen(); } m.open += ((want ? 1 : 0) - m.open) * (1 - Math.exp(-dt * (want ? 7 : 4))); if (leaf.current) leaf.current.rotation.y = m.open * 1.62; const solid = m.open < 0.35; if (solid !== m.solid && shut.current) { m.solid = solid; shut.current.setEnabled(solid); }
    if (fans.current && seen) for (const f of fans.current.children) f.rotation.y -= dt * 6.5;
    if (host.current && site.host) { const h = host.current, turn = here ? Math.atan2(x - h.position.x, z - h.position.z) : 0.4; h.rotation.y += Math.atan2(Math.sin(turn - h.rotation.y), Math.cos(turn - h.rotation.y)) * (1 - Math.exp(-dt * 3)); if (here && performance.now() - m.spoke > 45_000) { m.spoke = performance.now(); welcome(site, m.line++); } }
  });
  return <group position={[site.p[0], 0, site.p[1]]} rotation={[0, site.yaw, 0]} name={"home:" + site.id}>
    <RigidBody type="fixed" colliders={false}>
      {HOME_SOLIDS.map((s, i) => <CuboidCollider key={i} args={s.h} position={s.p} rotation={[0, 0, s.turn ?? 0]} />)}
      <CuboidCollider ref={shut} args={[DOOR.w / 2, DOOR.h / 2, 0.04]} position={[DOOR.x, F + DOOR.h / 2, D / 2 - T / 2]} />
    </RigidBody>
    <Standing model={g.shell} reach={40} />
    <group ref={leaf} position={[DOOR.x - DOOR.w / 2 + 0.02, 0, D / 2 - T / 2]}><mesh geometry={g.door} material={modelMaterial()} castShadow receiveShadow /></group>
    <SignText position={[DOOR.x + 1.36, 2.22, D / 2 + 0.03]} fontSize={0.115} color="#3a2412" maxWidth={0.95}>{en ? site.name : site.nameHi}</SignText>
    <group ref={inside} visible={false}>
      <mesh geometry={g.inside} material={modelMaterial()} receiveShadow castShadow />
      <group ref={fans}>{[[-2, 0.9], [3, 1.5]].map(([x, z]) => <mesh key={x} position={[x, F + H - 0.38, z]} geometry={g.fan} material={modelMaterial()} />)}</group>
      {site.host && <group ref={host} position={[-3.1, F, -1.35]}><Avatar appearance={who!.app} kit={who!.kit} anim="idle" name={en ? site.host.name : site.host.nameHi} nameColor="#8be38b" /></group>}
    </group>
  </group>;
}
