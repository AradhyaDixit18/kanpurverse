/**
 * Shade where things meet: under a cart, along the foot of a wall, in the corners of a room. From the depth picture at half size, eight looks
 * round each spot say how closely it is hemmed in; Effects.tsx smooths the answer and darkens the picture by it, little in full sun, where
 * most of the light comes straight. A tenth of the cost of a general-purpose pass, because it shares the haze's.
 */
import * as THREE from "three";

const RADIUS = 1.15, LOOKS = 8;
const frag = /* glsl */`
precision highp float; precision highp sampler2D; uniform sampler2D tDepth; uniform mat4 uUnproject; uniform vec4 uSize; uniform float uScale; in vec2 vUv; out vec4 o;
vec3 at(vec2 uv) { vec4 p = uUnproject * vec4(vec3(uv, texture(tDepth, uv).r) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
void main() {
  if (texture(tDepth, vUv).r > 0.999995) { o = vec4(1.0, 9000.0, 0.0, 1.0); return; } vec3 P = at(vUv); float far = -P.z, reach = min(uScale * ${RADIUS.toFixed(2)} / far, uSize.y * 0.16); if (reach < 1.4) { o = vec4(1.0, far, 0.0, 1.0); return; }
  vec3 l = at(vUv - vec2(uSize.z, 0.0)), r = at(vUv + vec2(uSize.z, 0.0)), b = at(vUv - vec2(0.0, uSize.w)), t = at(vUv + vec2(0.0, uSize.w)), dx = abs(l.z - P.z) < abs(r.z - P.z) ? P - l : r - P, dy = abs(b.z - P.z) < abs(t.z - P.z) ? P - b : t - P, N = normalize(cross(dx, dy));
  float spin = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), slip = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 37.0, vec2(0.00583715, 0.06711056)))), sum = 0.0; const float R2 = ${(RADIUS * RADIUS).toFixed(4)};
  for (int i = 0; i < ${LOOKS}; i++) { float k = (float(i) + 0.25 + 0.7 * slip) / ${LOOKS.toFixed(1)}, a = float(i) * 2.3999632 + spin; vec3 v = at(vUv + vec2(cos(a), sin(a)) * k * k * reach * uSize.zw + 0.0) - P; float vv = dot(v, v), f = max(R2 - vv, 0.0); sum += f * f * f * max((dot(v, N) - 0.012 - far * 0.0018) / (0.03 + vv), 0.0); }
  float open = max(0.0, 1.0 - sum * ${(3.9 / (Math.pow(RADIUS, 6) * LOOKS)).toFixed(6)}); o = vec4(mix(0.2 + 0.8 * open, 1.0, smoothstep(60.0, 110.0, far)), far, 0.0, 1.0);
}`;
/** One direction of a blur that stops where the depth jumps. */
const blur = /* glsl */`
precision highp float; precision highp sampler2D; uniform sampler2D tShade; uniform vec2 uStep; in vec2 vUv; out vec4 o;
void main() { vec2 c = texture(tShade, vUv).rg; float s = c.r * 0.25, w = 0.25; for (int i = 1; i <= 3; i++) for (int j = -1; j <= 1; j += 2) { vec2 t = texture(tShade, vUv + uStep * float(i * j)).rg; float k = (0.23 - 0.05 * float(i)) * max(0.0, 1.0 - abs(t.g - c.g) * 7.0 / (0.35 + c.g * 0.2)); s += t.r * k; w += k; } o = vec4(s / w, c.g, 0.0, 1.0); }`;
/** Read it back at full size: the four nearest answers, those at another depth left out. */
export const SHADE_GLSL = /* glsl */`
uniform sampler2D uShade; uniform vec2 uShadeTexel;
float shadeAt(vec2 uv, float far) { float s = 0.0, w = 0.0; vec2 q = uv / uShadeTexel - 0.5, b = floor(q), f = q - b; for (int y = 0; y <= 1; y++) for (int x = 0; x <= 1; x++) { vec2 t = texture2D(uShade, (b + vec2(float(x), float(y)) + 0.5) * uShadeTexel).rg; float k = (x == 0 ? 1.0 - f.x : f.x) * (y == 0 ? 1.0 - f.y : f.y) * max(0.0, 1.0 - abs(t.g - far) * 9.0 / (0.6 + far * 0.25)) + 1e-4; s += t.r * k; w += k; } return s / w; }`;

export class ContactShade {
  readonly target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }); readonly texel = new THREE.Vector2(0.25, 0.25); on = true;
  private mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { tDepth: { value: null }, uUnproject: { value: new THREE.Matrix4() }, uSize: { value: new THREE.Vector4() }, uScale: { value: 1 } }, vertexShader: "in vec3 position; out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: frag });
  private smooth = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { tShade: { value: null }, uStep: { value: new THREE.Vector2() } }, vertexShader: this.mat.vertexShader, fragmentShader: blur }); private spare = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
  private scene = new THREE.Scene(); private eye = new THREE.Camera(); private quad: THREE.Mesh;
  constructor(private camera: THREE.Camera) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); this.quad = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(g, this.mat); this.quad.frustumCulled = false; this.scene.add(this.quad); }
  depth(t: THREE.Texture | null) { this.mat.uniforms.tDepth.value = t; }
  size(w: number, h: number) { const a = Math.max(2, Math.floor(w / 2)), b = Math.max(2, Math.floor(h / 2)); this.target.setSize(a, b); this.spare.setSize(a, b); this.texel.set(1 / a, 1 / b); this.mat.uniforms.uSize.value.set(a, b, 1 / a, 1 / b); }
  render(gl: THREE.WebGLRenderer) { const u = this.mat.uniforms; if (!this.on || !u.tDepth.value) return; u.uUnproject.value.copy(this.camera.projectionMatrixInverse); u.uScale.value = this.camera.projectionMatrix.elements[5] * this.target.height * 0.5; const was = gl.shadowMap.autoUpdate; gl.shadowMap.autoUpdate = false; const s = this.smooth.uniforms, pass = (m: THREE.Material, to: THREE.WebGLRenderTarget) => { this.quad.material = m; gl.setRenderTarget(to); gl.render(this.scene, this.eye); }; pass(this.mat, this.target); s.tShade.value = this.target.texture; s.uStep.value.set(this.texel.x, 0); pass(this.smooth, this.spare); s.tShade.value = this.spare.texture; s.uStep.value.set(0, this.texel.y); pass(this.smooth, this.target); gl.shadowMap.autoUpdate = was; }
  dispose() { this.target.dispose(); this.spare.dispose(); this.mat.dispose(); this.smooth.dispose(); }
}
