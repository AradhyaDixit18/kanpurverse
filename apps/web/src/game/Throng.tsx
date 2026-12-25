"use client";
/**
 * Draws everybody in the streets who is not close to her (streetFolk.ts): for each of the cast one instanced mesh across the street and one
 * for further off, every copy in a pose of its own, read from a texture by the graphics card (crowdMoves.ts).
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { MOVE_GLSL, movesTexture, STRIPS } from "./crowdMoves";
import { farPerson, farSize } from "./HumanAvatar";
import { inView } from "./inView";
import { modelMaterial } from "./mesher";
import { playerPos, vehicleTelemetry } from "./refs";
import { about, StreetFolk, type Look } from "./streetFolk";
import { city } from "./tileYard";
import { equippedWeapon } from "./combatRuntime";
import { law } from "./law";
import type { Passer } from "./Crowd";
import { graphicsNow, useGraphics, useStore } from "../state/store";

/** Copies of one person, near and far, and the distance at which the plainer figure takes over (m, full quality). */
const ROOM = [12, 20], PLAIN = 58;
let skin: { mat: THREE.MeshStandardMaterial; shade: THREE.MeshDepthMaterial } | null = null;
/** The one material everybody is made of, taught to read a pose; and the same for their shadows. */
function skins() {
  if (skin) return skin; const base = modelMaterial(true), mat = base.clone(), shade = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), uMoves = { value: movesTexture() };
  mat.onBeforeCompile = (s, r) => { base.onBeforeCompile(s, r); s.uniforms.uMoves = uMoves; s.vertexShader = MOVE_GLSL + s.vertexShader.replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\n mat4 mv = moveOf(); objectNormal = mat3(mv) * objectNormal;").replace("#include <begin_vertex>", "#include <begin_vertex>\n transformed = (mv * vec4(transformed, 1.0)).xyz;"); }; mat.customProgramCacheKey = () => "kanpur-throng";
  shade.onBeforeCompile = s => { s.uniforms.uMoves = uMoves; s.vertexShader = MOVE_GLSL + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n transformed = (moveOf() * vec4(transformed, 1.0)).xyz;"); }; shade.customProgramCacheKey = () => "kanpur-throng-shade"; return (skin = { mat, shade });
}
interface Copies { mesh: THREE.InstancedMesh; row: THREE.InstancedBufferAttribute }
class Cast {
  readonly root = new THREE.Group(); private sets: (Copies[] | null)[]; private size: [number, number][]; private n: number[][];
  constructor(private people: Passer[], private shadow: boolean) { this.root.name = "throng"; this.sets = people.map(() => null); this.size = people.map(p => farSize(p.app, p.kit)); this.n = people.map(() => [0, 0]); }
  private dress(i: number) {
    const { mat, shade } = skins(), p = this.people[i]; return (this.sets[i] = farPerson(p.app, p.kit).map((g, k) => { const own = new THREE.BufferGeometry(), row = new THREE.InstancedBufferAttribute(new Float32Array(ROOM[k]), 1); for (const [n, a] of Object.entries(g.attributes)) own.setAttribute(n, a); own.setIndex(g.getIndex()); own.setAttribute("aRow", row); const mesh = new THREE.InstancedMesh(own, mat, ROOM[k]); mesh.name = "throng"; mesh.customDepthMaterial = shade; mesh.castShadow = this.shadow && k === 0; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 200); mesh.count = 0; mesh.visible = false; row.setUsage(THREE.DynamicDrawUsage); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.root.add(mesh); return { mesh, row }; }));
  }
  /** Everybody gets dressed before the curtain first goes up, so that nobody has to be in the middle of the street. */
  dressNext() { const i = this.sets.indexOf(null); if (i >= 0) this.dress(i); }
  /** At most one person is dressed in a frame, unless there is a curtain in front. */
  draw(streets: StreetFolk, camera: THREE.Camera, frame: number, hidden: boolean) {
    const { near, people } = graphicsNow(), p = camera.position; let dressed = 0; for (const c of this.n) c[0] = c[1] = 0;
    for (const e of streets.list) {
      if (e.real) continue; const d = Math.hypot(e.x - p.x, e.z - p.z, p.y - 1); if (d > people + 25 || (d > 9 && !inView(camera, frame, e.x, 0.9, e.z, 3))) continue; let set = this.sets[e.look]; if (!set) { if (dressed && !hidden) continue; dressed++; set = this.dress(e.look); }
      const c = this.n[e.look]; let k = d < PLAIN * near ? 0 : 1; if (c[k] >= ROOM[k]) k = 1 - k; if (c[k] >= ROOM[k]) continue; const i = c[k]++, { mesh, row } = set[k], a = mesh.instanceMatrix.array, o = i * 16, [w, h] = this.size[e.look], s = Math.sin(e.yaw), q = Math.cos(e.yaw), m = STRIPS[e.move];
      a[o] = q * w; a[o + 1] = 0; a[o + 2] = -s * w; a[o + 3] = 0; a[o + 4] = 0; a[o + 5] = h; a[o + 6] = 0; a[o + 7] = 0; a[o + 8] = s * w; a[o + 9] = 0; a[o + 10] = q * w; a[o + 11] = 0; a[o + 12] = e.x; a[o + 13] = 0; a[o + 14] = e.z; a[o + 15] = 1; row.array[i] = m.row + (Math.floor(e.phase * m.rows) % m.rows);
    }
    this.sets.forEach((set, look) => set?.forEach(({ mesh, row }, k) => { const n = this.n[look][k]; mesh.count = n; mesh.visible = n > 0; if (!n) return; mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0, n * 16); mesh.instanceMatrix.needsUpdate = true; row.clearUpdateRanges(); row.addUpdateRange(0, n); row.needsUpdate = true; }));
  }
  dispose() { for (const set of this.sets) for (const c of set ?? []) { c.mesh.geometry.deleteAttribute("aRow"); c.mesh.dispose(); } this.root.clear(); }
}

/** How far from her people have bodies: far enough that nobody can tell, and as far as her gun reaches when there is shooting. */
function ring() { const s = useStore.getState(), armed = !!equippedWeapon().def?.clip || s.wanted > 0 || performance.now() - law.lastViolence < 15000; return Math.max(24, armed ? 58 : 0, 30 * Math.max(0.6, graphicsNow().near)) + (s.inVehicle ? Math.min(34, Math.abs(vehicleTelemetry.speed) * 1.35) : 0); }
export function Throng({ people }: { people: Passer[] }) {
  const g = useGraphics(), shadow = g.shadows !== "off" && g.smallShadows, streets = useMemo(() => new StreetFolk(people.length, g.throng, Math.min(g.people, 170)), [people, g.throng, g.people]), cast = useMemo(() => new Cast(people, shadow), [people, shadow]), last = useRef({ yard: -1, x: 1e9, z: 1e9, open: 3 });
  about.now = streets; useEffect(() => { about.now = streets; return () => { if (about.now === streets) about.now = null; }; }, [streets]); useEffect(() => () => cast.dispose(), [cast]);
  useFrame(({ camera, clock }, raw) => {
    const s = useStore.getState(), q = last.current, yard = city.yard; if (!s.worldReady) cast.dressNext(); if (yard && yard.version !== q.yard) { q.yard = yard.version; streets.counters(yard.buyers()); if (!s.worldReady) q.open = 3; }
    // set down somewhere else: whoever is about there is there already
    if (Math.hypot(playerPos.x - q.x, playerPos.z - q.z) > 45) q.open = 6; q.x = playerPos.x; q.z = playerPos.z; const open = !s.worldReady || q.open > 0; if (q.open > 0) q.open--;
    if (!s.paused) { const e = camera.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1, view: Look = { x: e[12], z: e[14], dx: -e[8] / l, dz: -e[10] / l }; streets.ring = ring(); streets.step(Math.min(raw, 0.1), playerPos.x, playerPos.z, s.worldTime, view, s.wanted >= 5 ? 0 : s.wanted === 4 ? g.throng * 0.35 : Infinity, open); } cast.draw(streets, camera, clock.elapsedTime, open);
  });
  return <primitive object={cast.root} />;
}
