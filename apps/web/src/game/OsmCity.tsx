"use client";
/**
 * Kanpur, standing around the player in 250 m tiles of open map data: streets, rails, parks and lakes from OpenStreetMap, building outlines
 * from Microsoft's footprints (both ODbL). A worker prepares the tiles (cityTile.ts) and tileYard.ts puts them up piece by piece.
 */
import { useEffect, useMemo, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { RigidBody, TrimeshCollider, useRapier } from "@react-three/rapier";
import { getGeo, loadGeo, type GeoData } from "./roads";
import { facadeUniforms } from "./facadeMaterial";
import { buildDeck, flyovers } from "./cityStreets";
import { cityStream } from "./cityStream";
import { city, fabric, TileYard } from "./tileYard";
import { waterUniforms } from "./water";
import { weatherNow } from "./weather";
import { Trees } from "./Trees";
import { Crossings, OsmTrain } from "./RailwayOsm";
import { Metro } from "./Metro";
import { metroPlan, metroZones, taken } from "./metroPlan";
import { LIVE_ZONES } from "./propPlacement";
import { Landmarks } from "./Landmarks";
import { Boundary } from "./Boundary";
import { tl, useGraphics, useStore } from "../state/store";
import { playerPos } from "./refs";

/** Hook: load the map once; null while loading. Without a map there is no city, so a failure goes back to the start screen, which offers another try. */
export function useGeo() { const [g, setG] = useState<GeoData | null>(getGeo()); useEffect(() => { let on = true; loadGeo().then(d => { if (!on) return; if (d) setG(d); else useStore.getState().set({ screen: "error", errorText: tl("शहर का नक्शा नहीं मिल पाया। इंटरनेट देखो और फिर कोशिश करो।", "The map of the city could not be loaded. Check the connection and try again.") }); }); return () => { on = false; }; }, []); return g; }
/** Called every frame by NightLights with the 0..1 night factor. */
export function setCityNight(k: number, mains = 1) { facadeUniforms.uNight.value = k; facadeUniforms.uCity.value = k * mains; facadeUniforms.uWet.value = weatherNow.wet; facadeUniforms.uRain.value = weatherNow.rain; facadeUniforms.uTime.value = (performance.now() / 1000) % 3600; fabric().signMat.emissiveIntensity = k * mains * 0.55; }
export { city };

export function OsmCity({ geo }: { geo: GeoData }) {
  const g = useGraphics(), { world, rapier } = useRapier(), solid = useMemo(() => ({ world, rapier }), [world, rapier]), plan = useMemo(() => ({ reach: g.tiles, close: g.tiles > 1 ? 1 : 0, near: g.trims, mask: g.groundMask, shadows: g.shadows !== "off", small: g.smallShadows, pace: g.effects === "low" ? 1 : 3 }), [g.tiles, g.trims, g.groundMask, g.shadows, g.smallShadows, g.effects]);
  const yard = useMemo(() => new TileYard(cityStream, plan, { world, rapier }), [world, rapier]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { yard.setPlan(plan); }, [yard, plan]); useEffect(() => { yard.open(); city.yard = yard; return () => { if (city.yard === yard) city.yard = null; yard.dispose(); }; }, [yard]);
  const decks = useMemo(() => { LIVE_ZONES.splice(0, LIVE_ZONES.length, ...metroZones(metroPlan(geo, taken))); return flyovers(geo.roads).map(d => ({ d, m: buildDeck(d) })); }, [geo]);
  useFrame((_, dt) => { waterUniforms.uTime.value += Math.min(dt, 0.1); yard.update(playerPos.x, playerPos.z, yard.progress < 1 || !useStore.getState().worldReady); }); // at full speed while the curtain is down
  return <group name="osm-city" matrixAutoUpdate={false}>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.1, 0]}><planeGeometry args={[14000, 14000]} /><meshStandardMaterial color="#8f8166" roughness={1} /></mesh>
    <primitive object={yard.root} />
    {decks.map(({ d, m }, i) => <group key={d.name + i} name={d.name}><mesh geometry={m.body} castShadow receiveShadow material={fabric().kerbMat} /><mesh geometry={m.road} receiveShadow material={fabric().kerbMat} />{m.marks && <mesh geometry={m.marks} material={fabric().markMat} />}<RigidBody type="fixed" colliders={false}><TrimeshCollider args={[new Float32Array(m.solid), Uint32Array.from({ length: m.solid.length / 3 }, (_, k) => k)]} /></RigidBody></group>)}
    <Boundary name="trees"><Trees yard={yard} physics={solid} /></Boundary>
    <Boundary name="landmarks"><Landmarks geo={geo} /></Boundary>
    <Crossings geo={geo} /><OsmTrain geo={geo} /><Metro geo={geo} taken={taken} />
  </group>;
}
