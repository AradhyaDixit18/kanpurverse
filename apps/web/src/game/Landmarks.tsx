"use client";
/**
 * Kanpur's famous places at their mapped positions (landmarkModels.ts has the models). A place is built the first time it comes into
 * view and then kept; people and vehicles collide with a few simple blocks rather than the full model.
 */
import { useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { RigidBody, CuboidCollider, TrimeshCollider } from "@react-three/rapier";
import type * as THREE from "three";
import { Mesher, modelMaterial } from "./mesher";
import { anandeshwar, church, ghantaghar, greenPark, jheelPier, jkTemple, kanpurCentral, kemHall, lalImliTower, platformLine, platformRoof, roofDisc, zSquare, zSquareFront } from "./landmarkModels";
import { SignText } from "./SignText";
import type { GeoData } from "./roads";
import { playerPos } from "./refs";
import { useStore } from "../state/store";

type P2 = [number, number];
type Box = [cx: number, cy: number, cz: number, hx: number, hy: number, hz: number];
interface Sign { text: string; en?: string; p: [number, number, number]; size: number; color: string; turn?: number }
interface Place { id: string; p: P2; yaw: number; reach: number; build: (k: Mesher) => void; solid?: Box[]; hull?: P2[]; signs?: Sign[] }

/** Mapped buildings that have their own model, so the street builder leaves their outline empty. */
export const MODELLED = new Set(["JK Temple", "Christ Church", "Methodist Church", "St. Patricks Church", "All Souls Cawnpore Memorial Church", "Edward VII Memorial Hall Kanpur Sangrahalaya", "Baba Anandeshwar Temple", "Z Square Mall", "Rave@Moti"]);
/** Ground the street builder must leave alone because a model stands there without a mapped building of its own. */
export const RESERVED = [{ x: 299, z: 1352, r: 11 }, { x: -3249, z: -747, r: 20 }];

const PLACES: Place[] = [
  { id: "central", p: [437.1, 1800.9], yaw: 0.285, reach: 1100, build: kanpurCentral, solid: [[0, 6, -6.6, 106, 6, 8.8], [-14.5, 6, -5.5, 26.3, 6, 9.2], [-33.7, 3, 4.6, 7.3, 3, 0.9], [4.7, 3, 4.6, 7.3, 3, 0.9], ...[-26.1, -18.5, -10.5, -2.9].map((x): Box => [x, 4, 14.7, 0.9, 4, 0.6]), ...[-26.1, -2.9].map((x): Box => [x, 4, 9.4, 0.6, 4, 0.9])], signs: [{ text: "कानपुर सेंट्रल", p: [-18.4, 9.63, 15.45], size: 0.92, color: "#ffffff" }, { text: "KANPUR CENTRAL", p: [-10.9, 9.62, 15.45], size: 0.72, color: "#ffffff" }] },
  { id: "ghantaghar", p: [299, 1348], yaw: 0, reach: 900, build: ghantaghar, solid: [[0, 12, 0, 4.3, 12, 4.3]] },
  { id: "jk", p: [-4152, -395.3], yaw: -Math.PI / 2, reach: 1100, build: jkTemple, solid: [[0, 1.2, 0, 30.5, 1.22, 19.2], [0, 7, -1, 25, 7, 13.5], ...Array.from({ length: 11 }, (_, i): Box => [0, ((11 - i) * 0.225) / 2, 19.41 + i * 0.42, 8.5, ((11 - i) * 0.225) / 2, 0.21])], signs: [{ text: "श्री राधाकृष्ण मंदिर", en: "SHREE RADHAKRISHNA TEMPLE", p: [0, 8.42, 18.75], size: 0.62, color: "#8a5a1c" }] },
  { id: "christ", p: [630.5, -167.4], yaw: -1.861, reach: 900, build: k => church(k, { wall: 0xc3c8cb, trim: 0xe4e6e6, nave: [14, 38, 9], tower: [8.4, 27], roof: 0x63676b }), solid: [[0, 7, -20, 8, 7, 19.4], [0, 10, 3.4, 4.9, 10, 4.9]] },
  { id: "methodist", p: [1792, 798.6], yaw: -2.081, reach: 700, build: k => church(k, { wall: 0x8a4a35, trim: 0xd9cdb4, nave: [11, 26, 7.5], tower: [5.6, 17], roof: 0x6b3a2c }), solid: [[0, 6, -13.6, 6.4, 6, 13.4], [0, 8, 2.2, 3.4, 8, 3.4]] },
  { id: "souls", p: [2203, 2157.3], yaw: -1.604, reach: 900, build: k => church(k, { wall: 0x7f412e, trim: 0xd6c6a4, nave: [15, 40, 12], tower: [8, 33], roof: 0x5c4038, spire: true }), solid: [[0, 8, -20.8, 8.6, 8, 20.4], [0, 12, 3.2, 4.7, 12, 4.7]] },
  { id: "patrick", p: [2334, 1532], yaw: -0.652, reach: 700, build: k => church(k, { wall: 0xe2d8bf, trim: 0xf3eee0, nave: [13, 34, 9], tower: [6.6, 21], roof: 0x7b4a38 }), solid: [[0, 7, -17.6, 7.5, 7, 17.4], [0, 9, 2.6, 4, 9, 4]] },
  { id: "lalimli", p: [-603.6, -865.5], yaw: 0.877, reach: 900, build: lalImliTower, solid: [[0, 12, 0, 3.7, 12, 3.7]], signs: [{ text: "लाल इमली", en: "LAL IMLI", p: [0, 16.2, 3.6], size: 0.95, color: "#fff3d6" }] },
  { id: "kem", p: [1492.4, 345.4], yaw: -1.63, reach: 900, build: kemHall, solid: [[0, 0.6, -2, 32.5, 0.6, 20], ...Array.from({ length: 6 }, (_, i): Box => [0, ((6 - i) * 0.2) / 2, 18.2 + i * 0.4, 6, ((6 - i) * 0.2) / 2, 0.2]), [-18, 6, 0.4, 11, 6, 11], [18, 6, 0.4, 11, 6, 11], [0, 8, -4, 7.3, 8, 17], [-29.4, 7, 11, 2.7, 7, 3.5], [29.4, 7, 11, 2.7, 7, 3.5]], signs: [{ text: "कानपुर संग्रहालय", en: "KANPUR SANGRAHALAYA", p: [0, 8.9, 18.25], size: 0.72, color: "#5a3a1c" }] },
  { id: "anandeshwar", p: [-401.5, -1944.9], yaw: 2.388, reach: 800, build: anandeshwar, solid: [[0, 0.45, 0, 16.5, 0.45, 14.5], [0, 4, -1, 5.3, 4, 5.3], [-14.6, 3, 0, 1.6, 3, 13], [14.6, 3, 0, 1.6, 3, 13], [0, 3, -12.4, 16, 3, 1.6], [-10.4, 3, 12, 5.8, 3, 1.4], [10.4, 3, 12, 5.8, 3, 1.4]], signs: [{ text: "॥ बाबा आनंदेश्वर मंदिर ॥", p: [0, 7.6, 15], size: 0.78, color: "#fff1c4" }] },
  { id: "jheel", p: [-3249, -747.5], yaw: 0, reach: 700, build: jheelPier, solid: [[0, 0.22, 0, 6.1, 0.22, 6.1], [0, 0.4, 0, 5.5, 0.4, 5.5], [0, 0.55, -13.4, 13, 0.55, 0.15], [0, 0.55, 13.4, 13, 0.55, 0.15], [-12.9, 0.55, -9.2, 0.15, 0.55, 4.2], [-12.9, 0.55, 9.2, 0.15, 0.55, 4.2], [12.9, 0.55, -8, 0.15, 0.55, 5.4], [12.9, 0.55, 9.6, 0.15, 0.55, 3.8], [18.6, 0.55, -2.7, 5.7, 0.55, 0.15], [18.6, 0.55, 5.7, 5.7, 0.55, 0.15]], signs: [{ text: "मोती झील", en: "MOTI JHEEL BOAT CLUB", p: [0, 5.85, 4.0], size: 0.62, color: "#fff6dd" }] },
  { id: "greenpark", p: [77, -1342], yaw: 0, reach: 1000, build: k => greenPark(k, 88, 88, [2.35, 3.1]), solid: Array.from({ length: 60 }, (_, i): Box | null => { const a = ((i + 0.5) / 60) * Math.PI * 2; return a > 2.3 && a < 3.12 ? null : [Math.cos(a) * 96, 3, Math.sin(a) * 96, 5.6, 3, 5.6]; }).filter((b): b is Box => !!b), signs: [{ text: "ग्रीन पार्क", en: "GREEN PARK", p: [-8.8, 7, -105.9], size: 1.5, color: "#ffffff" }] },
];
const inFrame = (p: Place, [x, y, z]: [number, number, number]): [number, number, number] => [p.p[0] + x * Math.cos(p.yaw) + z * Math.sin(p.yaw), y, p.p[1] - x * Math.sin(p.yaw) + z * Math.cos(p.yaw)];

/** Malls and platforms take their shape from the map. */
function mapped(geo: GeoData): Place[] {
  const out: Place[] = [], ring = (name: string) => { const p = geo.buildings.find(b => b.name === name)?.pts; return p && p.length > 3 ? (Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 0.1 ? p.slice(0, -1) : p) : null; };
  const z = ring("Z Square Mall"); if (z) { const o: P2 = [508, -342]; out.push({ id: "zsquare", p: o, yaw: 0, reach: 1000, hull: z, build: k => { k.at([-o[0], 0, -o[1]], () => { zSquare(k, z); for (const [x, y, r] of [[540, -360, 9], [566, -350, 8], [592, -335, 7], [562, -386, 10], [591, -378, 10], [614, -392, 8]]) roofDisc(k, x, y, r); }); k.at([-1.2, 0, 0.6], () => zSquareFront(k), [0, -1.107, 0]); }, signs: [{ text: "Z SQUARE", p: [-3.2, 21.6, 1.6], size: 2.1, color: "#f4c542", turn: -1.107 }, { text: "ज़ेड स्क्वायर मॉल", p: [40.1, 9, 19.4], size: 1.7, color: "#f4c542", turn: -0.335 }] }); }
  const r = ring("Rave@Moti"); if (r) out.push({ id: "rave", p: r[0], yaw: 0, reach: 900, hull: r, build: k => k.at([-r[0][0], 0, -r[0][1]], () => zSquare(k, r)) });
  geo.platforms.forEach((pl, i) => { if (pl.pts.length < 5) return; const line = platformLine(pl.pts); if (line.length < 2) return; const o = line[Math.floor(line.length / 2)], name = o[0] > -1000 ? ["कानपुर सेंट्रल", "KANPUR CENTRAL"] : ["गोविंदपुरी", "GOVINDPURI"], d = line[Math.min(line.length - 1, Math.floor(line.length / 2) + 1)], turn = Math.atan2(-(d[1] - o[1]), d[0] - o[0]);
    const boards = [Math.floor(line.length * 0.2), Math.floor(line.length * 0.8)].map(j => line[j]);
    out.push({ id: "platform" + i, p: o, yaw: 0, reach: 520, build: k => { const loc = line.map((q): P2 => [q[0] - o[0], q[1] - o[1]]); platformRoof(k, loc, 0.4); for (const b of boards) k.at([b[0] - o[0], 0.4, b[1] - o[1]], () => { k.paint(0xf2c21a, 0.55); k.box(0, 2.5, 0, 5, 1.7, 0.12, 0.02); k.paint(0x3a3f44, 0.5, 0.5); for (const s of [-2.2, 2.2]) k.box(s, 1.2, 0, 0.12, 2.4, 0.12); }, [0, turn, 0]); loc.forEach((q, j) => { if (j % 2) return; k.at([q[0], 0.4, q[1]], () => { k.paint(0x6d4b30, 0.8); k.box(3, 0.45, 0, 1.9, 0.07, 0.46); k.box(3, 0.75, 0, 1.9, 0.4, 0.06); k.paint(0x51585c, 0.5, 0.5); for (const s of [2.2, 3.8]) k.box(s, 0.21, 0, 0.08, 0.42, 0.44); k.paint(0x1c5a8a, 0.5, 0.2); k.box(-3, 0.65, 0.4, 0.7, 1.3, 0.6, 0.03); }, [0, turn, 0]); }); },
      signs: boards.flatMap(b => [0, Math.PI].flatMap((q): Sign[] => { const n = [Math.sin(turn + q) * 0.07, Math.cos(turn + q) * 0.07]; return [{ text: name[0], p: [b[0] - o[0] + n[0], 3.2, b[1] - o[1] + n[1]], size: 0.72, color: "#161616", turn: turn + q }, { text: name[1], p: [b[0] - o[0] + n[0], 2.5, b[1] - o[1] + n[1]], size: 0.5, color: "#161616", turn: turn + q }]; })) }); });
  return out;
}

function Built({ place, solid }: { place: Place; solid: boolean }) {
  const geometry = useMemo(() => { const k = new Mesher(); place.build(k); return k.geometry(); }, [place]), mesh = useRef<THREE.Mesh>(null), english = useStore(s => s.settings.lang === "english");
  const hull = useMemo(() => { if (!place.hull) return null; const v: number[] = [], r = place.hull; for (let i = 0; i < r.length; i++) { const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length], [ox, oz] = place.p; v.push(ax - ox, 0, az - oz, bx - ox, 0, bz - oz, ax - ox, 12, az - oz, bx - ox, 0, bz - oz, bx - ox, 12, bz - oz, ax - ox, 12, az - oz); } return new Float32Array(v); }, [place]);
  return <group position={[place.p[0], 0, place.p[1]]} rotation={[0, place.yaw, 0]} name={place.id}>
    <mesh ref={mesh} geometry={geometry} material={modelMaterial()} castShadow receiveShadow />
    {place.signs?.map((s, i) => <SignText key={i} position={s.p} rotation={[0, s.turn ?? 0, 0]} fontSize={s.size} color={s.color}>{english && s.en ? s.en : s.text}</SignText>)}
    {solid && (place.solid || hull) && <RigidBody type="fixed" colliders={false}>{place.solid?.map((b, i) => <CuboidCollider key={i} args={[b[3], b[4], b[5]]} position={[b[0], b[1], b[2]]} />)}{hull && <TrimeshCollider args={[hull, Uint32Array.from({ length: hull.length / 3 }, (_, i) => i)]} />}</RigidBody>}
  </group>;
}

export function Landmarks({ geo }: { geo: GeoData }) {
  const places = useMemo(() => [...PLACES, ...mapped(geo)], [geo]), [shown, setShown] = useState<string[]>([]), [touch, setTouch] = useState<string[]>([]), at = useRef(0);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime; if (t - at.current < 0.35 && at.current) return; at.current = t || 0.001; const d = (p: Place) => Math.hypot(p.p[0] - playerPos.x, p.p[1] - playerPos.z);
    const want = places.filter(p => d(p) < p.reach).sort((a, b) => d(a) - d(b)).map(p => p.id), fresh = want.find(id => !shown.includes(id)), stay = shown.filter(id => { const p = places.find(q => q.id === id)!; return d(p) < p.reach * 1.15; }); // one new model per tick, so none of them stalls a frame for long
    if (fresh || stay.length !== shown.length) setShown(fresh ? [...stay, fresh] : stay); const near = places.filter(p => d(p) < 330).map(p => p.id); if (near.join() !== touch.join()) setTouch(near);
  });
  return <>{places.filter(p => shown.includes(p.id)).map(p => <Built key={p.id} place={p} solid={touch.includes(p.id)} />)}</>;
}
export const landmarkPoint = (id: string, local: [number, number, number]) => { const p = PLACES.find(q => q.id === id); return p ? inFrame(p, local) : null; };
