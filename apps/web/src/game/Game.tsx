"use client";
import { Suspense, useEffect, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Physics } from "@react-three/rapier";
import { SceneLoading } from "./SceneLoading";
import { WorldClock } from "./WorldClock";
import { FrameProbe } from "./qa/FrameProbe";
import { CinematicRig } from "./qa/CinematicRig";
import { PetrolPump } from "./PetrolPump";
import { Grass } from "./Grass";
import { GroundCollider } from "./GroundCollider";
import { VehicleQAWorld } from "./VehicleQAWorld";
import { StreetLife } from "./StreetLife";
import { Player } from "./Player";
import { NPCs } from "./NPCs";
import { Vehicles } from "./Vehicles";
import { FestivalChase } from "./FestivalChase";
import { StoryWorld } from "./StoryWorld";
import { Sky } from "./Sky";
import { Rain } from "./Rain";
import { Elements } from "./Elements";
import { Flair } from "./Flair";
import { Kites } from "./Kites";
import { Fountains } from "./Fountains";
import { MissionMarkers } from "./Missions";
import { Traffic } from "./Traffic";
import { Props } from "./Props";
import { Yards } from "./Yards";
import { ParkedBikes } from "./ParkedBikes";
import { Animals } from "./Animals";
import { Effects } from "./Effects";
import { NightLights } from "./NightLights";
import { Shops } from "./Shops";
import { Umbrella } from "./Umbrella";
import { Homes } from "./Homes";
import { Enemies } from "./Enemies";
import { Stage } from "./Stage";
import { Police } from "./Police";
import { Carnage } from "./Carnage";
import { Jobs } from "./Jobs";
import { Soundstage } from "../audio/Soundstage";
import { Director } from "./Director";
import { Fireworks } from "./Fireworks";
import { CombatFx } from "./CombatFx";
import { SkidMarks } from "./SkidMarks";
import { GpsRuntime } from "./GpsRuntime";
import { Ganga } from "./Ganga";
import { CAMERA_NEAR } from "./layers";
import { Dust } from "./Dust";
import { LampPool } from "./lampPool";
import { Vitals } from "./Vitals";
import { Waypoint } from "./Waypoint";
import { Opening } from "./Opening";
import { Pace, steadyClock } from "./Pace";
import { Thrift } from "./Sparing";
import { Boundary } from "./Boundary";
import { OsmCity, useGeo } from "./OsmCity";
import { CameraFar, RendererSettings } from "./RendererSettings";
import { bindInput } from "./input";
import { useStore, useGraphics, graphicsNow } from "../state/store";

function Bind() { const { gl } = useThree(); useEffect(() => bindInput(gl.domElement), [gl]); return null; }
function Fps() { const n = useRef(0); const t = useRef(performance.now()); useFrame(() => { n.current++; const now = performance.now(); if (now - t.current > 1000) { useStore.getState().set({ fps: Math.round(n.current * 1000 / (now - t.current)) }); n.current = 0; t.current = now; } }); return null; }
export { prepareWorld } from "./prepare";
export function World() { const geo = useGeo(); return geo ? <OsmCity geo={geo} /> : null; }
export function Game({ qaScenario }: { qaScenario?: "vehicles" } = {}) {
  const qa = process.env.NODE_ENV === "development" && qaScenario === "vehicles";
  const g = useGraphics();
  return (
    <Canvas data-engine="kanpurverse" shadows={g.shadows !== "off" ? (g.softShadows ? "soft" : "percentage") : false} dpr={g.dpr} camera={{ fov: 60, near: CAMERA_NEAR, far: g.cameraFar, position: [0, 4, 10] }} gl={{ preserveDrawingBuffer: process.env.NODE_ENV === "development", antialias: !graphicsNow().post, powerPreference: "high-performance", stencil: false, alpha: false }} onCreated={s => steadyClock(s.clock)} style={{ position: "fixed", inset: 0 }}>
      <Suspense fallback={<SceneLoading />}>
        <WorldClock /><Physics gravity={[0, -18, 0]} timeStep={1 / 60}>
          <Thrift />{qa ? <VehicleQAWorld /> : <><Sky /><Rain /><Elements /><Boundary name="world"><World /></Boundary><Boundary name="npcs"><NPCs /></Boundary><Boundary name="traffic"><Traffic /></Boundary><Boundary name="props"><Props /></Boundary><Boundary name="yards"><Yards /></Boundary><Boundary name="parked"><ParkedBikes /></Boundary><Boundary name="nightlights"><NightLights /></Boundary><Boundary name="shops"><Shops /></Boundary><Boundary name="homes"><Homes /></Boundary><Boundary name="enemies"><Enemies /><CombatFx /></Boundary><Boundary name="carnage"><Carnage /></Boundary><Boundary name="police"><Police /></Boundary><Boundary name="jobs"><Jobs /></Boundary><Boundary name="missions"><Stage /></Boundary><SkidMarks /><Boundary name="gps"><GpsRuntime /></Boundary><Boundary name="ganga"><Ganga /></Boundary><Boundary name="animals"><Animals /></Boundary><Boundary name="petrol-pump"><PetrolPump /></Boundary><Boundary name="grass"><Grass /></Boundary><MissionMarkers /></>}<GroundCollider /><Player /><StreetLife /><Umbrella /><Vehicles /><StoryWorld /><FestivalChase /><Director /><Fireworks /><Dust /><Flair /><Kites /><Boundary name="fountains"><Fountains /></Boundary><Soundstage /><Vitals /><LampPool />{/* last, so a capture shot is applied after the gameplay camera; dormant without ?capture=1 */}<CinematicRig />
        </Physics>
      </Suspense>
      {process.env.NODE_ENV === "development" && <FrameProbe />}<Effects /><Bind /><Fps /><CameraFar /><RendererSettings /><Pace /><Waypoint /><Opening />
    </Canvas>
  );
}
