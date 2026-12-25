"use client";
/**
 * Grass, weeds, pebbles and litter round the player. Nothing is placed by the processor: a fixed handful of clumps wraps round the camera,
 * and each looks up the ground it lands on (the same map and noise the ground is painted with), so grass stands exactly where the ground
 * is green, thick on park lawns, thin and dry on waste land, and never on tarmac, water or floors.
 */
import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { rng } from "@kanpurverse/shared";
import { surfaceTexture } from "./proceduralTextures";
import { groundMasks, type TileYard } from "./tileYard";
import { TILE } from "./groundMask";
import { city } from "./OsmCity";
import { playerPos } from "./refs";
import { useGraphics } from "../state/store";
import { weatherNow } from "./weather";
import { liveSky, sunNow } from "./skyTexture";

/** A square picture of the ground masks round the player, redrawn when she has walked a little. */
class GroundMap {
  readonly side = 136; readonly uniforms = { uGround: { value: null as THREE.Texture | null }, uGroundAt: { value: new THREE.Vector4() } }; private target: THREE.WebGLRenderTarget; private scene = new THREE.Scene(); private cam: THREE.OrthographicCamera; private x = 1e9; private z = 1e9; private version = -1; private quads: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[] = [];
  constructor(size = 272) { const h = this.side / 2; this.target = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.cam = new THREE.OrthographicCamera(-h, h, h, -h, -1, 1); /* the first row of the picture is its northern edge */ this.uniforms.uGround.value = this.target.texture; }
  update(gl: THREE.WebGLRenderer, x: number, z: number, yard: TileYard | null) {
    if (!yard || (Math.hypot(x - this.x, z - this.z) < 14 && yard.version === this.version)) return; this.x = Math.round(x); this.z = Math.round(z); this.version = yard.version; const h = this.side / 2; let n = 0;
    for (const { map, x0, z0 } of groundMasks.values()) { if (x0 > this.x + h || x0 + TILE < this.x - h || z0 > this.z + h || z0 + TILE < this.z - h) continue; let q = this.quads[n]; if (!q) { q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { map: { value: null } }, vertexShader: "varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: "uniform sampler2D map; varying vec2 vU; void main() { gl_FragColor = texture2D(map, vU); }" })); q.frustumCulled = false; this.quads[n] = q; this.scene.add(q); } q.visible = true; q.material.uniforms.map.value = map; q.position.set(x0 + TILE / 2 - this.x, z0 + TILE / 2 - this.z, 0); q.scale.set(TILE, TILE, 1); n++; }
    for (let i = n; i < this.quads.length; i++) this.quads[i].visible = false; const old = gl.getRenderTarget(), auto = gl.autoClear, c = gl.getClearColor(new THREE.Color()), a = gl.getClearAlpha(); gl.setClearColor(0, 0); gl.autoClear = true; gl.setRenderTarget(this.target); gl.render(this.scene, this.cam); gl.setRenderTarget(old); gl.autoClear = auto; gl.setClearColor(c, a); this.uniforms.uGroundAt.value.set(this.x - h, this.z - h, 1 / this.side, 0);
  }
  dispose() { this.target.dispose(); for (const q of this.quads) { q.geometry.dispose(); q.material.dispose(); } }
}

/** A few bent blades. x and z are the place in the clump, uv.y runs from root to tip. */
function clump(blades: number) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], r = rng(77); for (let b = 0; b < blades; b++) { const a = (b / blades) * Math.PI * 2 + r() * 0.9, d = 0.02 + 0.13 * Math.sqrt(r()), x = Math.cos(a) * d, z = Math.sin(a) * d, face = r() * Math.PI, w = 0.011 + 0.008 * r(), h = 0.62 + 0.5 * r(), out = 0.18 + 0.4 * r(), cx = Math.cos(face) * w, cz = Math.sin(face) * w, base = pos.length / 3;
    for (const [t, k] of [[0, 1], [0.5, 0.78]] as const) for (const s of [-1, 1]) { pos.push(x + Math.cos(a) * out * t * t * 0.5 + cx * s * k, h * t, z + Math.sin(a) * out * t * t * 0.5 + cz * s * k); uv.push(b / blades, t); } pos.push(x + Math.cos(a) * out * 0.5, h * (1 - 0.18 * out), z + Math.sin(a) * out * 0.5); uv.push(b / blades, 1); idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4); }
  return { pos, uv, idx };
}
const LOOKUP = `uniform sampler2D uGround, uDirtC, uConcC; uniform vec4 uGroundAt; uniform vec2 uEye; uniform float uField, uTime, uWind; attribute vec4 aSlot;
  vec2 homeOf(vec2 slot) { vec2 p = slot * uField; return floor((uEye - p) / uField + 0.5) * uField + p; }
  vec4 groundAt(vec2 w) { return textureLod(uGround, (w - uGroundAt.xy) * uGroundAt.z, 0.0); }`;

function Field({ clumps, reach }: { clumps: number; reach: number }) {
  const gl = useThree(s => s.gl), kit = useMemo(() => {
    const map = new GroundMap(), own = { uEye: { value: new THREE.Vector2() }, uField: { value: reach * 2 }, uTime: { value: 0 }, uWind: { value: 0.3 }, uFeet: { value: new THREE.Vector3() }, uDirtC: { value: surfaceTexture("dirt", "color") }, uConcC: { value: surfaceTexture("concrete", "color") }, uSunDir: liveSky.uniforms.uSunDir, uSunNow: sunNow, ...map.uniforms }, r = rng(41);
    const many = (g: THREE.InstancedBufferGeometry, n: number) => { const a = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) a[i] = r(); g.setAttribute("aSlot", new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n; return g; }, geo = new THREE.InstancedBufferGeometry(), c = clump(clumps > 5000 ? 6 : 4); geo.setAttribute("position", new THREE.Float32BufferAttribute(c.pos, 3)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(c.pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(c.uv, 2)); geo.setIndex(c.idx); many(geo, clumps);
    const blade = new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide }); blade.onBeforeCompile = s => { Object.assign(s.uniforms, own);
      s.vertexShader = LOOKUP + "uniform vec3 uFeet; varying vec4 vTuft; varying float vUp;\n" + s.vertexShader.replace("#include <begin_vertex>", `
        vec2 w = homeOf(aSlot.xy); vec4 m = groundAt(w); float d = distance(w, uEye), away = d / (uField * 0.5), n1 = textureLod(uDirtC, w / 97.0, 0.0).g, n2 = textureLod(uConcC, vec2(-w.y, w.x) / 17.0, 0.0).g, n0 = textureLod(uDirtC, w / 9.0, 0.0).r;
        float park = smoothstep(0.35, 0.65, m.b), scrub = smoothstep(0.45, 0.62, n1 * 0.55 + n2 * 0.45 + 0.1 * (n0 - 0.6)) * (1.0 - smoothstep(0.02, 0.2, m.r + m.g)), verge = smoothstep(0.1, 0.3, m.g) * smoothstep(0.42, 0.3, m.g) * step(m.r, 0.1) * 0.5;
        float thick = max(park * 0.97, max(scrub * 0.6, verge * 0.35)) * step(m.r, 0.3) * step(m.g, 0.43) * step(0.93, m.a), thin = 1.0 - 0.75 * smoothstep(0.3, 1.0, away);
        float grows = step(aSlot.z, thick * thin) * (1.0 - smoothstep(0.82, 1.0, away)); float tall = mix(0.09 + 0.19 * aSlot.w * aSlot.w * n1 * 1.6, 0.085 + 0.05 * aSlot.w, park) * mix(1.0, 1.25, smoothstep(0.3, 1.0, away));
        float a = aSlot.w * 6.283, ca = cos(a), sa = sin(a); vec3 p = position; p.xz = mat2(ca, sa, -sa, ca) * p.xz * mix(0.95, 1.15, park) * (1.0 + 1.3 * smoothstep(0.35, 1.0, away)); p.y *= tall; float bend = uv.y * uv.y;
        float gust = sin(uTime * 1.6 + w.x * 0.35 + w.y * 0.22) * 0.6 + sin(uTime * 3.7 + w.x * 1.3 - w.y * 0.9) * 0.4; p.x += (gust * 0.35 + 0.5) * uWind * bend * tall * 0.9; p.z += gust * uWind * bend * tall * 0.4;
        vec2 off = w + p.xz - uFeet.xy; float near = length(off); p.xz += normalize(off + 1e-4) * bend * 0.16 * smoothstep(0.55, 0.1, near) * uFeet.z; p.y *= 1.0 - 0.7 * smoothstep(0.42, 0.08, near) * uFeet.z;
        vec3 transformed = vec3(w.x, 0.0, w.y) + p * grows; vTuft = vec4(park, n1, aSlot.w, aSlot.z); vUp = uv.y;`).replace("#include <beginnormal_vertex>", "vec3 objectNormal = normalize(vec3(position.x * 1.6, 1.0, position.z * 1.6));");
      s.fragmentShader = "varying vec4 vTuft; varying float vUp; uniform vec3 uSunDir, uSunNow;\n" + s.fragmentShader.replace("#include <color_fragment>", `
        { vec3 lush = mix(vec3(0.06, 0.105, 0.022), vec3(0.17, 0.27, 0.06), vUp), dry = mix(vec3(0.1, 0.085, 0.04), vec3(0.42, 0.35, 0.16), vUp); float straw = clamp(mix(0.35 + 0.75 * smoothstep(0.45, 0.75, vTuft.y), 0.12, vTuft.x) + (vTuft.z - 0.5) * 0.5, 0.0, 1.0); diffuseColor.rgb = mix(lush, dry, straw) * (0.82 + 0.36 * vTuft.z); }`)
        .replace("#include <normal_fragment_begin>", "float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;").replace("#include <emissivemap_fragment>", "{ vec3 toSun = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz); totalEmissiveRadiance += diffuseColor.rgb * uSunNow * vUp * 0.14 * pow(max(dot(normalize(vViewPosition), -toSun), 0.0), 2.0); }"); }; blade.customProgramCacheKey = () => "kanpur-grass";
    // pebbles, broken brick and bits of paper
    const stone = new THREE.IcosahedronGeometry(1, 0), sg = new THREE.InstancedBufferGeometry(); sg.setAttribute("position", stone.getAttribute("position")); sg.setAttribute("normal", stone.getAttribute("normal")); sg.setAttribute("uv", stone.getAttribute("uv")); many(sg, Math.round(clumps / 14));
    const rubble = new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }); rubble.onBeforeCompile = s => { Object.assign(s.uniforms, own);
      s.vertexShader = LOOKUP + "varying vec3 vBit;\n" + s.vertexShader.replace("#include <begin_vertex>", `
        vec2 w = homeOf(aSlot.xy); vec4 m = groundAt(w); float away = distance(w, uEye) / (uField * 0.5), paper = step(0.72, aSlot.z), open = step(m.r, 0.3) * step(0.93, m.a) * (1.0 - smoothstep(0.35, 0.65, m.b)), gutter = smoothstep(0.35, 0.5, m.r) * smoothstep(0.75, 0.6, m.r) * step(0.3, m.g);
        float here = max(open * step(aSlot.w, 0.8), gutter * paper) * (1.0 - smoothstep(0.7, 1.0, away)), a = aSlot.z * 40.0, ca = cos(a), sa = sin(a), size = mix(0.018 + 0.05 * aSlot.w * aSlot.w, 0.05 + 0.04 * aSlot.w, paper); vec3 p = position * vec3(1.0, mix(0.6, 0.12, paper), mix(0.8, 0.62, paper)) * size; p.xz = mat2(ca, sa, -sa, ca) * p.xz; vec3 transformed = vec3(w.x, size * mix(0.25, 0.1, paper), w.y) + p * here; float q = fract(aSlot.z * 91.7);
        vBit = paper > 0.5 ? (q < 0.3 ? vec3(0.62, 0.6, 0.55) : q < 0.55 ? vec3(0.08, 0.17, 0.42) : q < 0.8 ? vec3(0.5, 0.05, 0.04) : vec3(0.62, 0.4, 0.05)) : q < 0.3 ? vec3(0.27, 0.1, 0.06) : mix(vec3(0.16, 0.14, 0.12), vec3(0.33, 0.29, 0.23), q);`);
      s.fragmentShader = "varying vec3 vBit;\n" + s.fragmentShader.replace("#include <color_fragment>", "diffuseColor.rgb = vBit;"); }; rubble.customProgramCacheKey = () => "kanpur-rubble";
    const group = new THREE.Group(); group.name = "grass"; for (const [a, b] of [[geo, blade], [sg, rubble]] as const) { const mesh = new THREE.Mesh(a, b); mesh.frustumCulled = false; mesh.receiveShadow = true; group.add(mesh); } return { group, map, own, dispose: () => { map.dispose(); geo.dispose(); sg.dispose(); blade.dispose(); rubble.dispose(); } };
  }, [clumps, reach]);
  useEffect(() => () => kit.dispose(), [kit]);
  useFrame(({ camera, clock }) => { const e = camera.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1, u = kit.own; u.uEye.value.set(camera.position.x - (e[8] / l) * reach * 0.42, camera.position.z - (e[10] / l) * reach * 0.42); u.uTime.value = clock.elapsedTime; u.uWind.value = weatherNow.wind; u.uFeet.value.set(playerPos.x, playerPos.z, playerPos.y < 0.4 ? 1 : 0); kit.map.update(gl, playerPos.x, playerPos.z, city.yard); }, -1);
  return <primitive object={kit.group} />;
}
export function Grass() { const g = useGraphics(); return g.grass > 0 ? <Field key={g.grass} clumps={g.grass} reach={g.grassReach} /> : null; }
