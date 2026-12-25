"use client";
/**
 * Kanpur's famous places at their mapped positions (landmarkPlaces.ts lists them, landmarkModels.ts has the models). The map worker builds
 * a place the first time it comes into view; people and vehicles collide with a few simple blocks rather than the full model.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { RigidBody, CuboidCollider, TrimeshCollider } from "@react-three/rapier";
import type * as THREE from "three";
import { modelMaterial } from "./mesher";
import { placesOf, type Place } from "./landmarkPlaces";
import { city } from "./tileYard";
import { unpack } from "./packing";
import { SignText } from "./SignText";
import type { GeoData } from "./roads";
import { playerPos } from "./refs";
import { useStore } from "../state/store";

function Built({ place, solid }: { place: Place; solid: boolean }) {
  const [geometry, setGeometry] = useState<THREE.BufferGeometry | null>(null), english = useStore(s => s.settings.lang === "english");
  useEffect(() => { let on = true, made: THREE.BufferGeometry | null = null; void city.yard?.place(place.id).then(p => { if (!on || !p) return; made = unpack(p); setGeometry(made); }); return () => { on = false; made?.dispose(); }; }, [place]);
  const hull = useMemo(() => { if (!place.hull) return null; const v: number[] = [], r = place.hull; for (let i = 0; i < r.length; i++) { const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length], [ox, oz] = place.p; v.push(ax - ox, 0, az - oz, bx - ox, 0, bz - oz, ax - ox, 12, az - oz, bx - ox, 0, bz - oz, bx - ox, 12, bz - oz, ax - ox, 12, az - oz); } return new Float32Array(v); }, [place]);
  return <group position={[place.p[0], 0, place.p[1]]} rotation={[0, place.yaw, 0]} name={place.id}>
    {geometry && <mesh geometry={geometry} material={modelMaterial()} userData={WIDE} castShadow receiveShadow />}
    {geometry && place.signs?.map((s, i) => <SignText key={i} position={s.p} rotation={[0, s.turn ?? 0, 0]} fontSize={s.size} color={s.color}>{english && s.en ? s.en : s.text}</SignText>)}
    {solid && (place.solid || hull) && <RigidBody type="fixed" colliders={false}>{place.solid?.map((b, i) => <CuboidCollider key={i} args={[b[3], b[4], b[5]]} position={[b[0], b[1], b[2]]} />)}{hull && <TrimeshCollider args={[hull, Uint32Array.from({ length: hull.length / 3 }, (_, i) => i)]} />}</RigidBody>}
  </group>;
}

const WIDE = { wide: true };
export function Landmarks({ geo, solid = true }: { geo: GeoData; solid?: boolean }) {
  const places = useMemo(() => placesOf(geo), [geo]), [shown, setShown] = useState<string[]>([]), [touch, setTouch] = useState<string[]>([]), at = useRef(0);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime; if (t - at.current < 0.35 && at.current) return; at.current = t || 0.001; const d = (p: Place) => Math.hypot(p.p[0] - playerPos.x, p.p[1] - playerPos.z);
    const want = places.filter(p => d(p) < p.reach).sort((a, b) => d(a) - d(b)).map(p => p.id), fresh = want.find(id => !shown.includes(id)), stay = shown.filter(id => { const p = places.find(q => q.id === id)!; return d(p) < p.reach * 1.15; });
    if (fresh || stay.length !== shown.length) setShown(fresh ? [...stay, fresh] : stay); const near = places.filter(p => d(p) < 330).map(p => p.id); if (near.join() !== touch.join()) setTouch(near);
  });
  return <>{places.filter(p => shown.includes(p.id)).map(p => <Built key={p.id} place={p} solid={solid && touch.includes(p.id)} />)}</>;
}
