"use client";
/** Ambient light and reflections for a still scene (menus, reviews): the same computed sky as the game, at a fixed time of day. The running game keeps its own up to date in Sky.tsx. */
import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import { fillAir, HAZE, newAir, sunAt } from "./atmosphere";
import { SkyCapture, SkyTexture } from "./skyTexture";

export type SkyPeriod = "day" | "sunset" | "night";
const HOUR: Record<SkyPeriod, number> = { day: 14.2, sunset: 17.4, night: 22 };
export function SkyLight({ period, strength = 1 }: { period: SkyPeriod; strength?: number }) {
  const gl = useThree(s => s.gl), scene = useThree(s => s.scene);
  useEffect(() => { const air = fillAir(newAir(), sunAt(HOUR[period] / 24), HAZE.clear), sky = new SkyTexture(), night = period === "night" ? 1 : 0; sky.show(air); sky.uniforms.uSunDir.value.set(...air.sun); sky.uniforms.uNightSky.value = night; const shot = new SkyCapture(gl, sky), before = scene.environment, level = scene.environmentIntensity; scene.environment = shot.take(air, night); scene.environmentIntensity = strength * (period === "day" ? 0.9 : period === "sunset" ? 1.5 : 3); return () => { scene.environment = before; scene.environmentIntensity = level; shot.dispose(); sky.texture.dispose(); }; }, [gl, scene, period, strength]);
  return null;
}
