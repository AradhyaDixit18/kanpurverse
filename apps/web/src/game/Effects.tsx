"use client";
/**
 * The camera. Distant streets sink into the same computed air the sky is made of, bright lamps and the sun bloom, and a film-like curve
 * turns real light levels into a picture, with a little grain and corner fall-off. Runs as one pass plus anti-aliasing; off on Low.
 */
import { useMemo } from "react";
import { useThree } from "@react-three/fiber";
import { EffectComposer, SMAA, N8AO } from "@react-three/postprocessing";
import { BloomEffect, Effect, EffectAttribute } from "postprocessing";
import * as THREE from "three";
import { useGraphics } from "../state/store";
import { SKY_GLSL } from "./atmosphere";
import { film, liveSky } from "./skyTexture";

/** Haze between the camera and what it looks at: thin near by, thicker with distance, thinner higher up, glowing towards the sun. */
class Air extends Effect {
  constructor(camera: THREE.Camera) {
    super("Air", `uniform mat4 uToView, uToWorld; uniform float uRange; ${SKY_GLSL}
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
        vec4 seen = inputColor; if (!(seen.r >= 0.0 && seen.g >= 0.0 && seen.b >= 0.0 && seen.r + seen.g + seen.b < 6.0e4)) seen = vec4(0.0, 0.0, 0.0, 1.0); if (depth > 0.999998) { outputColor = seen; return; } vec4 q = uToView * vec4(uv * 2.0 - 1.0, 1.0, 1.0); vec3 v = normalize(q.xyz / q.w), d = normalize(mat3(uToWorld) * v); float far = getViewZ(depth) / v.z, high = max(0.0, uToWorld[3].y + d.y * far);
        float k = 1.0 - exp(-3.1 * pow(far / uRange, 1.55) * exp(-high / 150.0)); outputColor = vec4(mix(seen.rgb, skyRadiance(normalize(vec3(d.x, clamp(d.y, 0.0, 1.0) * 0.5 + 0.02, d.z))) * 0.94, k), seen.a); }`,
      { attributes: EffectAttribute.DEPTH, uniforms: new Map<string, THREE.Uniform>([["uToView", new THREE.Uniform(camera.projectionMatrixInverse)], ["uToWorld", new THREE.Uniform(camera.matrixWorld)], ["uRange", film.range as THREE.Uniform], ...(Object.entries(liveSky.uniforms) as [string, THREE.Uniform][])]) });
  }
}
/** Exposure, an AgX tone curve with a slightly stronger look, grain and vignette. */
class Film extends Effect {
  constructor() {
    super("Film", `uniform float uExposure;
      vec3 curve(vec3 x) { vec3 a = x * x, b = a * a; return 15.5 * b * a - 40.14 * b * x + 31.96 * b - 6.868 * a * x + 0.4298 * a + 0.1191 * x - 0.00232; }
      float grain(vec2 p) { return fract(sin(dot(p + fract(time) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5; }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec2 q = uv - 0.5; q.x *= mix(1.0, aspect, 0.6); vec3 c = max(inputColor.rgb, 0.0) * uExposure * (1.0 - 0.34 * smoothstep(0.35, 1.05, length(q)));
        c = mat3(0.6274, 0.0691, 0.0164, 0.3293, 0.9195, 0.0880, 0.0433, 0.0113, 0.8956) * c; c = mat3(0.856627153315983, 0.137318972929847, 0.11189821299995, 0.0951212405381588, 0.761241990602591, 0.0767994186031903, 0.0482516061458583, 0.101439036467562, 0.811302368396859) * c;
        c = curve(clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0)); c = pow(max(c, 0.0), vec3(1.16)); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(l + (c - l) * 1.26, 0.0);
        c = mat3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826, -0.11060664309660323, 1.157823702216272, -0.11060664309660294, -0.016493938717834573, -0.016493938717834257, 1.2519364065950405) * c; c = pow(max(c, 0.0), vec3(2.2));
        c = mat3(1.6605, -0.1246, -0.0182, -0.5876, 1.1329, -0.1006, -0.0728, -0.0083, 1.1187) * c; c += grain(gl_FragCoord.xy) * 0.012 * (0.25 + sqrt(max(l, 0.0))); outputColor = vec4(clamp(c, 0.0, 1.0), inputColor.a); }`,
      { uniforms: new Map<string, THREE.Uniform>([["uExposure", film.exposure as THREE.Uniform]]) });
  }
}

/** The glow of bright things. A single pixel that is not a number would spread over the whole picture here, so none is let in. */
function glow() {
  const b = new BloomEffect({ intensity: 0.34, luminanceThreshold: 1.15, luminanceSmoothing: 0.4, mipmapBlur: true }), m = b.luminancePass.fullscreenMaterial as unknown as THREE.ShaderMaterial, line = "vec4 texel=texture2D(inputBuffer,vUv);";
  if (m.fragmentShader.includes(line)) { m.fragmentShader = m.fragmentShader.replace(line, line + " if (!(texel.r >= 0.0 && texel.g >= 0.0 && texel.b >= 0.0)) texel = vec4(0.0); texel.rgb = min(texel.rgb, vec3(120.0));"); m.needsUpdate = true; } else console.warn("bloom shader has changed; its guard is off"); return b;
}
export function Effects() {
  const g = useGraphics(), camera = useThree(s => s.camera), air = useMemo(() => new Air(camera), [camera]), look = useMemo(() => new Film(), []), bloom = useMemo(() => glow(), []); if (!g.post) return null;
  return <EffectComposer key={`${g.ao}:${g.aa}`} multisampling={g.aa === "msaa" ? 4 : 0}>{[
    ...(g.ao !== "off" ? [<N8AO key="ao" aoRadius={1.6} distanceFalloff={0.6} intensity={2.2} quality={g.ao === "full" ? "medium" : "performance"} halfRes={g.ao !== "full"} depthAwareUpsampling />] : []),
    <primitive key="air" object={air} dispose={null} />,
    <primitive key="bloom" object={bloom} dispose={null} />,
    <primitive key="film" object={look} dispose={null} />,
    ...(g.aa === "smaa" ? [<SMAA key="aa" />] : []),
  ]}</EffectComposer>;
}
