/** Hands the computed sky (atmosphere.ts) to the graphics card: one small texture and the uniforms every sky-aware shader shares. */
import * as THREE from "three";
import { SKY, SKY_GLSL, skyLight, type Air } from "./atmosphere";

export class SkyTexture {
  private half = new Uint16Array(SKY.w * SKY.h * 2 * 4);
  readonly texture = new THREE.DataTexture(this.half, SKY.w, SKY.h * 2, THREE.RGBAFormat, THREE.HalfFloatType);
  readonly uniforms = { uSky: { value: this.texture as THREE.Texture }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uNightSky: { value: 0 }, uGrey: { value: 0 }, uDust: { value: 0 } };
  constructor() { const t = this.texture; t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; }
  show(air: Air) { for (let i = 0; i < this.half.length; i++) this.half[i] = THREE.DataUtils.toHalfFloat(Math.min(60000, air.table[i])); this.texture.needsUpdate = true; }
}
/** The sky of the running game. */
export const liveSky = new SkyTexture();
/** Sunlight and camera settings of the moment, read by the post-processing. */
export const film = { exposure: { value: 1 }, range: { value: 480 }, /** Speed pulling at the edge of the picture, and a jolt running through its colours; 0 to 1. */ rush: { value: 0 }, pulse: { value: 0 }, /** How much of what lies ahead is in the shade: eyes used to it open up a little. */ shade: { value: 0 } };
/** Direct sunlight at street level now, for leaves and cloth that light shines through. */
export const sunNow = { value: new THREE.Vector3(1, 1, 1) };

const vertex = "varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
const fragment = "varying vec3 vDir; uniform vec3 uGround;" + SKY_GLSL + "void main() { vec3 d = normalize(vDir); vec3 up = skyRadiance(normalize(vec3(d.x, max(d.y, 0.004), d.z))); gl_FragColor = vec4(mix(uGround, up, smoothstep(-0.04, 0.02, d.y)), 1.0); }";
/** The parts of three's generator that are run one by one. */
interface Blurs { _applyPMREM(t: THREE.WebGLRenderTarget): void; _blur(t: THREE.WebGLRenderTarget, from: number, to: number, sigma: number, axis: THREE.Vector3): void; _lodPlanes: unknown[]; _sigmas: number[] }
const PHI = (1 + Math.sqrt(5)) / 2, INV = 1 / PHI, AXES = [[-PHI, INV, 0], [PHI, INV, 0], [-INV, 0, PHI], [INV, 0, PHI], [0, PHI, -INV], [0, PHI, INV], [-1, 1, -1], [1, 1, -1], [-1, 1, 1], [1, 1, 1]].map(a => new THREE.Vector3(a[0], a[1], a[2]));
/** The dome fills the picture. Without this three paints a plain colour behind it first, with a shader it builds for the purpose and throws away again every time, and that held the game up for a good part of a second on a busy computer. */
const NOTHING = { isNothing: true } as unknown as THREE.Color;
/** Ambient light and reflections taken from a sky: the dome above, and below it the ground lit by that sky and sun. Small, because a sky has no fine detail and the capture has to fit between two frames. */
export class SkyCapture {
  private scene = new THREE.Scene(); private ground = { value: new THREE.Vector3() }; private pmrem: THREE.PMREMGenerator; private target: THREE.WebGLRenderTarget | null = null; private work: { target: THREE.WebGLRenderTarget; at: number } | null = null; private dome: THREE.Mesh;
  constructor(private gl: THREE.WebGLRenderer, sky: SkyTexture) { this.pmrem = new THREE.PMREMGenerator(gl); this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms: { ...sky.uniforms, uGround: this.ground }, side: THREE.BackSide, depthWrite: false })); this.scene.add(this.dome); this.scene.background = NOTHING; }
  private light(air: Air, night: number) { const s = skyLight(air), l = Math.max(0, air.sun[1]), albedo = [0.24, 0.215, 0.18]; this.ground.value.set(...(albedo.map((a, i) => (a / Math.PI) * (s[i] + air.sunColour[i] * l) + night * [0.008, 0.007, 0.006][i]) as [number, number, number])); }
  /** All of it at once: at the start, when there is nothing to show yet. */
  take(air: Air, night = 0): THREE.Texture { this.light(air, night); this.work?.target.dispose(); this.work = null; const next = this.pmrem.fromScene(this.scene, 0, 0.1, 100, { size: 64 }); this.target?.dispose(); this.target = next; return next.texture; }
  /**
   * The same a little at a time. Taking the picture is quick; blurring it nine times over for rougher and rougher surfaces is not, and done
   * in one go it held up the game for a moment every time the sun had moved on. `begin` takes the picture, each `step` blurs once, and the
   * last hands over the finished light.
   */
  begin(air: Air, night = 0) { this.light(air, night); this.work?.target.dispose(); const p = this.pmrem as unknown as Blurs, whole = p._applyPMREM; p._applyPMREM = () => undefined; try { this.work = { target: this.pmrem.fromScene(this.scene, 0, 0.1, 100, { size: 64 }), at: 1 }; } finally { p._applyPMREM = whole; } }
  get busy() { return !!this.work; }
  step(): THREE.Texture | null {
    const w = this.work; if (!w) return null; const p = this.pmrem as unknown as Blurs, gl = this.gl, n = p._lodPlanes.length, i = w.at++; if (i < n) { const was = gl.getRenderTarget(), auto = gl.autoClear, xr = gl.xr.enabled; gl.autoClear = false; gl.xr.enabled = false; w.target.scissorTest = true; p._blur(w.target, i - 1, i, Math.sqrt(p._sigmas[i] ** 2 - p._sigmas[i - 1] ** 2), AXES[(n - i - 1) % AXES.length]); gl.setRenderTarget(was); gl.autoClear = auto; gl.xr.enabled = xr; }
    if (w.at < n) return null; w.target.scissorTest = false; w.target.viewport.set(0, 0, w.target.width, w.target.height); this.work = null; this.target?.dispose(); this.target = w.target; return w.target.texture;
  }
  dispose() { this.work?.target.dispose(); this.work = null; this.target?.dispose(); this.pmrem.dispose(); this.dome.geometry.dispose(); (this.dome.material as THREE.Material).dispose(); }
}
