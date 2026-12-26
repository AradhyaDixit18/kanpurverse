"use client";
/** NPC pedestrians & shopkeepers: path-following, player-facing when near, idle barks with subtitles. */
import { barkGate, timely } from "./barks";
import { renderWorldTime } from "./syncedClock";
import { useMemo, useRef, useState, useEffect } from "react";
import { RigidBody, CapsuleCollider, useBeforePhysicsStep, interactionGroups } from "@react-three/rapier";
import { HitReaction, drivenCar, PEOPLE_GROUP } from "./vehicleHits";
import { Crowd, personStruck, ThrownOut } from "./Crowd";
import { Throng } from "./Throng";
import type { EnemyState } from "./combatRuntime";
import { folk, frightAt } from "./folk";
import { Ragdoll } from "./ragdoll";
import type { BodyCues } from "./bodyCues";
import { habitOf, seedOf, standsAs } from "./habits";
import { mannerOf } from "./manner";
import { ANSWERS, hello } from "./refs";
import { runtime } from "./playerStatus";
import { oneOf } from "./streetFolk";
import { wrap } from "./footwork";
import { sfx } from "../audio/sfx";
const PEOPLE_GROUPS = interactionGroups(PEOPLE_GROUP);
import { usePedestrianBody } from "./usePedestrianBody";
import { CHARACTER } from "./characterPhysics";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { besideHer, NPCS, seasonFromMonth, type NpcDef, type AnimState, type DialogueLine } from "@kanpurverse/shared";
import { weatherNow } from "./weather";
import { nightFactor } from "./NightLights";
import { Avatar } from "./Avatar";
import { playerPos } from "./Player";
import { useStore, useGraphics } from "../state/store";
import { useDialogueLines } from "./dialogueData";
import { speak } from "../audio/voice";

import { streetRuntime } from "./streetRuntime";
import { npcPositions } from "./refs";
import { npcLook, passers, stallLook, type Look } from "./cast";
import { streetStalls, stallPeople, type StallPerson } from "./propPlacement";
export { npcPositions };

export function NPCs() { const crowd = useGraphics().crowd, people = useMemo(() => passers(crowd), [crowd]), along = useStore(s => besideHer(s.mission?.def, s.mission?.index ?? 0)); return <>{NPCS.map(n => n.id !== along && <NPC key={n.id} def={n} />)}<Throng people={people} /><Crowd people={people} /><ThrownOut /><StallPeople max={crowd > 20 ? 14 : crowd > 12 ? 9 : 5} /></>; }

/** Vendors behind the nearest stalls and the odd customer in front of them: standing people, so each is one fixed capsule. */
function StallPeople({ max }: { max: number }) {
  const [people, setPeople] = useState<(StallPerson & Look & { anim: AnimState })[]>([]); const seen = useRef({ version: -1, x: 1e9, z: 1e9, at: 0 });
  useFrame(({ clock }) => { const s = seen.current; if (clock.elapsedTime < s.at) return; s.at = clock.elapsedTime + 0.5;
    if (s.version === streetStalls.version && Math.hypot(playerPos.x - s.x, playerPos.z - s.z) < 18) return; seen.current = { version: streetStalls.version, x: playerPos.x, z: playerPos.z, at: s.at };
    const near = streetStalls.list.map((st, i) => ({ st, i, d: Math.hypot(st.p[0] - playerPos.x, st.p[1] - playerPos.z) })).filter(o => o.d < 95 && o.st.kind !== "rickshaw" && o.st.kind !== "cycle").sort((a, b) => a.d - b.d).slice(0, max);
    // seeded by where the stall stands, so the same vendor is at the same stall whenever the list is rebuilt
    setPeople(near.flatMap(({ st }) => { const seed = Math.abs(Math.round(st.p[0] * 13 + st.p[1] * 7)); return stallPeople(st, seed).map(p => ({ ...p, ...stallLook(p.role === "vendor" ? "vendor" : "customer", p.seed), anim: (p.role === "customer" && p.seed % 4 < 2 ? "talk" : "idle") as AnimState })); })); });
  return <>{people.map(p => <Keeper key={`${p.role}:${p.x.toFixed(1)}:${p.z.toFixed(1)}`} p={p} />)}</>;
}
let acts = 700000;
/** One of them: stands there all day, ducks when there is shooting, and can be hurt like anybody else. */
function Keeper({ p }: { p: StallPerson & Look & { anim: AnimState } }) {
  const id = `stall:${p.x.toFixed(1)}:${p.z.toFixed(1)}`, cues = useMemo<BodyCues>(() => ({ speed: 0 }), []), me = useMemo<EnemyState>(() => ({ id, mission: "", pos: new THREE.Vector3(p.x, 0, p.z), health: 42, stunUntil: 0, knockedAt: 0, hitAt: 0, attackAt: 0, yaw: p.yaw, blows: 0, side: "folk", tall: p.kit.height, purse: p.role === "vendor" ? 180 + (p.seed % 7) * 40 : 60 }), [id, p]), [down, setDown] = useState(false), mind = useRef({ seen: 0, duck: 0 });
  useEffect(() => { folk.set(id, me); return () => { folk.delete(id); }; }, [id, me]);
  useBeforePhysicsStep(world => {
    const q = mind.current, dt = world.timestep; if ((me.blows ?? 0) !== q.seen) { q.seen = me.blows ?? 0; const [hx, hz] = me.from ?? [0, 1], v = Math.min(12, me.thrown ?? 2.5), how = me.how ?? {};
      if (me.knockedAt) { if (!down) { setDown(true); cues.act = null; cues.gone = true; cues.rag = new Ragdoll({ x: hx * v * 0.6, y: how.lift ?? 0.4, z: hz * v * 0.6, tumble: how.kind === "shot" ? 0.8 : 2, at: how.head ? 1.6 : 1.25, hit: 1.2 }); sfx.scream(p.x, p.z, p.app.body === "f"); } else cues.rag?.kick({ x: hx * v * 0.5, y: how.lift ?? 0.5, z: hz * v * 0.5 }); }
      else { const side = wrap(Math.atan2(-hx, -hz) - p.yaw); cues.act = { id: ++acts, clip: Math.abs(side) < 0.75 ? "Hit_Chest" : side > 0 ? "Hit_Left" : "Hit_Right", rate: 1.05, full: true, blend: 0.03 }; q.duck = 0.5; } }
    if (down) return; const fright = frightAt(p.x, p.z); if (fright && q.duck <= 0) { q.duck = 6; cues.act = { id: ++acts, clip: p.seed % 3 ? "Cower_Loop" : "Hands_Up_Loop", rate: 1, hold: true, full: true, blend: 0.25 }; } if (q.duck > 0) { q.duck -= dt; if (q.duck <= 0) { if (me.health < 42 && me.health > 0 && !/Cower/.test(cues.act?.clip ?? "")) { q.duck = 7; cues.act = { id: ++acts, clip: "Cower_Loop", rate: 1, hold: true, full: true, blend: 0.25 }; } else cues.act = null; } }
  });
  return <group>{!down && <RigidBody type="fixed" colliders={false} position={[p.x, CHARACTER.feetOffset, p.z]}><CapsuleCollider args={[CHARACTER.halfHeight, CHARACTER.radius]} /></RigidBody>}<group position={[p.x, 0, p.z]} rotation={[0, p.yaw, 0]}><Avatar appearance={p.app} anim={p.anim} kit={p.kit} motion={cues} /></group></group>;
}

function NPC({ def }: { def: NpcDef }) {
  const g = useRef<THREE.Group>(null); const idx = useRef(1); const [anim, setAnim] = useState<AnimState>("idle"); const barkAt = useRef(performance.now() + 8000 + Math.random() * 15000);
  const { app, kit } = useMemo(() => npcLook(def), [def]);
  const pos = useRef(new THREE.Vector3(def.path[0][0], 0, def.path[0][1])); const lines = useDialogueLines();
  const lastBump = useRef(0); const greetAt = useRef(-99999); const blocked = useRef(0); const hit = useRef(new HitReaction()), cross = useRef({ seen: 0, until: 0, said: -99999 }), seed = seedOf(def.id), manners = useRef({ hi: hello.at, line: "", n: 0, reply: "", replyAt: 0, round: 0, busy: 0 });
  const cues = useMemo<BodyCues>(() => ({ speed: 0, habit: habitOf({ app, kit }, seed) }), [app, kit, seed]);
  /** The people of the story can be struck, and mind it, but they do not die. */
  const me = useMemo<EnemyState>(() => ({ id: "npc:" + def.id, mission: "", pos: new THREE.Vector3(def.path[0][0], 0, def.path[0][1]), health: 999, stunUntil: 0, knockedAt: 0, hitAt: 0, attackAt: 0, yaw: 0, blows: 0, side: "folk", safe: true }), [def]); useEffect(() => () => { folk.delete(me.id); }, [me]);
  const motion=usePedestrianBody([def.path[0][0],0,def.path[0][1]]);
  useEffect(() => { npcPositions.set(def.id, { x: pos.current.x, z: pos.current.z }); return () => { npcPositions.set(def.id, { x: 1e6, z: 1e6 }); }; }, [def.id]); // gone with her: nobody to talk to there

  useBeforePhysicsStep(() => {
    const dt=motion.world.timestep; let walking=false;
    const p = pos.current; const dPlayer = Math.hypot(playerPos.x - p.x, playerPos.z - p.z); const s = useStore.getState();
    const active=dPlayer<110; motion.enable(active); if (active) { folk.set(me.id, me); me.pos.copy(p); } else { folk.delete(me.id); return; }
    { const c = cross.current, now = performance.now(); if ((me.blows ?? 0) !== c.seen) { c.seen = me.blows ?? 0; c.until = now + 520; if (now - c.said > 6000) { c.said = now; const en = s.settings.lang === "english"; void speak({ id: "npc.struck", npc: def.id, text: en ? ["Have you lost your mind?", "Stop that, didi!", "Is this how you treat your own people?"][def.appearanceSeed % 3] : ["अरे, पगला गई हो का?", "रुक जाओ दीदी, ई का कर रही हो!", "अपने ही लोगन पे हाथ उठाओगी?"][def.appearanceSeed % 3], category: "reaction", emotion: "annoyed" }, def.id); } } if (now < c.until) { if (anim !== "hit") setAnim("hit"); return; } }
    { const r = hit.current.step(p.x, p.z, dt, drivenCar()); if (r.struck) personStruck();
      if (g.current) { g.current.rotation.order = "YXZ"; g.current.rotation.x = -Math.PI / 2 * 0.97 * r.lie; }
      if (r.busy) { p.x += r.dx; p.z += r.dz; if (r.facing !== null && g.current) g.current.rotation.y = r.facing; motion.resolve(p); npcPositions.set(def.id, { x: p.x, z: p.z }); if (g.current) g.current.position.copy(p); const want: AnimState = r.lie > 0 ? "idle" : "walk"; if (anim !== want) setAnim(want); return; } }
    const line = s.cutscene?.lines[s.cutscene.i], talking = s.dialogue?.npc === def.id || (!!line && line.speaker === def.name && dPlayer < 9), clock = performance.now(), M = manners.current, gesture = (clip: string, hold = false) => { cues.act = { id: ++acts, clip, rate: 1, hold, blend: 0.2 }; };
    // eyes on her when she is about, hands that go with the words, and an answer when she greets them
    { const off = wrap(Math.atan2(playerPos.x - p.x, playerPos.z - p.z) - (g.current?.rotation.y ?? 0)); cues.look = dPlayer < 9 && Math.abs(off) < 1.9 ? { yaw: off, pitch: 0, weight: 0.85 } : undefined; cues.speed = 0;
      const said = line && line.speaker === def.name ? line.hi : ""; if (said !== M.line) { M.line = said; if (said) { const m = mannerOf(said, ++M.n); cues.idle = m.loop; if (m.act) gesture(m.act); } } if (!said) cues.idle = s.dialogue?.npc === def.id ? undefined : line && dPlayer < 9 ? "Listen_Loop" : standsAs(def.id, clock / 1000, seed);
      if (hello.at !== M.hi) { M.hi = hello.at; if (hello.kind && !talking && dPlayer < 7 && clock - hello.at < 900) { const [clip, secs] = oneOf(ANSWERS[hello.kind], Math.random()); M.reply = clip; M.replyAt = clock + 350 + Math.random() * 600; M.round = (secs ?? 0) * 1000; greetAt.current = clock; } } if (M.reply && clock > M.replyAt) { gesture(M.reply, M.round > 0); M.busy = M.round > 0 ? clock + M.round : 0; M.reply = ""; } if (M.busy && clock > M.busy) { M.busy = 0; cues.act = null; } }
    const face = (yaw: number) => { if (!g.current) return; let d = yaw - g.current.rotation.y; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; g.current.rotation.y += d * (1 - Math.exp(-dt * 8)); };
    const mood = streetRuntime.moods.get(def.id); const reacting = !!mood && performance.now() < mood.until;
    if (runtime.party && !talking) { cues.idle = undefined; face(Math.atan2(playerPos.x - p.x, playerPos.z - p.z)); if (anim !== "dance") setAnim("dance");
    } else if (reacting && mood.leaving) {
      const away = new THREE.Vector2(p.x-playerPos.x,p.z-playerPos.z).normalize(); p.x += away.x * dt * 1.4; p.z += away.y * dt * 1.4; cues.speed = 1.4; face(Math.atan2(away.x,away.y)); if(anim!=="walk")setAnim("walk");
    } else if (reacting) { face(Math.atan2(playerPos.x-p.x,playerPos.z-p.z)); const want = mood.anger > 0 ? "talk" : "laugh"; if(anim!==want)setAnim(want);
    } else if (talking || dPlayer < 5.5) { // face the player, greet with a wave once
      face(Math.atan2(playerPos.x - p.x, playerPos.z - p.z));
      const want: AnimState = talking && !M.line ? "talk" : "idle";
      if (!talking && dPlayer < 4.8 && clock - greetAt.current > 24000) { greetAt.current = clock; gesture(def.role !== "pedestrian" || / ji$/.test(def.name) ? "Namaste" : "Interact"); }
      if (anim !== want) setAnim(want);
      if (dPlayer < 0.9 && performance.now() - lastBump.current > 6000 && !talking && s.settings.subtitles) { lastBump.current = performance.now(); const l = pick(lines, "any", "reaction"); if (l) speak(l, def.id); }
    } else if (def.speed > 0 && def.path.length > 1) {
      const t = def.path[idx.current]; const dx = t[0] - p.x, dz = t[1] - p.z; const d = Math.hypot(dx, dz);
      if (d < 0.5) idx.current = (idx.current + 1) % def.path.length; else { walking=true; cues.speed = def.speed; p.x += dx / d * def.speed * dt; p.z += dz / d * def.speed * dt; face(Math.atan2(dx, dz)); }

    } else { const fid = Math.floor(performance.now() / 9000 + def.appearanceSeed) % 7 === 0 && (performance.now() % 9000) < 2200 ? "laugh" : "idle"; if (anim !== fid) setAnim(fid); }
    const moved=motion.resolve(p);npcPositions.set(def.id,{x:p.x,z:p.z});
    if(walking){const want=moved>.001?"walk":"idle";if(moved<=.001)cues.speed=0;if(anim!==want)setAnim(want);blocked.current=moved>.001?0:blocked.current+dt;if(blocked.current>1.2){idx.current=(idx.current+1)%def.path.length;blocked.current=0;}}
    if (g.current) g.current.position.copy(p);
    // idle barks when player is within earshot
    if (performance.now() > barkAt.current) { barkAt.current = performance.now() + 20000 + Math.random() * 25000; if (dPlayer < 14 && !s.dialogue && s.settings.subtitles && barkGate.open(performance.now())) { const l = pick(lines, def.id, "idle") ?? pick(lines, "any", "idle"); if (l) { barkGate.said(l.id, performance.now()); speak(l, def.id); } } }
  });
  const label = useStore(s => s.settings.lang === "english" ? def.name : def.nameHi);
  return <><RigidBody ref={motion.body} type="kinematicPosition" colliders={false} position={motion.pose}><CapsuleCollider args={[CHARACTER.halfHeight,CHARACTER.radius]} collisionGroups={PEOPLE_GROUPS}/></RigidBody><group ref={g} position={[def.path[0][0],0,def.path[0][1]]}><Avatar appearance={app} anim={anim} speed={def.speed || undefined} name={label} nameColor={def.role === "guide" ? "#ffd23f" : "#cfd3da"} kit={kit} motion={cues} /></group></>;
}
/** Nobody grumbles about the heat in the rain, or in January. */
function sensible(l: DialogueLine) { if (!timely(l.id, (renderWorldTime.v % 1) * 24)) return false; if (!l.id.startsWith("any.idle_")) return true; const set = useStore.getState().settings.season, season = !set || set === "auto" ? seasonFromMonth(new Date().getMonth()) : set, wet = weatherNow.rain > 0.2; return l.id === "any.idle_rain" ? wet : l.id === "any.idle_weather" ? !wet && season !== "winter" && nightFactor() < 0.2 : l.id === "any.idle_cold" ? !wet && season === "winter" : true; }
function pick(lines: DialogueLine[], npc: string, cat: DialogueLine["category"]) { const pool = barkGate.fresh(lines.filter(l => l.category === cat && l.npc === npc && sensible(l))); return pool.length ? pool[Math.floor(Math.random() * pool.length)] : undefined; }
