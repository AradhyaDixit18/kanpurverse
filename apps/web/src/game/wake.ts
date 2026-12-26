/**
 * White water behind a hull: a ribbon laid along the path it took, so the wake bends when the boat turns and the foam stays on the
 * water where it was made. Two arms spread from the bow and a churned strip follows the stern; both break into lace as they die.
 */
import * as THREE from "three";
import { WATER_Y } from "./water";
import { waterAt } from "./waterMap";

const ROWS = 60, STEP = 0.55, LIFE = 6;
interface Mark { x: number; z: number; nx: number; nz: number; born: number; way: number; force: number; /** Open water to either side (m): foam stops at the bank. */ room: [number, number] }
/** How far the water goes on from a point along a direction, up to `far`. */
export function openWater(x: number, z: number, dx: number, dz: number, far = 9, wet: (x: number, z: number) => unknown = waterAt) { for (let d = 1; d <= far; d++) if (!wet(x + dx * d, z + dz * d)) return Math.max(0, d - 0.9); return Infinity; }
export class Wake {
  readonly mesh: THREE.Mesh; readonly light = new THREE.Vector3(1, 1, 1);
  private marks: Mark[] = []; private way = 0; private clock = 0; private force = 0; private pos = new Float32Array(ROWS * 9); private run = new Float32Array(ROWS * 9);
  constructor(private length: number, private beam: number) {
    const g = new THREE.BufferGeometry(), index: number[] = []; for (let r = 0; r + 1 < ROWS; r++) for (const c of [0, 1]) { const a = r * 3 + c, b = a + 3; index.push(a, b, a + 1, a + 1, b, b + 1); }
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute("aRun", new THREE.BufferAttribute(this.run, 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(index);
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, uniforms: { uLight: { value: this.light }, uHull: { value: new THREE.Vector2(length, beam) } },
      vertexShader: "attribute vec3 aRun; varying vec3 vRun; varying vec2 vAt; void main() { vRun = aRun; vAt = position.xz; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }",
      fragmentShader: `varying vec3 vRun; varying vec2 vAt; uniform vec3 uLight; uniform vec2 uHull; float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() { float c = abs(vRun.x), d = max(0.0, vRun.y), astern = max(0.0, d - uHull.x * 0.94); vec2 q = mod(vAt, 512.0);
          float lace = n(q * 1.7) * 0.42 + n(q * 3.9 + 7.0) * 0.33 + n(q * 9.1) * 0.25;
          float arm = exp(-pow((c - uHull.y * 0.44 - d * 0.27) / (0.2 + d * 0.035), 2.0)) * exp(-d / 9.0) * smoothstep(0.0, 1.2, d), wash = exp(-pow(c / (uHull.y * 0.4 + astern * 0.05), 2.0)) * exp(-astern / 6.5) * smoothstep(0.0, 0.5, astern);
          float foam = clamp(arm * 0.85 + wash * 1.15, 0.0, 1.0), white = smoothstep(0.7 - 0.55 * foam, 0.92 - 0.42 * foam, lace) * smoothstep(0.02, 0.35, foam), milky = clamp(wash * 0.5 + arm * 0.16, 0.0, 0.5);
          float a = max(white * 0.92, milky) * vRun.z; if (a < 0.004) discard; gl_FragColor = vec4(uLight * mix(vec3(0.5, 0.55, 0.42), vec3(1.0), white), a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.visible = false;
  }
  /** `u` is the speed ahead in m/s, `full` the speed that makes the biggest wake. */
  update(dt: number, x: number, z: number, yaw: number, u: number, full: number) {
    this.clock += dt; const s = Math.sin(yaw), c = Math.cos(yaw), L = this.length, want = Math.min(1, Math.max(0, u - 0.4) / full); this.force += (want - this.force) * Math.min(1, dt * 2.5);
    const sx = x - s * L * 0.46, sz = z - c * L * 0.46, last = this.marks[0], moved = last ? Math.hypot(sx - last.x, sz - last.z) : 9; if (moved > 6) this.marks.length = 0;
    if (moved > STEP && this.force > 0.02) { this.way += Math.min(moved, STEP * 2); this.marks.unshift({ x: sx, z: sz, nx: c, nz: -s, born: this.clock, way: this.way, force: this.force, room: [openWater(sx, sz, -c, s), openWater(sx, sz, c, -s)] }); if (this.marks.length > ROWS - 3) this.marks.pop(); }
    while (this.marks.length && this.clock - this.marks[this.marks.length - 1].born > LIFE) this.marks.pop(); this.mesh.visible = this.marks.length > 1; if (!this.mesh.visible) return;
    const head = this.marks[0], lead = Math.hypot(sx - head.x, sz - head.z); let r = 0;
    const row = (px: number, pz: number, nx: number, nz: number, run: number, force: number, room: Mark["room"]) => { const half = this.beam * 0.44 + run * 0.27 + 0.7 + run * 0.08; for (const k of [-1, 0, 1]) { const i = (r * 3 + k + 1) * 3, out = k ? k * Math.min(half, room[k < 0 ? 0 : 1]) : 0; this.pos[i] = px + nx * out; this.pos[i + 1] = WATER_Y + 0.03; this.pos[i + 2] = pz + nz * out; this.run[i] = out; this.run[i + 1] = run; this.run[i + 2] = force; } r++; };
    row(x + s * L * 0.5, z + c * L * 0.5, c, -s, 0, this.force, head.room); row(x, z, c, -s, L * 0.5, this.force, head.room); row(sx, sz, c, -s, L * 0.96, this.force, head.room);
    for (const m of this.marks) { const age = (this.clock - m.born) / LIFE; row(m.x, m.z, m.nx, m.nz, L * 0.96 + lead + head.way - m.way, m.force * (1 - age) ** 1.3, m.room); }
    const g = this.mesh.geometry; g.setDrawRange(0, (r - 1) * 12); g.attributes.position.needsUpdate = true; g.attributes.aRun.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
