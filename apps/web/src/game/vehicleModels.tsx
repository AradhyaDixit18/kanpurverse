"use client";
/**
 * Puts a vehicle together: sculpted skin and glass (carBody.ts), trim or bodywork (vehicleKit.ts), wheels that roll and steer, number
 * plates and painted lettering. All original Velto Studios designs, all built in code. The chassis moves on its springs while the
 * tyres stay on the road; far away a car becomes a single mesh with its wheels.
 */
import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { VEHICLE_SPECS, type VehicleKind } from "@kanpurverse/shared";
import { graphicsNow } from "../state/store";
import { vehicleCullDistance } from "./graphics";
import { roadWheelAngle } from "./driving";
import { bumpAt } from "./humps";
import { attitudeTarget, bodyPose, wheelLocalMatrix, limitToArch, type BodyPose, type SuspensionClass } from "./suspension";
import { carGeometry, carSkin, DESIGNS } from "./carBody";
import { kitGeometry, kitSkin, wheelLayout, wheelMesh } from "./vehicleKit";
import { coarsen } from "./coarsen";
import { modelMaterial } from "./mesher";
import { SignText } from "./SignText";

export interface VehicleVisualState { speed: number; steer: number; brake: boolean; accel?: number; lat?: number; lights?: boolean; indicator?: -1 | 0 | 1 | 2; /** Blue and red lights going. */ siren?: boolean; /** Flames out of the back, 0..1. */ boost?: number; /** Not drawn just now: nothing need be worked out. */ off?: boolean }
type V3 = [number, number, number];

/** Registration plate in the Indian layout: state and district code (UP 78 is Kanpur Nagar), series and number. Invented numbers. */
export function plateText(kind: string, color: number) { const n = (Math.imul(color ^ 0x9e3779b9, 2654435761) >>> 0) + kind.length * 7919; const A = "ABCDEFGHJKLMNPRSTUVWXYZ"; return `UP 78 ${A[n % 23]}${A[(n >>> 5) % 23]} ${String(1000 + (n >>> 9) % 9000)}`; }
const plates = new Map<string, THREE.MeshStandardMaterial>();
function plateMat(text: string, yellow: boolean, tall: boolean) {
  const key = [text, yellow, tall].join(); let m = plates.get(key); if (m) return m; const w = tall ? 160 : 320, h = tall ? 104 : 72, c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d")!;
  x.fillStyle = yellow ? "#eebd12" : "#f1f1ea"; x.fillRect(0, 0, w, h); x.strokeStyle = "#111"; x.lineWidth = 4; x.strokeRect(3, 3, w - 6, h - 6); if (!tall) { x.fillStyle = "#1c3f94"; x.fillRect(7, 7, 24, h - 14); x.fillStyle = "#fff"; x.font = "700 10px sans-serif"; x.textAlign = "center"; x.fillText("IND", 19, h - 13); }
  x.fillStyle = "#121212"; x.textAlign = "center"; x.textBaseline = "middle"; const put = (t: string, cx: number, cy: number, room: number, size: number) => { x.font = `800 ${size}px "Roboto Condensed","Arial Narrow",Arial,sans-serif`; const k = x.measureText(t).width; if (k > room) x.font = `800 ${Math.floor((size * room) / k)}px "Roboto Condensed","Arial Narrow",Arial,sans-serif`; x.fillText(t, cx, cy); };
  if (tall) { put(text.slice(0, 5), w / 2, 32, w - 22, 42); put(text.slice(6), w / 2, 74, w - 22, 40); } else put(text, w / 2 + 14, h / 2 + 3, w - 56, 48);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.42 }); plates.set(key, m); return m;
}
const COMMERCIAL: VehicleKind[] = ["taxi", "auto", "erickshaw", "bus", "schoolbus", "truck", "van"];
/** Plate positions from the road up: [x, y, z, facing forward?, lean]. */
function plateSpots(kind: VehicleKind): { p: V3; front: boolean; tall: boolean; lean: number }[] {
  const s = VEHICLE_SPECS[kind], l = s.size[2] / 2, d = DESIGNS[kind]; if (d) return [{ p: [0, kind === "policejeep" ? 0.76 : d.gc + 0.2, l + (kind === "policejeep" ? 0.175 : 0.012)], front: true, tall: false, lean: 0.03 }, { p: [0, d.gc + (d.deck ? 0.34 : 0.42), -l - 0.012], front: false, tall: false, lean: 0.03 }];
  if (kind === "cyclerickshaw") return []; if (s.cls === "two") { const zr = -s.wheelBase / 2; return [{ p: [0, kind === "sportbike" ? 0.7 : kind === "scooter" ? 0.45 : 0.56, zr - (kind === "scooter" ? 0.305 : 0.325)], front: false, tall: true, lean: 0 }]; } if (kind === "khatola") return []; if (kind === "auto" || kind === "rocketauto") return [{ p: [0, 0.62, -1.312], front: false, tall: true, lean: 0 }]; if (kind === "erickshaw") return [{ p: [0, 0.58, -1.432], front: false, tall: true, lean: 0 }];
  return [{ p: [0, 0.52, l + (kind === "van" ? 0.075 : kind === "truck" ? 0.175 : 0.14)], front: true, tall: false, lean: 0 }, { p: [0, kind === "truck" ? 0.98 : 0.52, -l - (kind === "van" ? 0.03 : kind === "truck" ? 0.05 : 0.13)], front: false, tall: false, lean: 0 }];
}
/** Signwriting: from the road up, `back` faces the rear, `side` faces out to that side. */
const LETTERING: Partial<Record<VehicleKind, { t: string; p: V3; size: number; c: string; turn: number }[]>> = {
  auto: [{ t: "फिर मिलेंगे", p: [0, 1.06, -1.33], size: 0.17, c: "#f2c230", turn: Math.PI }, { t: "कानपुर • सवारी ऑटो", p: [0, 0.93, -1.33], size: 0.075, c: "#e8e2c6", turn: Math.PI }], erickshaw: [{ t: "ई-रिक्शा", p: [0, 1.73, 1.115], size: 0.1, c: "#ffffff", turn: 0 }, { t: "जय माता दी", p: [0, 1.73, -1.515], size: 0.1, c: "#ffffff", turn: Math.PI }],
  truck: [{ t: "HORN OK PLEASE", p: [0, 1.7, -3.775], size: 0.27, c: "#ffe07a", turn: Math.PI }, { t: "बुरी नज़र वाले तेरा मुँह काला", p: [0, 1.34, -3.775], size: 0.15, c: "#ffffff", turn: Math.PI }, { t: "मेरा भारत महान", p: [0, 2.64, 3.8], size: 0.17, c: "#8c1414", turn: 0 }], taxi: [{ t: "TAXI", p: [0, 1.57, -0.115], size: 0.1, c: "#1a1a1a", turn: 0 }, { t: "TAXI", p: [0, 1.57, -0.285], size: 0.1, c: "#1a1a1a", turn: Math.PI }],
  policejeep: [{ t: "पुलिस", p: [0.945, 0.98, -0.05], size: 0.19, c: "#0b2a6b", turn: Math.PI / 2 }, { t: "पुलिस", p: [-0.945, 0.98, -0.05], size: 0.19, c: "#0b2a6b", turn: -Math.PI / 2 }, { t: "POLICE", p: [0, 1.3, -2.335], size: 0.14, c: "#0b2a6b", turn: Math.PI }], monster: [{ t: "हाथी", p: [0.985, 1.93, -0.05], size: 0.36, c: "#ffe07a", turn: Math.PI / 2 }, { t: "हाथी", p: [-0.985, 1.93, -0.05], size: 0.36, c: "#ffe07a", turn: -Math.PI / 2 }, { t: "रास्ता दो", p: [0, 2.2, -2.56], size: 0.26, c: "#ffe07a", turn: Math.PI }],
  rocketauto: [{ t: "रॉकेट ऑटो", p: [0, 1.06, -1.33], size: 0.15, c: "#ffe07a", turn: Math.PI }, { t: "दम है तो पकड़", p: [0, 0.92, -1.33], size: 0.1, c: "#ffffff", turn: Math.PI }],
  bus: [{ t: "12 कानपुर सेंट्रल", p: [0, 2.573, 5.3], size: 0.2, c: "#ffa32b", turn: 0 }, { t: "नगर सेवा", p: [1.268, 1.14, 1], size: 0.2, c: "#24435e", turn: Math.PI / 2 }, { t: "नगर सेवा", p: [-1.268, 1.14, 0], size: 0.2, c: "#24435e", turn: -Math.PI / 2 }], schoolbus: [{ t: "स्कूल बस", p: [0, 2.407, 4.05], size: 0.2, c: "#f2b705", turn: 0 }, { t: "SCHOOL BUS", p: [1.212, 0.68, 0], size: 0.24, c: "#14161a", turn: Math.PI / 2 }, { t: "SCHOOL BUS", p: [-1.212, 0.68, 0], size: 0.24, c: "#14161a", turn: -Math.PI / 2 }],
};
let blob: { geo: THREE.PlaneGeometry; mat: THREE.MeshBasicMaterial } | null = null;
/** Soft dark patch under a vehicle: grounds it at any sun angle. */
export function contactShadow() {
  if (!blob) { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d")!, g = x.createRadialGradient(64, 64, 14, 64, 64, 64); g.addColorStop(0, "rgba(0,0,0,0.62)"); g.addColorStop(0.55, "rgba(0,0,0,0.34)"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2); blob = { geo, mat: new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, toneMapped: false, color: 0x000000 }) }; }
  return blob;
}
let pool: { geo: THREE.PlaneGeometry; mat: THREE.MeshBasicMaterial } | null = null;
/** The patch of road a pair of headlamps lights up. */
export function beam() {
  if (!pool) { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d")!, im = x.createImageData(128, 128); for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) { const u = (i - 63.5) / 64, v = 1 - (j + 0.5) / 128, near = Math.min(1, v / 0.3), a = near * near * (3 - 2 * near) * Math.pow(1 - v, 1.35) * Math.exp(-2.6 * (u / (0.3 + 0.52 * v)) ** 2) * Math.min(1, (1 - Math.abs(u)) * 6), o = (j * 128 + i) * 4; im.data[o] = 255; im.data[o + 1] = 230; im.data[o + 2] = 184; im.data[o + 3] = Math.round(255 * Math.min(1, a * 1.5)); } x.putImageData(im, 0, 0); const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2); geo.rotateY(Math.PI); pool = { geo, mat: new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7, toneMapped: false }) }; }
  pool.mat.opacity = graphicsNow().post ? 0.05 : 0.16; return pool; // with post-processing the camera's exposure comes on top
}
const plateGeo = { wide: new THREE.PlaneGeometry(0.5, 0.113), tall: new THREE.PlaneGeometry(0.2, 0.13) };
const _cam = new THREE.Vector3(), _me = new THREE.Vector3(), _wm = new THREE.Matrix4(), _ws = new THREE.Vector3(), IDENTITY = new THREE.Matrix4();
/** Distances (m) at which lettering, cabins and fine trim stop being drawn. */
const NEAR = { letters: 26, cabin: 42, kit: 30 };
const plain = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
/** The same part for the far side of the street. */
export const plainly = (g: THREE.BufferGeometry, cell = 0.07) => { let l = plain.get(g); if (!l) { l = coarsen(g, cell, true); plain.set(g, l); } return l; };

export function VehicleModel({ kind, color, state, wheelSpin, stoppedRef, lightsRef, poseRef, shade = true }: { kind: VehicleKind; color: number; /** Throws its own shadow; the traffic has its shadows drawn all together (FarTraffic.tsx). */ shade?: boolean; state?: RefObject<VehicleVisualState>; wheelSpin?: boolean; stoppedRef?: RefObject<boolean>; lightsRef?: RefObject<boolean>; /** Receives the chassis pose each frame so riders can lean with the frame. */ poseRef?: RefObject<BodyPose> }) {
  const s = VEHICLE_SPECS[kind], H = s.size[1], car = !!DESIGNS[kind], layout = useMemo(() => wheelLayout(kind), [kind]);
  const skin = useMemo(() => { const lamp = new THREE.Vector4(); return { lamp, kit: kitSkin(color, lamp), car: car ? carSkin(kind, color, lamp) : null }; }, [kind, color, car]); useEffect(() => () => { skin.kit.mat.dispose(); skin.car?.dispose(); }, [skin]);
  const body = useRef<THREE.Group>(null), road = useRef<THREE.Group>(null), fine = useRef<THREE.Group>(null), cabin = useRef<THREE.Group>(null), far = useRef<THREE.Mesh>(null), frame = useRef<THREE.Mesh>(null), detailed = useRef(true), anchors = useRef<(THREE.Group | null)[]>([]), rims = useRef<(THREE.Group | null)[]>([]), spin = useRef(0), susp = useRef({ pitch: 0, roll: 0, posed: false });
  const rest = useMemo(() => layout.map(w => new THREE.Matrix4().makeTranslation(w.x, s.wheelR - H / 2, w.z)), [layout, s.wheelR, H]), reach = useMemo(() => ({ axle: Math.max(0.6, ...layout.map(w => Math.abs(w.z))), track: Math.max(0.3, ...layout.map(w => Math.abs(w.x))) }), [layout]);
  useFrame(({ camera, clock }, dt) => {
    const st = state?.current, b = body.current; if (!b || st?.off) return;
    const sp = st?.speed ?? (wheelSpin && !stoppedRef?.current ? 8 : 0); spin.current = (spin.current + (sp * dt) / s.wheelR) % (Math.PI * 2); for (const g of rims.current) if (g) g.rotation.x = spin.current;
    // The chassis pitches and rolls on its springs (two-wheelers lean about the tyre contact line); wheels stay planted. See suspension.ts.
    const cls = s.cls as SuspensionClass, tgt = attitudeTarget(cls, st?.accel ?? 0, st?.lat ?? 0), k = 1 - Math.exp(-Math.min(dt, 0.1) * 6), u = susp.current; u.pitch += (tgt.pitch - u.pitch) * k; u.roll += (tgt.roll - u.roll) * k;
    const lim = cls === "two" ? u : limitToArch(u.pitch, u.roll, reach.axle, reach.track), pose = bodyPose(cls, lim.pitch, lim.roll, H / 2), steer = -roadWheelAngle(s, st?.steer ?? 0, st?.speed ?? 0); b.rotation.x = pose.pitch; b.rotation.z = pose.roll; b.position.set(pose.x, pose.y, 0);
    if (road.current) { const e = road.current.parent!.matrixWorld.elements, x = e[12], z = e[14], w = reach.axle, front = bumpAt(x + e[8] * w, z + e[10] * w), back = bumpAt(x - e[8] * w, z - e[10] * w), r = road.current; if (front || back || r.position.y) { r.position.y = (front + back) / 2; r.rotation.x = Math.atan2(back - front, 2 * w); } }
    if (poseRef?.current) { poseRef.current.pitch = pose.pitch; poseRef.current.roll = pose.roll; poseRef.current.x = pose.x; poseRef.current.y = pose.y; }
    const active = Math.abs(pose.pitch) + Math.abs(pose.roll) + Math.abs(steer) > 1e-5; if (active || u.posed) { anchors.current.forEach((g, i) => { if (g) wheelLocalMatrix(_wm, pose, cls === "two", rest[i], IDENTITY, layout[i].front ? steer : 0).decompose(g.position, g.quaternion, _ws); }); u.posed = active; }
    const lights = lightsRef?.current ?? st?.lights ?? false, braking = !!st?.brake || !!stoppedRef?.current, ind = st?.indicator ?? 0, blink = clock.elapsedTime * 2.6 % 2 < 1; skin.lamp.set(lights ? 1.35 : 0, braking ? 2 : lights ? 0.7 : 0, blink && (ind === -1 || ind === 2) ? 1.2 : 0, blink && (ind === 1 || ind === 2) ? 1.2 : 0);
    skin.kit.siren.value = st?.siren ? 1 : 0; b.getWorldPosition(_me); camera.getWorldPosition(_cam); const g = graphicsNow(), away = _me.distanceTo(_cam); b.visible = away < vehicleCullDistance(g.viewDistance); if (!b.visible) return;
    const d = away / g.near, close = d < NEAR.cabin; if (fine.current) fine.current.visible = d < NEAR.letters; if (cabin.current) cabin.current.visible = close; if (far.current) far.current.visible = !close;
    const fineKit = d < NEAR.kit; if (fineKit !== detailed.current) { detailed.current = fineKit; const pick = (m: THREE.Mesh | undefined | null, g: THREE.BufferGeometry) => { if (m) m.geometry = fineKit ? g : plainly(g); }; pick(frame.current, kitGeometry(kind)); layout.forEach((w, i) => pick(rims.current[i]?.children[0] as THREE.Mesh | undefined, wheelMesh(s.wheelR, w.width, w.style))); }
  });
  const patch = contactShadow(), text = plateText(kind, color), yellow = COMMERCIAL.includes(kind);
  return <group ref={road}><group ref={body} name="vehicle">
    <mesh geometry={patch.geo} material={patch.mat} position={[0, -H / 2 + 0.016, 0]} scale={[s.size[0] * 1.55, 1, s.size[2] * 1.22]} renderOrder={2} />
    {skin.car ? <><group ref={cabin}><mesh geometry={carGeometry(kind)} material={skin.car.near} castShadow={shade} receiveShadow /><mesh geometry={carGeometry(kind)} material={skin.car.glass} renderOrder={3} /><mesh geometry={kitGeometry(kind)} material={skin.kit.mat} /></group><mesh ref={far} geometry={carGeometry(kind, 0.1)} material={skin.car.far} visible={false} /></> : <mesh ref={frame} geometry={kitGeometry(kind)} material={skin.kit.mat} castShadow={shade} receiveShadow />}
    {layout.map((w, i) => <group key={i} ref={g => { anchors.current[i] = g; }} position={[w.x, s.wheelR - H / 2, w.z]}><group ref={g => { rims.current[i] = g; }}><mesh geometry={wheelMesh(s.wheelR, w.width, w.style)} material={modelMaterial(true)} rotation={[0, w.x < 0 ? Math.PI : 0, 0]} castShadow={shade} /></group></group>)}
    <group ref={fine} position={[0, -H / 2, 0]}>
      {plateSpots(kind).map((q, i) => <mesh key={i} geometry={q.tall ? plateGeo.tall : plateGeo.wide} material={plateMat(text, yellow, q.tall)} position={q.p} rotation={[q.front ? -q.lean : q.lean, q.front ? 0 : Math.PI, 0]} />)}
      {LETTERING[kind]?.map((l, i) => <SignText key={i} position={l.p} rotation={[0, l.turn, 0]} fontSize={l.size} color={l.c}>{l.t}</SignText>)}
    </group>
  </group></group>;
}

/** Test hook: bounds of the sculpted body, for every car class. */
export function carBodyBounds(kind: VehicleKind) { const g = carGeometry(kind, 0.1); g.computeBoundingBox(); return g.boundingBox!.clone(); }
export const CAR_KINDS = Object.keys(DESIGNS) as VehicleKind[];
