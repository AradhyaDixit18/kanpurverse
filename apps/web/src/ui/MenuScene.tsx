"use client";
/**
 * Behind the main menu stands the city itself: Bada Chauraha as the light goes, with the mall, the planted divider, the lamp posts coming on
 * and the evening traffic. The same map tiles, trees, people and vehicles as the game, without anything to bump into. It is built while the
 * menu is already usable and fades in when it stands; the map worker it starts is the one the game uses, so the game opens sooner.
 */
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { VEHICLE_SPECS, vehicleSeats, type Outfit, type VehicleKind } from "@kanpurverse/shared";
import { HumanAvatar } from "../game/HumanAvatar";
import { VehicleModel, type VehicleVisualState } from "../game/vehicleModels";
import { rider } from "../game/riders";
import { modelMaterial } from "../game/mesher";
import { Sky } from "../game/Sky";
import { Trees } from "../game/Trees";
import { Landmarks } from "../game/Landmarks";
import { NightLights, nightFactor } from "../game/NightLights";
import { LampPool } from "../game/lampPool";
import { Effects } from "../game/Effects";
import { CameraFar, RendererSettings } from "../game/RendererSettings";
import { EasyPace } from "../game/Pace";
import { sharpest } from "../game/graphics";
import { city, TileYard } from "../game/tileYard";
import { cityStream } from "../game/cityStream";
import { dividers, lanesIn } from "../game/dividers";
import { along } from "../game/cityStreets";
import { preloadGameEngine } from "../game/engineLoader";
import { paintAhead } from "../game/paintShop";
import { loadGeo, type GeoData } from "../game/roads";
import { renderWorldTime } from "../game/syncedClock";
import { playerPos } from "../game/refs";
import { Boundary } from "../game/Boundary";
import { graphicsNow, useGraphics, useStore } from "../state/store";
import { readSoloSave } from "../state/soloSave";
import { useDressing } from "./dressing";

type P2 = [number, number];
/** Where the lens stands, on the south footpath of The Mall, and the way it looks: across the road to the mall. */
const LENS = { x: 488.9, y: 1.5, z: -296, bearing: 0.41, rise: 0.135 }, AHEAD = [Math.sin(LENS.bearing), -Math.cos(LENS.bearing)], ASIDE = [Math.cos(LENS.bearing), Math.sin(LENS.bearing)];
const at = (ahead: number, aside: number): P2 => [LENS.x + AHEAD[0] * ahead + ASIDE[0] * aside, LENS.z + AHEAD[1] * ahead + ASIDE[1] * aside];
const PARKED: { kind: VehicleKind; x: number; z: number; yaw: number; color: number }[] = [{ kind: "hatchback", x: 494.6, z: -304.8, yaw: -1.922, color: 0xc8102e }, { kind: "scooter", x: 501.1, z: -299.7, yaw: 2.79, color: 0x3d8bff }, { kind: "cruiser", x: 503, z: -299, yaw: 2.79, color: 0x1f2a1f }];
const FLOW: { kind: VehicleKind; color: number; v: number }[] = [{ kind: "auto", color: 0x2e8b57, v: 7.5 }, { kind: "sedan", color: 0xe8e8e8, v: 10.5 }, { kind: "bike", color: 0x9a1f1f, v: 9.5 }, { kind: "erickshaw", color: 0x2f6fb0, v: 5.6 }, { kind: "compactsuv", color: 0x2b6cb0, v: 10 }, { kind: "scooter", color: 0xc9a227, v: 8.2 }, { kind: "auto", color: 0x2e8b57, v: 7 }, { kind: "bus", color: 0x2f7d4f, v: 8 }, { kind: "taxi", color: 0xf2c230, v: 9.6 }, { kind: "bike", color: 0x1f2f6b, v: 10.4 }];

/** The evening runs from low sun to lamplight in three and a half minutes, then back again. */
function Evening() { const since = useRef(0), hour = useRef(17.35); useFrame((_, dt) => { const d = Math.min(dt, 0.1), on = !!useDressing.getState().on; if (!on) since.current += d; const k = (since.current / 210) % 2, t = k < 1 ? k : 2 - k, want = on ? 16.7 : 17.35 + 1.75 * t * t * (3 - 2 * t); hour.current += (want - hour.current) * (1 - Math.exp(-d * 1.5)); renderWorldTime.v = hour.current / 24; }, -5); return null; } // clothes are chosen in good light

function Town({ geo, ready }: { geo: GeoData; ready: () => void }) {
  const g = useGraphics(), yard = useMemo(() => new TileYard(cityStream, { reach: 1, close: g.tiles > 1 ? 1 : 0, near: g.trims * 0.8, mask: g.groundMask, shadows: g.shadows !== "off", small: false, pace: 2, skip: (tx, tz) => tx < 1 || tz > -2 }, null), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { yard.open(); city.yard = yard; return () => { if (city.yard === yard) city.yard = null; yard.dispose(); }; }, [yard]);
  const told = useRef(0); useFrame((_, dt) => { yard.update(LENS.x, LENS.z, told.current >= 0); if (told.current >= 0 && yard.settled) { told.current += Math.min(dt, 0.1); if (told.current > 0.6) { told.current = -1; ready(); } } });
  return <><primitive object={yard.root} /><Boundary name="trees"><Trees yard={yard} physics={null} /></Boundary><Boundary name="landmarks"><Landmarks geo={geo} solid={false} /></Boundary></>;
}

/** One vehicle going by: along its half of The Mall, out of the haze and into it again. */
function Passer({ way, start, kind, color, v, seed }: { way: { pts: P2[]; from: number; to: number; off: number }; start: number; kind: VehicleKind; color: number; v: number; seed: number }) {
  const g = useRef<THREE.Group>(null), s = useRef(start), state = useRef<VehicleVisualState>({ speed: v, steer: 0, brake: false }), H = VEHICLE_SPECS[kind].size[1], driver = useMemo(() => rider(kind, { place: vehicleSeats(kind).driver, seed: 900 + seed, female: seed % 3 === 1 && VEHICLE_SPECS[kind].cls === "two", role: "pedestrian", helmet: VEHICLE_SPECS[kind].cls === "two" && seed % 2 === 0 }), [kind, seed]);
  useFrame((_, dt) => { const o = g.current; if (!o) return; s.current += v * Math.min(dt, 0.1); if (s.current > way.to) s.current = way.from; const p = along(way.pts, s.current); o.position.set(p.x + p.tz * way.off, H / 2, p.z - p.tx * way.off); o.rotation.y = Math.atan2(p.tx, p.tz); state.current.lights = nightFactor() > 0.15; });
  return <group ref={g}><VehicleModel kind={kind} color={color} state={state} /><mesh position={driver.p} rotation={[0, driver.turn, 0]} geometry={driver.levels[1]} material={modelMaterial(true)} castShadow /></group>;
}
function Traffic({ geo }: { geo: GeoData }) {
  const few = graphicsNow().near < 0.5 ? 5 : FLOW.length, [n, setN] = useState(0), wait = useRef(0);
  const ways = useMemo(() => { const share = dividers(geo.roads); return geo.roads.filter(r => r.oneway && r.w >= 9 && /Mall Road/.test(r.name ?? "") && r.pts.some(p => Math.hypot(p[0] - 520, p[1] + 305) < 160)).map(r => { let s = 0, best = { d: Infinity, s: 0 }; for (let i = 0; i + 1 < r.pts.length; i++) { const a = r.pts[i], b = r.pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = Math.max(0, Math.min(1, ((LENS.x - a[0]) * (b[0] - a[0]) + (LENS.z - a[1]) * (b[1] - a[1])) / (l * l || 1))), d = Math.hypot(a[0] + (b[0] - a[0]) * t - LENS.x, a[1] + (b[1] - a[1]) * t - LENS.z); if (d < best.d) best = { d, s: s + l * t }; s += l; } const right = share.get(r.id)?.right ?? r.w / 2; return { pts: r.pts, w: r.w, right, lanes: lanesIn(r.w, right), from: Math.max(4, best.s - 85), to: Math.min(s - 4, best.s + 85) }; }); }, [geo]);
  useFrame((_, dt) => { if (n >= few || (wait.current += dt) < 0.22) return; wait.current = 0; setN(n + 1); }); // one at a time, so the menu never stutters
  if (!ways.length) return null; return <>{FLOW.slice(0, n).map((f, i) => { const w = ways[i % ways.length], lane = i % 4 < 2 ? 1 : Math.min(2, w.lanes - 1), off = w.w / 2 - ((lane + 0.5) * (w.w / 2 + w.right)) / w.lanes; return <Passer key={i} way={{ pts: w.pts, from: w.from, to: w.to, off }} start={w.from + ((i * 0.37 + 0.12) % 1) * (w.to - w.from)} seed={i} {...f} />; })}</>;
}

const HER = at(2.95, 0.92), FACING = Math.atan2(LENS.x - HER[0], LENS.z - HER[1]);
function Her() {
  const live = useStore(s => s.game.outfit), own = useStore(s => s.appearance), trying = useDressing(s => s.on), anim = useDressing(s => s.anim), kept = useMemo(() => (readSoloSave()?.game?.outfit as Outfit | undefined) ?? live, [live, trying === null]), box = useRef<THREE.Group>(null); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame((_, dt) => { const g = box.current; if (!g) return; const d = useDressing.getState(), want = FACING + (d.on ? 0.12 : 0.3) + d.turn; g.rotation.y += (want - g.rotation.y) * (1 - Math.exp(-dt * 9)); });
  return <group ref={box} position={[HER[0], 0, HER[1]]} rotation={[0, FACING + 0.3, 0]}><HumanAvatar appearance={trying?.look ?? own} anim={trying ? anim : "idle"} protagonist outfit={trying?.outfit ?? kept} /></group>;
}

/** A slow drift, and a little of the pointer's movement. On the character page the lens walks up to her and sets her in the free part of the screen. */
function Lens() {
  const eye = useRef({ x: 0, y: 0, k: 0, near: 0 }), look = useMemo(() => new THREE.Vector3(), []), mix = THREE.MathUtils.lerp;
  useFrame(({ camera, clock, pointer, size }, dt) => {
    const t = clock.elapsedTime, k = 1 - Math.exp(-dt * 1.6), calm = useStore.getState().settings.reduceMotion ? 0 : 1, cam = camera as THREE.PerspectiveCamera, tall = cam.aspect < 1, e = eye.current, d = useDressing.getState(); e.x += (pointer.x * 0.22 - e.x) * k; e.y += (pointer.y * 0.09 - e.y) * k;
    const go = 1 - Math.exp(-dt * 4.5); e.k += ((d.on ? 1 : 0) - e.k) * go; e.near += ((d.close ? 1 : 0) - e.near) * go; if (!d.on && e.k < 0.002) e.k = 0;
    const side = (Math.sin(t * 0.07) * 0.34 + e.x) * calm, up = (Math.sin(t * 0.09 + 1) * 0.07 + e.y) * calm, fore = Math.sin(t * 0.05) * 0.16 * calm - (tall ? 0.8 : 0), p = at(fore, side + (tall ? 0.75 : 0)), a = at(20, side * 0.2 + (tall ? 1.4 : 0));
    // how much of her must fit, and into what share of the height
    const fov = mix(tall ? 58 : 43, tall ? 60 : 32, e.k), room = mix(2.3, 0.7, e.near) / (tall ? 0.42 : 1), away = room / (2 * Math.tan(((tall ? 60 : 32) * Math.PI) / 360)), eyes = mix(1.02, 1.5, e.near), mid = mix(0.74, 1.46, e.near);
    cam.position.set(mix(p[0], HER[0] + Math.sin(FACING) * away, e.k), mix(LENS.y + up, eyes, e.k), mix(p[1], HER[1] + Math.cos(FACING) * away, e.k));
    look.set(mix(a[0], HER[0], e.k * e.k), mix(LENS.y + 20 * Math.tan(LENS.rise), mid, e.k), mix(a[1], HER[1], e.k * e.k)); cam.lookAt(look);
    if (e.k > 0) cam.setViewOffset(size.width, size.height, tall ? 0 : (-Math.min(600, size.width * 0.55) / 2) * e.k, tall ? 0.235 * size.height * e.k : 0, size.width, size.height); else if (cam.view?.enabled) cam.clearViewOffset();
    if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
  });
  return null;
}
/** The scene is lit and shaded round the spot where the player stands; here that is the lens. */
function Spot() { useMemo(() => { Object.assign(playerPos, { x: LENS.x, y: 0, z: LENS.z }); }, []); return null; }

/** A still of the view, for the loading screen to stand in front of. */
export const still: { ask: ((done: (url: string | null) => void) => void) | null; url: string | null } = { ask: null, url: null };
function Shutter() {
  const [take, setTake] = useState<{ done: (url: string | null) => void } | null>(null); useEffect(() => { still.ask = done => setTake({ done }); return () => { still.ask = null; }; }, []);
  return take ? <Exposure done={url => { still.url = url; setTake(null); take.done(url); }} /> : null;
}
/** Runs after everything is drawn, while the picture is still in the canvas. */
function Exposure({ done }: { done: (url: string | null) => void }) {
  const g = useGraphics(), spent = useRef(false);
  useFrame(({ gl, scene, camera }) => { if (!g.post) gl.render(scene, camera); if (spent.current) return; spent.current = true; let url: string | null = null; try { const c = document.createElement("canvas"), k = Math.min(1, 1600 / gl.domElement.width); c.width = Math.round(gl.domElement.width * k); c.height = Math.round(gl.domElement.height * k); c.getContext("2d")!.drawImage(gl.domElement, 0, 0, c.width, c.height); url = c.toDataURL("image/jpeg", 0.86); } catch { /* the loading screen has a plain backdrop too */ } done(url); }, 3);
  return null;
}

export default function MenuScene() {
  const g = useGraphics(), [geo, setGeo] = useState<GeoData | null>(null), [painted, setPainted] = useState(false), [shown, setShown] = useState(false), first = useMemo(() => graphicsNow(), []), ahead = useRef<ReturnType<typeof setTimeout> | undefined>(undefined); useEffect(() => () => clearTimeout(ahead.current), []);
  useEffect(() => { let on = true; void paintAhead().then(() => { if (on) setPainted(true); }); return () => { on = false; }; }, []);
  useEffect(() => { let on = true; const t = setTimeout(() => { void loadGeo().then(d => { if (on) setGeo(d); }); }, 60); return () => { on = false; clearTimeout(t); }; }, []);
  return <Canvas className={"menu-scene" + (shown ? " on" : "")} shadows={g.shadows !== "off" ? "soft" : false} dpr={Math.min(1.5, sharpest(g, window.innerWidth, window.innerHeight, window.devicePixelRatio))} camera={{ fov: 43, near: 0.12, far: 900, position: [LENS.x, LENS.y, LENS.z] }} gl={{ antialias: !first.post, powerPreference: "high-performance", stencil: false, alpha: false }}>
    <Spot /><Evening /><Lens /><Sky />
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[LENS.x, -0.9, LENS.z]}><planeGeometry args={[5000, 5000]} /><meshStandardMaterial color="#8f8166" roughness={1} /></mesh>
    <Suspense fallback={null}>
      {painted && <Her />}{geo && painted && <><Town geo={geo} ready={() => { setShown(true); if (graphicsNow().near >= 0.5) ahead.current = setTimeout(() => preloadGameEngine(true), 2600); }} /><Boundary name="nightlights"><NightLights /></Boundary>{shown && <Traffic geo={geo} />}</>}
      {PARKED.map(p => <group key={p.kind} position={[p.x, VEHICLE_SPECS[p.kind].size[1] / 2, p.z]} rotation={[0, p.yaw, 0]}><VehicleModel kind={p.kind} color={p.color} /></group>)}
    </Suspense>
    <LampPool /><Effects /><CameraFar /><RendererSettings /><EasyPace on={shown} />{shown && <Shutter />}
  </Canvas>;
}
