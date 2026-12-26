"use client";
/**
 * Every lamp that really throws light. When a light joins or leaves the scene the graphics card has to rebuild every material, which
 * stops the picture for a second, so a small fixed set of lights always exists and is lent to whichever lamps matter most where the
 * player stands: shop bulbs, the nearest street lamps, a firecracker's flash, the headlamps of the vehicle being driven.
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useGraphics } from "../state/store";
import { playerPos } from "./refs";

export interface Lamp { x: number; y: number; z: number; color: THREE.Color; /** Candela; 0 is off. */ power: number; reach: number; /** Always lit, ahead of the rest. */ urgent?: boolean; /** Told how much of its light is real, 0 to 1. */ lent?: number }
const lamps = new Set<Lamp>();
/** Lists too long to keep registered one by one hand over their nearest few instead. */
export const lampSources = new Set<(add: (l: Lamp, d: number) => void) => void>();
/** A lamp fixed in the city. Change `power` at any time. */
export function useLamp(place: () => { x: number; y: number; z: number; color: string; power: number; reach: number }, deps: unknown[]) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const lamp = useMemo<Lamp>(() => { const p = place(); return { ...p, color: new THREE.Color(p.color) }; }, deps);
  useEffect(() => { lamps.add(lamp); return () => { lamps.delete(lamp); }; }, [lamp]); return lamp;
}
/** Headlamps of the vehicle in hand: where the two beams start, where they point, and how bright they are. */
export const headlamps = { power: 0, from: [new THREE.Vector3(), new THREE.Vector3()], to: [new THREE.Vector3(), new THREE.Vector3()] };

// A lamp that is dark, as all of them are by day, or out of reach costs almost nothing: that is asked before anything is worked out. Six dark
// lamps used to take an eighth of the time of a whole picture at noon.
{ const pars = "lights_pars_begin", part = "lights_fragment_begin", chunk = THREE.ShaderChunk[part];
  if (!chunk.includes("lampReaches")) {
    THREE.ShaderChunk[pars] += "\nbool lampReaches( const in vec3 color, const in vec3 way, const in float reach ) { return color != vec3( 0.0 ) && ( reach <= 0.0 || dot( way, way ) < reach * reach ); }\n";
    THREE.ShaderChunk[part] = chunk.replace(/(get(Point|Spot)LightInfo\( (pointLight|spotLight), geometryPosition, directLight \);)([\s\S]*?)(RE_Direct\([^;]*;)/g, (_, info: string, _kind: string, lamp: string, between: string, shade: string) => `if ( lampReaches( ${lamp}.color, ${lamp}.position - geometryPosition, ${lamp}.distance ) ) { ${info}${between}if ( directLight.visible ) ${shade} }`);
  }
}

// The only spotlights in the city are the two headlamps, and headlamps are dipped: full on the road, little above the level of the lamp, so
// that a white van in front is bright round the bumper and does not glow from top to bottom.
{ const part = "lights_pars_begin", chunk = THREE.ShaderChunk[part]; if (!chunk.includes("dipped")) THREE.ShaderChunk[part] = chunk.replace(/(float spotAttenuation = getSpotAttenuation\([^;]*;)/, "$1\n\t\t{ float dipped = dot( light.direction - spotLight.direction, viewMatrix[ 1 ].xyz ); spotAttenuation *= mix( 0.14, 1.0, smoothstep( - 0.1, - 0.03, dipped ) ); }"); }

/** Mount once, after everything that moves a lamp. */
export function LampPool() {
  const g = useGraphics(), points = useRef<(THREE.PointLight | null)[]>([]), spots = useRef<(THREE.SpotLight | null)[]>([]), aims = useMemo(() => [new THREE.Object3D(), new THREE.Object3D()], []), found = useMemo(() => [] as { lamp: Lamp; d: number }[], []);
  useFrame(() => {
    for (const f of found) f.lamp.lent = 0; found.length = 0; const add = (lamp: Lamp, d: number) => { if (lamp.power > 0) found.push({ lamp, d }); };
    for (const l of lamps) { const d = Math.hypot(l.x - playerPos.x, l.z - playerPos.z); if (l.urgent) add(l, -1000); else if (d < l.reach + 26) add(l, d); }
    for (const s of lampSources) s(add); found.sort((a, b) => a.d - b.d); const n = points.current.length, cut = found[n]?.d ?? Infinity;
    points.current.forEach((light, i) => {
      if (!light) return; const f = found[i]; if (!f) { light.intensity = 0; return; }
      // the last lamp in fades as the next one draws level, so the change-over never shows
      const l = f.lamp, share = Math.min(1, Math.max(0, (cut - f.d) / 7)); l.lent = share; light.position.set(l.x, l.y, l.z); light.color.copy(l.color); light.distance = l.reach; light.intensity = l.power * share;
    });
    spots.current.forEach((light, i) => { if (!light) return; light.intensity = headlamps.power / spots.current.length; light.position.copy(headlamps.from[i]); light.position.y += 0.7; /* thrown from a little higher than the lamps are, or every pebble in the road throws light back */ aims[i].position.copy(headlamps.to[i]); aims[i].updateMatrixWorld(); light.target = aims[i]; });
  });
  return <group name="lamps">
    {Array.from({ length: g.lamps }, (_, i) => <pointLight key={`p${g.lamps}:${i}`} ref={r => { points.current[i] = r; points.current.length = g.lamps; }} intensity={0} decay={2} />)}
    {Array.from({ length: g.beams }, (_, i) => <spotLight key={`s${g.beams}:${i}`} ref={r => { spots.current[i] = r; spots.current.length = g.beams; }} intensity={0} angle={0.52} penumbra={0.65} distance={55} decay={1.4} color="#fff1d6" castShadow={false} />)}
    {aims.map((a, i) => <primitive key={i} object={a} />)}
  </group>;
}
