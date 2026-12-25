/** Hands the computed sky (atmosphere.ts) to the graphics card: one small texture and the uniforms every sky-aware shader shares. */
import * as THREE from "three";
import { SKY, SKY_GLSL, skyLight, type Air } from "./atmosphere";

export class SkyTexture {
  private half = new Uint16Array(SKY.w * SKY.h * 2 * 4);
  readonly texture = new THREE.DataTexture(this.half, SKY.w, SKY.h * 2, THREE.RGBAFormat, THREE.HalfFloatType);
  readonly uniforms = { uSky: { value: this.texture as THREE.Texture }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uNightSky: { value: 0 }, uGrey: { value: 0 } };
  constructor() { const t = this.texture; t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; }
  show(air: Air) { for (let i = 0; i < this.half.length; i++) this.half[i] = THREE.DataUtils.toHalfFloat(Math.min(60000, air.table[i])); this.texture.needsUpdate = true; }
}
/** The sky of the running game. */
export const liveSky = new SkyTexture();
/** Sunlight and camera settings of the moment, read by the post-processing. */
export const film = { exposure: { value: 1 }, range: { value: 480 } };
/** Direct sunlight at street level now, for leaves and cloth that light shines through. */
export const sunNow = { value: new THREE.Vector3(1, 1, 1) };

const vertex = "varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
const fragment = "varying vec3 vDir; uniform vec3 uGround;" + SKY_GLSL + "void main() { vec3 d = normalize(vDir); vec3 up = skyRadiance(normalize(vec3(d.x, max(d.y, 0.004), d.z))); gl_FragColor = vec4(mix(uGround, up, smoothstep(-0.04, 0.02, d.y)), 1.0); }";
/** Ambient light and reflections taken from a sky: the dome above, and below it the ground lit by that sky and sun. Small, because a sky has no fine detail and the capture has to fit between two frames. */
export class SkyCapture {
  private scene = new THREE.Scene(); private ground = { value: new THREE.Vector3() }; private pmrem: THREE.PMREMGenerator; private target: THREE.WebGLRenderTarget | null = null; private dome: THREE.Mesh;
  constructor(gl: THREE.WebGLRenderer, sky: SkyTexture) { this.pmrem = new THREE.PMREMGenerator(gl); this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms: { ...sky.uniforms, uGround: this.ground }, side: THREE.BackSide, depthWrite: false })); this.scene.add(this.dome); }
  take(air: Air, night = 0): THREE.Texture { const s = skyLight(air), l = Math.max(0, air.sun[1]), albedo = [0.24, 0.215, 0.18]; this.ground.value.set(...(albedo.map((a, i) => (a / Math.PI) * (s[i] + air.sunColour[i] * l) + night * [0.008, 0.007, 0.006][i]) as [number, number, number])); const next = this.pmrem.fromScene(this.scene, 0, 0.1, 100, { size: 64 }); this.target?.dispose(); this.target = next; return next.texture; }
  dispose() { this.target?.dispose(); this.pmrem.dispose(); this.dome.geometry.dispose(); (this.dome.material as THREE.Material).dispose(); }
}
