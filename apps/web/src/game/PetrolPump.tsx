"use client";
/**
 * Velto Petroleum: a fuel station on the first drive out of Cafe Chowk. An invented brand (teal and yellow) with made-up prices. A lit
 * canopy on four columns, two islands with twin dispensers, a price totem at the road, the cashier's kiosk, an air tower, fire buckets
 * and oil drums, all one model. Columns, islands, kiosk and totem are solid.
 */
import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { RigidBody, CuboidCollider } from "@react-three/rapier";
import { DEFAULT_APPEARANCE, PETROL_PUMP } from "@kanpurverse/shared";
import { SignText as Text } from "./SignText";
import { Avatar } from "./Avatar";
import { Mesher } from "./mesher";
import { Standing } from "./Standing";
import { slim } from "./packing";
import { useLamp } from "./lampPool";
import { useStore } from "../state/store";
import { nightFactor } from "./NightLights";
import { IRON } from "./shapes";

type V3 = [number, number, number];
const TEAL = 0x0e6f6a, YELLOW = 0xf2b705, WHITE = 0xf1efe8, STEEL = 0xaab0b4;
const COLUMNS: V3[] = [[-5.6, 2.6, -2.1], [5.6, 2.6, -2.1], [-5.6, 2.6, 3.1], [5.6, 2.6, 3.1]], ISLANDS = [-3.4, 3.4];

function dispenser(k: Mesher) {
  k.paint(0x3a3f43, 0.6, 0.3); k.box(0, 0.05, 0, 0.86, 0.1, 0.56, 0.02); k.paint(TEAL, 0.35, 0.1); k.box(0, 0.58, 0, 0.8, 0.96, 0.5, 0.03); k.paint(WHITE, 0.35); k.box(0, 1.44, 0, 0.8, 0.76, 0.5, 0.03); k.paint(YELLOW, 0.4); k.box(0, 1.07, 0, 0.82, 0.06, 0.52, 0.01); k.box(0, 1.9, 0, 0.88, 0.16, 0.58, 0.03); k.paint(STEEL, 0.3, 0.8); for (const x of [-0.34, 0.34]) k.box(x, 2.1, 0, 0.05, 0.26, 0.3); k.paint(TEAL, 0.4, 0, 1.2); k.box(0, 2.3, 0, 0.92, 0.2, 0.3, 0.03);
  for (const s of [-1, 1]) {
    k.paint(0x15181b, 0.3, 0.2); k.box(s * 0.405, 1.5, 0, 0.02, 0.4, 0.38, 0.005); k.paint(0x7fe8d0, 0.3, 0, -0.9); for (let i = 0; i < 3; i++) k.box(s * 0.417, 1.6 - i * 0.11, 0.02, 0.004, 0.06, 0.24 - i * 0.03); k.paint(0x3a3f43, 0.5, 0.3); k.box(s * 0.41, 1.22, 0, 0.02, 0.1, 0.22);
    for (const z of [-0.14, 0.14]) { k.paint(0x16181b, 0.6); k.box(s * 0.43, 0.86, z, 0.07, 0.34, 0.12, 0.02); k.paint(z > 0 ? 0xc62828 : 0x1f7a4a, 0.4); k.at([s * 0.49, 0.93, z], () => { k.box(0, 0, 0, 0.05, 0.16, 0.045, 0.012); k.box(s * 0.02, -0.09, 0.03, 0.03, 0.05, 0.1, 0.01); }, [0.25, 0, 0]); k.paint(STEEL, 0.25, 0.9); k.tube([[s * 0.48, 1.02, z], [s * 0.45, 1.08, z - 0.02], [s * 0.42, 1.04, z - 0.03]], 0.011, 6); k.paint(0x121315, 0.65); k.tube([[s * 0.5, 0.84, z], [s * 0.58, 0.42, z * 1.4], [s * 0.6, 0.2, z * 2.6], [s * 0.5, 0.3, z * 3.4], [s * 0.38, 1.02, z * 2.1]], 0.014, 7); }
  }
}
function station(k: Mesher) {
  // forecourt laid in concrete bays with joints, drain, oil stains, bay lines and arrows
  k.paint(0x8f8c86, 0.92); k.box(0, 0.03, 1.4, 27, 0.1, 19.6); k.paint(0x6f6c66, 0.95); for (let i = 1; i < 6; i++) k.box(-13.5 + i * 4.5, 0.0805, 1.4, 0.03, 0.002, 19.6); for (let i = 1; i < 4; i++) k.box(0, 0.0805, -8.4 + i * 4.9, 27, 0.002, 0.03); k.paint(0x3b3a38, 0.7, 0.3); k.box(0, 0.082, 7.2, 26, 0.006, 0.26); k.paint(0x17181a, 0.4); for (let i = 0; i < 40; i++) k.box(-12.8 + i * 0.655, 0.086, 7.2, 0.04, 0.004, 0.24);
  k.paint(0x4a4742, 0.5); for (const [x, z, r] of [[-1.2, 1.4, 0.5], [1.1, -0.6, 0.35], [-6.2, 0.2, 0.45], [6.3, 2, 0.6], [0.4, 3.2, 0.3]] as V3[]) k.cyl(x, 0.08, z, r, 0.0015, 20); k.paint(0xe9e4cf, 0.7); for (const x of [-9, -3.4, 3.4, 9]) k.box(x + (x < 0 ? 2.8 : -2.8), 0.083, 0.5, 0.12, 0.004, 6.4); k.paint(YELLOW, 0.7); for (const x of [-11.2, 11.2]) k.at([x, 0.084, 8.6], () => { k.box(0, 0, 0, 0.3, 0.004, 2.2); for (const s of [-1, 1]) k.at([s * 0.34, 0, -0.75], () => k.box(0, 0, 0, 0.28, 0.004, 1), [0, s * 0.75, 0]); }, [0, x < 0 ? 0 : Math.PI, 0]);
  // canopy: deck, lit fascia in two colours, panelled underside with flat lamps
  k.paint(0xdfe2e2, 0.5, 0.2); k.box(0, 5.52, 0.5, 15.1, 0.5, 8.6); k.paint(0xf6f5f0, 0.6); for (let i = 0; i < 10; i++) k.box(-6.75 + i * 1.5, 5.262, 0.5, 1.46, 0.02, 8.5); const face = (x: number, z: number, w: number, d: number) => { k.paint(TEAL, 0.35, 0.1, 0.55); k.box(x, 5.62, z, w, 0.82, d, 0.03); k.paint(YELLOW, 0.4, 0, 0.9); k.box(x, 5.16, z, w + 0.03, 0.13, d + 0.03); k.paint(WHITE, 0.4, 0, 1.2); k.box(x, 5.27, z, w + 0.02, 0.05, d + 0.02); }; face(0, 4.86, 15.4, 0.14); face(0, -3.86, 15.4, 0.14); face(7.62, 0.5, 0.14, 8.84); face(-7.62, 0.5, 0.14, 8.84);
  for (const x of [-4.6, 0, 4.6]) for (const z of [-1.4, 2.4]) { k.paint(0x9a9ea2, 0.4, 0.6); k.box(x, 5.235, z, 1.24, 0.05, 0.84, 0.02); k.paint(0xfff6dc, 0.3, 0, 7); k.box(x, 5.206, z, 1.08, 0.012, 0.68); }
  for (const [x, , z] of COLUMNS) { k.paint(WHITE, 0.4, 0.15); k.box(x, 2.6, z, 0.46, 5.3, 0.46, 0.04); k.paint(TEAL, 0.4); k.box(x, 0.66, z, 0.52, 1.2, 0.52, 0.03); k.paint(YELLOW, 0.45); k.box(x, 1.3, z, 0.54, 0.1, 0.54, 0.02); for (let i = 0; i < 5; i++) { k.paint(i % 2 ? 0x17181a : YELLOW, 0.6); k.box(x, 0.09 + i * 0.045, z, 0.6, 0.045, 0.6); } k.paint(0xc62828, 0.45, 0.1); k.cyl(x, 1.55, z + 0.32, 0.075, 0.42, 14); k.paint(0x17181a, 0.5); k.cyl(x, 1.97, z + 0.32, 0.03, 0.06, 10); }
  // islands: striped kerbs, steel hoops, two dispensers each
  for (const x of ISLANDS) k.at([x, 0, 0.5], () => { k.paint(0xc9c5bb, 0.85); k.box(0, 0.19, 0, 1.2, 0.22, 4.7, 0.04); for (let i = 0; i < 12; i++) { k.paint(i % 2 ? 0x17181a : YELLOW, 0.6); for (const s of [-1, 1]) k.box(s * 0.603, 0.19, -2.15 + i * 0.39, 0.008, 0.16, 0.37); } for (const z of [-1.05, 1.05]) k.at([0, 0.3, z], () => dispenser(k)); k.paint(YELLOW, 0.45, 0.2); for (const z of [-2.55, 2.55]) k.tube([[-0.42, 0.08, z], [-0.42, 0.86, z], [-0.3, 0.98, z], [0.3, 0.98, z], [0.42, 0.86, z], [0.42, 0.08, z]], 0.045, 10); k.paint(0xc62828, 0.5); for (const s of [-1, 1]) { k.lathe(s * 0.36, 0.3, 0, [[0.1, 0], [0.14, 0.24], [0.15, 0.25], [0.12, 0.2], [0, 0.2]], 14); } k.paint(0x2f62a8, 0.5); k.box(0, 0.42, 0, 0.3, 0.24, 0.2, 0.02); });
  // the cashier's kiosk: glazed front, shelves of engine oil behind it, a name board on the roof
  k.paint(0xe6dfd0, 0.88); k.box(0, 1.65, -7.0, 8.4, 3.3, 1.6); for (const x of [-4.1, 4.1]) k.box(x, 1.65, -5.6, 0.2, 3.3, 1.4); k.box(0, 3.06, -5.0, 8.4, 0.5, 0.2); k.box(0, 0.42, -5.0, 8.4, 0.84, 0.2); k.box(1.7, 1.8, -5, 0.3, 2.2, 0.2); k.paint(0xf3efe4, 0.85); k.box(0, 1.6, -6.17, 8.1, 3.1, 0.03); k.paint(0x8a8274, 0.8); k.box(0, 0.1, -5.6, 8.2, 0.06, 1.3); k.paint(0xcfc7b6, 0.85); k.box(0, 3.38, -6.4, 9, 0.16, 3.4, 0.03); k.paint(TEAL, 0.45); k.box(0, 0.3, -4.88, 8.42, 0.34, 0.02); for (let r = 0; r < 3; r++) { k.paint(0xe7e3d8, 0.5); k.box(-1.3, 1.2 + r * 0.5, -6.02, 5.2, 0.03, 0.26); for (let i = 0; i < 26; i++) { k.paint([0xc62828, 0xf2b705, 0x1f5fa8, 0x1f7a4a, 0x2b2f36][(i * 3 + r) % 5], 0.35); k.box(-3.8 + i * 0.2, 1.36 + r * 0.5, -6.02, 0.13, 0.28, 0.12, 0.02); k.paint(WHITE, 0.4); k.cyl(-3.8 + i * 0.2, 1.5 + r * 0.5, -6.02, 0.025, 0.04, 8); } }
  k.paint(0x5a4632, 0.6); k.box(2.9, 1.2, -4.98, 1.1, 2.2, 0.08, 0.01); k.paint(0x20303c, 0.1, 0.3, 0.7); k.box(2.9, 1.65, -4.93, 0.7, 0.9, 0.02); k.paint(0x3b444c, 0.4, 0.6); for (let i = 0; i <= 4; i++) k.box(-4 + i * 1.38, 1.83, -4.95, 0.06, 1.96, 0.1); k.paint(0xfff6dc, 0.4, 0, -1.6); k.box(-1.3, 3.02, -5.6, 3.4, 0.03, 0.16); k.paint(0x17181a, 0.5); k.box(0, 3.98, -5.3, 6.6, 1.14, 0.1, 0.02); k.paint(TEAL, 0.4, 0, 0.6); k.box(0, 3.98, -5.24, 6.4, 0.98, 0.08, 0.01); k.paint(YELLOW, 0.4, 0, 1); k.box(0, 3.44, -5.2, 6.5, 0.07, 0.06);
  // totem, air tower, buckets on their stand, drums, a tree in a tub
  k.at([-10.6, 0, 9.2], () => { k.paint(0x6f7376, 0.5, 0.6); for (const x of [-0.6, 0.6]) k.box(x, 1.5, 0, 0.16, 3, 0.16); k.paint(TEAL, 0.4, 0, 0.6); k.box(0, 4.3, 0, 2, 3.1, 0.3, 0.04); k.paint(YELLOW, 0.4, 0, 1); k.box(0, 5.62, 0, 2.06, 0.54, 0.34, 0.03); k.paint(0x15181b, 0.4); for (const y of [4.72, 4.02, 3.32]) k.box(0, y, 0, 1.76, 0.52, 0.32, 0.02); k.paint(0x9a9384, 0.9); k.box(0, 0.12, 0, 1.9, 0.24, 0.7, 0.03); });
  k.at([10.4, 0, -2.6], () => { k.paint(0xc62828, 0.4, 0.1); k.box(0, 0.95, 0, 0.36, 1.7, 0.3, 0.05); k.paint(WHITE, 0.4); k.box(0, 1.95, 0, 0.5, 0.38, 0.34, 0.05); k.paint(0x17181a, 0.6); k.ring(0.24, 1.2, 0, 0.2, 0.018, "x", 22); k.ring(0.27, 1.2, 0, 0.17, 0.018, "x", 22); k.tube([[0.26, 1.02, 0.05], [0.4, 0.5, 0.2], [0.6, 0.1, 0.5], [1, 0.1, 0.7]], 0.014, 6); k.paint(0x8f8c86, 0.9); k.box(0, 0.08, 0, 0.8, 0.12, 0.8, 0.03); });
  k.at([8.2, 0, -5.9], () => { k.paint(IRON, 0.5, 0.5); k.box(0, 1.12, 0, 2.4, 0.06, 0.06); for (const x of [-1.2, 1.2]) { k.box(x, 0.6, 0, 0.07, 1.2, 0.07); k.box(x, 0.1, 0, 0.07, 0.05, 0.6); } k.paint(0xc62828, 0.45, 0.1); for (const x of [-0.8, -0.27, 0.27, 0.8]) { k.lathe(x, 0.66, 0, [[0.11, 0], [0.165, 0.33], [0.175, 0.34], [0.15, 0.28], [0, 0.28]], 16); k.tube([[x - 0.16, 1, 0], [x, 1.15, 0], [x + 0.16, 1, 0]], 0.007, 5); } });
  for (const [x, z, c] of [[-9.4, -6.2, 0x1f5fa8], [-8.5, -6.5, 0xc62828], [-9.9, -5.3, 0x1f5fa8]] as V3[]) { k.paint(c, 0.45, 0.35); k.lathe(x, 0.08, z, [[0.28, 0], [0.29, 0.02], [0.285, 0.28], [0.3, 0.3], [0.285, 0.32], [0.285, 0.58], [0.3, 0.6], [0.285, 0.62], [0.285, 0.88], [0.29, 0.9], [0, 0.9]], 20); }
}
const HI = { name: "वेल्टो पेट्रोलियम", air: "हवा", strap: "हवा · पानी · 24 घंटे", brand: "वेल्टो", list: ["पेट्रोल 96.40", "डीज़ल 89.60", "सीएनजी 92.10"] }, EN = { name: "VELTO PETROLEUM", air: "AIR", strap: "AIR · WATER · 24 HOURS", brand: "VELTO", list: ["PETROL 96.40", "DIESEL 89.60", "CNG 92.10"] };
const UNIFORM = { ...DEFAULT_APPEARANCE, body: "m" as const, skin: 3, hair: 1, hairColor: 0, top: 3, bottom: 1, shoes: 1, accessory: 0 };

export function PetrolPump() {
  const w = useStore(s => s.settings.lang === "english") ? EN : HI, model = useMemo(() => { const k = new Mesher(); station(k); return slim(k.geometry()); }, []); useEffect(() => () => model.dispose(), [model]);
  const { x, z, yaw } = PETROL_PUMP, rot = yaw - Math.PI / 2; // local +z faces the road, local +x runs along it
  const lamp = useLamp(() => ({ x: x + 0.5 * Math.sin(rot), y: 5, z: z + 0.5 * Math.cos(rot), color: "#fff1d6", power: 0, reach: 17 }), []); useFrame(() => { lamp.power = nightFactor() * 46; });
  return <group name="petrol-pump" position={[x, 0, z]} rotation={[0, rot, 0]}>
    <Standing model={model} reach={46} />
    <Text position={[0, 5.64, 4.94]} fontSize={0.56} color="#ffffff" letterSpacing={0.04}>{w.name}</Text>
    <Text position={[0, 4.06, -5.19]} fontSize={0.5} color="#ffffff">{w.name}</Text><Text position={[0, 3.66, -5.19]} fontSize={0.2} color="#f2b705">{w.strap}</Text>
    {[0, Math.PI].map(a => <group key={a} position={[-10.6, 0, 9.2]} rotation={[0, a, 0]}><Text position={[0, 5.62, 0.18]} fontSize={0.34} color="#1a1a1a">{w.brand}</Text>{w.list.map((t, i) => <Text key={i} position={[0, 4.72 - i * 0.7, 0.17]} fontSize={0.27} color={i ? "#ffe9a8" : "#9ff0dc"}>{t}</Text>)}</group>)}
    <Text position={[10.4, 1.95, -2.42]} fontSize={0.17} color="#c62828">{w.air}</Text>
    <group position={[-2.3, 0.08, 0.6]} rotation={[0, 1.2, 0]}><Avatar appearance={UNIFORM} anim="idle" /></group>
    <RigidBody type="fixed" colliders={false}>
      {COLUMNS.map((c, i) => <CuboidCollider key={i} args={[0.26, 2.6, 0.26]} position={c} />)}
      {ISLANDS.map(i => <CuboidCollider key={i} args={[0.6, 1.1, 2.7]} position={[i, 1.1, 0.5]} />)}
      <CuboidCollider args={[4.2, 1.7, 1.45]} position={[0, 1.7, -6.38]} /><CuboidCollider args={[0.7, 1.5, 0.2]} position={[-10.6, 1.5, 9.2]} /><CuboidCollider args={[0.25, 1, 0.2]} position={[10.4, 1, -2.6]} /><CuboidCollider args={[1.3, 0.6, 0.2]} position={[8.2, 0.6, -5.9]} /><CuboidCollider args={[0.9, 0.5, 0.8]} position={[-9.2, 0.5, -6]} />
    </RigidBody>
  </group>;
}
