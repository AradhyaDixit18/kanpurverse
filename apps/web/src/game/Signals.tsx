"use client";
/** Traffic lights at Kanpur's mapped signals: one post per approach with a hood, a repeater for wide roads and a countdown, on the same clock the traffic obeys. */
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Mesher, modelMaterial } from "./mesher";
import { playerPos, trafficSignals } from "./refs";
import { signalColour, type Signal } from "./trafficSim";

const LENS = { red: 0.26, amber: 0, green: -0.26 } as const, COLOUR = { red: 0xff2418, amber: 0xffa21a, green: 0x22ff7a } as const;
let post: THREE.BufferGeometry | null = null, disc: THREE.CircleGeometry | null = null; const lit = new Map<string, THREE.MeshBasicMaterial>();
/** Post at the origin, lamps facing +z. The arm carries a second head out over the road (+x here is the driver's right). */
function postModel() {
  if (post) return post; const k = new Mesher(), head = (x: number, y: number) => k.at([x, y, 0], () => { k.paint(0x101114, 0.6); k.box(0, 0, 0, 0.32, 0.92, 0.2, 0.03); k.box(0, 0, -0.02, 0.5, 1.12, 0.02, 0.01); for (const dy of Object.values(LENS)) { k.paint(0x101114, 0.5); k.at([0, dy, 0.1], () => k.skin(Array.from({ length: 2 }, (_, r) => Array.from({ length: 11 }, (_, i): [number, number, number] => { const a = (i / 10) * Math.PI; return [Math.cos(a) * 0.12, Math.sin(a) * 0.12, r * 0.2]; })), false, true)); k.paint(dy > 0 ? 0x3a0806 : dy < 0 ? 0x06301a : 0x3a2606, 0.2, 0.1); k.cyl(0, dy, 0.105, 0.105, 0.01, 18, 0.105, "z"); } });
  for (let i = 0; i < 8; i++) { k.paint(i % 2 ? 0x15161a : 0xe0b01e, 0.6); k.cyl(0, i * 0.4, 0, 0.065, 0.4, 14); } k.paint(0x7d8288, 0.45, 0.7); k.cyl(0, 3.2, 0, 0.065, 2.5, 14); k.paint(0x6a6660, 0.95); k.box(0, 0.05, 0, 0.5, 0.1, 0.5, 0.03); head(0, 2.75); k.paint(0x7d8288, 0.45, 0.7); k.tube([[0, 5.6, 0], [0.5, 5.95, 0], [3.4, 6.05, 0]], 0.05, 10); head(3.4, 5.5); k.paint(0x14161a, 0.7); k.box(0, 3.55, 0.02, 0.44, 0.34, 0.12, 0.02);
  return (post = k.geometry());
}
const glow = (c: keyof typeof COLOUR) => { let m = lit.get(c); if (!m) lit.set(c, (m = new THREE.MeshBasicMaterial({ color: new THREE.Color(COLOUR[c]).multiplyScalar(2.4), toneMapped: false }))); return m; };
const digits: (THREE.MeshBasicMaterial | undefined)[] = [];
/** Seconds left, in lamp dots. */
function count(n: number) { const v = Math.max(0, Math.min(99, Math.ceil(n))); let m = digits[v]; if (m) return m; const c = document.createElement("canvas"); c.width = 96; c.height = 64; const x = c.getContext("2d")!; x.fillStyle = "#08090b"; x.fillRect(0, 0, 96, 64); x.fillStyle = "#ff5a2c"; x.font = "700 58px 'Roboto Mono','Courier New',monospace"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(String(v).padStart(2, "0"), 48, 35); x.fillStyle = "#08090b"; for (let i = 0; i < 96; i += 4) x.fillRect(i, 0, 1, 64); for (let i = 0; i < 64; i += 4) x.fillRect(0, i, 96, 1); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; m = new THREE.MeshBasicMaterial({ map: t, toneMapped: false }); return (digits[v] = m); }
const face = new THREE.PlaneGeometry(0.38, 0.27);
function Post({ s, arm }: { s: Signal; arm: NonNullable<Signal["arms"]>[number] }) {
  const lamps = useRef<THREE.Group>(null), timer = useRef<THREE.Mesh>(null), shown = useRef(""), round = (disc ??= new THREE.CircleGeometry(0.1, 18));
  useFrame(() => { const g = lamps.current; if (!g || Math.hypot(playerPos.x - arm.x, playerPos.z - arm.z) > 220) return; const t = trafficSignals.time, c = signalColour(s, arm.tx, arm.tz, t); if (c !== shown.current) { shown.current = c; for (const m of g.children as THREE.Mesh[]) { m.position.y = (m.userData.y as number) + LENS[c]; m.material = glow(c); } }
    if (timer.current) { let left = 0; while (left < 40 && signalColour(s, arm.tx, arm.tz, t + left) === c) left += 0.5; timer.current.material = count(left); } });
  // the lamps face the traffic, which arrives along (tx, tz)
  return <group position={[arm.x, 0, arm.z]} rotation={[0, Math.atan2(-arm.tx, -arm.tz), 0]}><mesh geometry={postModel()} material={modelMaterial()} castShadow receiveShadow /><group ref={lamps}><mesh geometry={round} material={glow("red")} userData={{ y: 2.75 }} position={[0, 2.75, 0.118]} /><mesh geometry={round} material={glow("red")} userData={{ y: 5.5 }} position={[3.4, 5.5, 0.118]} /></group><mesh ref={timer} geometry={face} material={count(0)} position={[0, 3.55, 0.085]} /></group>;
}
export function Signals({ list }: { list: Signal[] }) { const posts = useMemo(() => list.flatMap((s, i) => (s.arms ?? []).map((arm, j) => ({ s, arm, key: i + ":" + j }))), [list]); return <>{posts.map(p => <Post key={p.key} s={p.s} arm={p.arm} />)}</>; }

