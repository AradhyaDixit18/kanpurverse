"use client";
/**
 * People on screen: Kanupriya, named characters and the crowd. Everything is generated in code: bodies, faces and hair in
 * proceduralHuman.ts, clothes in proceduralClothes.ts, and every movement is computed there too. Geometry and materials
 * are shared between people; a person owns only a skeleton and a mixer.
 *
 * Walking and running blend the two nearest gaits in step, at a cadence set by the real ground speed, so planted feet
 * stay planted at any pace. Every clip is split at the waist: blows and gestures play on the arms while the legs carry on.
 * bodyLayer.ts then adds what depends on the moment: where she looks, how she leans, and the ground under each foot.
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { item, type Appearance, type AnimState, type Hold, type Outfit } from "@kanpurverse/shared";
import { HAIR_COLORS, TOPS, BOTTOMS, SHOES } from "./avatarPalette";
import { graphicsNow, useGraphics, useStore } from "../state/store";
import { beforeLens } from "./nearFade";
import { playerPos } from "./refs";
import type { PersonKit } from "./peopleKit";
import { talkLoop } from "./manner";
import { distant, onePiece, rehearse } from "./peopleMerge";
import { inView } from "./inView";
import { FEMALE_SCALE, humanBody, humanHair } from "./proceduralHuman";
import { GAITS, halfClips, SNEAK } from "./motionClips";
import { Sitter } from "./seating";
import { BodyLayer } from "./bodyLayer";
import type { Act, BodyCues } from "./bodyCues";
import { gripOf, handOf, placeHeld, weaponMesh } from "./weaponModels";
import { bandGeometry, bottomGeometry, cloth, hides, shoeGeometry, solid, topGeometry, type BottomCut, type ShoeCut, type TopCut, type Weave } from "./proceduralClothes";

/** What a seated person is sitting on, which decides the driving pose. */
export type Ride = "car" | "bike" | "boat" | "oars";

/** Gameplay state to clip. Walking and running blend by speed instead (see locomotion); their entry here names the main gait. */
export function clipFor(anim: AnimState, ride: Ride = "car"): { clip: string; timeScale: number; once?: boolean } {
  switch (anim) {
    case "walk": return { clip: "Walk_Loop", timeScale: 1 };
    case "run": return { clip: "Run_Loop", timeScale: 1 };
    case "sprint": return { clip: "Sprint_Loop", timeScale: 1 };
    case "jump": return { clip: "Jump_Rise", timeScale: 1 };
    case "fall": return { clip: "Jump_Loop", timeScale: 1 };
    case "sit": return { clip: "Sitting_Idle_Loop", timeScale: 1 };
    case "drive": return { clip: ride === "bike" ? "Riding_Loop" : ride === "boat" ? "Rowing_Loop" : ride === "oars" ? "Sitting_Idle_Loop" : "Driving_Loop", timeScale: 1 };
    case "dance": return { clip: "Dance_Loop", timeScale: 1 };
    case "celebrate": return { clip: "Cheer_Loop", timeScale: 1 };
    case "laugh": return { clip: "Laugh_Loop", timeScale: 1 };
    case "talk": return { clip: "Idle_Talking_Loop", timeScale: 1 };
    case "wave": return { clip: "Interact", timeScale: 1 };
    case "highfive": return { clip: "Namaste", timeScale: 1 };
    case "punch": return { clip: "Punch_Cross", timeScale: 1.1 };
    case "swing": return { clip: "Sword_Attack", timeScale: 1 };
    case "shoot": return { clip: "Pistol_Shoot", timeScale: 1 };
    case "aim": return { clip: "Pistol_Idle_Loop", timeScale: 1 };
    case "hit": return { clip: "Hit_Chest", timeScale: 1 };
    case "knockdown": return { clip: "Death01", timeScale: 1, once: true };
    case "stunned": return { clip: "Hit_Head", timeScale: 1 };
    case "packet": case "openpacket": case "consume": case "spit": return { clip: "PickUp_Table", timeScale: 1 };
    default: return { clip: "Idle_Loop", timeScale: 1 };
  }
}

const LOCO = Object.entries(GAITS).map(([name, g]) => ({ name, speed: g.speed, stride: g.speed * g.time })).sort((a, b) => a.speed - b.speed);
/** The gaits either side of a ground speed, the share of the faster one, and strides per second so the feet match the ground. */
export function locomotion(speed: number): { a: string; b: string; mix: number; cadence: number } {
  const v = Math.max(0.15, speed), first = LOCO[0], last = LOCO[LOCO.length - 1];
  if (v <= first.speed) return { a: first.name, b: first.name, mix: 0, cadence: v / first.stride };
  if (v >= last.speed) return { a: last.name, b: last.name, mix: 0, cadence: v / last.stride };
  let i = 0; while (v > LOCO[i + 1].speed) i++;
  const p = LOCO[i], q = LOCO[i + 1], mix = (v - p.speed) / (q.speed - p.speed);
  return { a: p.name, b: q.name, mix, cadence: v / (p.stride + (q.stride - p.stride) * mix) };
}
/** Speeds assumed for a moving state when the caller does not say (m/s). */
const MOVING: Partial<Record<AnimState, number>> = { walk: 1.35, run: 5, sprint: 7.8 };
const GAIT_TIME: Record<string, number> = { ...Object.fromEntries(Object.entries(GAITS).map(([n, g]) => [n, g.time])), Sneak_Loop: SNEAK.time };

export interface HumanProps {
  appearance: Appearance; anim: AnimState; speed?: number; protagonist?: boolean; outfit?: Outfit; weapon?: string; kit?: PersonKit;
  /** Live state read every frame (speed, where to look, blows). Without it a person just plays `anim`. */
  motion?: BodyCues;
  ride?: Ride;
  /** In a seat: what the hands and feet are on. */
  hold?: Hold;
}
interface Playing { upper: THREE.AnimationAction; lower: THREE.AnimationAction; up: number; low: number }
interface Blow { act: Act; upper: THREE.AnimationAction; lower: THREE.AnimationAction; t: number; long: number; env: number }
/** Inside the first distance (m) people show the weave of their clothes; beyond it each is one mesh, and past the second a coarser one. */
export const WHOLE = [0.34, 0.18] as const;
const DRESS = [9, 27], _at = new THREE.Vector3();
const wantUp = new Map<string, number>(); // scratch, reused by every person each frame
/** Somebody is talking, and the camera is where the scene wants it. */
const filmed = () => { const s = useStore.getState(); return !!s.dialogue || !!s.cutscene || !!s.shop; };
const lookKey = (appearance: Appearance, protagonist?: boolean, outfit?: Outfit, kit?: PersonKit) => JSON.stringify([appearance, protagonist ? outfit ?? {} : null, kit ?? null]);
/** Dresses someone while the loading screen is up, so that meeting them later costs nothing. */
export function rehearsePerson(appearance: Appearance, kit?: PersonKit) { buildCharacter(appearance, false, undefined, kit, graphicsNow().figures).dispose(); const key = lookKey(appearance, false, undefined, kit); WHOLE.forEach((detail, i) => rehearse(key + i, () => buildCharacter(appearance, false, undefined, kit, detail).root)); }
/** The same person for the crowd in the distance (Throng.tsx), and how large he is drawn. */
export const farPerson = (appearance: Appearance, kit?: PersonKit) => distant(lookKey(appearance, false, undefined, kit) + 1, () => buildCharacter(appearance, false, undefined, kit, WHOLE[1]).root);
export function farSize(appearance: Appearance, kit?: PersonKit): [number, number] { const s = appearance.body === "f" ? FEMALE_SCALE : 1, h = kit?.height ?? 1; return [(kit?.build ?? 1) * h * s, h * s]; }
export function HumanAvatar({ appearance, anim, speed, protagonist, outfit, weapon, kit, motion, ride, hold }: HumanProps) {
  const key = lookKey(appearance, protagonist, outfit, kit), g = useGraphics(), fine = protagonist ? g.herself : g.figures;
  const built = useMemo(() => {
    const b = buildCharacter(appearance, !!protagonist, outfit, protagonist ? undefined : kit, fine), parts: THREE.Object3D[] = [], levels: THREE.Object3D[][] = []; if (protagonist) return { ...b, levels };
    b.root.traverse(o => { if ((o as THREE.Mesh).isMesh) parts.push(o); }); levels.push(parts, ...WHOLE.map((detail, i) => [onePiece(b.root, key + i, () => buildCharacter(appearance, false, undefined, kit, detail).root)])); levels.forEach((l, i) => { for (const o of l) o.visible = i === 2; }); return { ...b, levels }; // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, fine]);
  const mixer = useMemo(() => new THREE.AnimationMixer(built.root), [built]), sitter = useMemo(() => new Sitter(built.root), [built]), layer = useMemo(() => (motion ? new BodyLayer(built.root) : null), [built, motion]);
  const playing = useRef(new Map<string, Playing>()), blows = useRef<Blow[]>([]), lastAct = useRef(0);
  const limp = useRef<import("./ragdoll").Ragdoll | null>(null), owed = useRef(0), box = useRef<THREE.Group>(null), phase = useRef(Math.random()), look = useRef(Math.random() * 10), blink = useRef(1.5 + Math.random() * 4), was = useRef(false), hidden = useRef(false), level = useRef(2), held = useRef<{ mesh: THREE.Object3D; grip: number } | null>(null);
  // A rebuilt person (new outfit or appearance) has a fresh mixer: forget the old actions so a pose starts at once.
  useMemo(() => { playing.current.clear(); blows.current = []; level.current = 2; }, [mixer]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { mixer.stopAllAction(); mixer.uncacheRoot(built.root); built.dispose(); }, [mixer, built]);
  // Held item in the right hand; swapped without rebuilding the person.
  useEffect(() => { const hand = weapon ? built.root.getObjectByName("hand_" + handOf(weapon)) : null; if (!hand || !weapon) return; const mesh = weaponMesh(weapon); hand.add(mesh); held.current = { mesh, grip: gripOf(weapon) }; return () => { hand.remove(mesh); held.current = null; }; }, [built, weapon]);

  useFrame((state, raw) => {
    // people out of sight or far away cost next to nothing; what they missed is made up in one step
    const g = box.current; if (!g || motion?.off) return; g.getWorldPosition(_at); const away = _at.distanceTo(state.camera.position); hidden.current = !protagonist && !ride && !hold && away < 3.2 && !motion?.rag && !filmed() && beforeLens(state.camera.position, playerPos, _at.x, _at.y, _at.z, hidden.current); const seen = !hidden.current && (protagonist || away < 4 || !!motion?.rag?.busy || inView(state.camera, state.clock.elapsedTime, _at.x, _at.y + 0.9, _at.z, 2.6)); if (!g.parent?.visible && !protagonist) return; owed.current += raw; if (g.visible !== seen) g.visible = seen; const skip = protagonist ? 0 : !seen ? 9 : away > 55 ? 0.066 : away > 26 ? 0.032 : 0; if (skip && owed.current < skip) return; const dt = owed.current; owed.current = 0; if (!seen) return;
    if (built.levels.length) { const now = level.current, far = away / graphicsNow().near, next = far < DRESS[0] * (now > 0 ? 1 : 1.12) ? 0 : far < DRESS[1] * (now > 1 ? 1 : 1.12) ? 1 : 2; if (next !== now) { level.current = next; built.levels.forEach((l, i) => { for (const o of l) o.visible = i === next; }); } }
    const rag = motion?.rag ?? null; if (limp.current && limp.current !== rag) limp.current.restore(); limp.current = rag; if (rag && !rag.rising) { if (!rag.live) { layer?.undo(); rag.start(built.root); } if (!rag.asleep) { rag.step(dt); rag.apply(); } if (!built.levels.length || level.current === 0) built.eyes.visible = !motion!.gone; return; } rag?.undo(); if (motion && !motion.gone && !built.levels.length && blink.current > 0.1) built.eyes.visible = true;
    const frozen = motion?.freeze && motion.freeze > 0; if (frozen) motion!.freeze! -= dt; const step = Math.min(dt, 0.1) * (frozen ? 0.06 : 1), moving = MOVING[anim], live = playing.current, clip = clipFor(anim, ride), halves = halfClips(); wantUp.clear(); layer?.undo();
    // legs and body: the two gaits either side of her real speed, in step
    const v = motion ? motion.speed : speed ?? moving ?? 0, low = motion?.low ?? 0;
    if (moving !== undefined || (motion && v > 0.35 && anim === "idle")) {
      const g = locomotion(Math.max(0.3, motion ? v : speed ?? moving ?? 1)); if (!was.current) phase.current = motion?.start ?? 0.29; was.current = true; phase.current = (phase.current + (motion?.back ? -1 : 1) * (low > 0.5 ? v / (SNEAK.speed * SNEAK.time) : g.cadence) * step + 1) % 1; if (low < 1) { wantUp.set(g.a, (1 - g.mix) * (1 - low)); wantUp.set(g.b, (g.a === g.b ? 1 : g.mix) * (1 - low)); } if (low > 0) wantUp.set("Sneak_Loop", low);
    } else { was.current = false; const spin = Math.abs(motion?.turning ?? 0) > 1.4 && anim === "idle"; wantUp.set(anim === "talk" ? talkLoop(look.current) : anim !== "idle" ? clip.clip : spin ? "Turn_Loop" : low > 0.5 ? "Sneak_Idle_Loop" : motion?.guard ?? motion?.idle ?? clip.clip, 1); }
    if (motion) motion.phase = phase.current;
    const blend = live.size === 0 ? 1 : 1 - Math.exp(-step * (anim === "jump" || anim === "fall" ? 14 : 9.5));
    for (const name of wantUp.keys()) {
      if (live.has(name)) continue; const h = halves.get(name); if (!h) continue; const upper = mixer.clipAction(h.upper), lower = mixer.clipAction(h.lower), once = clip.once && name === clip.clip;
      for (const x of [upper, lower]) { x.reset(); if (once) { x.setLoop(THREE.LoopOnce, 1); x.clampWhenFinished = true; } else x.setLoop(THREE.LoopRepeat, Infinity); x.timeScale = GAIT_TIME[name] ? 0 : name === clip.clip ? clip.timeScale : 1; x.play(); if (!GAIT_TIME[name] && !once) x.time = (look.current * 1.7) % h.time; } live.set(name, { upper, lower, up: 0, low: 0 });
    }
    // blows, blocks, aiming: over the arms, and over the legs too when she stands still
    const act = motion?.act ?? null; if (act && act.id !== lastAct.current) { lastAct.current = act.id; const h = halves.get(act.clip); if (h) { const upper = mixer.clipAction(h.upper.clone()), lower = mixer.clipAction(h.lower.clone()); for (const x of [upper, lower]) { x.reset(); x.setLoop(act.hold ? THREE.LoopRepeat : THREE.LoopOnce, act.hold ? Infinity : 1); x.clampWhenFinished = true; x.timeScale = act.rate; x.setEffectiveWeight(0); x.play(); if (act.from) x.time = act.from % h.time; } blows.current.push({ act, upper, lower, t: 0, long: h.time, env: 0 }); } }
    let coverUp = 0, coverLow = 0; const still = Math.max(0, 1 - v / 1.1);
    for (const b of blows.current) { b.t += step * b.act.rate; const current = act?.id === b.act.id, over = b.act.hold ? !current : !current || b.t > b.long - 0.16, inn = 1 / Math.max(0.04, b.act.blend ?? 0.07), out = current ? 7 : 11; b.env = Math.max(0, Math.min(1, b.env + (over ? -out : inn) * step)); }
    blows.current = blows.current.filter(b => { if (b.env > 0 || b.t < 0.05) return true; b.upper.stop(); b.lower.stop(); mixer.uncacheAction(b.upper.getClip()); mixer.uncacheAction(b.lower.getClip()); return false; });
    for (let i = blows.current.length - 1; i >= 0; i--) { const b = blows.current[i], e = b.env * b.env * (3 - 2 * b.env), u = e * (1 - coverUp), l = b.act.full ? e * (b.act.whole ? 1 : still) * (1 - coverLow) : 0; b.upper.setEffectiveWeight(u); b.lower.setEffectiveWeight(l); coverUp += u; coverLow += l; }
    for (const [name, p] of live) {
      const to = wantUp.get(name) ?? 0; p.up += (to - p.up) * blend; p.low = p.up; if (to === 0 && p.up < 0.004) { p.upper.stop(); p.lower.stop(); live.delete(name); continue; }
      p.upper.setEffectiveWeight(p.up * (1 - coverUp)); p.lower.setEffectiveWeight(p.low * (1 - coverLow)); if (GAIT_TIME[name]) p.upper.time = p.lower.time = phase.current * GAIT_TIME[name]; // all gaits share one stride clock
    }
    mixer.update(step); if (hold) sitter.apply(hold); if (rag && rag.blend(step)) { motion!.rag = null; limp.current = null; } if (layer && motion && !motion.rag && away < 30) { motion.time = state.clock.elapsedTime; layer.apply(step, motion); }
    const h = held.current; if (h) { const to = gripOf(weapon!, motion?.grip); h.grip += (to - h.grip) * (1 - Math.exp(-step * 9)); placeHeld(h.mesh, h.grip); }
    look.current += step; if (!motion && built.head && (anim === "idle" || anim === "talk" || anim === "sit")) { built.head.rotation.y += Math.sin(look.current * 0.45) * 0.16; built.head.rotation.x += Math.sin(look.current * 0.31) * 0.04; }
    blink.current -= dt; if (blink.current < 0) blink.current = Math.random() < 0.16 ? 0.24 : 2.2 + Math.random() * 4; if (!built.levels.length || level.current === 0) built.eyes.visible = blink.current > 0.1;
  });
  return <group ref={box}><primitive object={built.root} /></group>;
}

// ---- dressing a person ----
const SKIN_SCALE = [1.32, 1.18, 1.0, 0.86, 0.72, 0.55];
/** Appearance.hair by number, for men and for women. */
const HAIR_M = ["Hair_Buzzed", "Hair_SimpleParted", "Hair_SimpleParted", "Hair_SimpleParted", "Hair_SimpleParted", "Hair_SimpleParted"], HAIR_F = ["Hair_Buns", "Hair_Plait", "Hair_Long", "Hair_Buns", "Hair_Long", "Hair_Plait"];
/** A hair colour as the hair itself shows it. */
const hairTint = (hex: number, c: THREE.Color) => { c.setHex(hex).multiplyScalar(1.9); c.r += 0.034; c.g += 0.028; c.b += 0.025; return c; };
const tints = new Map<string, THREE.MeshStandardMaterial>();
const tinted = (key: string, base: THREE.Material, tint: (c: THREE.Color) => void) => { let m = tints.get(key); if (!m) { m = (base as THREE.MeshStandardMaterial).clone(); m.onBeforeCompile = base.onBeforeCompile; m.customProgramCacheKey = base.customProgramCacheKey; tint(m.color); tints.set(key, m); } return m; };
const shapes = new Map<string, THREE.BufferGeometry>();
const shape = (key: string, make: () => THREE.BufferGeometry) => { let g = shapes.get(key); if (!g) { g = make(); shapes.set(key, g); } return g; };
/** The body without the skin its clothes hide: same vertices, fewer triangles. */
function dressedBody(key: string, body: THREE.BufferGeometry, hidden: (x: number, y: number, z: number) => boolean) {
  return shape("skin:" + key, () => {
    const g = new THREE.BufferGeometry(), p = body.getAttribute("position"), index = body.getIndex()!, off = new Uint8Array(p.count), keep: number[] = [];
    for (const [name, a] of Object.entries(body.attributes)) g.setAttribute(name, a);
    for (let v = 0; v < p.count; v++) off[v] = hidden(p.getX(v), p.getY(v), p.getZ(v)) ? 1 : 0;
    for (let i = 0; i < index.count; i += 3) { const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2); if (!(off[a] && off[b] && off[c])) keep.push(a, b, c); }
    g.setIndex(keep); g.boundingSphere = body.boundingSphere; return g;
  });
}
const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0) => { if (rx) g.rotateX(rx); return g.translate(x, y, z); };
const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0, rx = 0) => at(new THREE.BoxGeometry(w, h, d), x, y, z, rx);
/** A thin block with rounded corners and soft edges, lying in the yz plane: `long` along z, `high` along y, `deep` along x. */
const slab = (long: number, high: number, deep: number, r: number, x: number, y: number, z: number) => { const a = long / 2 - 0.003, b = high / 2 - 0.003, q = Math.min(r, a, b), s = new THREE.Shape(); s.moveTo(-a + q, -b); s.lineTo(a - q, -b); s.quadraticCurveTo(a, -b, a, -b + q); s.lineTo(a, b - q); s.quadraticCurveTo(a, b, a - q, b); s.lineTo(-a + q, b); s.quadraticCurveTo(-a, b, -a, b - q); s.lineTo(-a, -b + q); s.quadraticCurveTo(-a, -b, -a + q, -b); const d = Math.max(0.0005, deep - 0.006), g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 5 }); g.translate(0, 0, -d / 2); g.rotateY(Math.PI / 2); return g.translate(x, y, z); };
const frames = () => shape("frames", () => { const ring = (x: number) => { const g = new THREE.TorusGeometry(0.0225, 0.0016, 6, 22); g.scale(1, 0.84, 1); return g.translate(x, 0, 0); }; return mergeGeometries([ring(-0.0325), ring(0.0325), box(0.016, 0.0024, 0.0024, 0, 0.004, 0.001), box(0.0022, 0.0032, 0.095, -0.0585, 0.004, -0.046), box(0.0022, 0.0032, 0.095, 0.0585, 0.004, -0.046)])!; });
const lenses = () => shape("lenses", () => { const lens = (x: number) => { const g = new THREE.CircleGeometry(0.0222, 22); g.scale(1, 0.84, 1); return g.translate(x, 0, 0.0004); }; return mergeGeometries([lens(-0.0325), lens(0.0325)])!; });

export function buildCharacter(app: Appearance, protagonist: boolean, outfit?: Outfit, kit?: PersonKit, /** How finely: the crowd is drawn a little coarser than Kanupriya (graphics.ts). */ detail = 1) {
  const f = app.body === "f", root = cloneSkinned(humanBody(f, detail).scene) as THREE.Group;
  const body = root.getObjectByName("Body") as THREE.SkinnedMesh, eyes = root.getObjectByName("Eyes") as THREE.SkinnedMesh, brows = root.getObjectByName("Eyebrows") as THREE.SkinnedMesh, figure = body.parent!, skeleton = body.skeleton;
  const hairColour = HAIR_COLORS[app.hairColor] ?? 0x1a1a1a, skin = tinted("skin" + app.skin + f + (detail >= 0.5) + hairColour, body.material as THREE.Material, c => c.setScalar(SKIN_SCALE[app.skin] ?? 1)); skin.userData.roots ??= hairTint(hairColour, new THREE.Color()).multiplyScalar(0.42); skin.userData.female = f;
  body.material = skin; body.castShadow = true; body.receiveShadow = true;
  for (const m of [eyes, brows]) m.bind(skeleton, body.bindMatrix); // one skeleton to update, not three
  const wear = (geo: THREE.BufferGeometry, mat: THREE.Material, cast = protagonist) => { const m = new THREE.SkinnedMesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; figure.add(m); m.bind(skeleton, body.bindMatrix); };
  /** Fix something rigid to a bone, at a position given in the standing figure's own coordinates. */
  const attach = (bone: string, obj: THREE.Object3D, x: number, y: number, z: number) => { const i = skeleton.bones.findIndex(b => b.name === bone); if (i < 0) return; obj.position.set(x, y, z); obj.updateMatrix(); obj.matrix.premultiply(skeleton.boneInverses[i]).decompose(obj.position, obj.quaternion, obj.scale); skeleton.bones[i].add(obj); };

  // hair, beard and moustache in one colour
  const style = (f ? HAIR_F : HAIR_M)[app.hair] ?? (f ? "Hair_Long" : "Hair_SimpleParted");
  for (const name of [style, ...(!f && (kit?.beard || app.hair === 3) ? ["Hair_Beard"] : []), ...(!f && kit?.moustache ? ["Hair_Moustache"] : [])]) {
    const grown = humanHair(name, detail).scene.getObjectByName(name) as THREE.SkinnedMesh;
    wear(grown.geometry, tinted("hair" + hairColour, grown.material as THREE.Material, c => { hairTint(hairColour, c); }));
  }

  // Kanupriya wears her wardrobe (economy catalogue); everyone else is dressed by their kit or their appearance
  const own = (id?: string) => (protagonist && id ? item(id)?.clothing : undefined), pt = own(outfit?.top), pb = own(outfit?.bottom), ps = own(outfit?.shoes), acc = own(outfit?.acc)?.cut;
  const top: TopCut = protagonist ? (pt?.cut === "jacket" || pt?.cut === "tee" || pt?.cut === "shirt" ? pt.cut : f ? "kurti" : "shirt") : kit?.cut ?? (app.top === 7 ? "jacket" : app.top === 6 ? "tee" : f ? "kurti" : app.top === 5 ? "kurta" : "shirt");
  const legs: BottomCut = protagonist ? (pb?.cut === "palazzo" || pb?.cut === "cargo" ? pb.cut : "jeans") : kit?.legs ?? (f ? "leggings" : top === "kurta" ? "salwar" : "jeans");
  const topColour = pt?.color ?? (protagonist ? 0x1f6f78 : kit?.top ?? TOPS[app.top] ?? 0xc8102e), legColour = pb?.color ?? (protagonist ? 0x2b4f7e : kit?.bottom ?? BOTTOMS[app.bottom] ?? 0x1c1d22), shoeColour = ps?.color ?? (protagonist ? 0xf2f0ea : kit?.shoes ?? SHOES[app.shoes] ?? 0x111111);
  const weave: Weave = protagonist ? (top === "jacket" ? (pt?.color === 0x2a2220 ? "leather" : "denim") : top === "tee" ? "knit" : top === "kurti" ? "print" : "plain") : kit?.weave ?? (top === "jacket" ? "leather" : "plain");
  const saree = legs === "saree"; body.geometry = dressedBody([f, detail, top].join(), body.geometry, hides(top, f));
  wear(topGeometry(top, f, detail), cloth(saree ? kit?.dupatta ?? 0x5a1f2e : topColour, saree ? "plain" : weave), true);
  wear(bottomGeometry(legs, f, detail), cloth(saree ? topColour : legColour, saree ? "silk" : legs === "jeans" && !kit?.uniform ? "denim" : legs === "leggings" ? "knit" : "plain"), true);
  const shoes: ShoeCut = ps?.cut === "boots" ? "boots" : ps?.cut === "juttis" || (!protagonist && (f || top === "kurta")) ? "juttis" : "std"; wear(shoeGeometry(shoes, detail), cloth(shoeColour, protagonist && shoes === "std" ? "plain" : "leather"));
  if (saree) wear(bandGeometry("pallu", "blouse", f, detail), cloth(topColour, "silk")); else if (kit && kit.dupatta !== null && top === "kurti") wear(bandGeometry("dupatta", top, f, detail), cloth(kit.dupatta, "plain"));
  if (top === "tucked") wear(bandGeometry("belt", top, f, detail), cloth(0x1b1511, "leather"));

  // things carried and worn
  const shades = acc === "shades" || (!protagonist && app.accessory === 1), cap = acc === "cap" || (!protagonist && app.accessory === 2 && !kit?.uniform);
  if (shades || kit?.glasses) { const g = new THREE.Group(); g.add(new THREE.Mesh(frames(), solid(shades ? 0x0c0c0d : 0x1d1a18, 0.35, 0.3))); if (shades) g.add(new THREE.Mesh(lenses(), solid(0x0a0b0d, 0.08, 0.4))); attach("Head", g, 0, 1.685, 0.0845); }
  if (cap) { const crown = new THREE.Mesh(shape("cap", () => { const dome = new THREE.SphereGeometry(0.1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2); dome.scale(0.9, 0.86, 1.08); const peak = new THREE.CylinderGeometry(0.078, 0.082, 0.005, 20, 1, false, -Math.PI / 2, Math.PI); return mergeGeometries([dome, at(peak, 0, 0.004, 0.075, 0.12)])!; }), solid(protagonist ? 0xb3122e : kit?.bagColor ?? 0xc8102e, 0.85)); attach("Head", crown, 0, 1.738, -0.012); }
  if (f && kit?.bindi) attach("Head", new THREE.Mesh(shape("bindi", () => new THREE.SphereGeometry(0.0042, 10, 8)), solid(0xa81028, 0.4)), 0, 1.7125, 0.0818);
  if (!protagonist && app.accessory === 3 && !f) attach("neck_01", new THREE.Mesh(shape("gamcha", () => { const g = new THREE.TorusGeometry(0.083, 0.021, 10, 28); g.scale(1, 1, 1.25); g.rotateX(Math.PI / 2 - 0.28); return g; }), solid(kit?.uniform ? 0xc9372c : 0xe8b04b, 0.95)), 0, 1.522, -0.004);
  if (kit?.uniform === "police") {
    attach("Head", new THREE.Mesh(shape("police-cap", () => mergeGeometries([at(new THREE.CylinderGeometry(0.094, 0.092, 0.045, 24), 0, 0, 0), at(new THREE.CylinderGeometry(0.118, 0.094, 0.036, 24), 0, 0.04, 0), box(0.14, 0.006, 0.075, 0, -0.022, 0.108, 0.3)])!), solid(0x4d4a36, 0.8)), 0, 1.765, -0.012);
    attach("Head", new THREE.Mesh(shape("police-badge", () => new THREE.BoxGeometry(0.026, 0.028, 0.006)), solid(0xc9a227, 0.3, 0.8)), 0, 1.79, 0.09);
  }
  if (protagonist) {
    // small gold jhumkas, a tiny bindi, and thin bangles that ride just above the wrist
    attach("Head", new THREE.Mesh(shape("jhumka", () => { const one = (s: number) => [at(new THREE.SphereGeometry(0.0034, 10, 8), s * 0.0785, 0.002, 0.001), at(new THREE.TorusGeometry(0.0034, 0.0007, 6, 14), s * 0.0785, -0.0035, 0.001), (() => { const g = new THREE.LatheGeometry([[0.0004, 0.011], [0.0036, 0.0102], [0.0068, 0.006], [0.0078, 0.001], [0.0084, 0], [0.0072, 0.0006], [0.0004, 0.0085]].map(p => new THREE.Vector2(p[0], p[1])), 18); return at(g, s * 0.0785, -0.0185, 0.001); })(), ...Array.from({ length: 8 }, (_, i) => at(new THREE.SphereGeometry(0.0011, 6, 5), s * 0.0785 + 0.0078 * Math.cos((i * Math.PI) / 4), -0.0198, 0.001 + 0.0078 * Math.sin((i * Math.PI) / 4)))]; return mergeGeometries([...one(1), ...one(-1)].map(g => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!/position|normal|uv/.test(k)) n.deleteAttribute(k); return n; }))!; }), solid(0xd6a02c, 0.24, 0.92)), 0, 1.6545, -0.004);
    attach("Head", new THREE.Mesh(shape("bindi", () => new THREE.SphereGeometry(0.0042, 10, 8)), solid(0x8a1224, 0.4)), 0, 1.7125, 0.0818);
    for (const s of [1, -1]) attach(s > 0 ? "lowerarm_l" : "lowerarm_r", new THREE.Mesh(shape("bangles" + s, () => mergeGeometries([0, 1, 2, 3].map(i => { const g = new THREE.TorusGeometry(0.0305 - i * 0.0002, i === 1 ? 0.0021 : 0.0013, 7, 30); g.rotateY(Math.PI / 2); g.rotateZ(-s * Math.PI / 4); return at(g, -s * i * 0.0036, i * 0.0036, 0); }))!), solid(s > 0 ? 0xd6a02c : 0xb8323a, 0.26, s > 0 ? 0.92 : 0.35)), s * (0.165 + 0.7071 * 0.488), 1.44 - 0.7071 * 0.488, -0.01);
    // video journalist: camera bag on a cross-body strap
    wear(bandGeometry("strap", top, f, detail), cloth(0x3b2a1e, "leather"));
    const bag = new THREE.Group(); bag.add(new THREE.Mesh(shape("camera-bag", () => mergeGeometries([slab(0.2, 0.145, 0.062, 0.022, 0, 0, 0), slab(0.13, 0.075, 0.02, 0.014, 0.036, -0.026, 0)])!), solid(0x2b2019, 0.62)), new THREE.Mesh(shape("camera-bag-flap", () => mergeGeometries([slab(0.206, 0.096, 0.012, 0.024, 0.036, 0.03, 0), slab(0.202, 0.012, 0.07, 0.005, 0.002, 0.076, 0), slab(0.022, 0.07, 0.006, 0.004, 0.0445, -0.004, 0.058), slab(0.022, 0.07, 0.006, 0.004, 0.0445, -0.004, -0.058)])!), solid(0x4a3323, 0.5)), new THREE.Mesh(shape("camera-bag-metal", () => mergeGeometries([slab(0.026, 0.016, 0.004, 0.003, 0.049, -0.03, 0.058), slab(0.026, 0.016, 0.004, 0.003, 0.049, -0.03, -0.058), slab(0.014, 0.022, 0.008, 0.004, 0, 0.08, 0.1), slab(0.014, 0.022, 0.008, 0.004, 0, 0.08, -0.1)])!), solid(0xb79a62, 0.3, 0.9))); bag.scale.x = -1; bag.children.forEach(o => { o.castShadow = true; });
    attach("pelvis", bag, -0.236, 0.925, 0.02);
  }
  if (kit?.bag === "backpack") { wear(bandGeometry("straps", top, f, detail), cloth(kit.bagColor, "plain")); attach("spine_03", new THREE.Mesh(shape("backpack", () => mergeGeometries([new THREE.BoxGeometry(0.28, 0.38, 0.13, 3, 3, 2), box(0.21, 0.16, 0.045, 0, -0.08, -0.08), box(0.06, 0.025, 0.02, 0, 0.2, 0.03)])!), solid(kit.bagColor, 0.85)), 0, 1.23, -0.205); }
  if (kit?.bag === "jhola") { wear(bandGeometry("strap", top, f, detail), cloth(kit.bagColor, "plain")); attach("pelvis", new THREE.Mesh(shape("jhola", () => mergeGeometries([new THREE.BoxGeometry(0.07, 0.27, 0.25, 1, 2, 2), box(0.076, 0.07, 0.255, 0, 0.1, 0)])!), solid(kit.bagColor, 0.92)), -0.24, 0.85, 0); }
  if (kit?.bag === "thaila") root.getObjectByName("hand_l")?.add(new THREE.Mesh(shape("thaila", () => mergeGeometries([box(0.09, 0.26, 0.24, 0, 0.3, 0), box(0.01, 0.12, 0.01, 0, 0.12, 0.07), box(0.01, 0.12, 0.01, 0, 0.12, -0.07)])!), solid(kit.bagColor, 0.9)));
  if (kit) root.scale.set(kit.build * kit.height, kit.height, kit.build * kit.height);
  /** Everything heavy is shared; only the skeleton's own texture belongs to this person. */
  return { root, eyes, head: root.getObjectByName("Head"), dispose: () => skeleton.dispose() };
}
