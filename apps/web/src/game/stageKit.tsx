"use client";
/** Shared pieces of the mission stage: a person waiting somewhere, a thing lying about with a glint on it, and the height of the ground. */
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useRapier } from "@react-three/rapier";
import * as THREE from "three";
import { NPCS, SPEAKERS, type AnimState, type Goods } from "@kanpurverse/shared";
import { Avatar } from "./Avatar";
import { npcLook, stranger } from "./cast";
import { goodsModel, posterSheet } from "./goods";
import { modelMaterial } from "./mesher";
import { playerPos } from "./refs";
import { useStore } from "../state/store";
import type { BodyCues } from "./bodyCues";
import { habitOf, seedOf } from "./habits";
import { mannerOf } from "./manner";

export type P2 = [number, number];
/** Time does not pass for a mission while she talks, shops or the game is paused. */
export const halted = () => { const s = useStore.getState(); return s.paused || !!s.dialogue || !!s.cutscene || !!s.credits || !!s.shop || !!s.metro || !!s.dead; };
export const gapTo = (x: number, z: number) => Math.hypot(playerPos.x - x, playerPos.z - z);
/** Height of whatever one would stand on at a spot. Walls and steps are only solid near the player, so ask when she is close. */
export function useHeight() { const { world, rapier } = useRapier(); return useMemo(() => (x: number, z: number, from = 6) => { const hit = world.castRay(new rapier.Ray({ x, y: from, z }, { x: 0, y: -1, z: 0 }), from + 1, true, rapier.QueryFilterFlags.ONLY_FIXED); return hit ? Math.max(0, from - hit.timeOfImpact) : 0; }, [world, rapier]); }

export const lookOf = (who: string) => { const n = NPCS.find(p => p.id === who); return n ? npcLook(n) : stranger(who); };
export const nameOf = (who: string) => { const n = NPCS.find(p => p.id === who), o = SPEAKERS[who]; return n ? { hi: n.nameHi, en: n.name } : { hi: o?.hi ?? "", en: o?.en ?? "" }; };
const said = { n: 300000 };
/** Somebody standing where the story needs them. They turn to her when she comes near. */
export function Person({ who, p, y = 0, yaw = 0, anim = "idle", watch = true, motion, weapon, tag = true, says }: { who: string; p: P2; y?: number; yaw?: number; anim?: AnimState; watch?: boolean; motion?: BodyCues; weapon?: string; tag?: boolean; /** In a scene: the line this one is saying, or "" while listening. */ says?: string }) {
  const g = useRef<THREE.Group>(null), look = useMemo(() => lookOf(who), [who]), own = useMemo<BodyCues>(() => ({ speed: 0, habit: habitOf(look, seedOf(who)) }), [look, who]), heard = useRef(0);
  useEffect(() => { if (says === undefined) { own.idle = undefined; return; } if (!says) { own.idle = "Listen_Loop"; return; } const m = mannerOf(says, ++heard.current); own.idle = m.loop; if (m.act) own.act = { id: ++said.n, clip: m.act, rate: 1, blend: 0.22 }; }, [says, own]);
  const en = useStore(s => s.settings.lang === "english"), name = nameOf(who);
  useFrame((_, dt) => { const o = g.current; if (!o || !watch) return; const near = gapTo(p[0], p[1]) < 7, want = near ? Math.atan2(playerPos.x - p[0], playerPos.z - p[1]) : yaw; let d = want - o.rotation.y; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; o.rotation.y += d * (1 - Math.exp(-dt * 5)); });
  return <group ref={g} position={[p[0], y, p[1]]} rotation={[0, yaw, 0]}><Avatar appearance={look.app} kit={look.kit} anim={anim} name={tag ? (en ? name.en : name.hi) : undefined} nameColor="#ffd98a" motion={motion ?? own} weapon={weapon} /></group>;
}

let sparkle: { geo: THREE.PlaneGeometry; mat: THREE.ShaderMaterial } | null = null;
/** A small golden glint that turns to the camera, so a slip of paper can be found in a street. */
function glint() {
  return (sparkle ??= { geo: new THREE.PlaneGeometry(1, 1), mat: new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 } }, vertexShader: "varying vec2 vP; void main() { vP = position.xy * 2.0; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); float far = clamp(-c.z / 16.0, 0.7, 3.2); c.xy += position.xy * 0.62 * far; gl_Position = projectionMatrix * c; }",
    fragmentShader: "varying vec2 vP; uniform float uTime; void main() { float a = uTime * 0.7, c = cos(a), s = sin(a); vec2 p = mat2(c, -s, s, c) * vP; float d = length(p), ray = 0.022 / (abs(p.x) + 0.03) * smoothstep(1.0, 0.0, abs(p.y)) + 0.022 / (abs(p.y) + 0.03) * smoothstep(1.0, 0.0, abs(p.x)), k = (ray * 0.5 + pow(max(0.0, 1.0 - d), 3.0) * 0.55) * smoothstep(1.0, 0.5, d) * (0.62 + 0.38 * sin(uTime * 3.1)); gl_FragColor = vec4(vec3(1.0, 0.76, 0.32) * k * 1.5, k); }" }) });
}
export function Glint({ p }: { p: [number, number, number] }) { const k = glint(); useFrame(({ clock }) => { k.mat.uniforms.uTime.value = clock.elapsedTime; }); return <mesh geometry={k.geo} material={k.mat} position={p} renderOrder={7} />; }
const TALL: Partial<Record<Goods, number>> = { poster: 0, standee: 2.5, press: 1.9, crate: 1.2, parcel: 0.8, bale: 0.9, sack: 1, console: 1.35, laddoo: 0.35, kulhad: 0.2 };
let printed: { mat: THREE.MeshStandardMaterial; wrap: THREE.CylinderGeometry; flat: THREE.PlaneGeometry } | null = null;
/** The Seth's poster, flat on a stand or wrapped round a pole. */
function Print({ flat }: { flat: boolean }) { const k = (printed ??= { mat: new THREE.MeshStandardMaterial({ map: posterSheet(), roughness: 0.8, side: THREE.DoubleSide }), wrap: new THREE.CylinderGeometry(0.203, 0.203, 1.2, 14, 1, true, -1.12, 2.24), flat: new THREE.PlaneGeometry(1.4, 1.68) }); return <mesh geometry={flat ? k.flat : k.wrap} material={k.mat} position={flat ? [0, 1.42, 0.013] : [0, 0, -0.02]} receiveShadow />; }
export function Thing({ goods, p, yaw = 0, shine = true, scale = 1 }: { goods: Goods; p: [number, number, number]; yaw?: number; shine?: boolean; scale?: number }) {
  return <group position={p} rotation={[0, yaw, 0]} name={"goods-" + goods}><mesh geometry={goodsModel(goods)} material={modelMaterial(true)} scale={scale} castShadow receiveShadow />{(goods === "standee" || goods === "poster") && <Print flat={goods === "standee"} />}{shine && <Glint p={[0, (TALL[goods] ?? 0.3) + 0.12, goods === "poster" ? 0.3 : 0]} />}</group>;
}
