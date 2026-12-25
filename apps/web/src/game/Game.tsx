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
import { City } from "./City";
import { StreetLife } from "./StreetLife";
import { Player } from "./Player";
import { NPCs } from "./NPCs";
import { Vehicles } from "./Vehicles";
import { Boulevard } from "./Boulevard";
import { FestivalChase } from "./FestivalChase";
import { StoryWorld } from "./StoryWorld";
import { Sky } from "./Sky";
import { Rain } from "./Rain";
import { MissionMarkers } from "./Missions";
import { Traffic } from "./Traffic";
import { Railway } from "./Railway";
import { Props } from "./Props";
import { Animals } from "./Animals";
import { Effects } from "./Effects";
import { NightLights } from "./NightLights";
import { Shops } from "./Shops";
import { Enemies } from "./Enemies";
import { Stage } from "./Stage";
import { Director } from "./Director";
import { Fireworks } from "./Fireworks";
import { CombatFx } from "./CombatFx";
import { SkidMarks } from "./SkidMarks";
import { GpsRuntime } from "./GpsRuntime";
import { Ganga } from "./Ganga";
import { CAMERA_NEAR } from "./layers";
import { Dust } from "./Dust";
import { LampPool } from "./lampPool";
import { Waypoint } from "./Waypoint";
import { Opening } from "./Opening";
import { Pace, steadyClock } from "./Pace";
import { Boundary } from "./Boundary";
import { OsmCity, useGeo } from "./OsmCity";
import * as THREE from "three";
import { bindInput } from "./input";
import { useStore, useGraphics, graphicsNow } from "../state/store";

function Bind() { const { gl } = useThree(); useEffect(() => bindInput(gl.domElement), [gl]); return null; }
function Fps() { const n = useRef(0); const t = useRef(performance.now()); useFrame(() => { n.current++; const now = performance.now(); if (now - t.current > 1000) { useStore.getState().set({ fps: Math.round(n.current * 1000 / (now - t.current)) }); n.current = 0; t.current = now; } }); return null; }
/** Keep renderer switches live. `onCreated` only runs once, so without this a changed graphics preset could leave an
 * old shadow filter active until a reload. The opaque clear colour also avoids an unnecessary alpha compositing pass. */
function RendererSettings() {
  const g = useGraphics(); const { gl } = useThree();
  useEffect(() => {
    gl.outputColorSpace = THREE.SRGBColorSpace;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.04;
    gl.shadowMap.enabled = g.shadows !== "off";
    gl.shadowMap.type = g.softShadows ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    gl.setClearColor(0x080b12, 1);
  }, [g.shadows, g.softShadows, gl]);
  return null;
}

export { prepareWorld } from "./prepare";
export function World() { const geo = useGeo(); return geo ? <OsmCity geo={geo} /> : <><City /><Railway /></>; }
function CameraFar() { const far = useGraphics().cameraFar; const { camera } = useThree(); useEffect(() => { (camera as THREE.PerspectiveCamera).far = far; camera.updateProjectionMatrix(); }, [far, camera]); return null; }
export function Game({ qaScenario }: { qaScenario?: "vehicles" } = {}) {
  const qa = process.env.NODE_ENV === "development" && qaScenario === "vehicles";
  const g = useGraphics();
  return (
    <Canvas data-engine="kanpurverse" shadows={g.shadows !== "off" ? (g.softShadows ? "soft" : true) : false} dpr={g.dpr} camera={{ fov: 60, near: CAMERA_NEAR, far: g.cameraFar, position: [0, 4, 10] }} gl={{ preserveDrawingBuffer: process.env.NODE_ENV === "development", antialias: !graphicsNow().post, powerPreference: "high-performance", stencil: false, alpha: false }} onCreated={s => steadyClock(s.clock)} style={{ position: "fixed", inset: 0 }}>
      <Suspense fallback={<SceneLoading />}>
        <WorldClock /><Physics gravity={[0, -18, 0]} timeStep={1 / 60}>
          {qa ? <VehicleQAWorld /> : <><Sky /><Rain /><Boundary name="world"><World /></Boundary><Boundary name="npcs"><NPCs /></Boundary><Boundary name="traffic"><Traffic /></Boundary><Boundary name="props"><Props /></Boundary><Boundary name="nightlights"><NightLights /></Boundary><Boundary name="shops"><Shops /></Boundary><Boundary name="enemies"><Enemies /><CombatFx /></Boundary><Boundary name="missions"><Stage /></Boundary><SkidMarks /><Boundary name="gps"><GpsRuntime /></Boundary><Boundary name="ganga"><Ganga /></Boundary><Boundary name="animals"><Animals /></Boundary><Boundary name="petrol-pump"><PetrolPump /></Boundary><Boundary name="grass"><Grass /></Boundary><MissionMarkers /></>}<GroundCollider /><Player /><StreetLife />{!qa && <Boulevard />}<Vehicles /><StoryWorld /><FestivalChase /><Director /><Fireworks /><Dust /><LampPool />{/* last, so a capture shot is applied after the gameplay camera; dormant without ?capture=1 */}<CinematicRig />
        </Physics>
      </Suspense>
      {process.env.NODE_ENV === "development" && <FrameProbe />}<Effects /><Bind /><Fps /><CameraFar /><RendererSettings /><Pace /><Waypoint /><Opening />
    </Canvas>
  );
}
