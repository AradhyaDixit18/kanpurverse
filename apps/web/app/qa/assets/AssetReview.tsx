"use client";
import { Suspense, useState, useEffect, useRef } from "react";
import { Canvas, useThree, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { SkyLight } from "../../../src/game/ProceduralIbl";
import { DEFAULT_APPEARANCE, VEHICLE_SPECS, type VehicleKind } from "@kanpurverse/shared";
import { Avatar } from "../../../src/game/Avatar";
import { VehicleMesh } from "../../../src/game/Vehicles";
import { FrameProbe } from "../../../src/game/qa/FrameProbe";
import { ReviewControls } from "../../../src/game/qa/ReviewControls";
const FIRST = "Character";
function AssetCamera({ asset, onReady }: { asset:string; onReady:(a:string)=>void }) { const { camera }=useThree();const sent=useRef(""); useFrame(()=>{if(sent.current!==asset){sent.current=asset;onReady(asset);}});useEffect(()=>{const isCharacter=asset===FIRST,l=isCharacter?2.5:VEHICLE_SPECS[asset as VehicleKind].size[2];camera.position.set(l*1.2,isCharacter?1.9:3.5,l*1.5);camera.lookAt(0,isCharacter?1:1.2,0);},[asset,camera]);return <OrbitControls target={[0,asset===FIRST?1:1.2,0]}/>; }
export default function AssetReview(){const [asset,setAsset]=useState(FIRST),[ready,setReady]=useState("");return <><Canvas shadows camera={{position:[12,8,15],fov:45}} dpr={1.25}><color attach="background" args={["#bfc9cc"]}/><ambientLight intensity={0.4}/><directionalLight castShadow position={[8,15,8]} intensity={2}/><Suspense fallback={null}><SkyLight period="day"/>{asset===FIRST?<Avatar appearance={DEFAULT_APPEARANCE} anim="walk"/>:<group position={[0,VEHICLE_SPECS[asset as VehicleKind].size[1]/2+.05,0]}><VehicleMesh key={asset} kind={asset as VehicleKind} color={0x38685c}/></group>}<FrameProbe/></Suspense><mesh receiveShadow rotation={[-Math.PI/2,0,0]} position={[0,-.02,0]}><planeGeometry args={[60,60]}/><meshStandardMaterial color="#858c82" roughness={1}/></mesh><AssetCamera asset={asset} onReady={setReady}/></Canvas><aside style={{position:"fixed",left:12,top:12,padding:12,background:"#152029ee",color:"white"}}><b>Asset review · development only</b><p>Visual inspection, no physics/occupancy certification.</p><label>Asset <select value={asset} onChange={e=>setAsset(e.target.value)}>{[FIRST,...Object.keys(VEHICLE_SPECS)].map(k=><option key={k}>{k}</option>)}</select></label><p>Ready: {ready===asset?ready:"Loading…"}</p></aside><ReviewControls/></>}
