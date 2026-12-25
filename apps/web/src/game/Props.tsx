"use client";
/**
 * Kerbside life: power poles strung with cable, vendors' carts, tea stalls, parked rickshaws and cycles, hand pumps, letter boxes,
 * hoardings and festival bunting. Places are repeatable and keep clear of traffic, parked cars, people and buildings. Each kind of
 * object is a few instanced meshes, however many of it there are, with lighter copies for those further off.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { LANDMARKS } from "@kanpurverse/shared";
import { StreetColliders } from "./StreetColliders";
import { roadsNear, getRoads, segPoint, roadsVersion, onRoadsChange, insideBuilding } from "./roads";
import { polesAlong, propSpotClear, PROP_RADIUS, streetPoles, streetStalls } from "./propPlacement";
import { stallCollision, type StallKind } from "./propCollisions";
import { coarsen } from "./coarsen";
import { Mesher, modelMaterial } from "./mesher";
import { bicycle, hoarding, parkedRickshaw, pole, streetBit, teaCart, vendorCart } from "./streetModels";
import { SignText } from "./SignText";
import { rnd } from "./cityBlocks";
import { playerPos } from "./refs";
import { useStore, useGraphics, graphicsNow } from "../state/store";

type P2 = [number, number];
interface Spot { x: number; z: number; yaw: number }
const MODELS: Record<string, (k: Mesher) => void> = {
  pole: k => pole(k, false), transformer: k => pole(k, true), fruit: k => vendorCart(k, "fruit"), veg: k => vendorCart(k, "veg"), golgappa: k => vendorCart(k, "golgappa"), noodles: k => vendorCart(k, "noodles"), peanuts: k => vendorCart(k, "peanuts"), chai: teaCart,
  rickshaw0: k => parkedRickshaw(k, 0x8a2f28), rickshaw1: k => parkedRickshaw(k, 0x2c5f50), cycle0: k => bicycle(k, 0x1d1f22), cycle1: k => bicycle(k, 0x7a2420), milkman: k => bicycle(k, 0x24405e, true), pump: k => streetBit(k, 0), letters: k => streetBit(k, 1), bins: k => streetBit(k, 2), stone: k => streetBit(k, 3),
};
const built = new Map<string, THREE.BufferGeometry>();
const model = (name: string) => { let g = built.get(name); if (!g) { const k = new Mesher(); MODELS[name](k); g = k.geometry(); built.set(name, g); } return g; };
const LOADS = ["fruit", "veg", "golgappa", "noodles", "peanuts"];
/** Invented hoardings: Hindi line, second line, board colour, letter colour. */
const ADS: [string, string, number, string][] = [["गंगा मेला", "परमट घाट • इस पूर्णिमा", 0x7a2420, "#ffd98a"], ["सुनहरी मिठाई", "लड्डू ऐसा, कानपुर जैसा", 0x1f4f4a, "#f6d27a"], ["वेल्टो मोटर्स", "नई गाड़ी, पुराना भरोसा", 0x1d3f6e, "#ffffff"], ["स्वच्छ कानपुर", "अपना शहर, अपनी ज़िम्मेदारी", 0x2f7a4a, "#ffffff"], ["चमड़ा हाट", "जैकेट • बैग • जूते", 0x5a3823, "#ffe2b0"], ["ज्ञान कोचिंग", "सपनों की पहली सीढ़ी", 0xe0a81e, "#15161a"]];

/** The same object at three distances: as made, lighter past the first, a silhouette in the right colours past the second (m). */
const GRADES = [30, 72] as const, graded = new Map<string, THREE.BufferGeometry[]>();
const grades = (name: string) => { let l = graded.get(name); if (!l) { const g = model(name); l = [g, coarsen(g, 0.08, true), coarsen(g, 0.16, true)]; graded.set(name, l); } return l; };
function Many({ name, spots, shadow }: { name: string; spots: Spot[]; shadow: boolean }) {
  const sets = useMemo(() => grades(name).map((g, i) => { const m = new THREE.InstancedMesh(g, modelMaterial(), Math.max(1, spots.length)); m.name = "kerb:" + name; m.castShadow = shadow && i < 2; m.receiveShadow = true; m.count = 0; m.visible = false; return m; }), [name, spots, shadow]), at = useRef({ x: 1e9, z: 1e9, sets: null as THREE.InstancedMesh[] | null });
  useEffect(() => () => sets.forEach(m => m.dispose()), [sets]); const places = useMemo(() => { const o = new THREE.Object3D(); return spots.map(s => { o.position.set(s.x, 0, s.z); o.rotation.y = s.yaw; o.updateMatrix(); return o.matrix.clone(); }); }, [spots]);
  useFrame(() => { const a = at.current; if (a.sets === sets && Math.hypot(playerPos.x - a.x, playerPos.z - a.z) < 4) return; at.current = { x: playerPos.x, z: playerPos.z, sets }; const n = [0, 0, 0], { near } = graphicsNow(); spots.forEach((s, i) => { const d = Math.hypot(s.x - playerPos.x, s.z - playerPos.z) / near, k = d < GRADES[0] ? 0 : d < GRADES[1] ? 1 : 2; sets[k].setMatrixAt(n[k]++, places[i]); }); sets.forEach((m, k) => { m.count = n[k]; m.visible = n[k] > 0; if (n[k]) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); } }); });
  return <>{sets.map((m, i) => <primitive key={i} object={m} />)}</>;
}
/** Sagging cables as thin three-sided strands, and pennants, merged into one mesh each. */
function strands(spans: { a: THREE.Vector3; b: THREE.Vector3; sag: number; r: number }[]) {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], N = 9, p = new THREE.Vector3(); for (const { a, b, sag, r } of spans) { const l = Math.hypot(b.x - a.x, b.z - a.z) || 1, sx = -(b.z - a.z) / l, sz = (b.x - a.x) / l, base = pos.length / 3; for (let i = 0; i <= N; i++) { const t = i / N; p.lerpVectors(a, b, t); p.y -= sag * 4 * t * (1 - t); for (let q = 0; q < 3; q++) { const w = (q / 3) * Math.PI * 2, c = Math.cos(w), s = Math.sin(w); pos.push(p.x + sx * c * r, p.y + s * r, p.z + sz * c * r); nor.push(sx * c, s, sz * c); } } for (let i = 0; i < N; i++) for (let q = 0; q < 3; q++) { const k = base + i * 3 + q, n = base + i * 3 + ((q + 1) % 3); idx.push(k, n, k + 3, n, n + 3, k + 3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
const PENNANTS = [0xd9541e, 0xe8b52a, 0x2e8b57, 0x2f62a8, 0xf0ece2, 0xc24a7a].map(c => new THREE.Color(c));
function pennants(lines: { a: P2; b: P2; y: number }[]) { const pos: number[] = [], col: number[] = []; lines.forEach(({ a, b, y }, li) => { const n = 26; for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 0.8) / n, f = (t: number) => [a[0] + (b[0] - a[0]) * t, y - 0.7 * 4 * t * (1 - t), a[1] + (b[1] - a[1]) * t], p = f(t0), q = f(t1), m = f((t0 + t1) / 2), c = PENNANTS[(i + li) % PENNANTS.length]; pos.push(...p, ...q, m[0], m[1] - 0.34, m[2]); for (let j = 0; j < 3; j++) col.push(c.r, c.g, c.b); } }); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g; }
const cable = new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.8 }), paper = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 });

export function Props() {
  const quality = useStore(s => s.settings.quality), shadow = useGraphics().shadows !== "off", dense = quality !== "low";
  const [ver, setVer] = useState(roadsVersion()); useEffect(() => onRoadsChange(() => setVer(roadsVersion())), []);
  const [center, setCenter] = useState<P2>([playerPos.x, playerPos.z]); useFrame(() => { if (Math.hypot(playerPos.x - center[0], playerPos.z - center[1]) > 120) setCenter([playerPos.x, playerPos.z]); });
  const segs = useMemo(() => { void ver; const pool = roadsNear(center[0], center[1], 260).filter(s => s.len > 18 && s.cls !== "service"); return pool.length ? pool : getRoads(); }, [center, ver]);
  const poles = useMemo(() => polesAlong(segs), [segs]);
  useEffect(() => { streetPoles.list = poles; streetPoles.version++; return () => { streetPoles.list = []; streetPoles.version++; }; }, [poles]);
  const stalls = useMemo(() => {
    const out: { p: P2; rot: number; kind: StallKind }[] = [], kinds = ["thela", "chai", "rickshaw", "cycle", "cart", "thela", "thela"] as const;
    for (const r of segs) for (let d = 22; d < r.len && out.length < 70; d += 44) { const seed = Math.round(r.a[0] * 3 + r.a[1] * 7 + d), side = rnd(seed, 1) < 0.5 ? 1 : -1, p = segPoint(r, d, side * (r.w / 2 + 1.8)); if (rnd(seed, 2) > (r.w >= 9 ? 0.86 : 0.5) || LANDMARKS.some(l => l.kind === "lake" && Math.hypot(l.p[0] - p[0], l.p[1] - p[1]) < l.r)) continue; if (!propSpotClear(p[0], p[1], PROP_RADIUS.stall, roadsNear(p[0], p[1], 40)) || insideBuilding(p[0], p[1], 1.1)) continue; out.push({ p, rot: Math.atan2(r.dx, r.dz) + Math.PI / 2 + (side < 0 ? Math.PI : 0), kind: kinds[Math.floor(rnd(seed, 3) * kinds.length)] }); }
    return out;
  }, [segs]);
  useEffect(() => { streetStalls.list = stalls; streetStalls.version++; return () => { streetStalls.list = []; streetStalls.version++; }; }, [stalls]);
  const groups = useMemo(() => {
    const m = new Map<string, Spot[]>(), add = (name: string, p: P2, yaw: number) => { const l = m.get(name), s = { x: p[0], z: p[1], yaw }; if (l) l.push(s); else m.set(name, [s]); };
    poles.forEach((p, i) => add(i % 5 === 0 && p.road.w >= 9 ? "transformer" : "pole", p.p, p.rot)); stalls.forEach((s, i) => { const yaw = s.rot + stallCollision(s.kind, i).yaw, k = Math.abs(Math.round(s.p[0] * 13 + s.p[1] * 7)); add(s.kind === "thela" ? LOADS[k % LOADS.length] : s.kind === "cart" ? "veg" : s.kind === "chai" ? "chai" : s.kind === "rickshaw" ? "rickshaw" + (k % 2) : ["cycle0", "cycle1", "milkman"][k % 3], s.p, yaw); });
    let bits = 0; if (dense) for (const r of segs) for (let d = 31; d < r.len && bits < 40; d += 83) { const seed = Math.round(r.a[0] * 11 + r.a[1] * 5 + d), side = rnd(seed, 4) < 0.5 ? 1 : -1, p = segPoint(r, d, side * (r.w / 2 + 1.35)); if ((r.pw ?? 2.2) < 1.5 || rnd(seed, 5) > 0.6 || !propSpotClear(p[0], p[1], 0.7, roadsNear(p[0], p[1], 40)) || insideBuilding(p[0], p[1], 0.7) || stalls.some(s => Math.hypot(s.p[0] - p[0], s.p[1] - p[1]) < 3.5) || poles.some(s => Math.hypot(s.p[0] - p[0], s.p[1] - p[1]) < 1.6)) continue; bits++; add(["bins", "letters", "pump", "bins", "stone"][Math.floor(rnd(seed, 6) * 5)], p, Math.atan2(r.dx, r.dz) + (side > 0 ? -1 : 1) * (Math.PI / 2)); }
    return [...m.entries()];
  }, [poles, stalls, segs, dense]);
  const wires = useMemo(() => { if (!dense) return null; const spans: Parameters<typeof strands>[0] = []; for (let i = 0; i + 1 < poles.length; i++) { const a = poles[i], b = poles[i + 1]; if (a.road !== b.road || b.d - a.d > 40) continue; const nx = a.road.nx, nz = a.road.nz, at = (q: typeof a, off: number, y: number) => new THREE.Vector3(q.p[0] + nx * off, y, q.p[1] + nz * off); for (const [o, y] of [[-0.75, 8.36], [0.75, 8.36], [-0.6, 7.66], [0.6, 7.66]]) spans.push({ a: at(a, o, y), b: at(b, o, y), sag: 0.62, r: 0.011 }); for (const [o, y, s] of [[0.1, 6.5, 0.9], [-0.05, 6.3, 1.15], [0.02, 6.1, 0.7]]) spans.push({ a: at(a, o, y), b: at(b, o, y), sag: s, r: 0.017 }); } return spans.length ? strands(spans) : null; }, [poles, dense]);
  const flags = useMemo(() => { if (!dense) return null; const l = segs.filter(s => s.w >= 9 && s.len > 60).slice(0, 5).flatMap(r => [30, 90].filter(d => d < r.len - 20).map(d => ({ a: segPoint(r, d, -(r.w / 2 + 0.6)), b: segPoint(r, d, r.w / 2 + 0.6), y: 7.2 }))); return l.length ? pennants(l) : null; }, [segs, dense]);
  useEffect(() => () => { wires?.dispose(); }, [wires]); useEffect(() => () => { flags?.dispose(); }, [flags]);
  const boards = useMemo(() => { if (!dense) return []; const out: { p: P2; yaw: number; ad: number }[] = []; for (const r of segs) { if (r.w < 10) continue; for (let d = 60; d < r.len && out.length < 5; d += 170) for (const side of [1, -1]) { const p = segPoint(r, d, side * (r.w / 2 + (r.pw ?? 2.2) + 2.2)); if (insideBuilding(p[0], p[1], 3) || !propSpotClear(p[0], p[1], 3.6, roadsNear(p[0], p[1], 60)) || out.some(o => Math.hypot(o.p[0] - p[0], o.p[1] - p[1]) < 120)) continue; const yaw = Math.atan2(r.dx, r.dz) + (side > 0 ? -1 : 1) * 0.6 + (side > 0 ? 0 : Math.PI); out.push({ p, yaw, ad: Math.abs(Math.round(p[0] + p[1])) % ADS.length }); break; } } return out; }, [segs, dense]);
  const boardGeo = useMemo(() => ADS.map(a => { const k = new Mesher(); hoarding(k, a[2]); return k.geometry(); }), []); useEffect(() => () => boardGeo.forEach(g => g.dispose()), [boardGeo]);
  return <><StreetColliders poles={poles} stalls={stalls} />
    {groups.map(([name, spots]) => <Many key={name} name={name} spots={spots} shadow={shadow} />)}
    {wires && <mesh geometry={wires} material={cable} />}{flags && <mesh geometry={flags} material={paper} castShadow={shadow} />}
    {boards.map(b => { const ad = ADS[b.ad]; return <group key={b.p.join()} position={[b.p[0], 0, b.p[1]]} rotation={[0, b.yaw, 0]}><mesh geometry={boardGeo[b.ad]} material={modelMaterial()} castShadow={shadow} receiveShadow /><SignText position={[0, 6.55, 0.21]} fontSize={1.35} color={ad[3]} maxWidth={6.6}>{ad[0]}</SignText><SignText position={[0, 5.2, 0.21]} fontSize={0.58} color={ad[3]} maxWidth={6.6}>{ad[1]}</SignText></group>; })}
  </>;
}
