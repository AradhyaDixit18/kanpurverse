"use client";
/** Fireworks over the Ganga on the night the mela is saved: shells climb, burst into chrysanthemums of sparks, hang and fall. One draw call. */
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { graphicsNow, useStore } from "../state/store";
import { picture } from "./graphics";
import { shine } from "./daylight";
import { gapTo } from "./stageKit";
import { camYaw } from "./input";
import { party, playerPos } from "./refs";
import { runtime } from "./playerStatus";
import { sfx } from "../audio/sfx";
import { useLamp } from "./lampPool";
import { nightFactor } from "./NightLights";

const SHELLS = 9, SPARKS = 110, /** Each spark drags a short tail behind it: itself, a moment ago. */ TAIL = 5, N = SHELLS * SPARKS * TAIL, AT = { x: -262, z: -2010 }, COLOURS = [[1, 0.42, 0.12], [1, 0.82, 0.3], [0.35, 1, 0.5], [0.4, 0.65, 1], [1, 0.35, 0.7], [0.95, 0.95, 1]];
export function Fireworks() {
  const won = useStore(s => !!s.profile?.missionsCompleted.includes("story_08_finale")), clock = useRef(0), next = useRef(0), shells = useRef(Array.from({ length: SHELLS }, () => ({ born: -99, x: 0, z: 0, top: 60, colour: 0, heard: true }))), lamp = useLamp(() => ({ x: AT.x, y: 45, z: AT.z, color: "#ffd9a0", power: 0, reach: 170 }), []);
  const { mesh, mat, born, base, tint } = useMemo(() => {
    const g = new THREE.BufferGeometry(), born = new THREE.BufferAttribute(new Float32Array(N * 2).fill(-99), 2).setUsage(THREE.DynamicDrawUsage), base = new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage), tint = new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage), way = new Float32Array(N * 3), late = new Float32Array(N);
    for (let i = 0; i < N; i++) { const k = Math.floor(i / TAIL) % SPARKS, y = 1 - (2 * (k + 0.5)) / SPARKS, r = Math.sqrt(1 - y * y), a = k * 2.39996, v = 0.82 + 0.18 * Math.sin(k * 7.3); way.set([Math.cos(a) * r * v, y * v, Math.sin(a) * r * v], i * 3); late[i] = i % TAIL; } g.setAttribute("position", base); g.setAttribute("aLate", new THREE.BufferAttribute(late, 1)); g.setAttribute("aWay", new THREE.BufferAttribute(way, 3)); g.setAttribute("aBorn", born); g.setAttribute("aTint", tint);
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uDpr: { value: 1 }, uShine: { value: 1 } },
      vertexShader: "attribute vec3 aWay, aTint; attribute vec2 aBorn; attribute float aLate; uniform float uTime, uDpr, uShine; varying vec3 vC; void main() { float t = uTime - aBorn.x - aLate * 0.05, rise = 1.5; vec3 p = position; float a = 0.0, size = 2.0; if (t > 0.0 && t < rise) { float k = t / rise; p.y = aBorn.y * (1.0 - (1.0 - k) * (1.0 - k)) - fract(aWay.x * 37.0) * 5.0 * k; a = fract(aWay.y * 53.0) < 0.12 ? 0.8 : 0.0; size = 2.4; vC = vec3(1.0, 0.75, 0.4) * a; } else if (t >= rise && t < rise + 3.4) { float q = t - rise, life = q / 3.4; p.y = aBorn.y; p += aWay * 21.0 * (1.0 - exp(-q * 2.1)); p.y -= 2.6 * q * q * 0.6; float tw = 0.72 + 0.28 * sin(uTime * 26.0 + aWay.x * 90.0); a = pow(1.0 - life, 1.5) * tw; size = 3.6 * (1.0 - life * 0.45); vC = mix(vec3(2.2, 2.0, 1.7), aTint * aTint * 2.4, smoothstep(0.0, 0.14, life)) * a; } else vC = vec3(0.0); vC *= uShine * (1.0 - aLate * 0.19); size *= 1.0 - aLate * 0.12; vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = a > 0.003 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = size * uDpr * clamp(150.0 / -mv.z, 0.5, 3.0); }",
      fragmentShader: "varying vec3 vC; void main() { float d = length(gl_PointCoord - 0.5) * 2.0, k = pow(max(0.0, 1.0 - d), 1.6); gl_FragColor = vec4(vC * k, 1.0); }" });
    const mesh = new THREE.Points(g, mat); mesh.frustumCulled = false; mesh.visible = false; return { mesh, mat, born, base, tint };
  }, []);
  useEffect(() => () => { mesh.geometry.dispose(); mat.dispose(); }, [mesh, mat]);
  useFrame(({ gl }, dt) => {
    const near = gapTo(AT.x, AT.z) < 420, s = useStore.getState(), here = performance.now() < runtime.skyUntil && !s.paused, on = here || (near && (performance.now() < party.until || (won && nightFactor() > 0.6 && !s.paused))); const t = (clock.current += Math.min(dt, 0.1)); mat.uniforms.uTime.value = t; mat.uniforms.uDpr.value = gl.getPixelRatio() * picture.scale; mat.uniforms.uShine.value = graphicsNow().post ? shine() * 2 : 1; let glow = 0, alive = false;
    if (on && t > next.current) { next.current = t + 0.35 + Math.random() * (here ? 0.45 : performance.now() < party.until ? 0.7 : 2.4); const i = shells.current.reduce((b, q, j, l) => (q.born < l[b].born ? j : b), 0), q = shells.current[i]; const away = 90 + Math.random() * 90, way = here ? camYaw.v + Math.PI + (Math.random() - 0.5) * 1.7 : 0; Object.assign(q, { born: t, x: here ? playerPos.x + Math.sin(way) * away : AT.x + (Math.random() - 0.5) * 130, z: here ? playerPos.z + Math.cos(way) * away : AT.z + (Math.random() - 0.5) * 60, top: here ? 36 + Math.random() * 30 : 46 + Math.random() * 34, colour: Math.floor(Math.random() * COLOURS.length), heard: false }); const c = COLOURS[q.colour], c2 = COLOURS[(q.colour + 2) % COLOURS.length]; for (let k = 0; k < SPARKS * TAIL; k++) { const n = i * SPARKS * TAIL + k, m = Math.floor(k / TAIL) % 5 ? c : c2; base.setXYZ(n, q.x, 0, q.z); born.setXY(n, t, q.top); tint.setXYZ(n, m[0], m[1], m[2]); } base.needsUpdate = born.needsUpdate = tint.needsUpdate = true; }
    for (const q of shells.current) { const a = t - q.born - 1.5; if (a > -1.5 && a < 3.4) alive = true; if (a > 0 && a < 0.6) { glow = Math.max(glow, 1 - a / 0.6); lamp.x = q.x; lamp.y = q.top; lamp.z = q.z; } if (a > 0.25 && !q.heard) { q.heard = true; sfx.boom(Math.max(0.12, 1 - gapTo(q.x, q.z) / 420)); } } mesh.visible = alive; lamp.power = glow * 2600; lamp.urgent = glow > 0.05;
  });
  return <primitive object={mesh} />;
}
