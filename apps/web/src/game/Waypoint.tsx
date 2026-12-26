"use client";
/** Works out where on the screen the objective is, for the marker the HUD draws (ui/Sights.tsx). */
import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { MISSIONS, nextChapter } from "@kanpurverse/shared";
import { useStore } from "../state/store";
import { playerPos } from "./refs";
import { stage } from "./stage";

/** Screen place as a share of its width and height, straight-line distance (m), and how strongly to draw it. */
export const waypoint = { on: false, x: 0.5, y: 0.5, behind: false, dist: 0, fade: 1 };
/** Before the first chapter the marker shows the way back to whoever begins it. */
const first = MISSIONS.find(m => m.id === nextChapter([])?.missionId)?.start;
export function Waypoint() {
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }) => {
    const s = useStore.getState(), m = s.mission, k = m ? stage.mark : null, p: [number, number] | undefined = k ? [k.x, k.z] : m ? m.def.checkpoints[m.index] : s.waypoint?.p ?? (s.profile?.missionsCompleted.length === 0 && !s.wanted ? first : undefined); if (!p || stage.pin || s.dialogue || s.shop || s.metro) { waypoint.on = false; return; }
    const d = Math.hypot(p[0] - playerPos.x, p[1] - playerPos.z); v.set(p[0], (k?.y ?? 2.7) + Math.min(9, d * 0.018), p[1]).applyMatrix4(camera.matrixWorldInverse); waypoint.behind = v.z > -0.1; v.applyMatrix4(camera.projectionMatrix); waypoint.x = v.x * 0.5 + 0.5; waypoint.y = 0.5 - v.y * 0.5; waypoint.dist = d; waypoint.fade = Math.min(1, Math.max(0, (d - (k ? 2 : 5)) / 6)); waypoint.on = waypoint.fade > 0.01;
  });
  return null;
}
