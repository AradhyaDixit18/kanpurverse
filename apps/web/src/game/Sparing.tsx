"use client";
/** Puts the rules of thrift.ts to work on the scene and the physics that are running. */
import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import { useRapier } from "@react-three/rapier";
import { thriftyPhysics, thriftyScene, thriftyShaders } from "./thrift";

/** Mounted inside the physics: neither the scene nor the physics goes over what stands still or is out of sight. */
export function Thrift() { const scene = useThree(s => s.scene), gl = useThree(s => s.gl), { world, rigidBodyStates } = useRapier(); useEffect(() => { thriftyScene(scene); thriftyShaders(gl); thriftyPhysics(world, rigidBodyStates); }, [scene, gl, world, rigidBodyStates]); return null; }
