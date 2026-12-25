"use client";
/**
 * People on screen: Kanupriya, named characters and the crowd. Everything is generated in code: bodies, faces and hair in
 * proceduralHuman.ts, clothes in proceduralClothes.ts, and every movement is computed there too. Geometry and materials
 * are shared between people; a person owns only a skeleton and a mixer.
 *
 * Walking and running blend the two nearest gaits in step, at a cadence set by the real ground speed, so planted feet
 * stay planted at any pace. Every other state cross-fades between clips.
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { item, type Appearance, type AnimState, type Hold, type Outfit } from "@kanpurverse/shared";
import { HAIR_COLORS, TOPS, BOTTOMS, SHOES } from "./avatarPalette";
import type { PersonKit } from "./peopleKit";
import { GAITS, humanBody, humanClips, humanHair } from "./proceduralHuman";
import { Sitter } from "./seating";
import { bandGeometry, bottomGeometry, cloth, hides, shoeGeometry, solid, topGeometry, type BottomCut, type ShoeCut, type TopCut, type Weave } from "./proceduralClothes";

/** What a seated person is sitting on, which decides the driving pose. */
export type Ride = "car" | "bike" | "boat" | "oars";

/** Gameplay state to clip. Walking and running blend by speed instead (see locomotion); their entry here names the main gait. */
export function clipFor(anim: AnimState, ride: Ride = "car"): { clip: string; timeScale: number; once?: boolean } {
  switch (anim) {
    case "walk": return { clip: "Walk_Loop", timeScale: 1 };
    case "run": return { clip: "Run_Loop", timeScale: 1 };
    case "sprint": return { clip: "Sprint_Loop", timeScale: 1 };
    case "jump": return { clip: "Jump_Loop", timeScale: 1 };
    case "fall": return { clip: "Jump_Loop", timeScale: 0.8 };
    case "sit": return { clip: "Sitting_Idle_Loop", timeScale: 1 };
    case "drive": return { clip: ride === "bike" ? "Riding_Loop" : ride === "boat" ? "Rowing_Loop" : ride === "oars" ? "Sitting_Idle_Loop" : "Driving_Loop", timeScale: 1 };
    case "dance": case "celebrate": return { clip: "Dance_Loop", timeScale: 1 };
    case "talk": case "laugh": case "spit": return { clip: "Idle_Talking_Loop", timeScale: 1 };
    case "wave": case "highfive": return { clip: "Interact", timeScale: 1 };
    case "punch": return { clip: "Punch_Cross", timeScale: 1.3 };
    case "swing": return { clip: "Sword_Attack", timeScale: 1.4 };
    case "shoot": return { clip: "Pistol_Shoot", timeScale: 1.2 };
    case "aim": return { clip: "Pistol_Idle_Loop", timeScale: 1 };
    case "hit": return { clip: "Hit_Chest", timeScale: 1.2 };
    case "knockdown": return { clip: "Death01", timeScale: 1, once: true };
    case "stunned": return { clip: "Hit_Head", timeScale: 0.5 };
    case "packet": case "openpacket": case "consume": return { clip: "PickUp_Table", timeScale: 1 };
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

export interface HumanProps {
  appearance: Appearance; anim: AnimState; speed?: number; protagonist?: boolean; outfit?: Outfit; weapon?: string; kit?: PersonKit;
  /** Live ground speed, read every frame (the player accelerates and brakes, so a fixed number is not enough). */
  motion?: { speed: number };
  ride?: Ride;
  /** In a seat: what the hands and feet are on. */
  hold?: Hold;
}
const want = new Map<string, number>(); // scratch, reused by every person each frame
export function HumanAvatar({ appearance, anim, speed, protagonist, outfit, weapon, kit, motion, ride, hold }: HumanProps) {
  const key = JSON.stringify([appearance, protagonist ? outfit ?? {} : null, kit ?? null]);
  const built = useMemo(() => buildCharacter(appearance, !!protagonist, outfit, protagonist ? undefined : kit), // eslint-disable-next-line react-hooks/exhaustive-deps
    [key]);
  const mixer = useMemo(() => new THREE.AnimationMixer(built.root), [built]), sitter = useMemo(() => new Sitter(built.root), [built]);
  const playing = useRef(new Map<string, { action: THREE.AnimationAction; weight: number }>());
  const phase = useRef(Math.random()), look = useRef(Math.random() * 10), blink = useRef(1.5 + Math.random() * 4);
  // A rebuilt person (new outfit or appearance) has a fresh mixer: forget the old actions so a pose starts at once.
  useMemo(() => { playing.current.clear(); }, [mixer]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { mixer.stopAllAction(); mixer.uncacheRoot(built.root); }, [mixer, built]);
  // Held item on the right hand; swapped without rebuilding the person.
  useEffect(() => { const hand = built.root.getObjectByName("hand_r"); if (!hand || !weapon) return; const mesh = weaponMesh(weapon); hand.add(mesh); return () => { hand.remove(mesh); }; }, [built, weapon]);

  useFrame((_, dt) => {
    const step = Math.min(dt, 0.1), moving = MOVING[anim], live = playing.current, clip = clipFor(anim, ride); want.clear();
    if (moving !== undefined) { const g = locomotion(motion?.speed ?? speed ?? moving); phase.current = (phase.current + g.cadence * step) % 1; want.set(g.a, 1 - g.mix); want.set(g.b, g.a === g.b ? 1 : g.mix); }
    else want.set(clip.clip, 1);
    const blend = live.size === 0 ? 1 : 1 - Math.exp(-step * 10);
    for (const name of want.keys()) {
      if (live.has(name)) continue;
      const source = humanClips().find(c => c.name === name); if (!source) continue;
      const action = mixer.clipAction(source); action.reset(); if (clip.once) { action.setLoop(THREE.LoopOnce, 1); action.clampWhenFinished = true; } else action.setLoop(THREE.LoopRepeat, Infinity);
      action.timeScale = GAITS[name] ? 0 : clip.timeScale; action.play(); live.set(name, { action, weight: 0 });
    }
    for (const [name, p] of live) {
      const to = want.get(name) ?? 0; p.weight += (to - p.weight) * blend;
      if (to === 0 && p.weight < 0.004) { p.action.stop(); live.delete(name); continue; }
      p.action.setEffectiveWeight(p.weight); if (GAITS[name]) p.action.time = phase.current * GAITS[name].time; // all gaits share one stride clock
    }
    mixer.update(step); if (hold) sitter.apply(hold);
    if (built.head && (anim === "idle" || anim === "talk" || anim === "sit")) { look.current += step; built.head.rotation.y += Math.sin(look.current * 0.45) * 0.22; built.head.rotation.x += Math.sin(look.current * 0.31) * 0.05; }
    blink.current -= step; if (blink.current < 0) blink.current = 2.2 + Math.random() * 4; built.eyes.visible = blink.current > 0.1;
  });
  return <primitive object={built.root} />;
}

// ---- dressing a person ----
/** The crowd is drawn a little coarser than Kanupriya. */
export const CROWD_DETAIL = 0.72;
const SKIN_SCALE = [1.32, 1.18, 1.0, 0.86, 0.72, 0.55];
const HAIR_NAMES = ["Hair_Buzzed", "Hair_SimpleParted", "Hair_Long", "Hair_Buns", "Hair_Long", "Hair_SimpleParted"];
const tints = new Map<string, THREE.MeshStandardMaterial>();
const tinted = (key: string, base: THREE.Material, tint: (c: THREE.Color) => void) => { let m = tints.get(key); if (!m) { m = (base as THREE.MeshStandardMaterial).clone(); tint(m.color); tints.set(key, m); } return m; };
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
const frames = () => shape("frames", () => { const ring = (x: number) => { const g = new THREE.TorusGeometry(0.0225, 0.0016, 6, 22); g.scale(1, 0.84, 1); return g.translate(x, 0, 0); }; return mergeGeometries([ring(-0.0325), ring(0.0325), box(0.016, 0.0024, 0.0024, 0, 0.004, 0.001), box(0.0022, 0.0032, 0.095, -0.0585, 0.004, -0.046), box(0.0022, 0.0032, 0.095, 0.0585, 0.004, -0.046)])!; });
const lenses = () => shape("lenses", () => { const lens = (x: number) => { const g = new THREE.CircleGeometry(0.0222, 22); g.scale(1, 0.84, 1); return g.translate(x, 0, 0.0004); }; return mergeGeometries([lens(-0.0325), lens(0.0325)])!; });

export function buildCharacter(app: Appearance, protagonist: boolean, outfit?: Outfit, kit?: PersonKit, detail = protagonist ? 1 : CROWD_DETAIL) {
  const f = app.body === "f", root = cloneSkinned(humanBody(f, detail).scene) as THREE.Group;
  const body = root.getObjectByName("Body") as THREE.SkinnedMesh, eyes = root.getObjectByName("Eyes") as THREE.SkinnedMesh, brows = root.getObjectByName("Eyebrows") as THREE.SkinnedMesh, figure = body.parent!, skeleton = body.skeleton;
  body.material = tinted("skin" + app.skin, body.material as THREE.Material, c => c.setScalar(SKIN_SCALE[app.skin] ?? 1)); body.castShadow = true; body.receiveShadow = true;
  for (const m of [eyes, brows]) m.bind(skeleton, body.bindMatrix); // one skeleton to update, not three
  const wear = (geo: THREE.BufferGeometry, mat: THREE.Material, cast = protagonist) => { const m = new THREE.SkinnedMesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; figure.add(m); m.bind(skeleton, body.bindMatrix); };
  /** Fix something rigid to a bone, at a position given in the standing figure's own coordinates. */
  const attach = (bone: string, obj: THREE.Object3D, x: number, y: number, z: number) => { const i = skeleton.bones.findIndex(b => b.name === bone); if (i < 0) return; obj.position.set(x, y, z); obj.updateMatrix(); obj.matrix.premultiply(skeleton.boneInverses[i]).decompose(obj.position, obj.quaternion, obj.scale); skeleton.bones[i].add(obj); };

  // hair, beard and moustache in one colour
  const hairColour = HAIR_COLORS[app.hairColor] ?? 0x1a1a1a, style = protagonist ? (f ? "Hair_Long" : app.hair === 0 ? "Hair_Buzzed" : "Hair_SimpleParted") : HAIR_NAMES[app.hair] ?? "Hair_SimpleParted";
  for (const name of [style, ...(!f && (kit?.beard || app.hair === 3) ? ["Hair_Beard"] : []), ...(!f && kit?.moustache ? ["Hair_Moustache"] : [])]) {
    const grown = humanHair(name, detail).scene.getObjectByName(name) as THREE.SkinnedMesh;
    wear(grown.geometry, tinted("hair" + hairColour, grown.material as THREE.Material, c => { c.setHex(hairColour).multiplyScalar(2.4); c.r += 0.05; c.g += 0.042; c.b += 0.038; }));
  }

  // Kanupriya wears her wardrobe (economy catalogue); everyone else is dressed by their kit or their appearance
  const own = (id?: string) => (protagonist && id ? item(id)?.clothing : undefined), pt = own(outfit?.top), pb = own(outfit?.bottom), ps = own(outfit?.shoes), acc = own(outfit?.acc)?.cut;
  const top: TopCut = protagonist ? (pt?.cut === "jacket" || pt?.cut === "tee" || pt?.cut === "shirt" ? pt.cut : "kurti") : kit?.cut ?? (app.top === 7 ? "jacket" : app.top === 6 ? "tee" : f ? "kurti" : app.top === 5 ? "kurta" : "shirt");
  const legs: BottomCut = protagonist ? (pb?.cut === "palazzo" || pb?.cut === "cargo" ? pb.cut : "jeans") : kit?.legs ?? (f ? "leggings" : top === "kurta" ? "salwar" : "jeans");
  const topColour = pt?.color ?? (protagonist ? 0x1f6f78 : kit?.top ?? TOPS[app.top] ?? 0xc8102e), legColour = pb?.color ?? (protagonist ? 0x2b4f7e : kit?.bottom ?? BOTTOMS[app.bottom] ?? 0x1c1d22), shoeColour = ps?.color ?? (protagonist ? 0xf2f0ea : kit?.shoes ?? SHOES[app.shoes] ?? 0x111111);
  const weave: Weave = protagonist ? (top === "jacket" ? (pt?.color === 0x2a2220 ? "leather" : "denim") : top === "tee" ? "knit" : top === "kurti" ? "print" : "plain") : kit?.weave ?? (top === "jacket" ? "leather" : "plain");
  const saree = legs === "saree"; body.geometry = dressedBody([f, detail, top].join(), body.geometry, hides(top, f));
  wear(topGeometry(top, f, detail), cloth(saree ? kit?.dupatta ?? 0x5a1f2e : topColour, saree ? "plain" : weave), true);
  wear(bottomGeometry(legs, f, detail), cloth(saree ? topColour : legColour, saree ? "silk" : legs === "jeans" && !kit?.uniform ? "denim" : legs === "leggings" ? "knit" : "plain"), true);
  const shoes: ShoeCut = ps?.cut === "boots" ? "boots" : ps?.cut === "juttis" || (!protagonist && (f || top === "kurta")) ? "juttis" : "std"; wear(shoeGeometry(shoes, detail), cloth(shoeColour, "leather"));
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
    // video journalist: camera bag on a cross-body strap
    wear(bandGeometry("strap", top, f, detail), cloth(0x3b2a1e, "leather"));
    attach("pelvis", new THREE.Mesh(shape("camera-bag", () => mergeGeometries([box(0.075, 0.15, 0.2), box(0.02, 0.07, 0.13, 0.044, -0.025, 0), at(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 16), 0, 0.03, 0.112, Math.PI / 2)])!), solid(0x33251b, 0.55)), -0.235, 0.93, 0.02);
  }
  if (kit?.bag === "backpack") { wear(bandGeometry("straps", top, f, detail), cloth(kit.bagColor, "plain")); attach("spine_03", new THREE.Mesh(shape("backpack", () => mergeGeometries([new THREE.BoxGeometry(0.28, 0.38, 0.13, 3, 3, 2), box(0.21, 0.16, 0.045, 0, -0.08, -0.08), box(0.06, 0.025, 0.02, 0, 0.2, 0.03)])!), solid(kit.bagColor, 0.85)), 0, 1.23, -0.205); }
  if (kit?.bag === "jhola") { wear(bandGeometry("strap", top, f, detail), cloth(kit.bagColor, "plain")); attach("pelvis", new THREE.Mesh(shape("jhola", () => mergeGeometries([new THREE.BoxGeometry(0.07, 0.27, 0.25, 1, 2, 2), box(0.076, 0.07, 0.255, 0, 0.1, 0)])!), solid(kit.bagColor, 0.92)), -0.24, 0.85, 0); }
  if (kit?.bag === "thaila") root.getObjectByName("hand_l")?.add(new THREE.Mesh(shape("thaila", () => mergeGeometries([box(0.09, 0.26, 0.24, 0, 0.3, 0), box(0.01, 0.12, 0.01, 0, 0.12, 0.07), box(0.01, 0.12, 0.01, 0, 0.12, -0.07)])!), solid(kit.bagColor, 0.9)));
  if (kit) root.scale.set(kit.build * kit.height, kit.height, kit.build * kit.height);
  return { root, eyes, head: root.getObjectByName("Head") };
}

/** Original, code-built held items. Grip at the origin; the item extends along the hand bone's +Y (toward the fingers). */
const heldCache = new Map<string, THREE.Object3D>();
export function weaponMesh(id: string): THREE.Object3D {
  let proto = heldCache.get(id);
  if (!proto) {
    const g = new THREE.Group(); const mk = (geo: THREE.BufferGeometry, color: number, p: [number, number, number], r: [number, number, number] = [0, 0, 0], metal = 0) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: metal ? 0.35 : 0.7, metalness: metal })); m.position.set(...p); m.rotation.set(...r); m.castShadow = true; g.add(m); };
    if (id === "w_lathi") mk(new THREE.CylinderGeometry(0.018, 0.022, 1.45, 8), 0xc9a861, [0, 0.45, 0]);
    else if (id === "w_bat") { mk(new THREE.CylinderGeometry(0.016, 0.018, 0.32, 8), 0x3a2a1a, [0, 0.12, 0]); mk(new THREE.BoxGeometry(0.1, 0.55, 0.04), 0xe0c58f, [0, 0.55, 0]); }
    else if (id === "w_baton") { mk(new THREE.CylinderGeometry(0.02, 0.02, 0.55, 10), 0x15161a, [0, 0.25, 0]); mk(new THREE.CylinderGeometry(0.022, 0.022, 0.05, 10), 0xf2c400, [0, 0.52, 0], [0, 0, 0], 0.4); }
    else if (id === "w_spray") { mk(new THREE.CylinderGeometry(0.022, 0.022, 0.13, 12), 0xb3122e, [0, 0.07, 0.02]); mk(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 8), 0x111111, [0, 0.15, 0.02]); }
    else if (id === "w_pellet") { mk(new THREE.BoxGeometry(0.035, 0.11, 0.03), 0x2b2b30, [0, 0.04, 0.02], [0, 0, 0], 0.3); mk(new THREE.BoxGeometry(0.035, 0.03, 0.17), 0x3a3d44, [0, 0.1, 0.08], [0, 0, 0], 0.6); mk(new THREE.BoxGeometry(0.02, 0.01, 0.03), 0xf2c400, [0, 0.12, 0.15]); }
    heldCache.set(id, g); proto = g;
  }
  return proto.clone();
}
