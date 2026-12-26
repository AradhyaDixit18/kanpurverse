"use client";
/**
 * The camera. Distant streets sink into the same computed air the sky is made of, bright lamps and the sun bloom, and a film-like curve
 * turns real light levels into a picture, with a little grain and corner fall-off. Runs as one pass plus anti-aliasing and the last touch
 * (finish.ts); off on Low.
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { EffectComposer, SMAA, N8AO } from "@react-three/postprocessing";
import { BloomEffect, Effect, EffectAttribute, type EffectComposer as Composer } from "postprocessing";
import * as THREE from "three";
import { graphicsNow, useGraphics } from "../state/store";
import { picture } from "./graphics";
import { SKY_GLSL } from "./atmosphere";
import { ContactShade, SHADE_GLSL } from "./contactShade";
import { Finish } from "./finish";
import { film, liveSky } from "./skyTexture";
import { facadeUniforms } from "./facadeMaterial";
import { PUDDLE } from "./cityGround";
import { grainSheets } from "./grain";

/**
 * A wet street gives back what stands over it: lamps, cars, shop fronts and whoever walks by. For every bit of wet ground in the picture a
 * line is followed upwards from it, as light would come off standing water, until it meets something else that is in the picture. Costs
 * nothing when it is dry.
 */
const mirror = (steps: number, sharpen: number) => `
      float wh(vec2 p) { return fract(sin(dot(mod(p, 257.0), vec2(41.3, 289.1))) * 43758.5453); } float wn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wh(i), wh(i + vec2(1.0, 0.0)), f.x), mix(wh(i + vec2(0.0, 1.0)), wh(i + vec2(1.0, 1.0)), f.x), f.y); }
      vec3 wetStreet(vec3 seen, vec3 d, float far) {
        vec3 P = uToWorld[3].xyz + d * far; if (abs(P.y - 0.02) > 0.08) return seen; float m2 = textureLod(uMottle, vec2(-P.z, P.x) / 102.4, 0.0).r - 0.5, m3 = textureLod(uMottle, vec2(P.z, -P.x) / 211.0, 0.0).r - 0.5, glass = ${PUDDLE}, speck = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        vec2 stir = (vec2(wn(P.xz * 7.0 + time * 1.3), wn(P.zx * 7.0 - time * 1.1)) - 0.5) * mix(0.1, 0.035, glass) / (1.0 + far * 0.08); vec3 r = normalize(vec3(d.x + stir.x, -d.y * (1.0 + (speck - 0.5) * mix(0.75, 0.12, glass)), d.z + stir.y)); float t = 0.22 + 0.2 * speck, was = 0.0; vec2 hit = vec2(-1.0);
        for (int i = 0; i < ${steps}; i++) { vec4 c = uToClip * vec4(P + r * t, 1.0); if (c.w < 0.05) break; vec2 s = c.xy / c.w * 0.5 + 0.5; if (s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0) break; float gap = c.w + getViewZ(readDepth(s)); if (gap > 0.0 && gap < 0.3 + t * 0.45) { hit = s; break; } was = t; t *= ${(1 + 6 / steps).toFixed(3)}; }
        if (hit.x < 0.0) return seen; for (int i = 0; i < ${sharpen}; i++) { float m = (was + t) * 0.5; vec4 c = uToClip * vec4(P + r * m, 1.0); vec2 s = c.xy / c.w * 0.5 + 0.5; if (c.w + getViewZ(readDepth(s)) > 0.0) { t = m; hit = s; } else was = m; }
        vec2 e = smoothstep(vec2(0.0), vec2(0.07, 0.05), hit) * smoothstep(vec2(1.0), vec2(0.93, 0.9), hit); float bounce = 0.05 + 0.95 * pow(1.0 - clamp(-d.y, 0.0, 1.0), 4.0); vec3 back = vec3(0.0);
        // rough tarmac draws a lamp out into a streak: four looks along it, or it would be a scatter of single bright dots
        for (int i = 0; i < 4; i++) { vec4 c = uToClip * vec4(P + vec3(r.x, r.y * (1.0 + (float(i) + fract(speck * 7.31) - 2.0) * mix(0.24, 0.03, glass)), r.z) * t, 1.0); back += min(texture2D(inputBuffer, clamp(c.xy / c.w * 0.5 + 0.5, 0.0, 1.0)).rgb, vec3(mix(5.0, 24.0, glass))); } back *= 0.25;
        return mix(seen, back, uWet * mix(0.3, 0.92, glass) * min(1.0, bounce * 1.25) * e.x * e.y * smoothstep(85.0, 45.0, far));
      }`;
/** Haze between the camera and what it looks at: thin near by, thicker with distance, thinner higher up, glowing towards the sun. Before that, at speed the edge of the picture streams outwards, and a blow splits its colours for a moment. */
class Air extends Effect {
  private shade: ContactShade | null; private clip = new THREE.Matrix4();
  constructor(private camera: THREE.Camera, contact: boolean, fine: boolean) {
    const shade = contact ? new ContactShade(camera) : null, clip = new THREE.Matrix4();
    super("Air", `uniform mat4 uToView, uToWorld, uToClip; uniform float uRange, uBright, uWet, uRush, uPulse; uniform sampler2D uMottle; ${contact ? "\n" + SHADE_GLSL : ""}
${SKY_GLSL}${fine ? mirror(17, 4) : mirror(10, 2)}
      vec3 raced(vec3 raw, vec2 uv, float depth) {
        vec2 q = uv - 0.5; vec3 seen = raw; float k = smoothstep(0.16, 0.62, length(q)) * uRush, sky = step(1.0, depth);
        if (k > 0.004) { float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453), n = 0.0; vec3 sum = vec3(0.0); for (int i = 0; i < 6; i++) { vec2 at = uv - q * k * 0.13 * (float(i) + j) / 6.0; float w = 1.0 - abs(step(1.0, readDepth(at)) - sky); sum += w * min(texture2D(inputBuffer, at).rgb, vec3(40.0)); n += w; } if (n > 0.5) seen = mix(raw, sum / n, min(1.0, k * 6.0)); }
        if (uPulse > 0.01) { vec2 s = q * uPulse * 0.028; seen.r += min(texture2D(inputBuffer, uv - s).r, 40.0) - min(raw.r, 40.0); seen.b += min(texture2D(inputBuffer, uv + s).b, 40.0) - min(raw.b, 40.0); } return max(seen, vec3(0.0));
      }
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
        vec4 seen = inputColor; if (!(seen.r >= 0.0 && seen.g >= 0.0 && seen.b >= 0.0 && seen.r + seen.g + seen.b < 6.0e4)) seen = vec4(0.0); seen.a = 1.0; /* glowing things pile up in the alpha too, and more than one of it is painted on more than once */ if (uRush + uPulse > 0.01) seen.rgb = raced(seen.rgb, uv, depth); if (depth >= 1.0) { outputColor = seen; return; } vec3 v = vec3((uv * 2.0 - 1.0) * vec2(uToView[0][0], uToView[1][1]), -1.0); float long1 = length(v), far = -getViewZ(depth) * long1; vec3 d = mat3(uToWorld) * (v / long1);
        ${contact ? "if (far < 120.0) { float open = shadeAt(uv, -getViewZ(depth)), lum = dot(seen.rgb, vec3(0.2126, 0.7152, 0.0722)) * uBright; seen.rgb *= mix(vec3(1.0), mix(vec3(open), vec3(1.0), (1.0 - open) * open * vec3(0.55, 0.4, 0.3)), mix(0.96, 0.5, smoothstep(0.25, 1.0, lum))); }" : ""}
        if (uWet > 0.04 && d.y < -0.004 && far < 85.0) seen.rgb = wetStreet(seen.rgb, d, far);
        float high = max(0.0, uToWorld[3].y + d.y * far);
        float k = 1.0 - exp(-3.1 * pow(far / uRange, 1.55) * exp(-high / 150.0)); if (k < 0.003) { outputColor = seen; return; } outputColor = vec4(mix(seen.rgb, skyRadiance(normalize(vec3(d.x, max(clamp(d.y, 0.0, 1.0) * mix(0.5, 1.0, k), mix(0.02, 0.004, k)), d.z))) * mix(0.94, 1.0, k * k), k), 1.0); }`,
      { attributes: EffectAttribute.DEPTH, uniforms: new Map<string, THREE.Uniform>([["uToView", new THREE.Uniform(camera.projectionMatrixInverse)], ["uToWorld", new THREE.Uniform(camera.matrixWorld)], ["uToClip", new THREE.Uniform(clip)], ["uWet", facadeUniforms.uWet as THREE.Uniform], ["uMottle", grainSheets(graphicsNow().near >= 0.75).uMottle as THREE.Uniform], ["uRange", film.range as THREE.Uniform], ["uBright", film.exposure as THREE.Uniform], ["uRush", film.rush as THREE.Uniform], ["uPulse", film.pulse as THREE.Uniform], ...(shade ? [["uShade", new THREE.Uniform(shade.target.texture)], ["uShadeTexel", new THREE.Uniform(shade.texel)]] as [string, THREE.Uniform][] : []), ...(Object.entries(liveSky.uniforms) as [string, THREE.Uniform][])]) }); this.shade = shade; this.clip = clip;
  }
  setDepthTexture(t: THREE.Texture) { this.shade?.depth(t); } setSize(w: number, h: number) { this.shade?.size(w, h); } update(gl: THREE.WebGLRenderer) { this.clip.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse); this.shade?.render(gl); } free() { this.shade?.dispose(); }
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
        c = mat3(1.6605, -0.1246, -0.0182, -0.5876, 1.1329, -0.1006, -0.0728, -0.0083, 1.1187) * c; c += grain(gl_FragCoord.xy) * 0.012 * (0.25 + sqrt(max(l, 0.0))); outputColor = vec4(clamp(c, 0.0, 1.0), 1.0); }`,
      { uniforms: new Map<string, THREE.Uniform>([["uExposure", film.exposure as THREE.Uniform]]) });
  }
}

/** The glow of bright things, from a picture half the size: glow has no edges to lose. A single pixel that is not a number would spread over the whole picture here, so none is let in. */
function glow() {
  const b = new BloomEffect({ intensity: 0.34, luminanceThreshold: 1.15, luminanceSmoothing: 0.4, mipmapBlur: true, levels: 4 }), size = b.setSize.bind(b); b.setSize = (w, h) => size(Math.ceil(w / 2), Math.ceil(h / 2)); const m = b.luminancePass.fullscreenMaterial as unknown as THREE.ShaderMaterial, line = "vec4 texel=texture2D(inputBuffer,vUv);";
  if (m.fragmentShader.includes(line)) { m.fragmentShader = m.fragmentShader.replace(line, line + " if (!(texel.r >= 0.0 && texel.g >= 0.0 && texel.b >= 0.0)) texel = vec4(0.0); texel.rgb = min(texel.rgb, vec3(120.0));"); m.needsUpdate = true; } else console.warn("bloom shader has changed; its guard is off"); return b;
}
const _canvas = new THREE.Vector2();
/** Every pass but the last works at the size the picture has just now; the last one fills the canvas. */
function fit(c: Composer, gl: THREE.WebGLRenderer) {
  gl.getDrawingBufferSize(_canvas); const w = Math.max(1, Math.round(_canvas.x * picture.scale)), h = Math.max(1, Math.round(_canvas.y * picture.scale)); if (c.inputBuffer.width === w && c.inputBuffer.height === h) return;
  c.inputBuffer.setSize(w, h); c.outputBuffer.setSize(w, h); for (const p of c.passes) p.setSize(w, h);
}
export function Effects() {
  const composer = useRef<Composer>(null); useFrame(({ gl }) => { if (composer.current) fit(composer.current, gl); });
  const g = useGraphics(), camera = useThree(s => s.camera), air = useMemo(() => new Air(camera, g.contact, g.near >= 1), [camera, g.contact, g.near]), look = useMemo(() => new Film(), []), bloom = useMemo(() => glow(), []), finish = useMemo(() => new Finish(), []); useEffect(() => () => air.free(), [air]); if (!g.post) return null;
  return <EffectComposer ref={composer} key={`${g.ao}:${g.aa}:${g.contact}`} multisampling={g.aa === "msaa" ? 4 : 0}>{[
    ...(g.ao !== "off" ? [<N8AO key="ao" aoRadius={1.6} distanceFalloff={0.6} intensity={2.2} quality={g.ao === "full" ? "medium" : "performance"} halfRes={g.ao !== "full"} depthAwareUpsampling />] : []),
    <primitive key="air" object={air} dispose={null} />,
    <primitive key="bloom" object={bloom} dispose={null} />,
    <primitive key="film" object={look} dispose={null} />,
    ...(g.aa === "smaa" ? [<SMAA key="aa" />] : []),
    <primitive key="finish" object={finish} dispose={null} />,
  ]}</EffectComposer>;
}
