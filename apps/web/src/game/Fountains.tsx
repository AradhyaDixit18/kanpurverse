"use client";
/**
 * Fountains (gardens.ts says where). Every drop flies the arc its jet gives it, worked out on the graphics card, so a whole fountain is one
 * draw and costs the processor nothing. For an hour after half past seven the one at the JK Temple dances in coloured light.
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useGraphics, useStore } from "../state/store";
import { FOUNTAINS } from "./gardens";
import { nightFactor } from "./NightLights";
import { useLamp } from "./lampPool";
import { playerPos } from "./refs";

const REACH = 190;
/** How much of a show there is at this hour, 0..1. */
export const showing = (hour: number) => Math.max(0, Math.min(1, Math.min((hour - 19.4) / 0.1, (20.6 - hour) / 0.1)));
/** One drop: which jet it belongs to (its angle), how far out it falls, how high it rises, and where in its flight it starts. */
export function drops(n: number, r: number, high: number, rnd = Math.random): { jet: Float32Array; seed: Float32Array } {
  const jet = new Float32Array(n * 3), seed = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const u = rnd(), kind = u < 0.34 ? 0 : u < 0.8 ? 1 : 2, k = kind === 1 ? 16 : 8, a = kind ? ((Math.floor(rnd() * k) + 0.5) / k) * Math.PI * 2 : rnd() * Math.PI * 2; jet[i * 3] = a + (rnd() - 0.5) * 0.05; jet[i * 3 + 1] = kind === 0 ? r * 0.16 * rnd() : kind === 1 ? r * (0.8 + 0.06 * rnd()) : -r * (0.7 + 0.05 * rnd()); jet[i * 3 + 2] = high * (kind === 0 ? 0.86 + 0.14 * rnd() : kind === 1 ? 0.5 + 0.04 * rnd() : 0.34 + 0.03 * rnd()); seed[i * 2] = rnd(); seed[i * 2 + 1] = rnd(); } return { jet, seed };
}
const vertex = `attribute vec3 aJet; attribute vec2 aSeed; uniform float uTime, uShow, uSize, uRim; varying float vFade; varying vec3 vHue;
  void main() { float out_ = abs(aJet.y), beat = mix(1.0, 0.55 + 0.45 * abs(sin(uTime * 1.9 + aJet.x * (aJet.y < 0.0 ? 2.0 : 1.0))), uShow), h = aJet.z * beat, rise = sqrt(2.0 * h / 9.8), T = rise * 2.0, t = fract(uTime / T + aSeed.x) * T; vec2 way = vec2(cos(aJet.x), sin(aJet.x));
    float along = aJet.y < 0.0 ? uRim - out_ * (t / T) : out_ * (t / T); vec3 p = vec3(way.x * along, 9.8 * rise * t - 4.9 * t * t, way.y * along); p.xz += (aSeed - 0.5) * 0.12 * t; vec4 m = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = min(9.0, uSize * (0.7 + 0.6 * aSeed.y) * (1.0 + t * 0.5) / max(0.4, -m.z));
    vFade = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(T * 0.9, T, t)); float q = fract(uTime * 0.045 + step(aJet.y, 0.0) * 0.42 + smoothstep(1.0, 1.2, out_) * 0.2); vHue = mix(clamp(abs(fract(q + vec3(0.0, 0.667, 0.333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0), vec3(1.0), 0.22); }`;
const fragment = `uniform float uShow, uNight; uniform vec3 uSky; varying float vFade; varying vec3 vHue; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float d = dot(q, q); if (d > 1.0) discard; vec3 white = mix(uSky, vec3(1.0), 0.45), c = mix(white, white * 0.32 + vec3(0.2, 0.17, 0.12), uNight); c = mix(c, vHue * 1.7, uShow * uNight); gl_FragColor = vec4(c, (1.0 - d) * 0.62 * vFade);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }`;
function Fountain({ at, many }: { at: (typeof FOUNTAINS)[number]; many: number }) {
  const o = useRef<THREE.Points>(null), kit = useMemo(() => { const g = new THREE.BufferGeometry(), d = drops(many, at.r, at.high); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(many * 3), 3)); g.setAttribute("aJet", new THREE.BufferAttribute(d.jet, 3)); g.setAttribute("aSeed", new THREE.BufferAttribute(d.seed, 2)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, at.high / 2, 0), at.high + at.r);
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uShow: { value: 0 }, uNight: { value: 0 }, uSize: { value: 40 }, uRim: { value: at.r }, uSky: { value: new THREE.Color(0.75, 0.84, 0.95) } }, vertexShader: vertex, fragmentShader: fragment }); return { g, mat }; }, [at, many]); useEffect(() => () => { kit.g.dispose(); kit.mat.dispose(); }, [kit]); const lamp = useLamp(() => ({ x: at.x, y: at.y + 1.6, z: at.z, color: "#ffe2b0", power: 0, reach: 24 }), [at]);
  useFrame(({ gl, camera }, dt) => { const p = o.current; if (!p) return; p.visible = Math.hypot(playerPos.x - at.x, playerPos.z - at.z) < REACH; if (!p.visible) return; const u = kit.mat.uniforms; u.uTime.value = (u.uTime.value + Math.min(dt, 0.1)) % 600; u.uNight.value = nightFactor(); u.uShow.value = showing(useStore.getState().worldTime * 24); u.uSize.value = (gl.domElement.height / Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360)) * 0.026; lamp.power = (10 + 34 * u.uShow.value) * u.uNight.value; const q = (u.uTime.value * 0.045) % 1; if (u.uShow.value > 0) lamp.color.setHSL(q, 0.75, 0.6); else lamp.color.set("#ffe2b0"); });
  return <points ref={o} geometry={kit.g} material={kit.mat} position={[at.x, at.y, at.z]} renderOrder={5} />;
}
export function Fountains() { const many = useGraphics().crowd > 12 ? 4200 : 1400; return <>{FOUNTAINS.map((f, i) => <Fountain key={i} at={f} many={many} />)}</>; }
