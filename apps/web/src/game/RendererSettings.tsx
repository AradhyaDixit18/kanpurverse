"use client";
import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useGraphics } from "../state/store";

/** Keep renderer switches live. `onCreated` only runs once, so without this a changed graphics preset could leave an
 * old shadow filter active until a reload. The opaque clear colour also avoids an unnecessary alpha compositing pass. */
export function RendererSettings() {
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
/** Draws as far as the quality setting says. */
export function CameraFar() { const far = useGraphics().cameraFar, camera = useThree(s => s.camera); useEffect(() => { (camera as THREE.PerspectiveCamera).far = far; camera.updateProjectionMatrix(); }, [far, camera]); return null; }
