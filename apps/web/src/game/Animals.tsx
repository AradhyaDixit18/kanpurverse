"use client";
/**
 * Street wildlife renderer: desi cattle, street dogs and goats on the ground; pigeons, crows and black kites in the air.
 * Where animals live and how they move is decided in wildlife.ts (pure, tested); this file only draws it.
 *
 * Every species is drawn with instanced part meshes (torso, head, upper and lower legs, tail; body and two wings for
 * birds), so the whole system costs 18 draw calls however many animals are in range. The parts are sculpted in animalModels.ts.
 *
 * Cost control: animals are drawn only inside WILDLIFE.draw[quality] metres and animated every frame only inside
 * WILDLIFE.active[quality]; between the two they are re-posed twice a second. Nothing is drawn beyond the range.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { roadsNear, roadsVersion, onRoadsChange } from "./roads";
import { useStore } from "../state/store";
import { playerPos, playerYaw } from "./refs";
import { LAYER } from "./layers";
import { streetPoles } from "./propPlacement";
import { animalRigs, birdParts, coatMaterial, type Rig } from "./animalModels";
import { WILDLIFE, wildlifeAround, grazerPose, dogPose, pigeonPose, kitePose, crowPose, gateStep, newGate, inFrontOf, hash, type Gate, type GroundPose, type BirdPose, type RoadQuery, type WildQuality, type Grazer, type Dog, type Flock } from "./wildlife";

type V3 = [number, number, number];

// ───────────────────────── instanced drawing ─────────────────────────
const _root = new THREE.Object3D(), _part = new THREE.Object3D(), _m = new THREE.Matrix4(), _zero = new THREE.Matrix4().makeScale(0, 0, 0), _c = new THREE.Color();
function instanced(geometry: THREE.BufferGeometry, material: THREE.Material, max: number, shadow: boolean) { const m = new THREE.InstancedMesh(geometry, material, max); m.frustumCulled = false; m.castShadow = shadow; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return m; }
/** Write the matrix of a part that hangs off the current `_root` at `at`, rotated about its own joint. */
function put(mesh: THREE.InstancedMesh, i: number, at: V3, rx: number, ry = 0, rz = 0, sx = 1) { _part.position.set(at[0], at[1], at[2]); _part.rotation.set(rx, ry, rz); _part.scale.set(sx, 1, 1); _part.updateMatrix(); mesh.setMatrixAt(i, _m.multiplyMatrices(_root.matrix, _part.matrix)); }

class Herd {
  readonly torso: THREE.InstancedMesh; readonly head: THREE.InstancedMesh; readonly upper: THREE.InstancedMesh; readonly lower: THREE.InstancedMesh; readonly tail: THREE.InstancedMesh; readonly meshes: THREE.InstancedMesh[];
  constructor(readonly rig: Rig, readonly max: number, material: THREE.Material) {
    this.torso = instanced(rig.torso, material, max, true); this.head = instanced(rig.head, material, max, true); this.upper = instanced(rig.upper, material, max * 4, true); this.lower = instanced(rig.lower, material, max * 4, true); this.tail = instanced(rig.tail, material, max, false);
    this.meshes = [this.torso, this.head, this.upper, this.lower, this.tail];
  }
  /** New layout: `tints[i]` picks each animal's coat. Every slot starts hidden. */
  reset(tints: number[]) { const n = Math.min(tints.length, this.max); this.torso.count = this.head.count = this.tail.count = n; this.upper.count = this.lower.count = n * 4;
    for (let i = 0; i < n; i++) { _c.set(this.rig.tints[tints[i] % this.rig.tints.length]); this.torso.setColorAt(i, _c); this.head.setColorAt(i, _c); this.tail.setColorAt(i, _c); for (let k = 0; k < 4; k++) { this.upper.setColorAt(i * 4 + k, _c); this.lower.setColorAt(i * 4 + k, _c); } this.hide(i); }
    for (const m of this.meshes) { if (m.instanceColor) m.instanceColor.needsUpdate = true; } this.flush(); }
  hide(i: number) { this.torso.setMatrixAt(i, _zero); this.head.setMatrixAt(i, _zero); this.tail.setMatrixAt(i, _zero); for (let k = 0; k < 4; k++) { this.upper.setMatrixAt(i * 4 + k, _zero); this.lower.setMatrixAt(i * 4 + k, _zero); } }
  pose(i: number, p: GroundPose, yaw: number, look: number, t: number) {
    const r = this.rig; _root.position.set(p.x, LAYER.pavement - r.drop * p.down, p.z); _root.rotation.set(0, yaw, 0); _root.scale.setScalar(1); _root.updateMatrix();
    this.torso.setMatrixAt(i, _root.matrix);
    put(this.head, i, r.neck, p.head, look);
    for (let k = 0; k < 4; k++) { const diagonal = k === 0 || k === 3 ? 0 : Math.PI; const step = p.phase + diagonal, walk = Math.sin(step) * r.swing * p.gait, bend = Math.max(0, Math.cos(step)) * r.swing * 1.7 * p.gait, hip = walk * (1 - p.down) - 1.5 * p.down, fold = (k < 2 ? 1 : 0.9) * (bend * (1 - p.down) + 2.55 * p.down);
      _part.position.set(...r.hips[k]); _part.rotation.set(hip, 0, 0); _part.scale.set(1, 1, 1); _part.updateMatrix(); _m.multiplyMatrices(_root.matrix, _part.matrix); this.upper.setMatrixAt(i * 4 + k, _m); _part.position.set(0, -r.knee, 0); _part.rotation.set(fold, 0, 0); _part.updateMatrix(); this.lower.setMatrixAt(i * 4 + k, _m.multiply(_part.matrix)); } // lying: legs folded under the body
    put(this.tail, i, r.tailAt, r.tailRest + Math.sin(t * 2.3 + i) * 0.12, 0, Math.sin(t * 1.7 + i * 2) * 0.28);
  }
  flush() { for (const m of this.meshes) m.instanceMatrix.needsUpdate = true; }
  dispose() { for (const m of this.meshes) m.dispose(); }
}

class Swarm {
  readonly body: THREE.InstancedMesh; readonly left: THREE.InstancedMesh; readonly right: THREE.InstancedMesh; readonly meshes: THREE.InstancedMesh[];
  constructor(readonly max: number, geo: { body: THREE.BufferGeometry; left: THREE.BufferGeometry; right: THREE.BufferGeometry }, material: THREE.Material) {
    this.body = instanced(geo.body, material, max, false); this.left = instanced(geo.left, material, max, false); this.right = instanced(geo.right, material, max, false); this.meshes = [this.body, this.left, this.right];
  }
  pose(i: number, p: BirdPose, scale: number, tint: number) {
    _root.position.set(p.x, p.y, p.z); _root.rotation.set(0, p.yaw, p.bank); _root.scale.setScalar(scale); _root.updateMatrix(); this.body.setMatrixAt(i, _root.matrix);
    const folded = p.flying ? 1 : 0.4; put(this.left, i, [0.04, 0.02, 0], 0, 0, p.wing, folded); put(this.right, i, [-0.04, 0.02, 0], 0, 0, -p.wing, folded);
    _c.set(tint); for (const m of this.meshes) m.setColorAt(i, _c);
  }
  hide(i: number) { for (const m of this.meshes) m.setMatrixAt(i, _zero); }
  flush(count: number) { for (const m of this.meshes) { m.count = Math.min(count, this.max); m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } }
  dispose() { for (const m of this.meshes) m.dispose(); }
}

const PIGEON = [0x7b808a, 0x9aa0a8, 0x5e636c], CROW = 0x15151a, KITE = 0x6b4a2e;
const wrapAngle = (a: number) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const MAX_CROWS = 16, MAX_KITES = 5;

export function Animals() {
  const q = useStore(s => s.settings.quality) as WildQuality;
  const [ver, setVer] = useState(roadsVersion()); useEffect(() => onRoadsChange(() => setVer(roadsVersion())), []);
  const [center, setCenter] = useState<[number, number]>([playerPos.x, playerPos.z]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `ver` is the road network's change counter
  const life = useMemo(() => wildlifeAround(center[0], center[1], WILDLIFE.draw[q] + 70, roadsNear as RoadQuery), [center, ver, q]);

  const gpu = useMemo(() => {
    const rigs = animalRigs(), fur = coatMaterial(true), hair = coatMaterial(false), feather = coatMaterial(false, true), bird = birdParts();
    const herds = { cattle: new Herd(rigs.cattle, WILDLIFE.max.cattle, fur), goat: new Herd(rigs.goat, WILDLIFE.max.goat, hair), dog: new Herd(rigs.dog, WILDLIFE.max.dog, fur) };
    const birds = new Swarm(WILDLIFE.max.flocks * WILDLIFE.max.flock + MAX_CROWS + MAX_KITES, bird, feather);
    const dispose = () => { for (const h of Object.values(herds)) h.dispose(); birds.dispose(); for (const r of Object.values(rigs)) { r.torso.dispose(); r.head.dispose(); r.upper.dispose(); r.lower.dispose(); r.tail.dispose(); } bird.body.dispose(); bird.left.dispose(); bird.right.dispose(); fur.dispose(); hair.dispose(); feather.dispose(); };
    return { herds, birds, dispose };
  }, []);
  useEffect(() => gpu.dispose, [gpu]);

  const S = useRef({ t: 0, frame: 0, gates: new Map<string, Gate>(), yaw: new Map<string, number>(), at: new Map<string, [number, number]>(), visible: new Set<string>(),
    lists: { cattle: [] as Grazer[], goat: [] as Grazer[], dog: [] as Dog[], flocks: [] as Flock[] }, kite: [playerPos.x, playerPos.z] as [number, number], perches: [] as V3[], polesVer: -1, perchAt: [Infinity, Infinity] as [number, number] });

  // A new layout (the player moved on, the map loaded, or the quality changed): re-slot the instances. Gates persist
  // by animal id, so an animal already in view stays in view and one being held hidden stays hidden.
  useEffect(() => {
    const st = S.current; const cattle = life.grazers.filter(g => g.kind === "cattle"), goat = life.grazers.filter(g => g.kind === "goat");
    st.lists = { cattle, goat, dog: life.dogs, flocks: life.flocks }; st.visible.clear();
    gpu.herds.cattle.reset(cattle.map(g => g.tint)); gpu.herds.goat.reset(goat.map(g => g.tint)); gpu.herds.dog.reset(life.dogs.map(d => d.tint));
    const keep = new Set<string>([...life.grazers, ...life.dogs, ...life.flocks].map(a => a.id)); for (const m of [st.gates, st.yaw, st.at]) for (const id of m.keys()) if (!keep.has(id)) m.delete(id);
  }, [life, gpu]);

  useFrame((_, dtRaw) => {
    const st = S.current; const dt = Math.min(dtRaw, 0.1); st.t += dt; st.frame++; const t = st.t;
    const px = playerPos.x, pz = playerPos.z, heading = playerYaw.v; const draw = WILDLIFE.draw[q], active = WILDLIFE.active[q];
    if (Math.hypot(px - center[0], pz - center[1]) > 60) setCenter([px, pz]);

    for (const kind of ["cattle", "goat", "dog"] as const) {
      const herd = gpu.herds[kind], list = st.lists[kind]; let dirty = false; const n = Math.min(list.length, herd.max);
      for (let i = 0; i < n; i++) {
        const a = list[i]; const last = st.at.get(a.id); const ax = last ? last[0] : a.kind === "dog" ? a.ax : a.x, az = last ? last[1] : a.kind === "dog" ? a.az : a.z; const d = Math.hypot(ax - px, az - pz);
        const g0 = st.gates.get(a.id) ?? newGate(), g1 = gateStep(g0, d, inFrontOf(px, pz, heading, ax, az), draw); if (g1 !== g0 || !st.gates.has(a.id)) st.gates.set(a.id, g1);
        if (!g1.shown) { if (st.visible.delete(a.id)) { herd.hide(i); dirty = true; } continue; }
        const fresh = !st.visible.has(a.id); if (!fresh && d > active && (st.frame + i * 7) % 30 !== 0) continue; // far band: re-pose twice a second
        const p = a.kind === "dog" ? dogPose(a, t) : grazerPose(a, t);
        const y0 = st.yaw.get(a.id); const yaw = fresh || y0 === undefined || d > active ? p.yaw : y0 + wrapAngle(p.yaw - y0) * (1 - Math.exp(-dt * 3)); st.yaw.set(a.id, yaw);
        if (last) { last[0] = p.x; last[1] = p.z; } else st.at.set(a.id, [p.x, p.z]); st.visible.add(a.id);
        const look = d < 6 && kind !== "goat" && p.gait === 0 ? THREE.MathUtils.clamp(wrapAngle(Math.atan2(px - p.x, pz - p.z) - yaw), -0.9, 0.9) : 0; // cattle and dogs watch a passer-by
        herd.pose(i, p, yaw, look, t); dirty = true;
      }
      if (dirty) herd.flush();
    }

    // Birds: few enough to pose every frame. Crows perch on the cross-arms of the street's own utility poles.
    if (st.polesVer !== streetPoles.version || Math.hypot(px - st.perchAt[0], pz - st.perchAt[1]) > 50) { st.polesVer = streetPoles.version; st.perchAt = [px, pz];
      st.perches = streetPoles.list.map((p, i) => ({ p, i, d: Math.hypot(p.p[0] - px, p.p[1] - pz) })).filter(e => e.d < draw && hash(Math.round(e.p.p[0]), Math.round(e.p.p[1]), 11) < 0.34).sort((a, b) => a.d - b.d).slice(0, q === "low" ? 6 : MAX_CROWS)
        .map(e => { const side = hash(e.i, 3, 12) < 0.5 ? 0.45 : -0.45; return [e.p.p[0] + Math.cos(e.p.rot) * side, 7.64, e.p.p[1] - Math.sin(e.p.rot) * side] as V3; }); }
    let b = 0; const birds = gpu.birds; const perFlock = q === "low" ? 7 : WILDLIFE.max.flock;
    for (const f of st.lists.flocks) { const d = Math.hypot(f.x - px, f.z - pz); const g0 = st.gates.get(f.id) ?? newGate(), g1 = gateStep(g0, d, inFrontOf(px, pz, heading, f.x, f.z), draw); st.gates.set(f.id, g1);
      const n = Math.min(f.count, perFlock); for (let i = 0; i < n && b < birds.max; i++, b++) { if (g1.shown) birds.pose(b, pigeonPose(f, i, t), 1, PIGEON[i % PIGEON.length]); else birds.hide(b); } }
    for (let i = 0; i < st.perches.length && b < birds.max; i++, b++) { const p = st.perches[i]; birds.pose(b, crowPose(p[0], p[1], p[2], i, t), 1.25, CROW); }
    st.kite[0] += (px - st.kite[0]) * (1 - Math.exp(-dt * 0.05)); st.kite[1] += (pz - st.kite[1]) * (1 - Math.exp(-dt * 0.05));
    for (let i = 0; i < (q === "low" ? 2 : MAX_KITES) && b < birds.max; i++, b++) birds.pose(b, kitePose(i, t, st.kite[0], st.kite[1]), 3.2, KITE);
    birds.flush(b);
  });

  return <group name="wildlife">{[...Object.values(gpu.herds).flatMap(h => h.meshes), ...gpu.birds.meshes].map((m, i) => <primitive key={i} object={m} />)}</group>;
}
