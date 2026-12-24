"use client";
/**
 * Ambient light and reflections from a small sky computed on the GPU (gradient, sun, haze, sunlit ground), captured once
 * for each part of the day. It replaces the downloaded HDR photographs.
 */
import { useMemo } from "react";
import { Environment } from "@react-three/drei";
import * as THREE from "three";

export type SkyPeriod = "day" | "sunset" | "night";
type Triple = [number, number, number];
interface Look { top: Triple; horizon: Triple; ground: Triple; sun: Triple; sunDir: Triple; sharp: number; glow: number; intensity: number }
/** Linear light values. The sun is far brighter than the sky, which is what gives car paint and water their glints. */
export const LOOKS: Record<SkyPeriod, Look> = {
  day: { top: [0.16, 0.36, 0.78], horizon: [0.86, 0.93, 1], ground: [0.3, 0.26, 0.2], sun: [34, 31, 26], sunDir: [0.45, 0.72, 0.35], sharp: 900, glow: 0.35, intensity: 0.75 },
  sunset: { top: [0.17, 0.2, 0.42], horizon: [1.15, 0.6, 0.3], ground: [0.17, 0.12, 0.09], sun: [30, 14, 5], sunDir: [-0.78, 0.16, 0.5], sharp: 500, glow: 0.9, intensity: 0.7 },
  night: { top: [0.012, 0.018, 0.05], horizon: [0.09, 0.075, 0.075], ground: [0.03, 0.024, 0.018], sun: [0.6, 0.7, 0.9], sunDir: [0.3, 0.7, -0.5], sharp: 900, glow: 0.05, intensity: 0.35 },
};
const vertexShader = "varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
const fragmentShader = "uniform vec3 top, horizon, ground, sun, sunDir; uniform float sharp, glow; varying vec3 vDir;" +
  "void main(){ vec3 d = normalize(vDir); vec3 sky = mix(horizon, top, pow(max(d.y, 0.0), 0.5)); float s = max(dot(d, normalize(sunDir)), 0.0);" +
  " sky += sun * pow(s, sharp) + sun * 0.02 * glow * pow(s, 8.0); vec3 land = ground * (0.55 + 0.45 * smoothstep(-1.0, 0.0, d.y)) + horizon * 0.08;" +
  " gl_FragColor = vec4(mix(land, sky, smoothstep(-0.03, 0.03, d.y)), 1.0); }";
export function SkyLight({ period, strength = 1 }: { period: SkyPeriod; strength?: number }) {
  const look = LOOKS[period];
  const uniforms = useMemo(() => { const v = (t: Triple) => ({ value: new THREE.Vector3(...t) }); return { top: v(look.top), horizon: v(look.horizon), ground: v(look.ground), sun: v(look.sun), sunDir: v(look.sunDir), sharp: { value: look.sharp }, glow: { value: look.glow } }; }, [look]);
  return <Environment key={period} resolution={128} frames={1} background={false} environmentIntensity={look.intensity * strength}>
    <mesh scale={50}><sphereGeometry args={[1, 48, 24]} /><shaderMaterial vertexShader={vertexShader} fragmentShader={fragmentShader} uniforms={uniforms} side={THREE.BackSide} depthWrite={false} /></mesh>
  </Environment>;
}
