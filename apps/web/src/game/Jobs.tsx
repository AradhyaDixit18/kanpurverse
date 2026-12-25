"use client";
/**
 * Work in the street. In a taxi, an auto or a rickshaw somebody by the kerb puts out a hand; pick them up, get them there in time and in
 * one piece, and the next one is waiting. A chequered ring starts a race through the city. A brass till marks a business that is for sale,
 * or one of hers. jobRules.ts and business.ts hold the rules.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { LANDMARKS, SHOPS, VEHICLE_SPECS, type Say } from "@kanpurverse/shared";
import { Avatar } from "./Avatar";
import { passers } from "./cast";
import { BUSINESSES, trade } from "./business";
import { boardFare, CABS, jobs, offerFare, passGate, payFare, quitJob, RACES, startRace } from "./jobRules";
import { insideBuilding, roadsNear } from "./roads";
import { Mesher, modelMaterial } from "./mesher";
import { SignText } from "./SignText";
import { nightFactor } from "./NightLights";
import { playerPos, vehicleTelemetry } from "./refs";
import { checkTrophies } from "./trophies";
import { stage } from "./stage";
import { useStore, tl } from "../state/store";
import type { BodyCues } from "./bodyCues";
import { sfx } from "../audio/sfx";

type P2 = [number, number];
const PLACES: { p: P2; name: Say }[] = [...LANDMARKS.map(l => ({ p: l.p as P2, name: [l.nameHi, l.name] as Say })), ...SHOPS.map(s => ({ p: s.p, name: [s.nameHi, s.name] as Say }))];
/** The kerb nearest a place, and which way to face the road there. */
function kerb(x: number, z: number, far = 60): { p: P2; yaw: number } | null { let best: { p: P2; yaw: number; d: number } | null = null; for (const r of roadsNear(x, z, far)) { if (r.w < 5 || r.len < 10 || r.cls === "service") continue; const t = Math.max(3, Math.min(r.len - 3, (x - r.a[0]) * r.dx + (z - r.a[1]) * r.dz)), cx = r.a[0] + r.dx * t, cz = r.a[1] + r.dz * t, side = Math.sign((x - cx) * r.nx + (z - cz) * r.nz) || 1, px = cx + r.nx * side * (r.w / 2 + 0.8), pz = cz + r.nz * side * (r.w / 2 + 0.8), d = Math.hypot(cx - x, cz - z); if (insideBuilding(px, pz, 0.4)) continue; if (!best || d < best.d) best = { p: [px, pz], yaw: Math.atan2(-r.nx * side, -r.nz * side), d }; } return best; }
const PEOPLE = passers(14);
let acts = 1200000;

function Fares() {
  const kind = useStore(s => (s.inVehicle && s.seat === "driver" ? s.vehicles[s.inVehicle]?.kind : undefined)), cab = !!kind && CABS.includes(kind), mission = useStore(s => !!s.mission), wanted = useStore(s => s.wanted > 0), [version, setVersion] = useState(jobs.version), next = useRef(0), waitFor = useRef(0), g = useRef<THREE.Group>(null), cues = useMemo<BodyCues>(() => ({ speed: 0 }), []), way = useRef(0), bump = useRef(100);
  useEffect(() => { if (!cab || mission || wanted) { if (jobs.now?.kind === "fare") { quitJob(jobs.now.stage === "carry" ? (wanted ? ["सवारी पुलिस देखके उतर गई!", "Your fare saw the police and got out!"] : ["सवारी बीच में छूट गई।", "The fare has been left behind."]) : undefined); useStore.getState().set({ waypoint: undefined, route: undefined }); } next.current = performance.now() + 2500; } else useStore.getState().toast(tl("सवारी वाली गाड़ी है: किनारे हाथ देने वालों को बिठाओ।", "This one takes fares: stop for people with a hand out."), "info"); }, [cab, mission, wanted]);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1), s = useStore.getState(), j = jobs.now; if (jobs.version !== version) setVersion(jobs.version); if (s.paused || s.dialogue || !cab || mission || wanted) return; const now = performance.now(), top = VEHICLE_SPECS[kind!].max;
    if (!j) { if (now < next.current) return; next.current = now + 3000; const a = Math.random() * 6.28, d = 55 + Math.random() * 70, from = kerb(playerPos.x + Math.sin(a) * d, playerPos.z + Math.cos(a) * d); if (!from) return; const far = PLACES.map(p => ({ ...p, d: Math.hypot(p.p[0] - from.p[0], p.p[1] - from.p[1]) })).filter(p => p.d > 260 && p.d < 1900); const to = far[Math.floor(Math.random() * far.length)], end = to && kerb(to.p[0], to.p[1], 140); if (!to || !end) return; offerFare(from.p, end.p, to.name, Math.floor(Math.random() * PEOPLE.length)); way.current = from.yaw; s.set({ waypoint: { p: from.p, label: tl("सवारी", "Fare") }, route: undefined }); return; }
    if (j.kind !== "fare") return; const v = Math.abs(vehicleTelemetry.speed);
    if (j.stage === "pick") { const d = Math.hypot(j.from[0] - playerPos.x, j.from[1] - playerPos.z); if (d > 420) { quitJob(); s.set({ waypoint: undefined, route: undefined }); return; } if (d < 30 && (!cues.act || cues.act.clip !== "Interact")) cues.act = { id: ++acts, clip: "Interact", rate: 1, hold: true, full: false, blend: 0.2 }; if (d < 7 && v < 1.2) { waitFor.current += dt; if (waitFor.current > 0.7) { waitFor.current = 0; boardFare(top); bump.current = partsNow(); s.set({ waypoint: { p: j.to, label: tl(j.place[0], j.place[1]) }, route: undefined }); s.toast(tl(`${j.place[0]} चलो!`, `Take me to ${j.place[1]}!`)); } } else waitFor.current = 0; return; }
    // on board: the clock runs, and every knock takes a little of the goodwill
    j.clock -= dt; const parts = partsNow(); if (parts < bump.current - 0.6) { j.mood = Math.max(0, j.mood - 0.14); sfx.shout(playerPos.x, playerPos.z); s.toast(tl("सवारी: अरे, आराम से चलाओ!", "Fare: Easy, please!"), "error"); } bump.current = parts; stage.clock = Math.max(0, j.clock); if (j.clock <= 0) { stage.clock = null; quitJob(["सवारी नाराज़ होके उतर गई।", "Too slow. Your fare has got out."]); s.set({ waypoint: undefined, route: undefined }); next.current = now + 4000; return; }
    if (Math.hypot(j.to[0] - playerPos.x, j.to[1] - playerPos.z) < 9 && v < 1.2) { waitFor.current += dt; if (waitFor.current > 0.6) { waitFor.current = 0; stage.clock = null; payFare(top); const streak = jobs.streak; quitJob(); jobs.streak = streak; s.set({ waypoint: undefined, route: undefined }); next.current = now + 2200; } } else waitFor.current = 0;
  });
  useEffect(() => () => { stage.clock = null; }, []); const j = jobs.now; void version; if (!j || j.kind !== "fare" || j.stage !== "pick") return null; const who = PEOPLE[j.seed % PEOPLE.length];
  return <group ref={g} position={[j.from[0], 0, j.from[1]]} rotation={[0, way.current, 0]}><Avatar appearance={who.app} kit={who.kit} anim="idle" motion={cues} /><Beacon colour="#ffd23f" r={2.2} /></group>;
}
const partsNow = () => { const s = useStore.getState(), h = s.inVehicle ? s.game.vehicleHealth[s.inVehicle] : undefined; return h ? h.body : 100; };

/** A soft ring on the ground with a low wall of light, in any colour. */
function Beacon({ colour, r, checked }: { colour: string; r: number; checked?: boolean }) {
  const mat = useMemo(() => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(colour) }, uT: { value: 0 }, uK: { value: 1 }, uChk: { value: checked ? 1 : 0 } }, vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: "varying vec2 vUv; uniform vec3 uC; uniform float uT, uK, uChk; void main() { float u = vUv.x * 48.0 + uT * 1.4, band = step(0.5, fract(u * 0.5)) , row = step(0.5, fract(vUv.y * 2.0)), chk = abs(band - row), k = pow(1.0 - vUv.y, 1.8) * (0.7 + 0.3 * sin(uT * 3.0)) * mix(1.0, 0.35 + 0.9 * chk, uChk); if (k < 0.01) discard; gl_FragColor = vec4(uC * 1.3 * uK, k * 0.55); }" }), [colour, checked]); useEffect(() => () => mat.dispose(), [mat]);
  useFrame((_, dt) => { mat.uniforms.uT.value += dt; mat.uniforms.uK.value = 1.25 - nightFactor(); }); return <mesh material={mat} position={[0, 0.75, 0]} renderOrder={5}><cylinderGeometry args={[r, r, 1.5, 48, 1, true]} /></mesh>;
}
let arch: THREE.BufferGeometry | null = null;
/** Two bamboo poles, a cloth between them, marigolds along the top. */
const gate = () => { if (!arch) { const k = new Mesher(); for (const s of [-1, 1]) { k.paint(0xc69a52, 0.6); k.cyl(s * 3.6, 2.1, 0, 0.055, 4.2, 12, 0.05); for (let i = 0; i < 9; i++) { k.paint([0xf28a1a, 0xf6b51f][i % 2], 0.85); k.at([s * 3.6, 0.3 + i * 0.45, 0], () => k.ring(0, 0, 0, 0.075, 0.035, "y", 12)); } } for (let i = 0; i < 36; i++) for (let j = 0; j < 3; j++) { k.paint((i + j) % 2 ? 0xf4f4f0 : 0x15161a, 0.8); k.box(-3.5 + i * 0.2, 4.0 - j * 0.2 - 0.05 * Math.sin((i / 35) * Math.PI), 0, 0.2, 0.2, 0.02); } for (let i = 0; i < 50; i++) { k.paint([0xf28a1a, 0xf6b51f, 0xd3441f][i % 3], 0.85); k.ball(-3.6 + i * 0.147, 4.18 - 0.09 * Math.abs(Math.sin(i * 0.5)), 0, 0.06, 0.06, 0.06, 7); } arch = k.geometry(); } return arch; };
function Races() {
  const [version, setVersion] = useState(jobs.version), en = useStore(s => s.settings.lang === "english"), busy = useStore(s => !!s.mission), root = useRef<THREE.Group>(null), hold = useRef(0), /** She has driven off since the last race ended here. */ left = useRef(true);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1), s = useStore.getState(), j = jobs.now; if (jobs.version !== version) setVersion(jobs.version); if (s.paused || s.dialogue) return;
    if (j?.kind === "race") { j.clock += dt; stage.board = { line: [`${j.clock.toFixed(1)} s`, `${j.clock.toFixed(1)} s`], sub: [`${j.gate + 1} / ${j.race!.gates.length}`, `${j.gate + 1} / ${j.race!.gates.length}`] }; if (!s.inVehicle || s.wanted > 2 || busy) { stage.board = null; quitJob(["रेस छूट गई।", "The race is off."]); s.set({ waypoint: undefined, route: undefined }); return; } if (Math.hypot(j.to[0] - playerPos.x, j.to[1] - playerPos.z) < 11) { passGate(); const k = jobs.now as typeof j | null; if (!k) left.current = false; if (k) s.set({ waypoint: { p: k.to, label: tl("अगला फाटक", "Next gate") }, route: undefined }); else { stage.board = null; s.set({ waypoint: undefined, route: undefined }); } } return; }
    if ((j && !(j.kind === "fare" && j.stage === "pick")) || busy || !s.inVehicle || s.seat !== "driver") return; const r = RACES.find(q => Math.hypot(q.start[0] - playerPos.x, q.start[1] - playerPos.z) < 6); if (!r) { hold.current = 0; left.current = true; return; } if (!left.current) return; if (Math.abs(vehicleTelemetry.speed) < 1.5) { hold.current += dt; if (hold.current > 0.8) { hold.current = 0; if (j) quitJob(); startRace(r); s.set({ waypoint: { p: r.gates[0], label: tl("अगला फाटक", "Next gate") }, route: undefined }); } }
  });
  useEffect(() => () => { if (jobs.now?.kind === "race") { quitJob(); stage.board = null; } }, []); const j = jobs.now; void version;
  return <group ref={root}>{j?.kind === "race" ? <group position={[j.to[0], 0, j.to[1]]} rotation={[0, turnOf(j.gate ? j.race!.gates[j.gate - 1] : j.race!.start, j.to), 0]}><mesh geometry={gate()} material={modelMaterial(true)} castShadow /><Beacon colour="#ff8a2a" r={3.4} /></group> : !busy && !j ? RACES.map(r => <group key={r.id} position={[r.start[0], 0, r.start[1]]}><mesh geometry={gate()} material={modelMaterial(true)} rotation={[0, turnOf(r.start, r.gates[0]), 0]} castShadow /><Beacon colour="#ffffff" r={3.2} checked /><SignText position={[0, 3.3, 0]} rotation={[0, turnOf(r.gates[0], r.start), 0]} fontSize={0.42} color="#ffe07a">{en ? r.name[1] : r.name[0]}</SignText></group>) : null}</group>;
}
const turnOf = (a: P2, b: P2) => Math.atan2(b[0] - a[0], b[1] - a[1]);

let till: THREE.BufferGeometry | null = null;
/** A small counter with a brass till, a ledger and a garland. */
const counter = () => { if (!till) { const k = new Mesher(); k.paint(0x7a4522, 0.5); k.box(0, 0.42, 0, 1.0, 0.84, 0.5, 0.03); k.paint(0x5b3016, 0.45); k.box(0, 0.87, 0, 1.12, 0.06, 0.6, 0.02); for (let i = 0; i < 3; i++) { k.paint(0xe2b13a, 0.3, 0.7); k.box(-0.32 + i * 0.32, 0.44, 0.253, 0.24, 0.6, 0.012, 0.01); } k.paint(0xd9a93a, 0.22, 0.95); k.box(-0.2, 1.0, 0, 0.36, 0.2, 0.32, 0.03); k.at([-0.2, 1.14, 0.03], () => k.box(0, 0, 0, 0.32, 0.12, 0.2, 0.02), [0.5, 0, 0]); k.paint(0x15161a, 0.5); for (let i = 0; i < 9; i++) k.at([-0.3 + (i % 3) * 0.1, 1.12 + Math.floor(i / 3) * 0.022, 0.15 - Math.floor(i / 3) * 0.045], () => k.ball(0, 0, 0, 0.022, 0.014, 0.022, 8)); k.paint(0x9a1f1f, 0.7); k.at([0.26, 0.925, 0.02], () => k.box(0, 0, 0, 0.3, 0.05, 0.22, 0.008), [0, 0.3, 0]); for (let i = 0; i < 30; i++) { k.paint([0xf28a1a, 0xf6b51f][i % 2], 0.85); k.ball(-0.54 + i * 0.0372, 0.82 - 0.09 * Math.abs(Math.sin((i / 29) * Math.PI * 3)), 0.29, 0.026, 0.026, 0.026, 7); } till = k.geometry(); } return till; };
function Tills() {
  const biz = useStore(s => s.game.biz), en = useStore(s => s.settings.lang === "english"), at = useRef(0), spots = useMemo(() => BUSINESSES.map(b => ({ b, yaw: kerb(b.p[0], b.p[1], 40)?.yaw ?? 0 })), []); useFrame((_, dt) => { const s = useStore.getState(); if (s.paused || !s.worldReady) return; at.current += dt; if (at.current < 2) return; trade(at.current); at.current = 0; checkTrophies(); });
  return <>{spots.map(({ b, yaw }) => { const own = b.id in biz; return <group key={b.id} position={[b.p[0], 0, b.p[1]]} rotation={[0, yaw, 0]}><mesh geometry={counter()} material={modelMaterial(true)} castShadow receiveShadow /><SignText position={[0, 1.62, 0]} fontSize={0.2} color={own ? "#a8f0b4" : "#ffe07a"}>{en ? b.name[1] : b.name[0]}</SignText><SignText position={[0, 1.4, 0]} fontSize={0.14} color="#f4efe2">{own ? (en ? "yours" : "आपका") : `₹${b.price.toLocaleString("en-IN")}`}</SignText></group>; })}</>;
}
export function Jobs() { return <><Fares /><Races /><Tills /></>; }
