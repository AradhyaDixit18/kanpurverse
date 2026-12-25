"use client";
/**
 * Businesses to walk into: sports and safety store, clothing house, garage, hospital and vehicle showroom (shopModels.ts builds them).
 * Solid walls with a gap for the door, sliding leaves that open as the player comes near, a ceiling fan, a bulb, and a shopkeeper who
 * turns to face the customer. Pressing E at the counter opens the shop; see ui/ShopPanel.tsx.
 */
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { RigidBody, CuboidCollider } from "@react-three/rapier";
import { SignText as Text } from "./SignText";
import * as THREE from "three";
import { SHOPS, SHOP_SIZE, DEFAULT_APPEARANCE, shopLocalToWorld, type ShopSite, type Appearance } from "@kanpurverse/shared";
import { Avatar } from "./Avatar";
import { Standing } from "./Standing";
import { useClose } from "./Homes";
import { indoors } from "./homeLife";
import { playerPos } from "./refs";
import { useStore } from "../state/store";
import { VehicleMesh } from "./Vehicles";
import { nightFactor } from "./NightLights";
import { Mesher, modelMaterial } from "./mesher";
import { slim } from "./packing";
import { useLamp } from "./lampPool";
import { shopDoor, shopFan, shopGlass, shopInside, shopShell, SHOP_TOP, tradeOf, type Trade } from "./shopModels";

const { w: W, d: D, h: H, door: DOOR } = SHOP_SIZE;
const T = 0.25; // wall thickness

/** The first five stand where the story begins and look like nowhere else; the rest share a few models of their trade. */
const lookalike = (s: ShopSite, i: number) => (i < 5 ? s.id : s.type + (i % 2)); type Parts = { shell: THREE.BufferGeometry; glass: THREE.BufferGeometry | null; inside: THREE.BufferGeometry }; const parts = new Map<string, Parts>();
export function shopParts(site: ShopSite, index: number): Parts { const id = lookalike(site, index); let g = parts.get(id); if (!g) { g = { shell: built(k => shopShell(k, site, index)), glass: site.type === "garage" ? null : built(k => shopGlass(k, site)), inside: built(k => shopInside(k, site)) }; parts.set(id, g); } return g; }
/** One site for every model there is, to be built behind the loading screen. */
export const shopKinds = (() => { const seen = new Set<string>(); return SHOPS.map((s, i) => [s, i] as const).filter(([s, i]) => { const id = lookalike(s, i); if (seen.has(id)) return false; seen.add(id); return true; }); })();
export function Shops() { const near = useClose(SHOPS, 190); useFrame(() => { indoors.shop = playerPos.y < H && near.some(s => { const dx = playerPos.x - s.p[0], dz = playerPos.z - s.p[1]; if (Math.abs(dx) > 8 || Math.abs(dz) > 8) return false; const c = Math.cos(s.yaw), n = Math.sin(s.yaw); return Math.abs(dx * c - dz * n) < W / 2 && Math.abs(dx * n + dz * c) < D / 2; }); }); return <>{near.map(s => <Shop key={s.id} site={s} index={SHOPS.indexOf(s)} />)}</>; }

/** Window glass shared by every shop. */
export const paneMaterial = (() => { let m: THREE.MeshStandardMaterial | null = null; return () => (m ??= new THREE.MeshStandardMaterial({ color: 0xa8c4cc, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.24, depthWrite: false })); })();

const AD_FONT = "'Mukta','Noto Sans Devanagari','Kohinoor Devanagari','Devanagari Sangam MN',sans-serif";
/** Hand-painted wall advertisements, the kind every side wall in a north-Indian town carries. Invented brands. */
export const WALL_ADS: { head: string; sub: string; bg: string; ink: string; band: string }[] = [
  { head: "वेल्टो सीमेंट", sub: "मज़बूत घर, पक्का इरादा", bg: "#f2c230", ink: "#1b2a5a", band: "#c8102e" },
  { head: "तितली साबुन", sub: "कपड़ों की असली चमक", bg: "#f4ede0", ink: "#c2185b", band: "#1f9aa3" },
  { head: "बिजली बैटरी", sub: "एक बार लगाओ, बरसों चलाओ", bg: "#1b2a5a", ink: "#f2c230", band: "#f4ede0" },
  { head: "गंगा चाय", sub: "हर घूँट में कानपुर", bg: "#3f8f4f", ink: "#fff6e0", band: "#f2c230" },
  { head: "शेर छाप बीज", sub: "किसान का भरोसा", bg: "#e8742c", ink: "#fff6e0", band: "#1b2a5a" },
];
const adMats = new Map<number, THREE.Material>();
function wallAd(i: number) {
  const k = ((i % WALL_ADS.length) + WALL_ADS.length) % WALL_ADS.length; let mat = adMats.get(k); if (mat) return mat;
  const ad = WALL_ADS[k]; const c = document.createElement("canvas"); c.width = 1024; c.height = 400; const x = c.getContext("2d")!;
  x.fillStyle = ad.bg; x.fillRect(0, 0, 1024, 400); x.fillStyle = ad.band; x.fillRect(0, 0, 1024, 26); x.fillRect(0, 374, 1024, 26);
  x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = ad.ink;
  const fit = (text: string, weight: number, size: number, y: number) => { x.font = `${weight} ${size}px ${AD_FONT}`; const w = x.measureText(text).width; if (w > 920) x.font = `${weight} ${Math.floor(size * 920 / w)}px ${AD_FONT}`; x.fillText(text, 512, y); };
  fit(ad.head, 800, 170, 160); fit(ad.sub, 600, 70, 305);
  // sun, rain and a few seasons of dust: brush streaks and flaked patches showing the plaster
  let seed = 7 + k * 13; const r = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  for (let n = 0; n < 240; n++) { x.fillStyle = `rgba(${r() < 0.5 ? "231,214,184" : "60,45,30"},${0.04 + r() * 0.1})`; x.fillRect(r() * 1024, r() * 400, 20 + r() * 160, 1 + r() * 5); }
  for (let n = 0; n < 26; n++) { x.fillStyle = "rgba(231,214,184,0.85)"; x.beginPath(); x.ellipse(r() * 1024, 250 + r() * 150, 6 + r() * 26, 4 + r() * 14, r() * 3, 0, Math.PI * 2); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); adMats.set(k, mat); return mat;
}

const DOORS: { frame: THREE.BufferGeometry; pane: THREE.BufferGeometry }[] = []; let fanShape: THREE.BufferGeometry | null = null;
const built = (f: (k: Mesher) => void) => { const k = new Mesher(); f(k); return slim(k.geometry()); };
const door = (side: number) => (DOORS[side] ??= { frame: built(k => shopDoor(k, false, side ? 1 : -1)), pane: built(k => shopDoor(k, true, side ? 1 : -1)) });
/** Shelves and benches you cannot walk through: centre x, z and half sizes. */
const FITTINGS: Record<Trade, [number, number, number, number][]> = {
  weapons: [[-4.6, 0.6, 0.25, 1.5], [4.6, 0.6, 0.25, 1.5]], clothing: [[-3.3, 0.7, 0.25, 1.45], [3.3, 0.7, 0.25, 1.45], [0, -3.6, 3.2, 0.25]],
  garage: [[-4, -1, 0.8, 0.5], [4.3, -1.7, 0.35, 1.1], [-1.5, 1.6, 0.8, 0.35], [-3.1, 2.2, 0.35, 0.25]], hospital: [[-4.45, 0.8, 0.3, 0.95], [4.45, 0.8, 0.3, 0.95], [-3.4, -2.3, 0.4, 1]], dealership: [[-3.7, 0.4, 0.6, 0.35], [0, 1.2, 1, 2.1]], food: [[-4.55, 0.2, 0.3, 2.1], [4.5, -0.9, 0.36, 0.8], [4.4, 1.5, 0.42, 0.9], [0, -3.62, 3.6, 0.24]],
};

function keeperLook(site: ShopSite): Appearance { const r = (k: number) => Math.floor(((site.keeper.seed * 9301 + k * 49297) % 233280) / 233280 * 6); return { ...DEFAULT_APPEARANCE, body: site.keeper.body, skin: 1 + (r(1) % 4), hair: r(2) % 6, hairColor: r(3) % 3, top: r(4) % 5, bottom: r(5) % 6, shoes: r(6) % 4, accessory: 0 }; }

function Shop({ site, index }: { site: ShopSite; index: number }) {
  const g = useMemo(() => shopParts(site, index), [site, index]); fanShape ??= built(shopFan);
  const lamp = useLamp(() => { const [x, z] = shopLocalToWorld(site, 0, 0.4); return { x, y: H - 0.7, z, color: "#fff0d8", power: 0, reach: 12 }; }, [site]);
  const doorL = useRef<THREE.Group>(null), doorR = useRef<THREE.Group>(null), keeper = useRef<THREE.Group>(null), inside = useRef<THREE.Group>(null), panes = useRef<THREE.Group>(null), fans = useRef<THREE.Group>(null), open = useRef(0), garage = site.type === "garage", half = (W - DOOR) / 2;
  useFrame((_, dt) => {
    const dx = playerPos.x - site.p[0], dz = playerPos.z - site.p[1], far = Math.hypot(dx, dz), seen = far < 34; lamp.power = far < 30 ? 32 - nightFactor() * 18 : 0; if (inside.current && inside.current.visible !== seen) inside.current.visible = seen; if (panes.current) panes.current.visible = far < 90; if (!seen) return;
    const c = Math.cos(site.yaw), n = Math.sin(site.yaw), lx = dx * c - dz * n, lz = dx * n + dz * c, near = Math.abs(lx) < W / 2 + 2 && lz > -D / 2 && lz < D / 2 + 4.5; // player in the shop's own frame
    open.current += ((near ? 1 : 0) - open.current) * (1 - Math.exp(-dt * 6)); if (doorL.current) doorL.current.position.x = -DOOR / 4 - (open.current * DOOR) / 2; if (doorR.current) doorR.current.position.x = DOOR / 4 + (open.current * DOOR) / 2;
    if (keeper.current) { const want = Math.abs(lx) < W / 2 && lz > -D / 2 && lz < D / 2 + 3 ? Math.atan2(lx, lz + 2.4) : 0; keeper.current.rotation.y += (want - keeper.current.rotation.y) * (1 - Math.exp(-dt * 4)); } if (fans.current) for (const f of fans.current.children) f.rotation.y -= dt * 7;
  });
  const talking = useStore(s => s.shop === site.id), look = useMemo(() => keeperLook(site), [site]);
  return <group position={[site.p[0], 0, site.p[1]]} rotation={[0, site.yaw, 0]} name={`shop:${site.id}`}>
    {/* back, sides, the front either side of the door, the floor above, counter and fittings */}
    <RigidBody type="fixed" colliders={false}>
      <CuboidCollider args={[W / 2, H / 2, T / 2]} position={[0, H / 2, -D / 2]} />
      {[-1, 1].map(s => <CuboidCollider key={s} args={[T / 2, H / 2, D / 2]} position={[(s * W) / 2, H / 2, 0]} />)}
      {!garage && [-1, 1].map(s => <CuboidCollider key={s} args={[half / 2, H / 2, T / 2]} position={[s * (DOOR / 2 + half / 2), H / 2, D / 2]} />)}
      <CuboidCollider args={[W / 2 + T / 2, (SHOP_TOP - H) / 2, D / 2 + T / 2]} position={[0, (SHOP_TOP + H) / 2, 0]} />
      {!garage && <><CuboidCollider args={[W / 2 + T / 2, 0.061, D / 2 + T / 2]} position={[0, 0.061, 0]} /><CuboidCollider args={[W / 2 + 0.2, 0.045, 0.55]} position={[0, 0.045, D / 2 + 0.75]} /></>}
      <CuboidCollider args={[2.2, 0.55, 0.35]} position={[0, 0.55, -1.9]} />
      {FITTINGS[tradeOf(site)].map(([x, z, a, b], i) => <CuboidCollider key={i} args={[a, 0.7, b]} position={[x, 0.7, z]} />)}
    </RigidBody>
    <Standing model={g.shell} reach={44} />
    {[-1, 1].map(s => <mesh key={s} position={[s * (W / 2 + T / 2 + 0.004), 2.5, -0.2]} rotation={[0, (s * Math.PI) / 2, 0]} material={wallAd(index * 2 + (s > 0 ? 1 : 0))} receiveShadow><planeGeometry args={[6.6, 2.58]} /></mesh>)}
    <Text position={[0, H - 0.5, D / 2 + 0.345]} fontSize={0.5} color="#fff6e0" outlineWidth={0.02} outlineColor="#1a1208">{site.sign}</Text>
    <Text position={[0, H - 0.93, D / 2 + 0.345]} fontSize={0.2} color="#f1e3c2">{site.name}</Text>
    <group ref={panes}>{g.glass && <mesh geometry={g.glass} material={paneMaterial()} renderOrder={3} />}
      {!garage && <group position={[0, 0, D / 2 + 0.11]}>{[0, 1].map(i => <group key={i} ref={i ? doorR : doorL}><mesh geometry={door(i).frame} material={modelMaterial()} /><mesh geometry={door(i).pane} material={paneMaterial()} renderOrder={3} /></group>)}</group>}
    </group>
    <group ref={inside} visible={false}>
      <mesh geometry={g.inside} material={modelMaterial()} receiveShadow />
      <group ref={fans}>{[-2.4, 2.4].map(x => <mesh key={x} position={[x, H - 0.5, 0.3]} geometry={fanShape!} material={modelMaterial()} />)}</group>
      <group ref={keeper} position={[0, garage ? 0.01 : 0.12, -2.7]}><Avatar appearance={look} anim={talking ? "talk" : "idle"} name={site.keeper.nameHi} nameColor="#ffd23f" /></group>
      {site.type === "dealership" && <ShowroomCar />}
    </group>
  </group>;
}
/** The car on the showroom's turntable. */
function ShowroomCar() { const g = useRef<THREE.Group>(null); useFrame((_, dt) => { if (g.current) g.current.rotation.y += dt * 0.25; }); return <group ref={g} position={[0, 0.97, 1.2]}><VehicleMesh kind="compactsuv" color={0xb3122e} /></group>; }
