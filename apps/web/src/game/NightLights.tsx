"use client";
/**
 * Night city lighting without hundreds of real lights:
 * - sodium/LED streetlight arms on the existing electric poles (one instanced mesh for arms, one for lamp heads), and the green
 *   double-armed posts in the planted dividers of The Mall (one more);
 * - additive light pools on the road under each lamp (one instanced mesh, opacity follows the night factor), except under the
 *   few nearest lamps, which borrow a real light from lampPool.tsx;
 * - `nightFactor()` is shared with OsmCity so lit windows and shop interiors fade in at dusk.
 * Everything is four draw calls regardless of lamp count.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { roadsNear, getRoads, segPoint, roadsVersion, onRoadsChange } from "./roads";
import { polesAlong } from "./propPlacement";
import { playerPos } from "./refs";
import { renderWorldTime } from "./syncedClock";
import { setCityNight } from "./OsmCity";
import { mains } from "./mains";
import { LAYER } from "./layers";
import { lampSources, type Lamp } from "./lampPool";
import { city } from "./tileYard";
import { Mesher } from "./mesher";
import { levelsOf, Many } from "./Many";
import { useGraphics } from "../state/store";

/** 0 by day, 1 at night; smooth through dusk (18:00–19:30) and dawn (05:15–06:30). */
export function nightFactor(t = renderWorldTime.v) {
  const h = (t % 1) * 24; const s = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  return h >= 12 ? s(18, 19.5, h) : 1 - s(5.25, 6.5, h);
}

let poolTex: THREE.Texture | null = null;
function poolTexture() {
  if (poolTex) return poolTex; const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d")!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); for (let i = 0; i <= 10; i++) { const d = (i / 10) * 2.1; g.addColorStop(i / 10, `rgba(255,${Math.round(206 - i * 3)},${Math.round(142 - i * 5)},${(((1 / (1 + d * d) ** 1.5 - 0.079) / 0.921) * 0.95).toFixed(3)})`); } // light falls off with distance from a lamp overhead
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); poolTex = new THREE.CanvasTexture(c); poolTex.colorSpace = THREE.SRGBColorSpace; return poolTex;
}

/** Lamp post of The Mall: a fluted foot, a slim shaft with red bands, two scrolled arms and a hanging lamp on each. The road runs along z. */
let post: THREE.BufferGeometry | null = null;
function lampPost() {
  if (post) return post; const k = new Mesher(), G = 0x1c332c; k.paint(G, 0.45, 0.45); k.lathe(0, 0, 0, [[0.27, 0], [0.27, 0.08], [0.2, 0.14], [0.17, 0.34], [0.19, 0.4], [0.15, 0.48], [0.115, 1.0], [0.13, 1.05], [0.085, 1.14], [0.072, 3], [0.06, 8.1], [0.09, 8.16], [0.05, 8.26], [0.05, 8.7], [0.085, 8.8], [0.03, 8.95], [0.004, 9.2]], 14); k.paint(0xa8281e, 0.5, 0.2); for (const y of [2.9, 3.12]) k.cyl(0, y, 0, 0.088, 0.1, 14); k.paint(G, 0.45, 0.45);
  for (const s of [-1, 1]) { k.tube([[0, 8.42, 0], [s * 0.7, 8.62, 0], [s * 1.35, 8.6, 0], [s * 1.6, 8.5, 0]], 0.032, 7); k.tube([[0, 7.9, 0], [s * 0.35, 8.05, 0], [s * 0.6, 8.35, 0], [s * 0.95, 8.58, 0]], 0.022, 6); k.ring(s * 0.36, 8.3, 0, 0.13, 0.018, "z", 16); k.ring(s * 0.72, 8.47, 0, 0.075, 0.014, "z", 12); k.cyl(s * 1.6, 8.32, 0, 0.018, 0.2, 6); k.lathe(s * 1.6, 7.98, 0, [[0.27, 0], [0.24, 0.08], [0.14, 0.2], [0.07, 0.28], [0.05, 0.36]], 16); k.paint(0xffe2b4, 0.35, 0, 7); k.at([s * 1.6, 7.99, 0], () => k.ball(0, 0, 0, 0.17, 0.09, 0.17, 12)); k.paint(G, 0.45, 0.45); }
  return (post = k.geometry());
}
let postGrades: THREE.BufferGeometry[] | null = null; const postLevels = () => (postGrades ??= levelsOf(lampPost()));
const POOLS = 330, POSTS = 60;
interface Glow { x: number; z: number; rot: number }
export function NightLights() {
  const [ver, setVer] = useState(roadsVersion()); useEffect(() => onRoadsChange(() => setVer(roadsVersion())), []);
  const [center, setCenter] = useState<[number, number]>([playerPos.x, playerPos.z]), [tiles, setTiles] = useState(-1), looked = useRef(0);
  useFrame(({ clock }) => { if (Math.hypot(playerPos.x - center[0], playerPos.z - center[1]) > 140) setCenter([playerPos.x, playerPos.z]); if (clock.elapsedTime - looked.current > 0.5) { looked.current = clock.elapsedTime; const v = city.yard?.version ?? -1; if (v !== tiles) setTiles(v); } });
  const lamps = useMemo(() => {
    const pool = roadsNear(center[0], center[1], 260).filter(s => s.len > 18 && s.cls !== "service"); const segs = pool.length ? pool : getRoads();
    // the lamps hang from the very poles Props.tsx draws
    return polesAlong(segs).map(q => ({ p: q.p, road: segPoint(q.road, q.d, q.road.w / 2 - 1.2), rot: q.rot })); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center, ver]);
  const posts = useMemo(() => { void tiles; const out: { x: number; z: number; yaw: number }[] = []; for (const l of city.yard?.posts() ?? []) for (let i = 0; i < l.length; i += 3) if (Math.hypot(l[i] - center[0], l[i + 1] - center[1]) < 480) out.push({ x: l[i], z: l[i + 1], yaw: l[i + 2] }); return out.sort((a, b) => Math.hypot(a.x - center[0], a.z - center[1]) - Math.hypot(b.x - center[0], b.z - center[1])).slice(0, POSTS); }, [center, tiles]);

  const mats = useMemo(() => ({
    arm: new THREE.MeshStandardMaterial({ color: 0x55585e, roughness: 0.6, metalness: 0.5 }),
    head: new THREE.MeshStandardMaterial({ color: 0xd8d2c4, emissive: 0xffc88a, emissiveIntensity: 0, roughness: 0.3 }),
    pool: new THREE.MeshBasicMaterial({ map: poolTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4 }),
  }), []);
  const geos = useMemo(() => ({ arm: new THREE.BoxGeometry(0.08, 0.08, 2.6), head: new THREE.BoxGeometry(0.34, 0.12, 0.6), pool: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2) }), []);
  useEffect(() => () => { for (const m of Object.values(mats)) m.dispose(); for (const g of Object.values(geos)) g.dispose(); }, [mats, geos]);
  const arm = useRef<THREE.InstancedMesh>(null), head = useRef<THREE.InstancedMesh>(null), pools = useRef<THREE.InstancedMesh>(null);

  const shadow = useGraphics().shadows !== "off", tinted = useRef(new Set<number>());
  // Every lamp that may throw real light, and the painted pools that stand in for it.
  const { real, glows, owns } = useMemo(() => {
    const real: Lamp[] = [], glows: Glow[] = [], owns: number[][] = [], warm = () => new THREE.Color("#ffc98c");
    for (const l of lamps) { const dx = l.road[0] - l.p[0], dz = l.road[1] - l.p[1]; owns.push([glows.length]); glows.push({ x: l.road[0], z: l.road[1], rot: l.rot }); real.push({ x: l.p[0] + dx * 0.62, y: 6.7, z: l.p[1] + dz * 0.62, color: warm(), power: 0, reach: 21 }); }
    for (const q of posts) { const rx = Math.cos(q.yaw), rz = -Math.sin(q.yaw); owns.push([glows.length, glows.length + 1]); for (const s of [-1, 1]) glows.push({ x: q.x + rx * 3.4 * s, z: q.z + rz * 3.4 * s, rot: q.yaw }); real.push({ x: q.x, y: 7.7, z: q.z, color: warm(), power: 0, reach: 27 }); }
    return { real, glows: glows.slice(0, POOLS), owns };
  }, [lamps, posts]);
  useEffect(() => {
    const o = new THREE.Object3D(); tinted.current.clear();
    lamps.forEach((l, i) => {
      const dx = l.road[0] - l.p[0], dz = l.road[1] - l.p[1]; const yaw = Math.atan2(dx, dz);
      o.position.set(l.p[0] + dx * 0.32, 7.0, l.p[1] + dz * 0.32); o.rotation.set(0, yaw, 0); o.scale.set(1, 1, 1); o.updateMatrix(); arm.current?.setMatrixAt(i, o.matrix);
      o.position.set(l.p[0] + dx * 0.62, 6.92, l.p[1] + dz * 0.62); o.updateMatrix(); head.current?.setMatrixAt(i, o.matrix);
    });
    const white = new THREE.Color(1, 1, 1); glows.forEach((l, i) => { o.position.set(l.x, LAYER.decal, l.z); o.rotation.set(0, l.rot, 0); o.scale.set(21, 1, 21); o.updateMatrix(); pools.current?.setMatrixAt(i, o.matrix); pools.current?.setColorAt(i, white); }); if (pools.current?.instanceColor) pools.current.instanceColor.needsUpdate = true;
    for (const [m, n] of [[arm.current, lamps.length], [head.current, lamps.length], [pools.current, glows.length]] as const) if (m) { m.count = n; m.instanceMatrix.needsUpdate = true; if (n) m.computeBoundingSphere(); }
  }, [lamps, glows]);

  // The lamps nearest the player throw real light, so people and cars are lit as they pass beneath; as each one comes on, its painted pool fades out.
  const shade = useMemo(() => new THREE.Color(), []);
  useEffect(() => { const lend = (add: (l: Lamp, d: number) => void) => { if (nightFactor() < 0.05) return; for (const l of real) { const d = Math.hypot(l.x - playerPos.x, l.z - playerPos.z); if (d < 40) add(l, d + 3); } }; lampSources.add(lend); return () => { lampSources.delete(lend); }; }, [real]);
  useFrame(() => {
    const k = nightFactor() * mains.v; setCityNight(nightFactor(), mains.v); mats.head.emissiveIntensity = k * 5; mats.pool.opacity = k * 0.2; const m = pools.current; if (!m) return; m.visible = k > 0.02; let changed = false;
    real.forEach((l, i) => { l.power = k * (l.reach > 24 ? 96 : 44); const share = k > 0.05 ? l.lent ?? 0 : 0; if (share > 0 || tinted.current.has(i)) { for (const g of owns[i]) if (g < glows.length) m.setColorAt(g, shade.setScalar(1 - share)); changed = true; if (share > 0) tinted.current.add(i); else tinted.current.delete(i); } }); if (changed && m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  const cap = 150;
  return <>
    <instancedMesh ref={arm} args={[geos.arm, mats.arm, cap]} castShadow frustumCulled={false} />
    <instancedMesh ref={head} args={[geos.head, mats.head, cap]} frustumCulled={false} />
    <instancedMesh ref={pools} args={[geos.pool, mats.pool, POOLS]} frustumCulled={false} renderOrder={2} />
    {posts.length > 0 && <Many name="lamp:mall" levels={postLevels()} spots={posts} shadow={shadow} />}
  </>;
}
