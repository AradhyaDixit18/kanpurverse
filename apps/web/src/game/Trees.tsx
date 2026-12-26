"use client";
/**
 * Every street and park tree near the player. The map worker says where they stand; each one is drawn as a full model close by, a lighter
 * one down the street, and a picture of itself in the haze. Trunks are solid, saplings bend when a car brushes them.
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { RapierContext } from "@react-three/rapier";
import type { RigidBody, World } from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { seasonFromMonth, SPECIES_LIST, type Season } from "@kanpurverse/shared";
import { drivenCar, relation, slowCar } from "./vehicleHits";
import { sfx } from "../audio/sfx";
import { INDIVIDUALS, portraits, treeMaterial, treeModel, treeShade, treeVeil, treeWind, type Portraits, type TreeModel } from "./treeKit";
import { useStore, useGraphics } from "../state/store";
import { drawnPos, drivenRender, playerPos } from "./refs";
import { weatherNow } from "./weather";
import type { TileYard } from "./tileYard";

/** Trunks thinner than this belong to young trees: a car bends them and drives on. */
const SAPLING = 0.16, KINDS = SPECIES_LIST.length * INDIVIDUALS, MAX_FAR = 3200, HEDGE = SPECIES_LIST.indexOf("hedge") * INDIVIDUALS;
/** Shrubs are a fifth the size of a tree, so they are drawn in full only from nearer by. */
const reachOf = (kind: number) => (kind >= HEDGE && kind < HEDGE + INDIVIDUALS ? 0.5 : 1);
let slot = 0;
function treeHit(x: number, z: number, dx: number, dz: number, strength: number) { const i = slot++ % 4; treeWind.uHit.value[i].set(x, z, treeWind.uTime.value, strength); treeWind.uHitDir.value[i].set(dx, dz, 0, 0); }
interface Tree { x: number; z: number; scale: number; turn: number; tone: number; kind: number; r: number; h: number; lod: number }
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color(), _up = new THREE.Vector3(0, 1, 0);

/** `physics` makes the trunks solid; behind the menu there is none. */
export function Trees({ yard, physics }: { yard: TileYard; physics: { world: World; rapier: RapierContext["rapier"] } | null }) {
  const g = useGraphics(), gl = useThree(s => s.gl), setting = useStore(s => s.settings.season), season: Season = !setting || setting === "auto" ? seasonFromMonth(new Date().getMonth()) : setting;
  const root = useMemo(() => { const r = new THREE.Group(); r.name = "trees"; return r; }, []), state = useRef<{ models: (TreeModel | null)[]; near: (THREE.InstancedMesh | null)[]; mid: (THREE.InstancedMesh | null)[]; far: Portraits | null; farMesh: THREE.Mesh | null; list: Tree[]; /** The trees of each standing tile, kept as long as it stands. */ tiles: Map<string, { from: Float32Array; trees: Tree[] }>; version: number; at: number; x: number; z: number; grown: number }>({ models: [], near: [], mid: [], far: null, farMesh: null, list: [], tiles: new Map(), version: -1, at: 0, x: 1e9, z: 1e9, grown: 0 });
  const trunks = useRef(new Map<Tree, RigidBody>()), struck = useRef(new Map<Tree, number>());
  const clear = () => { const s = state.current; for (const m of [...s.near, ...s.mid]) if (m) { const v = m.userData.veil as THREE.InstancedMesh | undefined; if (v) { root.remove(v); v.dispose(); } root.remove(m); m.dispose(); } if (s.farMesh) root.remove(s.farMesh); s.far?.dispose(); Object.assign(s, { models: [], near: [], mid: [], far: null, farMesh: null, tiles: new Map(), version: -1, grown: 0 }); };
  useEffect(() => () => { clear(); for (const b of trunks.current.values()) physics?.world.removeRigidBody(b); trunks.current.clear(); }, [season, g.treeDetail, g.shadows]); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime, s = state.current, by = useStore.getState().inVehicle && performance.now() - drivenRender.at < 400 ? drivenRender : null; treeWind.uSee.value.set(by ? by.x : drawnPos.x, (by ? by.y + 0.5 : drawnPos.y + 1.15), by ? by.z : drawnPos.z).applyMatrix4(camera.matrixWorldInverse); if (treeWind.uSee.value.z > -0.4) treeWind.uSee.value.set(0, 0, -0.001); treeWind.uTime.value = t; treeWind.uWind.value = weatherNow.wind * (0.8 + 0.35 * Math.sin(t * 0.37) * Math.sin(t * 0.11 + 1.3));
    if (s.grown < KINDS) { // a few individuals per frame, behind the loading screen
      const until = performance.now() + 18; while (s.grown < KINDS && performance.now() < until) { const i = s.grown++, model = treeModel(SPECIES_LIST[Math.floor(i / INDIVIDUALS)], i % INDIVIDUALS, season, g.treeDetail); s.models[i] = model; const make = (geo: THREE.BufferGeometry, most: number, cast: boolean, veiled = false) => { const m = new THREE.InstancedMesh(geo, treeMaterial(), most); m.count = 0; m.visible = false; m.frustumCulled = false; m.castShadow = cast && g.shadows !== "off"; m.receiveShadow = true; m.customDepthMaterial = treeShade(); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(most * 3), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage); root.add(m); if (veiled) { const v = new THREE.InstancedMesh(geo, treeVeil(), 1); v.instanceMatrix = m.instanceMatrix; v.count = 0; v.visible = false; v.frustumCulled = false; v.renderOrder = -1; root.add(v); m.userData.veil = v; } return m; }; const low = reachOf(i) < 1; s.near[i] = make(model.near, low ? 40 : 28, true, true); s.mid[i] = make(model.mid, 160, !low || g.smallShadows); }
      if (s.grown === KINDS) { s.far = portraits(gl, s.models as TreeModel[], MAX_FAR); const m = new THREE.Mesh(s.far.geo, s.far.mat); m.frustumCulled = false; m.receiveShadow = false; s.farMesh = m; root.add(m); } return;
    }
    // a car brushing past
    const car = drivenCar(); if (car && Math.abs(car.speed) > 1.2) for (const tr of s.list) { if (Math.abs(tr.x - car.x) > 6 || Math.abs(tr.z - car.z) > 6 || !relation(tr.x, tr.z, car, tr.r + 0.05).hit || t - (struck.current.get(tr) ?? -9) < 1.2) continue; struck.current.set(tr, t); const way = Math.sign(car.speed), fx = Math.sin(car.yaw) * way, fz = Math.cos(car.yaw) * way; if (tr.r < SAPLING) { treeHit(tr.x, tr.z, fx, fz, Math.min(1.6, 0.6 + Math.abs(car.speed) * 0.08)); slowCar(0.9); sfx.crash(0.12); } else treeHit(tr.x, tr.z, fx, fz, 0.16); }
    const changed = s.version !== yard.version; if (!changed && t - s.at < 0.2) return; if (!changed && Math.hypot(playerPos.x - s.x, playerPos.z - s.z) < 3) return; s.at = t; s.x = playerPos.x; s.z = playerPos.z;
    if (changed) { s.version = yard.version; const up = new Set<string>(); let gone = false; for (const { key, list } of yard.trees()) { up.add(key); const had = s.tiles.get(key); if (had?.from === list) continue; if (had) gone = true; const trees: Tree[] = []; for (let i = 0; i < list.length; i += 5) { const seed = list[i + 3], kind = list[i + 4] * INDIVIDUALS + (Math.floor(seed * 997) % INDIVIDUALS), m = s.models[kind]!, scale = list[i + 2]; trees.push({ x: list[i], z: list[i + 1], scale, turn: seed * 53, tone: (seed * 131) % 1, kind, r: m.r * scale, h: m.h * scale, lod: 2 }); } s.tiles.set(key, { from: list, trees }); } for (const k of s.tiles.keys()) if (!up.has(k)) { s.tiles.delete(k); gone = true; } s.list = [...s.tiles.values()].flatMap(o => o.trees); if (gone && trunks.current.size) { const live = new Set(s.list); for (const [k, b] of trunks.current) if (!live.has(k)) { physics?.world.removeRigidBody(b); trunks.current.delete(k); } } }
    const px = playerPos.x, pz = playerPos.z, N0 = g.treesNear, N1 = g.treesMid, edge = g.viewDistance * 1.05, nNear = new Int32Array(KINDS), nMid = new Int32Array(KINDS); let far = 0; const at = s.far!.geo.getAttribute("aAt") as THREE.InstancedBufferAttribute, who = s.far!.geo.getAttribute("aWho") as THREE.InstancedBufferAttribute;
    for (const tr of s.list) {
      const d = Math.hypot(tr.x - px, tr.z - pz); if (d > edge) { tr.lod = 3; continue; } const k = reachOf(tr.kind); if (k < 1 && g.near < 0.5 && tr.tone > 0.55) { tr.lod = 3; continue; } let lod = d < N0 * k + (tr.lod === 0 ? 4 : 0) ? 0 : d < N1 * k + (tr.lod <= 1 ? 10 : 0) ? 1 : 2; if (lod === 0 && nNear[tr.kind] >= (k < 1 ? 40 : 28)) lod = 1; if (lod === 1 && nMid[tr.kind] >= 160) lod = 2; tr.lod = lod;
      if (lod === 2) { if (far < MAX_FAR) { at.setXYZW(far, tr.x, 0, tr.z, tr.scale); who.setXY(far++, tr.kind, tr.tone); } } else { const m = (lod ? s.mid : s.near)[tr.kind]!, i = (lod ? nMid : nNear)[tr.kind]++; _m.compose(_p.set(tr.x, 0, tr.z), _q.setFromAxisAngle(_up, tr.turn), _s.setScalar(tr.scale)); m.setMatrixAt(i, _m); m.setColorAt(i, _c.setRGB(0.92 + 0.16 * tr.tone, 0.94 + 0.12 * ((tr.tone * 7) % 1), 0.86 + 0.2 * ((tr.tone * 3) % 1))); }
      if (!physics) continue; const { world, rapier } = physics; if (d < 55 && tr.r >= SAPLING) { if (!trunks.current.has(tr)) { const b = world.createRigidBody(rapier.RigidBodyDesc.fixed().setTranslation(tr.x, tr.h / 2, tr.z)); world.createCollider(rapier.ColliderDesc.cylinder(tr.h / 2, tr.r * 1.05).setFriction(0.6), b); trunks.current.set(tr, b); } } else if (d > 70) { const b = trunks.current.get(tr); if (b) { world.removeRigidBody(b); trunks.current.delete(tr); } }
    }
    for (let i = 0; i < KINDS; i++) for (const [m, n] of [[s.near[i]!, nNear[i]], [s.mid[i]!, nMid[i]]] as const) { m.count = n; m.visible = n > 0; const v = m.userData.veil as THREE.InstancedMesh | undefined; if (v) { v.count = n; v.visible = n > 0; } if (n) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true; m.instanceColor!.clearUpdateRanges(); m.instanceColor!.addUpdateRange(0, n * 3); m.instanceColor!.needsUpdate = true; } }
    s.far!.geo.instanceCount = far; at.clearUpdateRanges(); at.addUpdateRange(0, far * 4); at.needsUpdate = true; who.clearUpdateRanges(); who.addUpdateRange(0, far * 2); who.needsUpdate = true; s.farMesh!.visible = far > 0;
  });
  return <primitive object={root} />;
}
