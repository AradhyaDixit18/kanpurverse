"use client";
/**
 * Holds the curtain. The loading screen stays up until the streets around the player stand, every shader they need is built and the
 * picture runs evenly, so play never opens with a stutter. Afterwards it keeps an eye on the graphics card: if the card drops the
 * picture the game comes back by itself at the saved spot.
 */
import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { city } from "./OsmCity";
import { getGeo } from "./roads";
import { cityStream } from "./cityStream";
import { ridersWaiting } from "./Traffic";
import { net } from "../net/client";
import { comeBack, stillPlaying } from "../state/restart";
import { useGraphics, useStore } from "../state/store";

/** Seconds after which the curtain goes up regardless. */
const LIMIT = 40;
/** Builds the shaders of everything in the scene without stopping the page, in the same setting they will be drawn in. */
export async function buildShaders(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, post: boolean) {
  const was = gl.getRenderTarget(), target = post ? new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType }) : null; let done: Promise<unknown>;
  try { gl.setRenderTarget(target); done = gl.compileAsync(scene, camera); } finally { gl.setRenderTarget(was); }
  await Promise.race([done, new Promise(r => setTimeout(r, 12000))]); target?.dispose();
}
/**
 * A dress rehearsal: draws everything there is once, seen or not, into a picture nobody looks at. Shaders alone are not enough: the graphics
 * card gets each thing ready the first time it is really drawn, and that must not be the first shot, the first rain or the first open door.
 */
export function rehearseAll(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, post: boolean) {
  const undo: (() => void)[] = [], lit = (o: THREE.Object3D) => { let l = false; o.traverse(q => { if ((q as THREE.Light).isLight) l = true; }); return l; }, was = gl.getRenderTarget(), target = post ? new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType }) : null;
  scene.traverse(o => {
    if ((o as THREE.Light).isLight) return; if (!o.visible && !lit(o)) { o.visible = true; undo.push(() => { o.visible = false; }); } const m = o as THREE.InstancedMesh, g = m.geometry as THREE.BufferGeometry | undefined; if (!g || !m.material) return;
    if (o.frustumCulled) { o.frustumCulled = false; undo.push(() => { o.frustumCulled = true; }); } if (m.isInstancedMesh && m.count === 0 && m.instanceMatrix.count > 0) { m.count = 1; undo.push(() => { m.count = 0; }); } if (g.drawRange.count === 0) { g.drawRange.count = 3; undo.push(() => { g.drawRange.count = 0; }); } const i = g as THREE.InstancedBufferGeometry; if (i.isInstancedBufferGeometry && i.instanceCount === 0) { i.instanceCount = 1; undo.push(() => { i.instanceCount = 0; }); }
  });
  try { gl.setRenderTarget(target); gl.render(scene, camera); } catch (e) { console.warn("rehearsal:", e); } finally { gl.setRenderTarget(was); target?.dispose(); for (const f of undo) f(); }
}
export function Opening() {
  const gl = useThree(s => s.gl), scene = useThree(s => s.scene), camera = useThree(s => s.camera), g = useGraphics(), run = useRef({ stage: 0, from: 0, calm: 0, shown: false, early: false });
  useEffect(() => {
    const canvas = gl.domElement, lost = (e: Event) => { e.preventDefault(); net.save(); comeBack(); }; canvas.addEventListener("webglcontextlost", lost);
    const beat = setInterval(() => { if (document.visibilityState === "visible" && useStore.getState().worldReady) stillPlaying(true); }, 4000), bye = () => stillPlaying(false); window.addEventListener("pagehide", bye); document.addEventListener("visibilitychange", bye);
    return () => { canvas.removeEventListener("webglcontextlost", lost); clearInterval(beat); window.removeEventListener("pagehide", bye); document.removeEventListener("visibilitychange", bye); bye(); };
  }, [gl]);
  useFrame((_, dt) => {
    const s = useStore.getState(), r = run.current; if (s.worldReady) return; const now = performance.now(); r.from ||= now; const waited = (now - r.from) / 1000, report = (p: number) => { const n = Math.round(p); if (n > (s.loadProgress ?? 0)) s.set({ loadProgress: n }); };
    if (r.stage === 0) { report(78 + 13 * (city.yard?.progress ?? 0)); if (!r.early && waited > 0.25) { r.early = true; void buildShaders(gl, scene as THREE.Scene, camera, g.post).catch(() => undefined); } // the graphics card can begin with what is there while the streets go up
      const standing = (city.yard?.settled && !ridersWaiting()) || (!city.yard && getGeo() === null && waited > 12); if (standing || waited > LIMIT * 0.6) { r.stage = 1; void buildShaders(gl, scene as THREE.Scene, camera, g.post).catch(() => undefined).then(() => { r.stage = 2; }); } }
    else if (r.stage === 2) { if (!r.shown) { r.shown = true; rehearseAll(gl, scene as THREE.Scene, camera, g.post); return; } r.calm = dt < 0.055 ? r.calm + 1 : 0; report(92 + Math.min(7, r.calm / 3)); if (r.calm > 24 || waited > LIMIT) { cityStream().forgetEarly(); s.set({ worldReady: true, loadProgress: 100 }); } }
  });
  return null;
}
