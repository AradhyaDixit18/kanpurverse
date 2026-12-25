"use client";
/**
 * Whatever the wind drives past her: rain, with a ring and a small crown where each drop lands, or the sand of an andhi. Every drop is
 * worked out on the graphics card from its own number, in a box of air that goes with the camera; the processor only says how far the wind
 * has carried them.
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useGraphics } from "../state/store";
import { weatherNow } from "./weather";
import { daylight } from "./daylight";
import { nightFactor } from "./NightLights";
import { indoors } from "./homeLife";
import { playerPos } from "./refs";

const HASH = "float h1(float n) { return fract(sin(n * 91.3458) * 47453.5453); }";
const drops = `attribute vec4 aSeed; uniform vec3 uEye, uMove, uVel; uniform float uAmount, uSand; varying vec2 vP; varying float vA; ${HASH}
  void main() {
    vec3 box = vec3(30.0, 20.0, 30.0), rel = mod(aSeed.xyz * box + uMove * (0.86 + 0.28 * aSeed.w) - uEye + box * 0.5, box) - box * 0.5; rel.y += 3.0;
    vec3 way = normalize(uVel), side = cross(way, -rel); float l = length(side), d = length(rel); side /= max(l, 1e-4);
    float span = mix(0.7 + 0.6 * aSeed.w, 0.28, uSand), wide = mix(0.0036, 0.0055, uSand) * (0.8 + 0.09 * d);
    vec3 p = uEye + rel + side * position.x * wide + way * position.y * span * 0.5; vP = position.xy; vA = smoothstep(0.5, 1.6, d) * smoothstep(15.0, 7.0, d) * (0.55 + 0.45 * h1(aSeed.w + aSeed.x));
    gl_Position = h1(aSeed.x * 7.0 + aSeed.w) < uAmount ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  }`;
const streak = `varying vec2 vP; varying float vA; uniform vec3 uTint; uniform float uAlpha; void main() { gl_FragColor = vec4(uTint, (1.0 - vP.x * vP.x) * smoothstep(-1.0, 0.9, vP.y) * smoothstep(1.0, 0.92, vP.y) * vA * uAlpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
/** Most lie flat and spread as rings; the others are the few beads that jump up where a drop has hit. */
const landed = `attribute vec4 aSeed; uniform vec3 uEye; uniform float uTime, uAmount, uFloor; varying vec2 vP; varying vec3 vK; ${HASH}
  void main() {
    float beat = uTime * (1.7 + aSeed.w * 1.1) + aSeed.z * 31.0, n = floor(beat), t = fract(beat), box = 22.0; vec2 at = vec2(h1(n + aSeed.x * 171.0), h1(n * 1.7 + aSeed.y * 313.0)) * box, rel = mod(at - uEye.xz + box * 0.5, box) - box * 0.5; float d = length(rel), up = step(0.55, aSeed.w), size = up > 0.5 ? 0.034 : 0.012 + 0.052 * sqrt(t); vP = position.xy; vK = vec3(t, up, smoothstep(11.0, 6.0, d));
    vec3 c = vec3(uEye.x + rel.x, uFloor, uEye.z + rel.y); if (up > 0.5) c += vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * position.x * size + vec3(0.0, (position.y + 1.0) * size, 0.0); else c += vec3(position.x, 0.0, position.y) * size;
    gl_Position = h1(aSeed.x * 3.0 + aSeed.y) < uAmount && d < 11.0 ? projectionMatrix * viewMatrix * vec4(c, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  }`;
const ring = `varying vec2 vP; varying vec3 vK; uniform vec3 uTint; uniform float uAlpha; void main() {
  float a; if (vK.y < 0.5) a = smoothstep(0.3, 0.0, abs(length(vP) - 0.7)) * (1.0 - vK.x) * (1.0 - vK.x) * 0.7; else { float h = 4.0 * vK.x * (1.0 - vK.x), y = vP.y * 0.5 + 0.5; a = 0.0; for (int i = -1; i <= 1; i++) { float k = float(i); a += smoothstep(0.17, 0.02, length(vec2(vP.x - k * 0.62 * vK.x, (y - h * (0.85 - 0.3 * abs(k))) * 2.0))); } a *= (1.0 - vK.x) * step(vK.x, 0.9); }
  a *= vK.z; if (a < 0.01) discard; gl_FragColor = vec4(uTint, min(1.0, a) * uAlpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
function many(n: number) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); let s = 12345; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }, a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = rnd(); g.setAttribute("aSeed", new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n; return g;
}
export function Rain() {
  const g = useGraphics(), few = g.effects === "low" ? 0.45 : g.effects === "medium" ? 0.6 : 1, dry = useRef(1);
  const kit = useMemo(() => {
    const u = { uEye: { value: new THREE.Vector3() }, uMove: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3(0, -1, 0) }, uAmount: { value: 0 }, uSand: { value: 0 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uAlpha: { value: 0.4 }, uTime: { value: 0 }, uFloor: { value: 0.02 } }, w = { ...u, uAmount: { value: 0 }, uAlpha: { value: 0.5 }, uTint: { value: new THREE.Vector3(1, 1, 1) } }, own = { transparent: true, depthWrite: false, side: THREE.DoubleSide };
    const air = new THREE.Mesh(many(Math.round(3400 * few)), new THREE.ShaderMaterial({ ...own, uniforms: u, vertexShader: drops, fragmentShader: streak })), road = new THREE.Mesh(many(Math.round(720 * few)), new THREE.ShaderMaterial({ ...own, uniforms: w, vertexShader: landed, fragmentShader: ring })); for (const m of [air, road]) { m.frustumCulled = false; m.visible = false; m.renderOrder = 6; } return { u, w, air, road };
  }, [few]);
  useEffect(() => () => { for (const m of [kit.air, kit.road]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }, [kit]);
  useFrame(({ camera, clock }, raw) => {
    const dt = Math.min(raw, 0.1), W = weatherNow, sand = W.dust > W.rain, k = sand ? W.dust : W.rain; dry.current += ((indoors.home || indoors.shop ? 0 : 1) - dry.current) * Math.min(1, dt * 6); const on = k > 0.02 && dry.current > 0.05; kit.air.visible = on; kit.road.visible = on && !sand && playerPos.y < 1.2; const { u, w } = kit; if (!on) { u.uMove.value.set(0, 0, 0); return; }
    const gust = W.wind * (0.8 + 0.3 * Math.sin(clock.elapsedTime * 0.7) + 0.2 * Math.sin(clock.elapsedTime * 1.9)); if (sand) u.uVel.value.set(11 + 6 * gust, -0.9, 2.5); else u.uVel.value.set(1 + 7.5 * gust, -17, 0.6 + 1.6 * gust); u.uMove.value.addScaledVector(u.uVel.value, dt); u.uEye.value.copy(camera.position); u.uTime.value = clock.elapsedTime;
    u.uSand.value = sand ? 1 : 0; u.uAmount.value = k * (sand ? 0.5 : 1); daylight(u.uTint.value, 0.06, 0.3).addScalar(0.055 * nightFactor()); if (sand) u.uTint.value.multiply(BROWN); u.uAlpha.value = (sand ? 0.34 : 0.5) * dry.current; daylight(w.uTint.value, 0.06, 0.32).addScalar(0.05 * nightFactor()); w.uAmount.value = k; w.uAlpha.value = 0.55 * dry.current; w.uFloor.value = 0.03;
  });
  return <><primitive object={kit.air} /><primitive object={kit.road} /></>;
}
const BROWN = new THREE.Vector3(1.2, 0.86, 0.55);
