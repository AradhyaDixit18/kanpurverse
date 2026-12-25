"use client";
/**
 * The fair: the big stage and its screen at Parmat Ghat, the balloon stall and the cricket behind the sweet shop, all there to look at on any
 * day; and what happens when the story or a dare gets her to step up.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import * as THREE from "three";
import type { AnimState } from "@kanpurverse/shared";
import { useStore, tl } from "../state/store";
import { sfx } from "../audio/sfx";
import { chatter } from "../audio/chatter";
import { balloonStall, brickWicket, halogenPole, melaStage, screenSheets, SCREEN, STALL } from "./goods";
import { modelMaterial } from "./mesher";
import { Standing } from "./Standing";
import { mark } from "./combatRuntime";
import { camYaw, input } from "./input";
import { party, playerMotion } from "./refs";
import { shoulderCamera } from "./playerCamera";
import { stage } from "./stage";
import { gapTo, halted, Person } from "./stageKit";
import { bowl, bowled, flight, judgeShot, newScore, result, roll, RUNS, strike, SWING, type Ball } from "./streetCricket";
import type { BodyCues } from "./bodyCues";
import type { Doing } from "./Stage";
import { isTouch } from "../ui/phone";
import { nightFactor } from "./NightLights";
import { useLamp } from "./lampPool";

type V3 = [number, number, number];
/** The stage stands at the east end of the ghat's promenade and looks along it. */
export const MELA = { x: -284, y: 1.6, z: -1911, yaw: Math.atan2(-0.86, -0.51) } as const;
/** Front turned west, so the evening sun is behind whoever plays; clear of the parked cars. */
export const FAIR = { x: 566, z: -246, yaw: -Math.PI / 2 } as const;
/** The batter's end of the pitch; the bowler comes in from the east. */
export const PITCH = { x: 525, z: -262, yaw: Math.PI / 2 } as const;
/** From a frame turned by `yaw` at (x, z) to the world. */
const from = (o: { x: number; z: number; yaw: number }, lx: number, lz: number): [number, number] => [o.x + lx * Math.cos(o.yaw) + lz * Math.sin(o.yaw), o.z - lx * Math.sin(o.yaw) + lz * Math.cos(o.yaw)];

/** Seen from this far (m); past it nothing of the fair is drawn or solid. */
const REACH = 260;
function Near({ at, reach = REACH, children }: { at: { x: number; z: number }; reach?: number; children: React.ReactNode }) { const [on, setOn] = useState(false), t = useRef(0); useFrame(({ clock }) => { if (clock.elapsedTime < t.current) return; t.current = clock.elapsedTime + 0.4; const d = gapTo(at.x, at.z), want = d < (on ? reach * 1.1 : reach); if (want !== on) setOn(want); }); return on ? <>{children}</> : null; }
export function Fairground() {
  const task = useStore(s => s.mission?.def.id), busy = task === "gali_cricket" || task === "mela_nishana";
  return <><Near at={MELA}><MelaStage /></Near><Near at={FAIR} reach={170}><StallStand playing={task === "mela_nishana"} /><Pitch playing={task === "gali_cricket"} />{!busy && <Net />}</Near></>;
}

let pictures: { sheets: THREE.CanvasTexture[]; mat: THREE.MeshBasicMaterial } | null = null;
const board = () => { if (!pictures) { const sheets = screenSheets(); pictures = { sheets, mat: new THREE.MeshBasicMaterial({ map: sheets[0], toneMapped: false }) }; pictures.mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\n { vec2 g = fract(vMapUv * vec2(256.0, 144.0)); float led = smoothstep(0.0, 0.25, g.x) * smoothstep(0.0, 0.25, g.y); diffuseColor.rgb *= mix(1.0, 0.55 + 0.6 * led, 0.55); }"); }; } return pictures; };
const CROWD: { who: string; x: number; z: number; anim: AnimState }[] = [["fare", 1.4, 6.4], ["stall", -1.8, 6.9], ["porter", 0.2, 7.6], ["brother", 3, 7.8], ["bowler", -3.2, 7.9], ["fielder", -0.9, 8.8], ["keeper", 2, 9.2], ["boy", -2.4, 9.6]].map(([who, x, z]) => ({ who: who as string, x: x as number, z: z as number, anim: "idle" as AnimState }));
function MelaStage() {
  const finale = useStore(s => s.mission?.def.id === "story_08_finale"), index = useStore(s => s.mission?.index ?? 0), won = useStore(s => !!s.profile?.missionsCompleted.includes("story_08_finale")), [mood, setMood] = useState<AnimState>("idle"), p = board(), since = useRef(0), shown = useRef(-1);
  const outro = useStore(s => !!s.cutscene && s.cutscene.then === "credits"), [festive, setFestive] = useState(false), playing = (finale && index >= 5) || outro || festive; useEffect(() => { if (playing) { since.current = 0; sfx.cheer(1.2); setMood("celebrate"); } else setMood("idle"); }, [playing]);
  useFrame((_, dt) => { since.current += dt; const merry = performance.now() < party.until; if (merry !== festive) setFestive(merry); const cut = useStore.getState().cutscene, show = finale && playing ? 1 + Math.min(3, Math.floor(since.current / 5)) : outro ? ((cut?.i ?? 9) < 3 ? 1 + (Math.floor(since.current / 2.4) % 3) : 4) : won ? 4 : 0; if (show !== shown.current) { shown.current = show; p.mat.map = p.sheets[show]; p.mat.needsUpdate = false; } p.mat.color.setScalar(0.85 + nightFactor() * 0.5); });
  return <group position={[MELA.x, MELA.y, MELA.z]} rotation={[0, MELA.yaw, 0]} name="mela-stage">
    <Standing model={melaStage()} reach={60} cell={0.08} /><mesh position={[0, SCREEN.y, SCREEN.z]} material={p.mat}><planeGeometry args={[SCREEN.w, SCREEN.h]} /></mesh>
    <RigidBody type="fixed" colliders={false}><CuboidCollider args={[4.5, 0.45, 2.5]} position={[0, 0.45, 0]} /><CuboidCollider args={[3.4, 2, 0.2]} position={[0, 2.8, -1.95]} />{[0, 1, 2].map(i => <CuboidCollider key={i} args={[0.75, 0.15 + i * 0.15, 0.16]} position={[-3.2, 0.15 + i * 0.15, 3.35 - i * 0.3]} />)}{[-5.2, 5.2].map(x => <CuboidCollider key={x} args={[0.4, 1.6, 0.3]} position={[x, 1.6, 1.7]} />)}</RigidBody>
    {((finale && index >= 3) || playing) && CROWD.map(c => <group key={c.who} position={[c.x, 0, c.z]} rotation={[0, Math.PI, 0]}><Person who={c.who} p={[0, 0]} watch={false} anim={mood} tag={false} /></group>)}
    {playing && <group position={[2.6, 0.9, 0.7]}><Person who="shop_gupta" p={[0, 0]} watch={false} anim="talk" tag={false} /></group>}
  </group>;
}

// ---- balloons ----
const COLOURS = [0xe0322c, 0xf2b21c, 0x2f8ae0, 0x35a853, 0xe5569c, 0xf47b20, 0x8a4fc7].map(c => new THREE.Color(c)), COUNT = STALL.cols * STALL.rows;
const place = (i: number): V3 => [((i % STALL.cols) - (STALL.cols - 1) / 2) * STALL.dx, STALL.y + Math.floor(i / STALL.cols) * STALL.dy, STALL.z];
/** When each balloon comes back (seconds on the stall's own clock); 0 while it hangs there. */
const wall = { back: new Float32Array(COUNT), t: 0 };
function StallStand({ playing }: { playing: boolean }) {
  const mesh = useMemo(() => { const g = new THREE.SphereGeometry(0.115, 14, 12); g.scale(1, 1.14, 1); g.computeVertexNormals(); const m = new THREE.InstancedMesh(g, new THREE.MeshPhysicalMaterial({ roughness: 0.24, clearcoat: 0.7, clearcoatRoughness: 0.2, sheen: 0.4 }), COUNT); m.castShadow = true; m.frustumCulled = false; for (let i = 0; i < COUNT; i++) m.setColorAt(i, COLOURS[(i * 5 + (i >> 2)) % COLOURS.length]); return m; }, []), o = useMemo(() => new THREE.Object3D(), []);
  const lamp = useLamp(() => { const [x, z] = from(FAIR, 0, 1.5); return { x, y: 2.5, z, color: "#ffcf8a", power: 0, reach: 12 }; }, []);
  useEffect(() => () => { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); mesh.dispose(); }, [mesh]);
  useFrame((_, dt) => { lamp.power = nightFactor() * 24; wall.t += dt; for (let i = 0; i < COUNT; i++) { const b = wall.back[i]; if (b && wall.t > b) wall.back[i] = 0; const p = place(i), grow = b ? 0 : 1; o.position.set(p[0] + Math.sin(wall.t * 1.3 + i) * 0.006, p[1] + Math.sin(wall.t * 0.9 + i * 2.1) * 0.005, p[2]); o.scale.setScalar(Math.max(0.0001, grow)); o.rotation.z = Math.sin(wall.t * 1.1 + i) * 0.05; o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); } mesh.instanceMatrix.needsUpdate = true; });
  return <group position={[FAIR.x, 0, FAIR.z]} rotation={[0, FAIR.yaw, 0]} name="balloon-stall"><Standing model={balloonStall()} reach={34} cell={0.06} /><primitive object={mesh} /><group position={[2.5, 0, 0.9]}><Person who="stall" p={[0, 0]} watch={false} anim={playing ? "talk" : "idle"} tag={false} /></group>
    <RigidBody type="fixed" colliders={false}><CuboidCollider args={[1.8, 0.45, 0.25]} position={[0, 0.45, 1.3]} /><CuboidCollider args={[1.8, 1.4, 0.1]} position={[0, 1.4, -1.3]} /></RigidBody></group>;
}
const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _b = new THREE.Vector3();
export function Balloons({ act, done }: Doing<"balloons">) {
  const play = useRef({ on: false, t: 0, hits: 0, had: null as { equipped?: string; weapons: string[]; clip: Record<string, number> } | null }), line = from(FAIR, 0, 5.6), over = useRef(false);
  /** Hand back the stall's slingshot and marbles. */
  const giveBack = () => { const h = play.current.had; if (!h) return; play.current.had = null; const s = useStore.getState(); s.set({ game: { ...s.game, equipped: h.equipped, weapons: h.weapons, clip: h.clip } }); };
  useEffect(() => () => { giveBack(); stage.listening = false; stage.pin = null; }, []);
  useFrame((_, dt) => {
    const q = play.current; if (halted() || over.current) return; stage.mark = q.on ? null : { x: line[0], z: line[1] };
    if (!q.on) { if (!stage.offer) stage.offer = { key: "stall" + q.t, label: ["गुलेल उठाओ", "Take the slingshot"], x: line[0], z: line[1], r: 3.4, secs: 0, done: () => { const s = useStore.getState(); q.had = { equipped: s.game.equipped, weapons: s.game.weapons, clip: s.game.clip }; s.set({ game: { ...s.game, equipped: "w_gulel", weapons: [...new Set([...s.game.weapons, "w_gulel"])], clip: { ...s.game.clip, w_gulel: 99 } } }); q.on = true; q.t = act.secs; q.hits = 0; wall.back.fill(0); stage.offer = null; stage.shots.length = 0; stage.listening = true; stage.pin = { x: line[0], z: line[1], yaw: FAIR.yaw + Math.PI }; camYaw.v = FAIR.yaw; camYaw.pitch = 0; chatter([["stall", "दबाके रखो, खींचो, और छोड़ दो! टाइम शुरू!", "Hold to aim, let it draw, then shoot! Your time starts now!"]]); } }; return; }
    q.t -= dt; stage.clock = Math.max(0, q.t); stage.tally = { n: Math.min(q.hits, act.hits), of: act.hits }; const kind = isTouch() ? 0.27 : 0.19;
    for (const s of stage.shots.splice(0)) { _o.set(s.x, s.y, s.z); _d.set(s.dx, s.dy, s.dz); let best = -1, bd = kind; for (let i = 0; i < COUNT; i++) { if (wall.back[i]) continue; const [lx, ly, lz] = place(i), [x, z] = from(FAIR, lx, lz); _b.set(x, ly, z).sub(_o); const along = _b.dot(_d); if (along < 1 || along > s.far + 1.5) continue; const off = Math.sqrt(Math.max(0, _b.lengthSq() - along * along)); if (off < bd) { bd = off; best = i; } }
      if (best < 0) continue; const burst = (i: number) => { wall.back[i] = wall.t + 3.2 + Math.random() * 2; q.hits++; const [lx, ly, lz] = place(i), [x, z] = from(FAIR, lx, lz); mark({ kind: "spark", x, y: ly, z, dx: -_d.x, dy: 0.4, dz: -_d.z, power: 0.5 }); }; burst(best); sfx.pop(); if (Math.random() < 0.3) { const next = best + 1; if (next % STALL.cols && !wall.back[next]) { burst(next); setTimeout(() => sfx.pop(), 60); } } }
    if (q.hits >= act.hits) { over.current = true; q.on = false; stage.listening = false; stage.pin = null; stage.clock = null; giveBack(); sfx.cheer(1); done(); }
    else if (q.t <= 0) { q.on = false; q.t = Math.random(); stage.listening = false; stage.pin = null; stage.clock = null; stage.tally = null; giveBack(); useStore.getState().toast(tl(`${q.hits} फूटे, ${act.hits} चाहिए। फिर कोशिश करो!`, `${q.hits} burst, ${act.hits} needed. Have another go!`), "error"); sfx.error(); }
  });
  return null;
}

// ---- cricket ----
const ball = { geo: null as THREE.BufferGeometry | null, mat: new THREE.MeshStandardMaterial({ color: 0xc8321f, roughness: 0.55 }) };
const FIELD: [who: string, x: number, z: number][] = [["fielder", 9, 14], ["keeper", -11, 11], ["boy", 1.5, 27]];
/** Where the halogen stands that keeps the match going after dark, in the pitch's frame. */
const HALOGEN: V3 = [-6.5, 6.2, 5];
/** Bricks, chalk, a tape ball and a halogen on a bamboo: always there, whoever is batting. */
function Pitch({ playing }: { playing: boolean }) {
  const lamp = useLamp(() => { const [x, z] = from(PITCH, HALOGEN[0] + 0.7, HALOGEN[2]); return { x, y: HALOGEN[1] - 0.2, z, color: "#fff0d2", power: 0, reach: 38 }; }, []), glass = useMemo(() => new THREE.MeshBasicMaterial({ color: 0xfff2d8, toneMapped: false }), []);
  useFrame(() => { const n = nightFactor(); lamp.power = n * 190; glass.color.setRGB(0.5 + n * 5, 0.48 + n * 4.6, 0.44 + n * 3.8); });
  const chalk = useMemo(() => new THREE.MeshStandardMaterial({ color: 0xe9e4d6, roughness: 1, transparent: true, opacity: 0.7, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), []); ball.geo ??= new THREE.SphereGeometry(0.036, 14, 10);
  return <group position={[PITCH.x, 0, PITCH.z]} rotation={[0, PITCH.yaw, 0]} name="street-cricket"><mesh geometry={brickWicket()} material={modelMaterial()} position={[0, 0, -0.75]} castShadow receiveShadow /><mesh geometry={brickWicket()} material={modelMaterial()} position={[0, 0, 18.4]} scale={[0.7, 0.6, 1]} castShadow receiveShadow />{[[0, 0.7, 2.2, 0.05], [0, 17.2, 2.2, 0.05], [-1.1, 0, 0.05, 1.4], [1.1, 0, 0.05, 1.4]].map(([x, z, w, d], i) => <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.03, z]} material={chalk}><planeGeometry args={[w, d]} /></mesh>)}{!playing && <mesh geometry={ball.geo} material={ball.mat} position={[0.4, 0.036, 6]} castShadow />}
    <group position={[HALOGEN[0], 0, HALOGEN[2]]}><mesh geometry={halogenPole()} material={modelMaterial()} castShadow />{[-0.32, 0.32].map(z => <mesh key={z} position={[0.27, HALOGEN[1] - 0.09, z]} rotation={[0, Math.PI / 2, 0]} material={glass}><planeGeometry args={[0.34, 0.2]} /></mesh>)}</group></group>;
}
/** The lads at the nets when no match is on. */
function Net() { return <>{([["bowler", 0.6, 15.5, "talk"], ["keeper", -0.9, 14.6, "idle"], ["fielder", 2.4, 9, "laugh"]] as const).map(([who, x, z, anim]) => { const p = from(PITCH, x, z); return <Person key={who} who={who} p={p} yaw={PITCH.yaw + Math.PI} anim={anim} tag={false} />; })}</>; }

type Phase = "ready" | "run" | "flight" | "after";
export function Cricket({ act, done }: Doing<"cricket">) {
  const g = useRef({ on: false, phase: "ready" as Phase, t: 0, b: null as Ball | null, score: newScore(), shotAt: -1, judged: false, over: false, note: null as [string, string] | null }), mesh = useRef<THREE.Mesh>(null), shade = useRef<THREE.Mesh>(null), arm = useMemo<BodyCues>(() => ({ speed: 0 }), []), bowler = useRef<THREE.Group>(null), men = useMemo(() => FIELD.map(([who, x, z]) => ({ who, x, z, at: { x, z }, cues: { speed: 0 } as BodyCues })), []), figures = useRef<(THREE.Group | null)[]>([]), acts = useRef(9000), [mood, setMood] = useState<AnimState>("idle"), crease = from(PITCH, 0.42, 0);
  useEffect(() => () => { stage.pin = null; playerMotion.act = null; playerMotion.idle = undefined; useStore.getState().set({ prop: undefined }); }, []);
  const need = act, say = (hi: string, en: string) => { g.current.note = [hi, en]; };
  useFrame((_, raw) => {
    const m = g.current, dt = Math.min(raw, 0.05), s = useStore.getState(); if (halted() || m.over) return;
    if (!m.on) { stage.mark = { x: crease[0], z: crease[1] }; if (!stage.offer) stage.offer = { key: "bat" + m.score.balls, label: ["बैट उठाओ", "Pick up the bat"], x: crease[0], z: crease[1], r: 3.2, secs: 0, done: () => { m.on = true; m.phase = "ready"; m.t = 0; m.score = newScore(); m.note = null; stage.offer = null; stage.mark = null; stage.pin = { x: crease[0], z: crease[1], yaw: PITCH.yaw - 1.2 }; s.set({ prop: "w_bat" }); camYaw.v = PITCH.yaw + Math.PI + 0.16; camYaw.pitch = 0.16; stage.tap = false; chatter([["bowler", "नौ गेंद, बीस रन! एक टप्पा आउट नहीं, दीवार पार छक्का!", "Nine balls, twenty runs! Over the wall is six!"]]); } }; return; }
    m.t += dt; const left = need.balls - m.score.balls, short = Math.max(0, need.runs - m.score.runs); stage.board = m.note && m.phase === "after" ? { line: m.note, sub: [`${short} रन · ${left} गेंद · ${need.wickets - m.score.out} विकेट`, `${short} to win · ${left} balls · ${need.wickets - m.score.out} wickets`] } : { line: [`${m.score.runs}/${m.score.out}`, `${m.score.runs}/${m.score.out}`], sub: [`${left} गेंद में ${short} रन चाहिए`, `${short} needed from ${left}`] };
    const pressed = stage.tap; stage.tap = false; playerMotion.guard = undefined; playerMotion.idle = "Bat_Stance_Loop";
    const run = bowler.current; let bz = 25; if (m.phase === "ready") { arm.speed = 0; if (m.t > 1.5) { m.phase = "run"; m.t = 0; } } else if (m.phase === "run") { bz = 25 - Math.min(1, m.t / 1.35) * 7.2; arm.speed = m.t < 1.3 ? 5.3 : 1.5; if (m.t > 0.98 && !arm.act) arm.act = { id: ++acts.current, clip: "Bowl_Over", rate: 1, full: true, blend: 0.08 }; if (m.t > 1.42) { m.phase = "flight"; m.t = 0; m.b = bowl(Math.random, Math.min(3, m.score.runs * 0.12)); m.shotAt = -1; m.judged = false; arm.act = null; sfx.swing(); } } else { bz = 17.6 - Math.min(1.6, m.t * 2); arm.speed = m.phase === "flight" && m.t < 0.7 ? 2 : 0; }
    if (run) { const p = from(PITCH, -0.5, bz); run.position.set(p[0], 0, p[1]); run.rotation.y = PITCH.yaw + Math.PI; }
    const b = m.b; if (m.phase === "flight" && b) {
      if (pressed && m.shotAt < 0) { m.shotAt = m.t; playerMotion.act = { id: ++acts.current, clip: "Bat_Drive", rate: 1, full: true, blend: 0.04 }; sfx.swing(); }
      if (!b.hit) b.p = flight(b, Math.min(m.t, b.reach + 0.18)); const due = m.shotAt >= 0 ? Math.max(b.reach, m.shotAt + SWING) : b.reach + 0.12;
      if (!m.judged && m.t >= due) {
        m.judged = true; const luck = Math.random(), r = m.shotAt >= 0 ? judgeShot(b, m.shotAt, luck) : { shot: "miss" as const, off: 1 }; m.score.balls++;
        if (r.shot === "miss") { const out = bowled(b); b.hit = true; b.p = flight(b, b.reach); b.v = out ? [b.line, 0.8, -1.4] : [b.line * 2, 1, -13]; if (out) { m.score.out++; sfx.crash(0.4); say("बोल्ड! ईंटें उड़ गईं", "Bowled! The bricks go flying"); setMood("celebrate"); } else say(r.off < 0 && m.shotAt >= 0 ? "जल्दी घुमा दिया" : m.shotAt >= 0 ? "देर कर दी" : "बल्ला घुमाओ!", r.off < 0 && m.shotAt >= 0 ? "Too early" : m.shotAt >= 0 ? "Too late" : "Swing at it!"); }
        else { strike(b, r.shot, r.off, -input.right, luck); sfx.knock(); shoulderCamera.jolt(r.shot === "six" ? 0.5 : 0.25); const caught = r.shot === "edge"; if (caught) { m.score.out++; say("हवा में... कैच आउट!", "In the air... caught!"); setMood("celebrate"); } else { m.score.runs += RUNS[r.shot]; if (r.shot === "six") { say("छक्का! दीवार पार!", "SIX! Over the wall!"); sfx.cheer(1.3); } else if (r.shot === "four") { say("चौका!", "FOUR!"); sfx.cheer(0.9); } else say(r.shot === "two" ? "दो रन, भागो!" : "एक रन", r.shot === "two" ? "Two, run!" : "Single"); } }
      }
      if (m.judged) { m.phase = "after"; m.t = 0; }
    } else if (m.phase === "after" && b) {
      roll(b, dt); if (m.t > 3.1) { setMood("idle"); const end = result(m.score, need); if (end === "won") { m.over = true; stage.pin = null; stage.board = null; s.set({ prop: undefined }); playerMotion.idle = undefined; sfx.cheer(1.5); done(); return; } if (end === "lost") { m.on = false; m.b = null; stage.pin = null; stage.board = null; s.set({ prop: undefined }); playerMotion.idle = undefined; s.toast(tl(`${m.score.runs} रन बने। एक और मैच?`, `You made ${m.score.runs}. Another match?`), "error"); return; } m.phase = "ready"; m.t = 0.4; m.b = null; m.note = null; }
    }
    // the ball, its spot of shade, and whoever is nearest going after it
    const o = mesh.current, sh = shade.current; if (o && sh) { o.visible = sh.visible = !!m.b; if (m.b) { const [x, z] = from(PITCH, m.b.p[0], m.b.p[2]); o.position.set(x, Math.max(0.036, m.b.p[1]), z); sh.position.set(x, 0.045, z); sh.scale.setScalar(1 + m.b.p[1] * 0.5); } }
    const chase = m.b?.hit && m.phase === "after" ? m.b.p : null; let near = -1, nd = 34; if (chase) men.forEach((f, i) => { const d = Math.hypot(f.at.x - chase[0], f.at.z - chase[2]); if (d < nd) { nd = d; near = i; } });
    men.forEach((f, i) => { const to = i === near && chase ? { x: chase[0], z: chase[2] } : { x: f.x, z: f.z }, dx = to.x - f.at.x, dz = to.z - f.at.z, d = Math.hypot(dx, dz), v = d > 0.5 ? Math.min(i === near ? 5.6 : 2.4, d * 2) : 0; f.at.x += (dx / (d || 1)) * v * dt; f.at.z += (dz / (d || 1)) * v * dt; f.cues.speed = v; const e = figures.current[i]; if (e) { const [x, z] = from(PITCH, f.at.x, f.at.z); e.position.set(x, 0, z); const want = v > 0.3 ? Math.atan2(dx, dz) : Math.atan2(-f.at.x, -f.at.z); let q = want + PITCH.yaw - e.rotation.y; while (q > Math.PI) q -= 2 * Math.PI; while (q < -Math.PI) q += 2 * Math.PI; e.rotation.y += q * Math.min(1, dt * 7); } });
  });
  ball.geo ??= new THREE.SphereGeometry(0.036, 14, 10);
  return <><mesh ref={mesh} geometry={ball.geo} material={ball.mat} castShadow visible={false} /><mesh ref={shade} rotation={[-Math.PI / 2, 0, 0]} visible={false} renderOrder={4}><circleGeometry args={[0.05, 14]} /><meshBasicMaterial color="#000" transparent opacity={0.42} depthWrite={false} /></mesh>
    <group ref={bowler}><Person who="bowler" p={[0, 0]} watch={false} motion={arm} anim="idle" tag={false} /></group>{men.map((f, i) => <group key={f.who} ref={e => { figures.current[i] = e; }}><Person who={f.who} p={[0, 0]} watch={false} motion={f.cues} anim={mood} tag={false} /></group>)}</>;
}
