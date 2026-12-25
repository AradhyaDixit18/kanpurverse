"use client";
/**
 * Kanpur, streamed around the player in 250 m tiles from open map data: streets, rails, parks and lakes from OpenStreetMap, building
 * outlines from Microsoft's footprints (both ODbL). Tiles are prepared a few milliseconds per frame, nearest first, so crossing the
 * city never stalls. The nearest tiles also carry balconies, sunshades, coolers and rooftop clutter, plus solid walls.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { RigidBody, TrimeshCollider } from "@react-three/rapier";
import * as THREE from "three";
import { clearZones } from "@kanpurverse/shared";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { getGeo, loadGeo, drawableWater, insideBuilding, type GeoData } from "./roads";
import { surfaceTexture } from "./proceduralTextures";
import { facadeUniforms, openingMaterial, wallMaterial } from "./facadeMaterial";
import { signTexture } from "./signAtlas";
import { buildBlocks, enclose, StreetIndex, type Outline, type Parts, type TileBlocks } from "./cityBlocks";
import { groundMaterial, groundQuad, paintGround, TILE } from "./cityGround";
import { buildBank, buildDeck, buildPlatform, flyovers, isDeck, StreetNetwork, tileOf, type StreetRoad, type StreetTile } from "./cityStreets";
import { waterMaterial, waterSheet, waterUniforms } from "./water";
import { nearFade } from "./nearFade";
import { weatherNow } from "./weather";
import { TreeSystem } from "./TreeSystem";
import { Crossings, OsmTrain } from "./RailwayOsm";
import { Metro, metroPlan } from "./Metro";
import { LIVE_ZONES } from "./propPlacement";
import { Landmarks, MODELLED, RESERVED } from "./Landmarks";
import { Boundary } from "./Boundary";
import { useStore } from "../state/store";
import { playerPos } from "./refs";

/** Hook: load the map once; null while loading or if it is missing. */
export function useGeo() { const [g, setG] = useState<GeoData | null>(getGeo()); useEffect(() => { let on = true; loadGeo().then(d => { if (on) setG(d); }); return () => { on = false; }; }, []); return g; }

const NEAR = 1; // tiles around the player's own that get full detail and collision
interface TileSource { key: string; x0: number; z0: number; outlines: Outline[]; parks: [number, number][][]; water: [number, number][][]; lakes: [number, number][][]; platforms: [number, number][][]; rails: [number, number][][] }
interface TileData { key: string; group: THREE.Group; detail: THREE.Group; hull: Float32Array; dispose: () => void }

let kit: { box: THREE.BufferGeometry; rail: THREE.BufferGeometry; tank: THREE.BufferGeometry; boxMat: THREE.Material; railMat: THREE.Material; tankMat: THREE.Material; roofMat: THREE.Material; signMat: THREE.MeshStandardMaterial; markMat: THREE.Material; kerbMat: THREE.Material; bedMat: THREE.Material; steelMat: THREE.Material } | null = null;
function parts() {
  if (kit) return kit; const bars: THREE.BufferGeometry[] = []; for (let i = 0; i < 8; i++) bars.push(new THREE.BoxGeometry(0.018, 1, 0.018).translate(-0.4375 + i / 8, 0.5, 0)); for (const y of [0.07, 0.55, 1]) bars.push(new THREE.BoxGeometry(1, 0.035, 0.035).translate(0, y, 0));
  const tank = new THREE.LatheGeometry(([[0.98, 0], [1, 0.02], [1, 0.35], [0.94, 0.38], [1, 0.4], [1, 0.57], [0.94, 0.6], [1, 0.62], [1, 0.76], [0.8, 0.86], [0.38, 0.93], [0.35, 1], [0, 1]] as [number, number][]).map(p => new THREE.Vector2(p[0], p[1])), 16);
  const concrete = surfaceTexture("concrete", "color", 1 / 6), worn = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  worn.onBeforeCompile = s => { s.vertexShader = "varying vec3 vPw;\n" + s.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n vPw = (modelMatrix * vec4(transformed, 1.0)).xyz;"); s.fragmentShader = "varying vec3 vPw;\n float ph(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }\n float pn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(ph(i), ph(i + vec2(1, 0)), f.x), mix(ph(i + vec2(0, 1)), ph(i + vec2(1, 1)), f.x), f.y); }\n" + s.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n { float wear = pn(vPw.xz * 2.3) * 0.55 + pn(vPw.xz * 9.0) * 0.45; if (wear < 0.36) discard; diffuseColor.rgb *= 0.72 + 0.4 * wear; }"); }; worn.customProgramCacheKey = () => "kanpur-marks"; // traffic wears road paint away
  return (kit = { box: new THREE.BoxGeometry(1, 1, 1), rail: mergeGeometries(bars)!, tank, boxMat: nearFade(new THREE.MeshStandardMaterial({ roughness: 0.86 })), railMat: nearFade(new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.45 })), tankMat: new THREE.MeshStandardMaterial({ roughness: 0.52 }),
    roofMat: new THREE.MeshStandardMaterial({ map: concrete, vertexColors: true, roughness: 0.98 }), signMat: new THREE.MeshStandardMaterial({ map: signTexture(), emissiveMap: signTexture(), emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.55 }), markMat: worn, kerbMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), bedMat: gravel(), steelMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.85 }) });
}
/** Track ballast: fist-sized stones, each its own shade, rust-stained, with dark gaps between them. */
function gravel() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  m.onBeforeCompile = s => {
    s.vertexShader = "varying vec3 vPw;\n" + s.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n vPw = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    s.fragmentShader = "varying vec3 vPw; vec3 vStone;\n vec2 gh(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }\n" + s.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
      { vec2 q = vPw.xz * 13.0 + vPw.y * 9.0, c = floor(q), f = fract(q), id = c, lean = vec2(0.0); float a = 9.0, b = 9.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)), o = g + gh(c + g) * 0.86 - f; float d = dot(o, o); if (d < a) { b = a; a = d; id = c + g; lean = o; } else if (d < b) b = d; }
        float far = smoothstep(26.0, 9.0, length(vViewPosition)), gap = mix(0.86, smoothstep(0.0, 0.3, sqrt(b) - sqrt(a)), far); vec2 h = gh(id + 3.7); vec3 tint = mix(vec3(1.05, 1.0, 0.94), vec3(1.16, 0.86, 0.62), h.y * h.y * 0.7); vStone = vec3(lean.x, 0.0, lean.y) * far; diffuseColor.rgb *= tint * mix(1.0, 0.62 + 0.86 * h.x, far) * (0.28 + 0.92 * gap); }`)
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n normal = normalize(normal - (viewMatrix * vec4(vStone, 0.0)).xyz * 1.1);");
  }; m.customProgramCacheKey = () => "kanpur-ballast"; return m;
}
/** Called every frame by NightLights with the 0..1 night factor. */
export function setCityNight(k: number) { facadeUniforms.uNight.value = k; facadeUniforms.uWet.value = weatherNow.wet; parts().signMat.emissiveIntensity = k * 0.55; }

const inPoly = (x: number, z: number, p: [number, number][]) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
const nearLine = (x: number, z: number, p: [number, number][], r: number) => { for (let i = 0; i + 1 < p.length; i++) { const dx = p[i + 1][0] - p[i][0], dz = p[i + 1][1] - p[i][1], t = Math.max(0, Math.min(1, ((x - p[i][0]) * dx + (z - p[i][1]) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - p[i][0] - dx * t, z - p[i][1] - dz * t) < r) return true; } return false; };
function instances(p: Parts, geo: THREE.BufferGeometry, mat: THREE.Material, cast: boolean) {
  if (!p.count) return null; const m = new THREE.InstancedMesh(geo, mat, 1); m.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(p.m), 16); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(p.c), 3); m.count = p.count; m.castShadow = cast; m.receiveShadow = true; m.computeBoundingSphere(); return m;
}
/** Prepares one tile in small steps; the caller decides how many to run per frame. */
function* makeTile(src: TileSource, net: StreetNetwork, streets: StreetIndex, clear: { x: number; z: number; r: number }[], low: boolean): Generator<void, TileData> {
  const K = parts(), group = new THREE.Group(), detail = new THREE.Group(), own: { dispose: () => void }[] = []; group.name = "tile:" + src.key; detail.visible = false; group.add(detail);
  const put = (g: THREE.BufferGeometry | null, mat: THREE.Material, cast = false, to: THREE.Group = group) => { if (!g) return; own.push(g); const m = new THREE.Mesh(g, mat); m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = false; to.add(m); };
  const roads = net.roadsIn(src.key).filter(r => !isDeck(r)), mask = paintGround(low ? 512 : 1024, src.x0, src.z0, roads, src.parks, [], src.water), ground = groundMaterial(mask); own.push(mask, ground); put(groundQuad(src.x0, src.z0), ground); yield;
  const lines: StreetTile | null = net.tile(src.key); yield;
  if (lines) { put(lines.marks.geometry(), K.markMat); put(lines.kerbs.geometry(), K.kerbMat, true); put(lines.ballast.geometry(), K.kerbMat); put(lines.steel.geometry(), K.steelMat, false); put(lines.sleepers.geometry(), K.kerbMat, false, detail); }
  const solid: number[] = []; for (const p of src.lakes) { put(waterSheet(p), waterMaterial("lake", 0x31422f, [0.01, 0.02], 0.55)); const b = buildBank(p, 1.1, (x, z) => RESERVED.some(r => Math.hypot(r.x - x, r.z - z) < r.r + 6)); put(b.geometry, K.kerbMat); for (const v of b.solid) solid.push(v); }
  for (const p of src.platforms) { const s = buildPlatform(p); put(s.geometry, K.kerbMat, true); for (const v of s.solid) solid.push(v); } yield;
  const blocks: TileBlocks = yield* buildBlocks(src.outlines, streets, clear);
  if (!low) { const spots = clear.filter(c => c.x > src.x0 - 80 && c.x < src.x0 + TILE + 80 && c.z > src.z0 - 80 && c.z < src.z0 + TILE + 80); yield* enclose(blocks, roads, src.x0, src.z0, TILE, (x, z, r) => !insideBuilding(x, z, 0.9) && !net.crossed(x, z, r as StreetRoad, 0.5) && !spots.some(c => Math.hypot(c.x - x, c.z - z) < c.r + 5) && !src.water.some(w => inPoly(x, z, w)) && !src.rails.some(p => nearLine(x, z, p, 5))); }
  put(blocks.walls.geometry(), wallMaterial(), true); yield; put(blocks.openings.geometry(), openingMaterial()); yield;
  const roof = blocks.roofs.geometry(); if (roof) { roof.setAttribute("color", roof.getAttribute("aTint")); roof.deleteAttribute("aFace"); roof.deleteAttribute("aTint"); put(roof, K.roofMat); } put(blocks.signs.geometry(), K.signMat); yield;
  for (const m of [instances(blocks.boxes, K.box, K.boxMat, !low), instances(blocks.rails, K.rail, K.railMat, !low), instances(blocks.tanks, K.tank, K.tankMat, !low)]) if (m) { detail.add(m); own.push(m); }
  return { key: src.key, group, detail, hull: new Float32Array([...blocks.hull, ...solid]), dispose: () => { for (const d of own) d.dispose(); } };
}

/** Spots the story already uses, which a metro entrance must not cover. */
const taken = (x: number, z: number) => clearZones().some(c => Math.hypot(c.x - x, c.z - z) < Math.min(c.r, 14) + 9);

export function OsmCity({ geo }: { geo: GeoData }) {
  const quality = useStore(s => s.settings.quality);
  const world = useMemo(() => {
    const sources = new Map<string, TileSource>(), get = (k: string) => { let t = sources.get(k); if (!t) { const [a, b] = k.split(",").map(Number); t = { key: k, x0: a * TILE, z0: b * TILE, outlines: [], parks: [], water: [], lakes: [], platforms: [], rails: [] }; sources.set(k, t); } return t; };
    const mid = (p: [number, number][]) => { let x = 0, z = 0; for (const q of p) { x += q[0] / p.length; z += q[1] / p.length; } return tileOf(x, z); }, over = (p: [number, number][]) => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const q of p) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); } const out: string[] = []; for (let a = Math.floor(Math.max(x0, -6000) / TILE); a <= Math.floor(Math.min(x1, 6000) / TILE); a++) for (let b = Math.floor(Math.max(z0, -6000) / TILE); b <= Math.floor(Math.min(z1, 6000) / TILE); b++) out.push(a + "," + b); return out; };
    // Platform roofs and standing trains were traced from the air as if they were houses: leave out anything lying across the rails or a platform.
    const track = new Set<string>(); for (const r of geo.rails) for (let i = 0; i + 1 < r.pts.length; i++) { const [a, b] = [r.pts[i], r.pts[i + 1]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2); for (let k = 0; k <= n; k++) track.add(Math.round((a[0] + ((b[0] - a[0]) * k) / n) / 3) + "," + Math.round((a[1] + ((b[1] - a[1]) * k) / n) / 3)); }
    const within = (x: number, z: number, p: [number, number][]) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
    const onTrack = (p: [number, number][]) => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const q of p) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); } let cells = 0, hits = 0; for (let x = x0 + 1; x < x1; x += 3) for (let z = z0 + 1; z < z1; z += 3) { if (!within(x, z, p)) continue; cells++; if (track.has(Math.round(x / 3) + "," + Math.round(z / 3)) || geo.platforms.some(q => q.pts.length > 3 && Math.hypot(q.pts[0][0] - x, q.pts[0][1] - z) < 900 && within(x, z, q.pts))) hits++; } return hits > Math.max(1, cells * 0.07); };
    for (const b of geo.buildings) if (b.pts.length > 3 && !MODELLED.has(b.name ?? "") && b.kind !== "train_station" && b.kind !== "roof" && b.kind !== "stadium") get(mid(b.pts)).outlines.push(b); for (const b of geo.outlines ?? []) if (!onTrack(b.pts)) get(mid(b.pts)).outlines.push(b);
    for (const p of geo.parks) for (const k of over(p.pts)) get(k).parks.push(p.pts); for (const p of geo.platforms) get(mid(p.pts)).platforms.push(p.pts); for (const r of geo.rails) for (const k of over(r.pts)) get(k).rails.push(r.pts);
    for (const w of drawableWater(geo)) if (w.pts.length > 3) { for (const k of over(w.pts)) get(k).water.push(w.pts); if (w.name !== "Ganga") get(mid(w.pts)).lakes.push(w.pts); }
    const net = new StreetNetwork(geo.roads, geo.rails), streets = new StreetIndex(geo.roads); for (const r of [...geo.roads, ...geo.rails]) for (const p of r.pts) if (Math.abs(p[0]) < 6000 && Math.abs(p[1]) < 6000) get(tileOf(p[0], p[1]));
    const clear = clearZones().map(z => ({ x: z.x, z: z.z, r: z.hard ? z.r : Math.min(z.r, 4) })); for (const s of geo.stations) if (s.name === "Kanpur Central") clear.push({ x: s.p[0] + 14, z: s.p[1] + 4, r: 24 }); clear.push(...RESERVED);
    const metro = metroPlan(geo, taken), stops = (metro?.stops ?? []).flatMap(s => (s.raised ? [{ x: s.at[0], z: s.at[1], r: 17 }, { x: s.p[0], z: s.p[1], r: 6 }] : [{ x: s.at[0] - Math.sin(s.turn) * 5, z: s.at[1] - Math.cos(s.turn) * 5, r: 8.5 }])); clear.push(...stops); LIVE_ZONES.splice(0, LIVE_ZONES.length, ...stops);
    return { get, net, streets, clear, decks: flyovers(geo.roads).map(d => ({ d, m: buildDeck(d) })) };
  }, [geo]);
  const [active, setActive] = useState<TileData[]>([]), [near, setNear] = useState<string[]>([]), ready = useRef(new Map<string, TileData>()), queue = useRef<string[]>([]), job = useRef<{ key: string; run: Generator<void, TileData> } | null>(null), last = useRef(""), started = useRef(0);
  useEffect(() => () => { for (const t of ready.current.values()) t.dispose(); ready.current.clear(); job.current = null; last.current = ""; }, [world]);
  useFrame((_, dt) => {
    waterUniforms.uTime.value += Math.min(dt, 0.1); const base = tileOf(playerPos.x, playerPos.z), low = quality === "low", R = low ? 1 : quality === "ultra" ? 3 : 2, tag = base + ":" + R; let changed = false;
    if (tag !== last.current) { last.current = tag; const [tx, tz] = base.split(",").map(Number), want: { k: string; d: number }[] = [], close: string[] = []; for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) { const k = tx + a + "," + (tz + b); want.push({ k, d: a * a + b * b }); if (Math.abs(a) <= NEAR && Math.abs(b) <= NEAR) close.push(k); }
      want.sort((p, q) => p.d - q.d); const keep = new Set(want.map(t => t.k)); for (const [k, t] of ready.current) if (!keep.has(k)) { t.dispose(); ready.current.delete(k); changed = true; } queue.current = want.map(t => t.k).filter(k => !ready.current.has(k) && job.current?.key !== k); if (job.current && !keep.has(job.current.key)) job.current = null; setNear(close); if (!started.current) started.current = performance.now(); }
    // The first few seconds sit behind the loading screen, so they may work harder.
    const until = performance.now() + (performance.now() - started.current < 6000 ? 22 : 4);
    while (performance.now() < until && (job.current || queue.current.length)) { if (!job.current) { const key = queue.current.shift()!; job.current = { key, run: makeTile(world.get(key), world.net, world.streets, world.clear, low) }; } const r = job.current.run.next(); if (r.done) { ready.current.set(job.current.key, r.value); job.current = null; changed = true; } }
    if (changed) setActive([...ready.current.values()]);
  });
  useEffect(() => { for (const t of active) t.detail.visible = near.includes(t.key); }, [active, near]);
  const trees = useMemo(() => world.clear.map(c => ({ ...c, r: c.r + 1 })), [world]);
  return <group name="osm-city">
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.1, 0]}><planeGeometry args={[14000, 14000]} /><meshStandardMaterial color="#8f8166" roughness={1} /></mesh>
    {active.map(t => <primitive key={t.key} object={t.group} />)}
    {active.filter(t => near.includes(t.key)).map(t => <RigidBody key={"c" + t.key} type="fixed" colliders={false}>{t.hull.length > 0 && <TrimeshCollider args={[t.hull, Uint32Array.from({ length: t.hull.length / 3 }, (_, i) => i)]} />}</RigidBody>)}
    {world.decks.map(({ d, m }, i) => <group key={d.name + i} name={d.name}><mesh geometry={m.body} castShadow receiveShadow material={parts().kerbMat} /><mesh geometry={m.road} receiveShadow material={parts().kerbMat} />{m.marks && <mesh geometry={m.marks} material={parts().markMat} />}<RigidBody type="fixed" colliders={false}><TrimeshCollider args={[new Float32Array(m.solid), Uint32Array.from({ length: m.solid.length / 3 }, (_, k) => k)]} /></RigidBody></group>)}
    <Boundary name="trees"><TreeSystem geo={geo} avoid={trees} /></Boundary>
    <Boundary name="landmarks"><Landmarks geo={geo} /></Boundary>
    <Crossings geo={geo} /><OsmTrain geo={geo} /><Metro geo={geo} taken={taken} />
  </group>;
}
