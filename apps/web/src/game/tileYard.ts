/**
 * Keeps the city standing around the player. Tiles come finished from the map worker; here they are only put up, a piece or two per frame,
 * so the graphics card never gets a whole street at once. Walls nobody is near are not given to the physics.
 */
import * as THREE from "three";
import type { World, RigidBody, Collider } from "@dimforge/rapier3d-compat";
import type { RapierContext } from "@react-three/rapier";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { PackedParts, Slot, TileData } from "./cityTile";
import type { CityStream } from "./cityStream";
import { surfaceTexture } from "./proceduralTextures";
import { openingMaterial, wallMaterial } from "./facadeMaterial";
import { signTexture } from "./signAtlas";
import { groundMaterial, groundQuad, maskTexture } from "./cityGround";
import { TILE } from "./groundMask";
import { forget, unpack } from "./packing";
import { waterMaterial } from "./water";
import { nearFade } from "./nearFade";
import { still } from "./thrift";

let kit: { box: THREE.BufferGeometry; rail: THREE.BufferGeometry; tank: THREE.BufferGeometry; boxMat: THREE.Material; railMat: THREE.Material; tankMat: THREE.Material; roofMat: THREE.Material; signMat: THREE.MeshStandardMaterial; markMat: THREE.Material; kerbMat: THREE.Material; bedMat: THREE.Material; steelMat: THREE.Material } | null = null;
/** Small shared parts and the materials everything in the street is made of. */
export function fabric() {
  if (kit) return kit; const bars: THREE.BufferGeometry[] = [], open = (w: number, h: number, d: number, along: "x" | "y") => { const g = new THREE.BoxGeometry(w, h, d), i = Array.from(g.getIndex()!.array); g.setIndex(along === "y" ? [...i.slice(0, 12), ...i.slice(24)] : i.slice(12)); return g; }; // bars without their hidden ends
  for (let i = 0; i < 8; i++) bars.push(open(0.018, 1, 0.018, "y").translate(-0.4375 + i / 8, 0.5, 0)); for (const y of [0.07, 0.55, 1]) bars.push(open(1, 0.035, 0.035, "x").translate(0, y, 0));
  const tank = new THREE.LatheGeometry(([[0.98, 0], [1, 0.02], [1, 0.35], [0.94, 0.38], [1, 0.4], [1, 0.57], [0.94, 0.6], [1, 0.62], [1, 0.76], [0.8, 0.86], [0.38, 0.93], [0.35, 1], [0, 1]] as [number, number][]).map(p => new THREE.Vector2(p[0], p[1])), 14);
  const concrete = surfaceTexture("concrete", "color", 1 / 6), worn = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  worn.onBeforeCompile = s => { s.vertexShader = "varying vec3 vPw;\n" + s.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n vPw = (modelMatrix * vec4(transformed, 1.0)).xyz;"); s.fragmentShader = "varying vec3 vPw;\n float ph(vec2 p) { return fract(sin(dot(mod(p, 257.0), vec2(41.3, 289.1))) * 43758.5453); }\n float pn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(ph(i), ph(i + vec2(1, 0)), f.x), mix(ph(i + vec2(0, 1)), ph(i + vec2(1, 1)), f.x), f.y); }\n" + s.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n { float near = smoothstep(34.0, 12.0, length(vViewPosition)), wear = pn(vPw.xz * 1.6) * 0.42 + pn(vPw.xz * 7.0) * 0.33 + mix(0.5, pn(vPw.xz * 38.0), near) * 0.25; diffuseColor.rgb = mix(vec3(0.052, 0.05, 0.047), diffuseColor.rgb * (0.8 + 0.3 * wear), 0.1 + 0.9 * smoothstep(0.24, 0.45, wear)); }"); }; worn.customProgramCacheKey = () => "kanpur-worn";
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
/**
 * The graphics card keeps one list of bindings for each shape. Forty heaps of sills made from the same box would each write the whole list
 * anew, every frame; so each heap borrows a namesake of the box, with the same data behind it, and gives it back when its street comes down.
 */
const spare = new Map<THREE.BufferGeometry, THREE.BufferGeometry[]>();
function borrow(g: THREE.BufferGeometry) { const had = spare.get(g)?.pop(); if (had) return had; const t = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) t.setAttribute(k, a); t.setIndex(g.index); return t; }
function giveBack(g: THREE.BufferGeometry, t: THREE.BufferGeometry) { const l = spare.get(g); if (l) l.push(t); else spare.set(g, [t]); }
const CAST = new Set<Slot>(["walls", "kerbs", "platforms"]);
function materialOf(slot: Slot): THREE.Material { const K = fabric(); return slot === "walls" ? wallMaterial() : slot === "openings" ? openingMaterial() : slot === "roofs" ? K.roofMat : slot === "signs" ? K.signMat : slot === "marks" ? K.markMat : slot === "ballast" ? K.bedMat : slot === "steel" ? K.steelMat : K.kerbMat; }

export interface TilePlan { /** Tiles out from the player's own that are kept standing, and that get full detail. */ reach: number; close: number; /** Metres to which sills, railings and tanks are drawn. */ near: number; /** Ground mask in pixels. */ mask: number; shadows: boolean; /** Kerbstones throw shadows too. */ small: boolean; /** Pieces put up per frame. */ pace: number; /** Leaves out tiles nobody will see: behind the menu's camera. */ skip?: (tx: number, tz: number) => boolean }
/** Sixty metres of sills, railings and water tanks. Bars and tanks throw shadows only close by: seven hundred thousand triangles went into shadows nobody could make out. */
interface Square { x: number; z: number; group: THREE.Group; fine?: boolean }
interface Standing { key: string; x0: number; z0: number; group: THREE.Group; own: { dispose: () => void }[]; detail: THREE.Group | null; squares: Square[]; hull: TileData["hull"]; trees: Float32Array; posts: Float32Array; bikes: Float32Array; buyers: Float32Array; mask: THREE.Texture }
/** Ground masks of the standing tiles, for the grass. */
export const groundMasks = new Map<string, { map: THREE.Texture; x0: number; z0: number }>();

/** The standing city, for whoever needs to know what has arrived. */
export const city: { yard: TileYard | null } = { yard: null };
export class TileYard {
  readonly root = new THREE.Group(); private tiles = new Map<string, Standing>(); private asked = new Map<string, boolean>(); private jobs: { key: string; run: () => void }[] = []; private fresh: THREE.Object3D[] = []; private walls = new Map<object, Collider>(); private ground: RigidBody | null = null; private at = ""; private wants: { k: string; close: boolean; d: number }[] = []; private plan: TilePlan; private stopped = false;
  /** Changes whenever a tile goes up or comes down. */ version = 0;
  constructor(private hire: () => CityStream, plan: TilePlan, /** Left out where nobody walks: behind the menu. */ private physics: { world: World; rapier: RapierContext["rapier"] } | null) { this.plan = plan; this.root.name = "tiles"; still(this.root); }
  private get stream() { return (this.worker ??= this.hire()); } private worker: CityStream | null = null;
  open() { this.stopped = false; this.at = ""; void this.stream; }
  setPlan(plan: TilePlan) { const same = plan.mask === this.plan.mask && plan.shadows === this.plan.shadows && plan.small === this.plan.small; this.plan = plan; this.at = ""; if (!same) for (const k of [...this.tiles.keys()]) this.drop(k); }
  /** How much of what the player can see has arrived, 0..1. */
  get progress() { const near = this.wants.filter(w => w.d <= 2); return near.length ? near.filter(w => this.tiles.has(w.k)).length / near.length : 0; }
  get settled() { return this.progress === 1 && !this.jobs.length && !this.stream.busy; }
  /** A famous place, built by the worker. */
  place(id: string) { return this.stream.place(id); }
  trees() { return [...this.tiles.values()].map(t => ({ key: t.key, list: t.trees })); }
  /** Lamp posts in the planted dividers of the standing tiles. */
  posts() { return [...this.tiles.values()].map(t => t.posts); }
  /** Two-wheelers outside the shops, and the people buying in them (frontage.ts). */
  bikes() { return [...this.tiles.values()].map(t => ({ key: t.key, list: t.bikes })); }
  buyers() { return [...this.tiles.values()].map(t => ({ key: t.key, list: t.buyers })); }

  update(x: number, z: number, hurry: boolean) {
    for (const m of this.fresh.splice(0)) m.frustumCulled = true; // drawn once unseen, so its data is already on the card when the camera turns
    const tx = Math.floor(x / TILE), tz = Math.floor(z / TILE), tag = tx + "," + tz; if (tag !== this.at) { this.at = tag; this.choose(tx, tz); }
    for (const w of this.wants) { if (this.stream.busy >= 2) break; const t = this.tiles.get(w.k), have = t ? !!t.detail : undefined; if (this.asked.has(w.k) || (t && (have || !w.close))) continue; this.asked.set(w.k, w.close); void this.stream.tile(w.k, w.close, this.plan.mask).then(d => { this.asked.delete(w.k); if (d && !this.stopped) this.arrive(d); }); }
    const until = performance.now() + (hurry ? 14 : 2.2); for (let n = hurry ? 60 : this.plan.pace; n > 0 && this.jobs.length && performance.now() < until; n--) this.jobs.shift()!.run(); this.solids(x, z, hurry ? 12 : 1);
    for (const t of this.tiles.values()) for (const q of t.squares) { const d = Math.hypot(q.x - x, q.z - z) - 40, near = this.plan.near; if (q.group.visible ? d > near + 8 : d < near) q.group.visible = !q.group.visible; const fine = this.plan.shadows && d < (q.fine ? 14 : 8); if (fine !== !!q.fine) { q.fine = fine; for (const m of q.group.children) if (m.userData.fine) m.castShadow = fine; } }
  }
  private choose(tx: number, tz: number) {
    const { reach, close } = this.plan, keep = new Set<string>(); this.wants = []; for (let a = -reach; a <= reach; a++) for (let b = -reach; b <= reach; b++) { if (this.plan.skip?.(tx + a, tz + b)) continue; const k = tx + a + "," + (tz + b); keep.add(k); this.wants.push({ k, close: Math.abs(a) <= close && Math.abs(b) <= close, d: a * a + b * b }); } this.wants.sort((p, q) => p.d - q.d);
    for (const k of [...this.tiles.keys()]) { const [a, b] = k.split(",").map(Number); if (Math.max(Math.abs(a - tx), Math.abs(b - tz)) > reach + (reach > 1 ? 0 : 0)) this.drop(k); }
    for (const w of this.wants) { const d = this.tiles.get(w.k)?.detail; if (d) d.visible = w.close; } this.jobs = this.jobs.filter(j => keep.has(j.key));
  }
  private arrive(d: TileData) {
    const w = this.wants.find(q => q.k === d.key); if (!w) return; let t = this.tiles.get(d.key); if (!t) { this.raise(d); t = this.tiles.get(d.key)!; } if (d.detail && !t.detail) this.furnish(t, d.detail);
  }
  private show(m: THREE.Mesh, to: THREE.Object3D) { still(m); m.receiveShadow = true; m.frustumCulled = false; to.add(m); this.fresh.push(m); }
  private raise(d: TileData) {
    const group = still(new THREE.Group()); group.name = "tile:" + d.key; const mask = maskTexture(d.mask.data, d.mask.size), ground = groundMaterial(mask), quad = groundQuad(d.x0, d.z0), t: Standing = { key: d.key, x0: d.x0, z0: d.z0, group, own: [mask, ground, quad], detail: null, squares: [], hull: d.hull, trees: d.trees, posts: d.posts, bikes: d.bikes, buyers: d.buyers, mask }; this.tiles.set(d.key, t); this.root.add(group);
    const job = (run: () => void) => this.jobs.push({ key: d.key, run: () => { if (this.tiles.get(d.key) === t) run(); } });
    this.show(new THREE.Mesh(quad, ground), group); groundMasks.set(d.key, { map: mask, x0: d.x0, z0: d.z0 }); this.version++;
    for (const [slot, p] of d.parts) job(() => { const g = unpack(p), m = new THREE.Mesh(g, materialOf(slot)); t.own.push(g); m.name = slot; m.castShadow = this.plan.shadows && CAST.has(slot) && (this.plan.small || slot !== "kerbs"); m.userData.wide = slot === "walls"; this.show(m, group); });
    for (const p of d.lakes) job(() => { const g = unpack(p); t.own.push(g); this.show(new THREE.Mesh(g, waterMaterial("lake", 0x31422f, [0.01, 0.02], 0.55)), group); });
  }
  private furnish(t: Standing, d: NonNullable<TileData["detail"]>) {
    const K = fabric(), detail = still(new THREE.Group()); detail.name = "detail"; t.detail = detail; t.group.add(detail); const job = (run: () => void) => this.jobs.push({ key: t.key, run: () => { if (this.tiles.get(t.key) === t) run(); } });
    const many = (p: PackedParts | null, geo: THREE.BufferGeometry, mat: THREE.Material, q: Square, fine = false) => { if (p) job(() => { const shape = borrow(geo), m = new THREE.InstancedMesh(shape, mat, 1); t.own.push({ dispose: () => giveBack(geo, shape) }); m.instanceMatrix = new THREE.InstancedBufferAttribute(p.matrix, 16); m.instanceColor = new THREE.InstancedBufferAttribute(p.colour, 4, true); m.count = p.count; m.userData.fine = fine; m.castShadow = this.plan.shadows && (!fine || !!q.fine); m.boundingSphere = new THREE.Sphere(new THREE.Vector3(q.x, 9, q.z), 54); m.instanceMatrix.onUpload(forget); m.instanceColor.onUpload(forget); t.own.push(m); this.show(m, q.group); }); };
    for (const sq of d.squares) { const q: Square = { x: sq.x, z: sq.z, group: still(new THREE.Group()) }; q.group.visible = false; q.group.name = "detail"; detail.add(q.group); t.squares.push(q); many(sq.boxes, K.box, K.boxMat, q); many(sq.rails, K.rail, K.railMat, q, true); many(sq.tanks, K.tank, K.tankMat, q, true); }
    const s = d.sleepers; if (s) job(() => { const g = unpack(s); t.own.push(g); this.show(new THREE.Mesh(g, K.kerbMat), detail); });
  }
  private drop(k: string) { const t = this.tiles.get(k); if (!t) return; this.root.remove(t.group); for (const o of t.own) o.dispose(); for (const h of t.hull) { const c = this.walls.get(h); if (c) { this.physics?.world.removeCollider(c, false); this.walls.delete(h); } } this.tiles.delete(k); groundMasks.delete(k); this.version++; }
  /** Walls within reach are solid; one square is added per step at most. */
  private solids(x: number, z: number, most: number) {
    if (!this.physics) return; const { world, rapier } = this.physics; this.ground ??= world.createRigidBody(rapier.RigidBodyDesc.fixed()); for (const t of this.tiles.values()) { if (Math.abs(t.x0 + TILE / 2 - x) > 260 || Math.abs(t.z0 + TILE / 2 - z) > 260) { for (const h of t.hull) this.loosen(h); continue; }
      for (const h of t.hull) { const d = Math.max(Math.abs(h.x - x), Math.abs(h.z - z)) - 31; if (d > 130) this.loosen(h); else if (d < 85 && most > 0 && !this.walls.has(h)) { most--; const n = h.tris.length / 3, index = new Uint32Array(n); for (let i = 0; i < n; i++) index[i] = i; this.walls.set(h, world.createCollider(rapier.ColliderDesc.trimesh(h.tris, index, rapier.TriMeshFlags.FIX_INTERNAL_EDGES), this.ground)); } } } // what slides along a wall is not to be stopped by the seams between its triangles
  }
  private loosen(h: object) { const c = this.walls.get(h); if (c) { this.physics?.world.removeCollider(c, false); this.walls.delete(h); } }
  dispose() { this.stopped = true; this.worker = null; this.asked.clear(); for (const k of [...this.tiles.keys()]) this.drop(k); if (this.ground) { this.physics?.world.removeRigidBody(this.ground); this.ground = null; } this.jobs = []; }
}
