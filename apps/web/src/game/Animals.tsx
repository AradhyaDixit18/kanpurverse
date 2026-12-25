"use client";
/**
 * Street wildlife renderer: desi cattle, street dogs and goats on the ground, spotted deer in the zoo; pigeons, crows and black kites in the air.
 * Where animals live and how they move is decided in wildlife.ts (pure, tested); this file only draws it.
 *
 * Every species is drawn with instanced part meshes (torso, head, upper and lower legs, tail; body and two wings for birds), so the
 * number of draw calls does not grow with the number of animals. The parts are sculpted in animalModels.ts; a lighter set serves the distance.
 *
 * Cost control: animals are drawn only inside WILDLIFE.draw[quality] metres and animated every frame only inside
 * WILDLIFE.active[quality]; between the two they are re-posed twice a second. Nothing is drawn beyond the range.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { getGeo, insideBuilding, roadsNear, roadsVersion, onRoadsChange } from "./roads";
import { useStore } from "../state/store";
import { playerPos, playerYaw } from "./refs";
import { LAYER } from "./layers";
import { streetPoles } from "./propPlacement";
import { animalRigs, birdParts, coatMaterial, type Rig } from "./animalModels";
import { coarsen } from "./coarsen";
import { WILDLIFE, wildlifeAround, grazerPose, dogPose, pigeonPose, kitePose, crowPose, gateStep, newGate, inFrontOf, hash, type Gate, type GroundPose, type BirdPose, type RoadQuery, type WildQuality, type Grazer, type Dog, type Flock } from "./wildlife";

type V3 = [number, number, number];

// ───────────────────────── instanced drawing ─────────────────────────
const _root = new THREE.Object3D(), _part = new THREE.Object3D(), _m = new THREE.Matrix4(), _c = new THREE.Color();
function instanced(geometry: THREE.BufferGeometry, material: THREE.Material, max: number, shadow: boolean) { const m = new THREE.InstancedMesh(geometry, material, max); m.frustumCulled = false; m.castShadow = shadow; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return m; }
/** Write the matrix of a part that hangs off the current `_root` at `at`, rotated about its own joint. */
function put(mesh: THREE.InstancedMesh, i: number, at: V3, rx: number, ry = 0, rz = 0, sx = 1) { mesh.setMatrixAt(i, hung(at, rx, ry, rz, sx)); }
function hung(at: V3, rx: number, ry = 0, rz = 0, sx = 1) { _part.position.set(at[0], at[1], at[2]); _part.rotation.set(rx, ry, rz); _part.scale.set(sx, 1, 1); _part.updateMatrix(); return _m.multiplyMatrices(_root.matrix, _part.matrix); }

/** Beyond this (m) an animal is drawn from the lighter model. */
const PLAIN = 24;
/** All the animals of one kind. Each is posed into a table; `flush` then hands the ones on show to the near or the far set of meshes, packed together, so animals that are not there cost nothing. */
class Herd {
  readonly meshes: THREE.InstancedMesh[] = []; private sets: THREE.InstancedMesh[][]; private mats: Float32Array; private shown: Uint8Array; private far: Uint8Array; private tint: Float32Array; private light: Rig;
  constructor(readonly rig: Rig, readonly max: number, material: THREE.Material) {
    this.light = { ...rig, torso: coarsen(rig.torso, 0.09, true), head: coarsen(rig.head, 0.055, true), upper: coarsen(rig.upper, 0.06, true), lower: coarsen(rig.lower, 0.05, true), tail: coarsen(rig.tail, 0.05, true) };
    this.sets = [rig, this.light].map((r, k) => [r.torso, r.head, r.tail, r.upper, r.lower].map((g, part) => { const m = instanced(g, material, part > 2 ? max * 4 : max, k === 0 ? part !== 2 : part === 0); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 3).fill(1), 3); m.visible = false; this.meshes.push(m); return m; }));
    this.mats = new Float32Array(max * 11 * 16); this.shown = new Uint8Array(max); this.far = new Uint8Array(max); this.tint = new Float32Array(max * 3);
  }
  /** New layout: `tints[i]` picks each animal's coat. Everyone starts hidden. */
  reset(tints: number[]) { this.shown.fill(0); tints.slice(0, this.max).forEach((t, i) => _c.set(this.rig.tints[t % this.rig.tints.length]).toArray(this.tint, i * 3)); this.flush(); }
  hide(i: number) { this.shown[i] = 0; }
  pose(i: number, p: GroundPose, yaw: number, look: number, t: number, away = 0) {
    const r = this.rig, at = (part: number, m: THREE.Matrix4) => m.toArray(this.mats, (i * 11 + part) * 16); this.shown[i] = 1; this.far[i] = away > PLAIN ? 1 : 0; _root.position.set(p.x, LAYER.pavement - r.drop * p.down, p.z); _root.rotation.set(0, yaw, 0); _root.scale.setScalar(1); _root.updateMatrix();
    at(0, _root.matrix); at(1, hung(r.neck, p.head, look)); at(2, hung(r.tailAt, r.tailRest + Math.sin(t * 2.3 + i) * 0.12, 0, Math.sin(t * 1.7 + i * 2) * 0.28));
    for (let k = 0; k < 4; k++) { const diagonal = k === 0 || k === 3 ? 0 : Math.PI, step = p.phase + diagonal, walk = Math.sin(step) * r.swing * p.gait, bend = Math.max(0, Math.cos(step)) * r.swing * 1.7 * p.gait, hip = walk * (1 - p.down) - 1.5 * p.down, fold = (k < 2 ? 1 : 0.9) * (bend * (1 - p.down) + 2.55 * p.down); // lying: legs folded under the body
      at(3 + k, hung(r.hips[k], hip)); _part.position.set(0, -r.knee, 0); _part.rotation.set(fold, 0, 0); _part.updateMatrix(); at(7 + k, _m.multiply(_part.matrix)); }
  }
  flush() {
    const n = [0, 0]; for (let i = 0; i < this.max; i++) { if (!this.shown[i]) continue; const k = this.far[i], to = n[k]++; this.sets[k].forEach((m, part) => { const per = part > 2 ? 4 : 1, first = part > 2 ? 3 + (part - 3) * 4 : part, M = m.instanceMatrix.array as Float32Array, C = m.instanceColor!.array as Float32Array; for (let q = 0; q < per; q++) { const from = (i * 11 + first + q) * 16; M.set(this.mats.subarray(from, from + 16), (to * per + q) * 16); C.set(this.tint.subarray(i * 3, i * 3 + 3), (to * per + q) * 3); } }); }
    this.sets.forEach((set, k) => set.forEach((m, part) => { m.count = n[k] * (part > 2 ? 4 : 1); m.visible = n[k] > 0; if (n[k]) { m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; } }));
  }
  dispose() { for (const m of this.meshes) m.dispose(); for (const g of [this.light.torso, this.light.head, this.light.upper, this.light.lower, this.light.tail]) g.dispose(); }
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
  flush(count: number) { for (const m of this.meshes) { m.count = Math.min(count, this.max); m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } }
  dispose() { for (const m of this.meshes) m.dispose(); }
}

const PIGEON = [0x7b808a, 0x9aa0a8, 0x5e636c], CROW = 0x15151a, KITE = 0x6b4a2e;
const wrapAngle = (a: number) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const MAX_CROWS = 16, MAX_KITES = 5;

/** The zoo's open ground: inside its fence, out of its lakes, off its paths. */
function zooGrass() {
  const g = getGeo(), zoo = g?.parks?.find(p => p.kind === "zoo"); if (!g || !zoo) return undefined; const inside = (p: [number, number][], x: number, z: number) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
  const lakes = g.water.filter(w => w.pts.some(q => inside(zoo.pts, q[0], q[1]))); return (x: number, z: number) => inside(zoo.pts, x, z) && !lakes.some(w => inside(w.pts, x, z)) && !insideBuilding(x, z) && !roadsNear(x, z, 12).some(r => Math.abs((x - r.a[0]) * r.nx + (z - r.a[1]) * r.nz) < r.w / 2 + 1);
}

export function Animals() {
  const q = useStore(s => s.settings.quality) as WildQuality;
  const [ver, setVer] = useState(roadsVersion()); useEffect(() => onRoadsChange(() => setVer(roadsVersion())), []);
  const [center, setCenter] = useState<[number, number]>([playerPos.x, playerPos.z]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `ver` is the road network's change counter
  const grass = useMemo(() => zooGrass(), [ver]), life = useMemo(() => wildlifeAround(center[0], center[1], WILDLIFE.draw[q] + 70, roadsNear as RoadQuery, grass), [center, ver, q, grass]);

  const gpu = useMemo(() => {
    const rigs = animalRigs(), fur = coatMaterial(true), hair = coatMaterial(false), feather = coatMaterial(false, true), fawn = coatMaterial(false, false, true), made = birdParts(), bird = { ...made, body: coarsen(made.body, 0.014, true) }; made.body.dispose();
    const herds = { cattle: new Herd(rigs.cattle, WILDLIFE.max.cattle, fur), goat: new Herd(rigs.goat, WILDLIFE.max.goat, hair), dog: new Herd(rigs.dog, WILDLIFE.max.dog, fur), deer: new Herd(rigs.deer, WILDLIFE.max.deer, fawn) };
    const birds = new Swarm(WILDLIFE.max.flocks * WILDLIFE.max.flock + MAX_CROWS + MAX_KITES, bird, feather);
    const dispose = () => { for (const h of Object.values(herds)) h.dispose(); birds.dispose(); for (const r of Object.values(rigs)) { r.torso.dispose(); r.head.dispose(); r.upper.dispose(); r.lower.dispose(); r.tail.dispose(); } bird.body.dispose(); bird.left.dispose(); bird.right.dispose(); fur.dispose(); hair.dispose(); feather.dispose(); fawn.dispose(); };
    return { herds, birds, dispose };
  }, []);
  useEffect(() => gpu.dispose, [gpu]);

  const S = useRef({ t: 0, frame: 0, gates: new Map<string, Gate>(), yaw: new Map<string, number>(), at: new Map<string, [number, number]>(), visible: new Set<string>(),
    lists: { cattle: [] as Grazer[], goat: [] as Grazer[], deer: [] as Grazer[], dog: [] as Dog[], flocks: [] as Flock[] }, kite: [playerPos.x, playerPos.z] as [number, number], perches: [] as V3[], polesVer: -1, perchAt: [Infinity, Infinity] as [number, number] });

  // A new layout (the player moved on, the map loaded, or the quality changed): re-slot the instances. Gates persist
  // by animal id, so an animal already in view stays in view and one being held hidden stays hidden.
  useEffect(() => {
    const st = S.current; const cattle = life.grazers.filter(g => g.kind === "cattle"), goat = life.grazers.filter(g => g.kind === "goat"), deer = life.grazers.filter(g => g.kind === "deer");
    st.lists = { cattle, goat, deer, dog: life.dogs, flocks: life.flocks }; st.visible.clear();
    gpu.herds.cattle.reset(cattle.map(g => g.tint)); gpu.herds.goat.reset(goat.map(g => g.tint)); gpu.herds.deer.reset(deer.map(g => g.tint)); gpu.herds.dog.reset(life.dogs.map(d => d.tint));
    const keep = new Set<string>([...life.grazers, ...life.dogs, ...life.flocks].map(a => a.id)); for (const m of [st.gates, st.yaw, st.at]) for (const id of m.keys()) if (!keep.has(id)) m.delete(id);
  }, [life, gpu]);

  useFrame((_, dtRaw) => {
    const st = S.current; const dt = Math.min(dtRaw, 0.1); st.t += dt; st.frame++; const t = st.t;
    const px = playerPos.x, pz = playerPos.z, heading = playerYaw.v; const draw = WILDLIFE.draw[q], active = WILDLIFE.active[q];
    if (Math.hypot(px - center[0], pz - center[1]) > 60) setCenter([px, pz]);

    for (const kind of ["cattle", "goat", "deer", "dog"] as const) {
      const herd = gpu.herds[kind], list = st.lists[kind]; let dirty = false; const n = Math.min(list.length, herd.max);
      for (let i = 0; i < n; i++) {
        const a = list[i]; const last = st.at.get(a.id); const ax = last ? last[0] : a.kind === "dog" ? a.ax : a.x, az = last ? last[1] : a.kind === "dog" ? a.az : a.z; const d = Math.hypot(ax - px, az - pz);
        const g0 = st.gates.get(a.id) ?? newGate(), g1 = gateStep(g0, d, inFrontOf(px, pz, heading, ax, az), draw); if (g1 !== g0 || !st.gates.has(a.id)) st.gates.set(a.id, g1);
        if (!g1.shown) { if (st.visible.delete(a.id)) { herd.hide(i); dirty = true; } continue; }
        const fresh = !st.visible.has(a.id); if (!fresh && d > active && (st.frame + i * 7) % 30 !== 0) continue; // far band: re-pose twice a second
        const p = a.kind === "dog" ? dogPose(a, t) : grazerPose(a, t);
        const y0 = st.yaw.get(a.id); const yaw = fresh || y0 === undefined || d > active ? p.yaw : y0 + wrapAngle(p.yaw - y0) * (1 - Math.exp(-dt * 3)); st.yaw.set(a.id, yaw);
        if (last) { last[0] = p.x; last[1] = p.z; } else st.at.set(a.id, [p.x, p.z]); st.visible.add(a.id);
        const look = d < (kind === "deer" ? 14 : 6) && kind !== "goat" && p.gait === 0 ? THREE.MathUtils.clamp(wrapAngle(Math.atan2(px - p.x, pz - p.z) - yaw), -0.9, 0.9) : 0; // cattle and dogs watch a passer-by
        herd.pose(i, p, yaw, look, t, d); dirty = true;
      }
      if (dirty) herd.flush();
    }

    // Birds: few enough to pose every frame. Crows perch on the cross-arms of the street's own utility poles.
    if (st.polesVer !== streetPoles.version || Math.hypot(px - st.perchAt[0], pz - st.perchAt[1]) > 50) { st.polesVer = streetPoles.version; st.perchAt = [px, pz];
      st.perches = streetPoles.list.map((p, i) => ({ p, i, d: Math.hypot(p.p[0] - px, p.p[1] - pz) })).filter(e => e.d < draw && hash(Math.round(e.p.p[0]), Math.round(e.p.p[1]), 11) < 0.34).sort((a, b) => a.d - b.d).slice(0, q === "low" ? 6 : MAX_CROWS)
        .map(e => { const side = hash(e.i, 3, 12) < 0.5 ? 0.45 : -0.45; return [e.p.p[0] + Math.cos(e.p.rot) * side, 7.64, e.p.p[1] - Math.sin(e.p.rot) * side] as V3; }); }
    let b = 0; const birds = gpu.birds; const perFlock = q === "low" ? 7 : WILDLIFE.max.flock;
    for (const f of st.lists.flocks) { const d = Math.hypot(f.x - px, f.z - pz); const g0 = st.gates.get(f.id) ?? newGate(), g1 = gateStep(g0, d, inFrontOf(px, pz, heading, f.x, f.z), draw); st.gates.set(f.id, g1);
      const n = g1.shown ? Math.min(f.count, perFlock) : 0; for (let i = 0; i < n && b < birds.max; i++, b++) birds.pose(b, pigeonPose(f, i, t), 1, PIGEON[i % PIGEON.length]); }
    for (let i = 0; i < st.perches.length && b < birds.max; i++, b++) { const p = st.perches[i]; birds.pose(b, crowPose(p[0], p[1], p[2], i, t), 1.25, CROW); }
    st.kite[0] += (px - st.kite[0]) * (1 - Math.exp(-dt * 0.05)); st.kite[1] += (pz - st.kite[1]) * (1 - Math.exp(-dt * 0.05));
    for (let i = 0; i < (q === "low" ? 2 : MAX_KITES) && b < birds.max; i++, b++) birds.pose(b, kitePose(i, t, st.kite[0], st.kite[1]), 3.2, KITE);
    birds.flush(b);
  });

  return <group name="wildlife">{[...Object.values(gpu.herds).flatMap(h => h.meshes), ...gpu.birds.meshes].map((m, i) => <primitive key={i} object={m} />)}</group>;
}
