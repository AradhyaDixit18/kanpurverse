"use client";
/** Lets bruises heal. A whole point at a time, so that nothing on the screen is drawn anew more than twice a second for it. */
import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useStore } from "../state/store";
import { mend, runtime } from "./playerStatus";

export function Vitals() {
  const got = useRef(0);
  useFrame((_, dt) => { const s = useStore.getState(); if (s.paused || s.dead || s.arrest || s.cutscene || s.screen !== "play") return; const more = mend(s.health, (performance.now() - runtime.lastHit) / 1000, dt); if (!more) { got.current = 0; return; } got.current += more; if (got.current < 1) return; got.current -= 1; s.set({ health: Math.min(100, Math.round(s.health) + 1) }); });
  return null;
}
