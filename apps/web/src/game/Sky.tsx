"use client";
/**
 * The sky and everything that lights the city: the computed atmosphere (atmosphere.ts) on a dome with thin cloud, sun, moon and stars,
 * the sun or moon as the shadow-casting light, ambient light and reflections captured from the same sky, and the camera's exposure.
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { renderWorldTime } from "./syncedClock";
import { useGraphics, useStore } from "../state/store";
import { seasonFromMonth } from "@kanpurverse/shared";
import { bolt, stepForecast, stepWeather, applyWetness } from "./weather";
import { party, playerPos } from "./refs";
import { exposureFor, HAZE, LiveAir, skyAt, skyLight, sunAt, SKY_GLSL } from "./atmosphere";
import { film, liveSky, SkyCapture, sunNow } from "./skyTexture";
import { WideOnly } from "./sunShadow";
import { city } from "./tileYard";
import { indoors } from "./homeLife";

const vertex = "varying vec3 vWorld; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; gl_Position.z = gl_Position.w * 0.999999; }";
const fragment = `varying vec3 vWorld; uniform vec3 uSunColour, uMoonDir, uBolt; uniform vec2 uCloud; uniform float uCover, uDark, uOver, uFlash; ${SKY_GLSL}
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
  float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int k = 0; k < 6; k++) { s += a * noise(p); p = mat2(1.62, 1.18, -1.18, 1.62) * p + vec2(17.0, 9.0); a *= 0.5; } return s; }
  void main() {
    vec3 d = normalize(vWorld - cameraPosition), e = normalize(vec3(d.x, max(d.y, 0.004), d.z)), col = skyRadiance(e); float s = dot(d, uSunDir);
    if (d.y > -0.02) {
      if (uDark > 0.0) { // stars that twinkle, and a moon with its seas
        vec2 g = d.xz / (0.35 + d.y) * 90.0, c = floor(g), f = fract(g) - 0.5; float r = hash(c); col += vec3(0.75, 0.82, 1.0) * step(0.972, r) * smoothstep(0.24, 0.0, length(f + 0.4 * (vec2(hash(c + 3.1), hash(c + 7.7)) - 0.5))) * (0.02 + 0.16 * pow(hash(c + 1.7), 6.0)) * uDark * smoothstep(0.03, 0.3, d.y);
        float m = dot(d, uMoonDir); vec3 q = d - uMoonDir; col = mix(col, vec3(0.92, 0.94, 1.0) * (0.5 + 0.45 * fbm(vec2(dot(q, vec3(0.7, 0.1, -0.7)), q.y) * 190.0 + 40.0)), smoothstep(0.99994, 0.999955, m) * uDark); col += vec3(0.05, 0.06, 0.085) * (pow(max(m, 0.0), 900.0) + 0.16 * pow(max(m, 0.0), 40.0)) * uDark;
      }
      col += uSunColour * smoothstep(0.99996, 0.999978, s) * 24.0 * (1.0 - uOver);
      vec2 uv = d.xz / (max(d.y, 0.0) + 0.13) * vec2(0.95, 1.35) + uCloud; float n = fbm(uv + 0.35 * fbm(uv * 0.6 + 4.0)), c = smoothstep(0.5 - 0.44 * uOver, 0.92 - 0.42 * uOver, n) * smoothstep(0.0, 0.2, d.y) * uCover;
      vec3 above = skyRadiance(vec3(0.0, 1.0, 0.0)), lit = above * 1.5 + col * 0.3 + uSunColour * (0.12 + 0.42 * pow(max(s, 0.0), 6.0)) * (1.0 - 0.72 * uOver); col = mix(col, lit * (1.0 - uOver * (0.1 + 0.55 * smoothstep(0.34, 0.78, n))), c); if (uFlash > 0.0) col += vec3(0.6, 0.68, 1.0) * uFlash * (0.2 + 1.7 * pow(max(dot(normalize(d + vec3(0.0, 0.05, 0.0)), uBolt), 0.0), 9.0)) * (0.35 + 0.9 * n);
    }
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const _sun = new THREE.Vector3();
const smooth = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

export function Sky() {
  const sun = useRef<THREE.DirectionalLight>(null), wide = useRef<THREE.DirectionalLight>(null), wideAim = useMemo(() => new THREE.Object3D(), []), last = useRef({ x: 1e9, z: 0, dir: new THREE.Vector3(), version: -1, at: 0, due: 0 }), roof = useRef(0), hemi = useRef<THREE.HemisphereLight>(null), fog = useRef<THREE.Fog>(null), dome = useRef<THREE.Mesh>(null), g = useGraphics(), gl = useThree(s => s.gl), scene = useThree(s => s.scene);
  const aim = useMemo(() => new THREE.Object3D(), []), live = useMemo(() => new LiveAir(), []), look = useMemo(() => new THREE.Vector3(), []), dir = useMemo(() => new THREE.Vector3(), []), centre = useMemo(() => new THREE.Vector3(), []);
  const uniforms = useMemo(() => ({ ...liveSky.uniforms, uSunColour: sunNow, uMoonDir: { value: new THREE.Vector3(0, 1, 0) }, uCloud: { value: new THREE.Vector2(3.1, 7.7) }, uCover: { value: 0.5 }, uDark: { value: 0 }, uOver: { value: 0 }, uFlash: { value: 0 }, uBolt: { value: new THREE.Vector3(0, 1, 0) } }), []);
  const shot = useMemo(() => (g.ibl ? new SkyCapture(gl, liveSky) : null), [gl, g.ibl]), taken = useRef({ sun: new THREE.Vector3(9, 9, 9), grey: -1, night: -1, dust: -1 });
  useEffect(() => { taken.current.sun.set(9, 9, 9); return () => { scene.environment = null; shot?.dispose(); }; }, [shot, scene]);
  useFrame(({ camera }, dt) => {
    const state = useStore.getState(), set = state.settings, t = renderWorldTime.v, w = stepWeather(set.weather && set.weather !== "auto" ? set.weather : stepForecast(state.paused || state.screen !== "play" ? 0 : dt, (t % 1) * 24, !set.season || set.season === "auto" ? seasonFromMonth(new Date().getMonth()) : set.season, performance.now() < party.until || state.mission?.def.id === "story_08_finale"), dt); applyWetness(w.wet); const s = sunAt(t), thick = Math.min(1, Math.max(w.cloud * 0.35, 1 - w.fogFar)), fresh = live.step(s, HAZE.clear + (HAZE.thick - HAZE.clear) * thick), air = live.air; if (fresh) liveSky.show(air);
    const night = 1 - smooth(-0.125, 0.03, s[1]), u = liveSky.uniforms, c = air.sunColour, moon = sunAt((t + 0.46) % 1, -8); u.uSunDir.value.set(...s); u.uNightSky.value = night; u.uGrey.value = w.grey; u.uDust.value = w.dust;
    uniforms.uSunColour.value.set(c[0], c[1], c[2]).multiplyScalar(w.sun); uniforms.uMoonDir.value.set(...moon); uniforms.uDark.value = night * (1 - w.cloud) * (1 - w.dust * 0.8); uniforms.uOver.value = w.cloud; uniforms.uCover.value = Math.max(0.55 - 0.35 * night, w.cloud * 0.96); const drift = performance.now() * 0.000004; uniforms.uCloud.value.set(3.1 + drift, 7.7 + drift * 0.4);
    // the sun, or after it has gone the moon, casts the shadows
    const bright = Math.max(c[0], c[1], c[2]) * w.sun, moonlight = 0.27 * night * smooth(0, 0.25, moon[1]) * (1 - w.cloud * 0.75), byMoon = moonlight > bright, L = sun.current; dir.set(...(byMoon ? moon : s)); if (byMoon) dir.y = Math.max(dir.y, 0.4); dir.y = Math.max(dir.y, 0.035); dir.normalize(); camera.getWorldDirection(look); const flat = Math.hypot(look.x, look.z) || 1, ahead = g.shadowExtent * 0.42;
    if (L) { centre.set(playerPos.x + (look.x / flat) * ahead, 0, playerPos.z + (look.z / flat) * ahead); const p = snapToShadowTexels(centre, dir, (2 * g.shadowExtent) / Math.max(512, g.shadowMap)); L.position.set(p.x + dir.x * 200, p.y + dir.y * 200, p.z + dir.z * 200); aim.position.copy(p); L.target = aim; if (byMoon) { L.intensity = moonlight; L.color.setRGB(0.62, 0.74, 1); } else { L.intensity = bright; const m = Math.max(1e-4, c[0], c[1], c[2]); L.color.setRGB(c[0] / m, c[1] / m, c[2] / m); } }
    // the far map: drawn again when she has moved on, the sun has, or more of the city has gone up
    const F = wide.current; if (F && g.farShadow) { const q = last.current, now = performance.now(), v = city.yard?.version ?? 0; if (!(F.shadow as unknown as { _frustum: unknown })._frustum || !((F.shadow as unknown as { _frustum: unknown })._frustum instanceof WideOnly)) { (F.shadow as unknown as { _frustum: THREE.Frustum })._frustum = new WideOnly(); F.shadow.autoUpdate = false; q.at = 0; } if (v !== q.version) { q.version = v; q.due = now + 700; } const x = playerPos.x + (look.x / flat) * g.farShadow * 0.34, z = playerPos.z + (look.z / flat) * g.farShadow * 0.34; if (now - q.at > 850 && (Math.hypot(x - q.x, z - q.z) > g.farShadow * 0.2 || q.dir.distanceTo(dir) > 0.012 || (q.due && now > q.due))) { Object.assign(q, { x, z, at: now, due: 0 }); q.dir.copy(dir); centre.set(x, 0, z); const p = snapToShadowTexels(centre, dir, (2 * g.farShadow) / g.farMap); F.position.set(p.x + dir.x * 420, p.y + dir.y * 420, p.z + dir.z * 420); wideAim.position.copy(p); wideAim.updateMatrixWorld(); F.target = wideAim; F.shadow.needsUpdate = true; } }
    // under a roof less of the sky gets in
    roof.current += ((indoors.home || indoors.shop ? 1 : 0) - roof.current) * Math.min(1, dt * 2.4);
    const glow = night * 0.03 + moonlight * 0.6, want = exposureFor(air, glow) * (1 + 0.36 * w.grey * (1 - night)) * (1 + 0.55 * film.shade.value); film.exposure.value += (want - film.exposure.value) * Math.min(1, dt * 1.6); film.range.value = g.viewDistance * w.fogFar; gl.toneMappingExposure = film.exposure.value;
    if (shot) { // compared with the sky that has really been worked out: after a jump in time the one in hand may still be yesterday's
      const k = taken.current, moved = _sun.set(...air.sun).distanceTo(k.sun), off = moved > 0.03 || Math.abs(k.grey - w.grey) > 0.08 || Math.abs(k.night - night) > 0.06 || Math.abs(k.dust - w.dust) > 0.12, jump = moved > 0.3 || Math.abs(k.night - night) > 0.35;
      if (fresh && off && (jump || !shot.busy)) { k.sun.copy(_sun); k.grey = w.grey; k.dust = w.dust; k.night = night; if (jump || !scene.environment) scene.environment = shot.take(air, night); else shot.begin(air, night); } else if (shot.busy) { const done = shot.step(); if (done) scene.environment = done; } }
    scene.environmentIntensity = 0.88 * w.ambient * (1 + night) * (1 - 0.5 * roof.current); // eyes get used to the dark: streets between two lamps stay readable
    if (hemi.current) { const e = skyLight(air), h = hemi.current, lit = Math.max(0, s[1]), flash = bolt.flash / Math.max(1, film.exposure.value * 0.8); uniforms.uFlash.value = flash * 3.2; if (flash > 0) uniforms.uBolt.value.set(bolt.x - camera.position.x, bolt.top * 0.55, bolt.z - camera.position.z).normalize(); h.intensity = shot ? flash * 7 : 1 + flash * 5; if (shot) { h.color.setRGB(0.72, 0.82, 1); h.groundColor.setRGB(0.2, 0.22, 0.26); } if (!shot) { h.color.setRGB(e[0] + 0.03 * night, e[1] + 0.03 * night, e[2] + 0.045 * night); h.groundColor.setRGB(0.24 * (e[0] + c[0] * lit) + 0.012, 0.21 * (e[1] + c[1] * lit) + 0.011, 0.17 * (e[2] + c[2] * lit) + 0.01); } }
    if (fog.current) { const q = skyAt(air, [look.x / flat, 0.03, look.z / flat]); const l = q[0] * 0.3 + q[1] * 0.5 + q[2] * 0.2, a = w.grey * 0.95, b = w.dust * 0.88, dim = 1 - 0.42 * w.grey, tone = (c: number, e: number, f: number) => { const v = (c + (l * e - c) * a) * dim; return v + (l * dim * f - v) * b; }; fog.current.color.setRGB(tone(q[0], 0.96, 1.42) + 0.025 * night, tone(q[1], 0.99, 0.92) + 0.019 * night, tone(q[2], 1.03, 0.48) + 0.017 * night); fog.current.near = g.fogNear * w.fogNear; fog.current.far = g.viewDistance * w.fogFar; }
    if (dome.current) dome.current.position.copy(camera.position);
  });
  return <>
    {/* With post-processing on, distant haze is worked out per pixel from the same sky (Effects.tsx). */}
    {!g.post && <fog ref={fog} attach="fog" args={["#b6c8ca", g.fogNear, g.viewDistance]} />}
    <mesh ref={dome} frustumCulled={false}><sphereGeometry args={[100, 48, 24]} /><shaderMaterial uniforms={uniforms} vertexShader={vertex} fragmentShader={fragment} side={THREE.BackSide} depthWrite={false} fog={false} /></mesh>
    <hemisphereLight ref={hemi} args={["#bcd8ff", "#7a6a4a", 0]} />
    <directionalLight ref={sun} key={`sun:${g.shadowMap}:${g.shadowExtent}`} castShadow={g.shadows !== "off"} intensity={2} shadow-mapSize={[Math.max(512, g.shadowMap), Math.max(512, g.shadowMap)]} shadow-camera-left={-g.shadowExtent} shadow-camera-right={g.shadowExtent} shadow-camera-top={g.shadowExtent} shadow-camera-bottom={-g.shadowExtent} shadow-radius={(2 * g.shadowExtent) / Math.max(512, g.shadowMap)} shadow-camera-far={460} shadow-bias={-0.0003} shadow-normalBias={0.045} />
    {g.farShadow > 0 && <directionalLight ref={wide} key={`wide:${g.farMap}:${g.farShadow}`} castShadow color="#000000" intensity={0} shadow-mapSize={[g.farMap, g.farMap]} shadow-camera-left={-g.farShadow} shadow-camera-right={g.farShadow} shadow-camera-top={g.farShadow} shadow-camera-bottom={-g.farShadow} shadow-camera-far={1000} shadow-bias={-0.0006} shadow-normalBias={0.32} />}
    <primitive object={aim} /><primitive object={wideAim} />
  </>;
}

/**
 * Stable shadows: move the shadow camera only in whole shadow-map texels, measured in the light's own view plane.
 * A continuously following light makes shadow edges swim and shimmer as the player moves.
 */
const _u = new THREE.Vector3(), _v = new THREE.Vector3(), _out = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
export function snapToShadowTexels(p: { x: number; y: number; z: number }, lightDir: THREE.Vector3, texel: number) {
  if (!(texel > 0)) return _out.set(p.x, p.y, p.z);
  _u.crossVectors(UP, lightDir); if (_u.lengthSq() < 1e-6) _u.set(1, 0, 0); _u.normalize(); _v.crossVectors(lightDir, _u).normalize();
  const P = _out.set(p.x, p.y, p.z); const a = Math.round(P.dot(_u) / texel) * texel, b = Math.round(P.dot(_v) / texel) * texel, d = P.dot(lightDir);
  return _out.set(0, 0, 0).addScaledVector(_u, a).addScaledVector(_v, b).addScaledVector(lightDir, d);
}
