"use client";
/**
 * The small things that make a street feel alive and a fast car feel fast: steam over the tea, exhaust behind old engines, sparks from a
 * tired pole and the lights going out with it, beams of light standing in mist and dust, marigolds raining down when a mission is done,
 * and the picture itself rushing past at speed.
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useRapier } from "@react-three/rapier";
import * as THREE from "three";
import { VEHICLE_SPECS } from "@kanpurverse/shared";
import { graphicsNow, useGraphics, useStore, tl } from "../state/store";
import { smoke, steam } from "./Dust";
import { mark } from "./combatRuntime";
import { headlamps } from "./lampPool";
import { mains, stepMains } from "./mains";
import { nightFactor } from "./NightLights";
import { streetPoles, streetStalls } from "./propPlacement";
import { street } from "./carjack";
import { drawnPos, party, playerMotion, playerPos, vehicleTelemetry } from "./refs";
import { film, liveSky, sunNow } from "./skyTexture";
import { daylight, shine } from "./daylight";
import { indoors } from "./homeLife";
import { runtime } from "./playerStatus";
import { weatherNow } from "./weather";
import { sfx } from "../audio/sfx";

export function Flair() { return <><Breath /><Shade /><Beams /><Petals /></>; }

const SOOTY = new Set(["auto", "bus", "schoolbus", "truck", "offroader", "cruiser", "van"]);
/** Steam, exhaust, sparks, the mains, and the rush of speed. Nothing here is drawn by itself; it only tells others when. */
function Breath() {
  const next = useRef({ steam: 0, fumes: 0, arc: 14 });
  useFrame(({ camera }, raw) => {
    const dt = Math.min(raw, 0.1), s = useStore.getState(), q = next.current, x = playerPos.x, z = playerPos.z; if (s.paused) return; const e = camera.matrixWorld.elements, lx = -e[8], lz = -e[10], ahead = (px: number, pz: number) => (px - camera.position.x) * lx + (pz - camera.position.z) * lz > -2;
    // the tea is always on
    q.steam -= dt; if (q.steam <= 0 && graphicsNow().dustScale > 0) { q.steam = 0.17; for (const st of streetStalls.list) if (st.kind === "chai" && Math.random() < 0.8) { const d = Math.hypot(st.p[0] - x, st.p[1] - z); if (d < 26 && ahead(st.p[0], st.p[1])) steam(st.p[0] + Math.sin(st.rot) * -0.15 + (Math.random() - 0.5) * 0.3, 1.18, st.p[1] + Math.cos(st.rot) * -0.15 + (Math.random() - 0.5) * 0.3, 0.55 + Math.random() * 0.5); } }
    // old diesels and two-strokes
    q.fumes -= dt; const sim = street.sim; if (q.fumes <= 0 && sim) { q.fumes = 0.075; const i = Math.floor(Math.random() * Math.min(sim.movers.length, street.kinds.length)), m = sim.movers[i], kind = street.kinds[i]; for (let k = 0; k < 4; k++) { const j = (i + k * 7) % Math.max(1, Math.min(sim.movers.length, street.kinds.length)), n = sim.movers[j], kd = street.kinds[j]; if (!n?.live || !SOOTY.has(kd) || Math.hypot(n.x - x, n.z - z) > 30 || !ahead(n.x, n.z)) continue; const back = VEHICLE_SPECS[kd].size[2] / 2 + 0.1; smoke(n.x - Math.sin(n.yaw) * back + Math.cos(n.yaw) * 0.3, 0.32, n.z - Math.cos(n.yaw) * back - Math.sin(n.yaw) * 0.3, 0.6 + Math.random() * 0.9 + (n.v < 2 ? 0.2 : 0)); break; } void m; void kind; }
    // the mains
    const night = nightFactor(), was = stepMains(dt, night, performance.now() < party.until || !!s.cutscene || s.mission?.def.id === "story_08_finale"); const spark = (far: number) => { let best: { x: number; z: number } | null = null, score = Infinity; for (const p of streetPoles.list) { const d = Math.hypot(p.p[0] - x, p.p[1] - z); if (d < 9 || d > far || !ahead(p.p[0], p.p[1])) continue; const v = d * (0.6 + Math.random()); if (v < score) { score = v; best = { x: p.p[0], z: p.p[1] }; } } if (!best) return; mark({ kind: "arc", x: best.x, y: 7.4, z: best.z, dx: 0, dy: -1, dz: 0, power: 1 }); sfx.arc(best.x, best.z); };
    if (was === "off") { spark(80); sfx.clack(); if (!s.dialogue) s.toast(tl("बत्ती गुल!", "Power cut!")); } else if (was === "on") { if (!s.dialogue) s.toast(tl("बत्ती आ गई!", "The lights are back!")); sfx.ui(); }
    q.arc -= dt * (1 + 1.6 * weatherNow.rain); if (q.arc <= 0) { q.arc = 16 + Math.random() * 26; if (night > 0.25 || weatherNow.rain > 0.4) spark(46); }
    // speed pulls at the edge of the picture; a blow or a blast shakes its colours
    const v = s.inVehicle ? Math.abs(vehicleTelemetry.speed) : 0, calm = s.settings.reduceMotion || !!s.cutscene, rush = calm ? 0 : Math.min(1, Math.max(0, (v - 17) / 30) + (runtime.wind && playerMotion.speed > 9 ? 0.45 : 0)); film.rush.value += (rush - film.rush.value) * Math.min(1, dt * 3.4); film.pulse.value = calm ? 0 : Math.max(0, film.pulse.value - dt * 2.6);
  });
  useEffect(() => () => { mains.v = 1; film.rush.value = film.pulse.value = 0; }, []); return null;
}

/** Is the street ahead in the sun? A few lines towards it from eye height, four times a second. */
const _look = new THREE.Vector3();
function Shade() {
  const { world, rapier } = useRapier(), q = useRef({ to: 0, at: 0 });
  useFrame(({ camera }, raw) => { const now = performance.now(), k = q.current; if (now > k.at) { k.at = now + 240; let dark = 0, all = 0; const s = liveSky.uniforms.uSunDir.value, bright = Math.max(sunNow.value.x, sunNow.value.y, sunNow.value.z); if (s.y > 0.02 && bright > 0.3) { camera.getWorldDirection(_look); const flat = Math.hypot(_look.x, _look.z) || 1, lx = _look.x / flat, lz = _look.z / flat; for (const far of [4, 9, 16, 26]) for (const side of [-0.28, 0.28]) { all++; if (world.castRay(new rapier.Ray({ x: camera.position.x + (lx + lz * side) * far, y: 1.3, z: camera.position.z + (lz - lx * side) * far }, s), 90, true, rapier.QueryFilterFlags.ONLY_FIXED)) dark++; } } k.to = all ? (dark / all) * Math.min(1, bright / 1.2) : 0; } film.shade.value += (k.to - film.shade.value) * Math.min(1, Math.min(raw, 0.1) * 1.3); });
  useEffect(() => () => { film.shade.value = 0; }, []); return null;
}

// ---- beams ----
/** Two cones of light in front of her own headlamps: hardly there on a clear night, solid in fog, rain and dust. */
function Beams() {
  const kit = useMemo(() => {
    const L = 15, g = new THREE.CylinderGeometry(1, 0.06, L, 22, 6, true); g.translate(0, L / 2, 0); g.rotateX(Math.PI / 2); const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 0 }, uTime: { value: 0 }, uFloor: { value: 0 } }, vertexShader: "varying vec3 vW, vN, vAx; varying float vZ; void main() { float w = 0.09 + position.z * 0.155; vec3 p = vec3(position.xy * w / max(0.06, mix(0.06, 1.0, position.z / 15.0)), position.z); vZ = position.z / 15.0; vec4 q = modelMatrix * vec4(p, 1.0); vW = q.xyz; vAx = normalize((modelMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz); vN = normalize((modelMatrix * vec4(normal.xy, 0.0, 0.0)).xyz); gl_Position = projectionMatrix * viewMatrix * q; }",
      fragmentShader: "varying vec3 vW, vN, vAx; varying float vZ; uniform float uK, uTime, uFloor; float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); } void main() { vec3 e = normalize(cameraPosition - vW); float face = abs(dot(e, normalize(vN))), along = dot(e, vAx), a = pow(face, 2.2) * (1.0 - 0.8 * along * along) * pow(max(0.0, 1.0 - vZ), 2.4) * smoothstep(1.0, 0.5, vZ) * smoothstep(0.0, 0.04, vZ) * smoothstep(0.02, 0.7, vW.y - uFloor) * (0.55 + 0.9 * n(vW.xz * 0.9 + vec2(uTime * 0.6, vW.y * 2.0 - uTime * 0.25))); gl_FragColor = vec4(vec3(1.0, 0.9, 0.7) * a * uK, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }" });
    const cones = [0, 1].map(() => { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.visible = false; m.renderOrder = 6; return m; }); return { g, mat, cones };
  }, []); useEffect(() => () => { kit.g.dispose(); kit.mat.dispose(); }, [kit]);
  useFrame(({ clock }) => { const thick = Math.min(1, (1 - weatherNow.fogFar) * 1.1 + weatherNow.rain * 0.35 + weatherNow.dust * 0.4), k = headlamps.power > 0 && useStore.getState().inVehicle ? (0.025 + 0.5 * thick) * (0.25 + 0.75 * nightFactor()) : 0; kit.mat.uniforms.uK.value = k * shine() * 1.5; kit.mat.uniforms.uTime.value = clock.elapsedTime % 600; kit.mat.uniforms.uFloor.value = headlamps.to[0].y; kit.cones.forEach((m, i) => { m.visible = k > 0.002; if (!m.visible) return; m.position.copy(headlamps.from[i]); m.lookAt(headlamps.to[i]); }); });
  return <>{kit.cones.map((m, i) => <primitive key={i} object={m} />)}</>;
}

// ---- marigolds ----
const PETALS = 260, FALL = 7.5;
/** Let petals rain down round a point. */
export const shower = { at: -99, x: 0, y: 0, z: 0, wanted: false };
export function celebrate() { shower.wanted = true; }
function Petals() {
  const g = useGraphics(), n = g.effects === "low" ? 90 : g.effects === "medium" ? 170 : PETALS, won = useStore(s => (s.missionResult?.success ? s.missionResult.id : "")), kit = useMemo(() => {
    const geo = new THREE.InstancedBufferGeometry(), seed = new Float32Array(PETALS * 4); let s = 777; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; for (let i = 0; i < seed.length; i++) seed[i] = rnd(); geo.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 0, 0.35, -0.7, 0, 0.35, 0.7, 1, 0, 0], 3)); geo.setIndex([0, 2, 1, 1, 2, 3]); geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seed, 4));
    const u = { uAt: { value: new THREE.Vector3() }, uT: { value: 99 }, uLight: { value: new THREE.Vector3(1, 1, 1) } };
    const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: u, vertexShader: `attribute vec4 aSeed; uniform vec3 uAt; uniform float uT; varying vec3 vC; void main() {
      float t = uT - aSeed.w * 1.7, a = aSeed.x * 6.283, r = 3.6 * sqrt(aSeed.y), fall = 0.75 + 0.55 * aSeed.z, top = 4.4 + 1.6 * aSeed.w, y = max(0.02, top - fall * max(t, 0.0)), air = step(0.021, y), k = min(t, (top - 0.02) / fall); vec3 c = uAt + vec3(cos(a) * r + 0.35 * sin(k * 2.1 + aSeed.w * 20.0) + 0.3 * k, y, sin(a) * r + 0.35 * cos(k * 1.7 + aSeed.x * 30.0));
      float spin = k * (2.0 + 3.0 * aSeed.z) + a, tilt = air * k * (3.0 + 2.0 * aSeed.y), size = (0.019 + 0.014 * aSeed.z) * step(0.0, t) * smoothstep(${FALL.toFixed(1)}, ${(FALL - 1).toFixed(1)}, uT); vec3 q = position * size; q.yz = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * q.yz; q.xz = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * q.xz; vC = aSeed.z < 0.5 ? vec3(0.95, 0.34, 0.02) : aSeed.z < 0.8 ? vec3(1.0, 0.62, 0.05) : vec3(0.75, 0.06, 0.12); vC *= 0.8 + 0.4 * aSeed.y; gl_Position = projectionMatrix * viewMatrix * vec4(c + q, 1.0); }`,
      fragmentShader: "varying vec3 vC; uniform vec3 uLight; void main() { gl_FragColor = vec4(vC * uLight, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }" }), mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.visible = false; return { geo, mat, mesh, u };
  }, []); useEffect(() => () => { kit.geo.dispose(); kit.mat.dispose(); }, [kit]); useEffect(() => { if (won) celebrate(); }, [won]);
  useFrame(({ clock }) => { if (shower.wanted && !useStore.getState().cutscene) { shower.wanted = false; Object.assign(shower, { at: clock.elapsedTime, x: drawnPos.x, y: drawnPos.y, z: drawnPos.z }); kit.u.uAt.value.set(shower.x, shower.y, shower.z); } const t = clock.elapsedTime - shower.at; kit.mesh.visible = t >= 0 && t < FALL && !indoors.home; if (!kit.mesh.visible) return; kit.geo.instanceCount = n; kit.u.uT.value = t; daylight(kit.u.uLight.value, 0.3, 0.34).addScalar(0.12 * shine()); });
  return <primitive object={kit.mesh} />;
}
