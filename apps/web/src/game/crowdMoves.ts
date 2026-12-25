/**
 * How a far-off crowd moves. The everyday movements are worked out once on a bare skeleton and kept in a small texture, one row to a
 * pose; everybody in the distance reads his own row while he is being drawn (Throng.tsx), so a street full of people walking costs the
 * processor next to nothing.
 */
import * as THREE from "three";
import { BONE_NAMES, makeBones } from "./proceduralHuman";
import { GAITS, halfClips, humanClips } from "./motionClips";

export type Move = "walk" | "run" | "idle" | "talk" | "listen" | "phone" | "dance" | "talkB" | "talkC" | "back" | "hips" | "text" | "chai" | "squat" | "hail" | "brolly" | "cover";
/** Clips and their shares, and how many poses are kept of one round. People stroll at a pace between the two slowest gaits. */
const PARTS: Record<Move, { clips: [string, number][]; rows: number; /** Arms and back from another movement. */ upper?: string }> = {
  walk: { clips: [["Stroll_Loop", 0.5], ["Walk_Loop", 0.5]], rows: 30 }, run: { clips: [["Jog_Loop", 0.4], ["Run_Loop", 0.6]], rows: 22 },
  idle: { clips: [["Idle_Loop", 1]], rows: 96 }, talk: { clips: [["Idle_Talking_Loop", 1]], rows: 72 }, listen: { clips: [["Listen_Loop", 1]], rows: 60 }, phone: { clips: [["Phone_Loop", 1]], rows: 40 }, dance: { clips: [["Dance_Loop", 1]], rows: 48 },
  talkB: { clips: [["Talk_B_Loop", 1]], rows: 80 }, talkC: { clips: [["Talk_C_Loop", 1]], rows: 88 }, back: { clips: [["Hands_Back_Loop", 1]], rows: 24 }, hips: { clips: [["Hands_Hips_Loop", 1]], rows: 24 }, text: { clips: [["Text_Loop", 1]], rows: 28 }, chai: { clips: [["Chai_Loop", 1]], rows: 48 }, squat: { clips: [["Squat_Loop", 1]], rows: 20 }, hail: { clips: [["Hail_Loop", 1]], rows: 30 },
  brolly: { clips: [["Stroll_Loop", 0.4], ["Walk_Loop", 0.6]], rows: 30, upper: "Umbrella_Loop" }, cover: { clips: [["Walk_Loop", 0.4], ["Jog_Loop", 0.6]], rows: 26, upper: "Cover_Head_Loop" },
};
const LONG: Partial<Record<Move, number>> = { idle: 11, talk: 5.6, listen: 6, phone: 3.4, dance: 1.9, talkB: 6.6, talkC: 7.4, back: 8, hips: 7, text: 7, chai: 8, squat: 9, hail: 2.2 };
/** The clip somebody near shows for a way of standing, and what he has in his hand. */
export const STANCE: Partial<Record<Move, { clip: string; held?: string }>> = { talkB: { clip: "Talk_B_Loop" }, talkC: { clip: "Talk_C_Loop" }, listen: { clip: "Listen_Loop" }, back: { clip: "Hands_Back_Loop" }, hips: { clip: "Hands_Hips_Loop" }, text: { clip: "Text_Loop", held: "phone" }, chai: { clip: "Chai_Loop", held: "kulhad" }, squat: { clip: "Squat_Loop" }, hail: { clip: "Hail_Loop" } };
export interface Strip { /** Where it begins in the texture, and how many rows it has. */ row: number; rows: number; /** Seconds for one round, standing; metres covered in one, moving. */ time: number; stride: number }
export const STRIPS = {} as Record<Move, Strip>;
{ let row = 0; for (const [m, p] of Object.entries(PARTS) as [Move, (typeof PARTS)[Move]][]) { const gait = p.clips.map(([n, w]) => [GAITS[n], w] as const).filter(g => g[0]); STRIPS[m] = { row, rows: p.rows, time: gait.length ? 0 : LONG[m] ?? 6, stride: gait.reduce((s, [g, w]) => s + g.speed * g.time * w, 0) }; row += p.rows; } }
/** Numbers that turn a corner of somebody standing straight into the same corner of somebody in the pose: three rows of four for every bone. */
export function poses(): { data: Float32Array; width: number; height: number } {
  const bones = makeBones(), root = new THREE.Group(); root.add(bones[0]); root.updateMatrixWorld(true); const skeleton = new THREE.Skeleton(bones), mixer = new THREE.AnimationMixer(root), clips = humanClips(), width = BONE_NAMES.length * 3, height = Object.values(STRIPS).reduce((s, q) => s + q.rows, 0), data = new Float32Array(width * height * 4), m = new THREE.Matrix4();
  for (const [name, p] of Object.entries(PARTS) as [Move, (typeof PARTS)[Move]][]) {
    mixer.stopAllAction(); const half = halfClips(), acts = [...p.clips.map(([n, w]) => ({ clip: p.upper ? half.get(n)!.lower : clips.find(c => c.name === n)!, w })), ...(p.upper ? [{ clip: half.get(p.upper)!.upper, w: 1 }] : [])].map(({ clip, w }) => { const a = mixer.clipAction(clip); a.reset().play(); a.setEffectiveWeight(w); return { a, clip }; });
    for (let r = 0; r < p.rows; r++) { for (const { a, clip } of acts) a.time = (r / p.rows) * clip.duration; mixer.update(0); root.updateMatrixWorld(true); bones.forEach((b, i) => { m.multiplyMatrices(b.matrixWorld, skeleton.boneInverses[i]); const e = m.elements, o = ((STRIPS[name].row + r) * width + i * 3) * 4; for (let k = 0; k < 3; k++) { data[o + k * 4] = e[k]; data[o + k * 4 + 1] = e[4 + k]; data[o + k * 4 + 2] = e[8 + k]; data[o + k * 4 + 3] = e[12 + k]; } }); }
  }
  mixer.stopAllAction(); return { data, width, height };
}
let texture: THREE.DataTexture | null = null;
export function movesTexture() { if (texture) return texture; const p = poses(), half = new Uint16Array(p.data.length); for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(p.data[i]); texture = new THREE.DataTexture(half, p.width, p.height, THREE.RGBAFormat, THREE.HalfFloatType); texture.needsUpdate = true; return texture; }
/** For a vertex shader: `aRow` is the instance's pose, `moveOf()` the matrix that puts this corner where the pose has it. */
export const MOVE_GLSL = `attribute vec4 skinIndex; attribute vec4 skinWeight; attribute float aRow; uniform highp sampler2D uMoves;
  mat4 poseOf(float bone) { int x = int(bone + 0.5) * 3, y = int(aRow + 0.5); vec4 a = texelFetch(uMoves, ivec2(x, y), 0), b = texelFetch(uMoves, ivec2(x + 1, y), 0), c = texelFetch(uMoves, ivec2(x + 2, y), 0); return mat4(a.x, b.x, c.x, 0.0, a.y, b.y, c.y, 0.0, a.z, b.z, c.z, 0.0, a.w, b.w, c.w, 1.0); }
  mat4 moveOf() { mat4 m = poseOf(skinIndex.x) * skinWeight.x; if (skinWeight.y > 0.0) m += poseOf(skinIndex.y) * skinWeight.y; if (skinWeight.z > 0.0) m += poseOf(skinIndex.z) * skinWeight.z; if (skinWeight.w > 0.0) m += poseOf(skinIndex.w) * skinWeight.w; return m; }
`;
