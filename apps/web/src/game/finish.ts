/**
 * The last touch before the canvas. The picture is worked out at whatever size there was time for (Pace.tsx); here it is laid over the whole
 * canvas along curves through neighbouring points instead of straight lines between them, and edges get back the bite that smoothing took
 * from them, least where they are hard already, so nothing grows a halo, and not at all where there is only the fine grain of film and shade.
 */
import { Pass } from "postprocessing";
import * as THREE from "three";

const vertexShader = "varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }";
const fragmentShader = /* glsl */`
uniform sampler2D tPicture; uniform vec2 uStep; uniform float uWhole, uBite; varying vec2 vUv;
vec3 at(vec2 uv) { return texture2D(tPicture, uv).rgb; }
/** A Catmull-Rom curve in both directions from five blended looks. */
vec3 curved(vec2 uv) {
  vec2 p = uv / uStep, c = floor(p - 0.5) + 0.5, f = p - c, a = f * (-0.5 + f * (1.0 - 0.5 * f)), b = 1.0 + f * f * (-2.5 + 1.5 * f), d = f * (0.5 + f * (2.0 - 1.5 * f)), e = f * f * (-0.5 + 0.5 * f), m = b + d;
  vec2 l = (c - 1.0) * uStep, r = (c + 2.0) * uStep, i = (c + d / m) * uStep; float wt = m.x * a.y, wl = a.x * m.y, wi = m.x * m.y, wr = e.x * m.y, wb = m.x * e.y;
  return max((at(vec2(i.x, l.y)) * wt + at(vec2(l.x, i.y)) * wl + at(i) * wi + at(vec2(r.x, i.y)) * wr + at(vec2(i.x, r.y)) * wb) / (wt + wl + wi + wr + wb), 0.0);
}
void main() {
  // in steps that look even to the eye, so dark edges are treated like bright ones
  vec3 c = sqrt(uWhole > 0.5 ? at(vUv) : curved(vUv)), n = sqrt(at(vUv + vec2(0.0, uStep.y))), s = sqrt(at(vUv - vec2(0.0, uStep.y))), e = sqrt(at(vUv + vec2(uStep.x, 0.0))), w = sqrt(at(vUv - vec2(uStep.x, 0.0)));
  vec3 lo = min(c, min(min(n, s), min(e, w))), hi = max(c, max(max(n, s), max(e, w))), k = -uBite * smoothstep(0.018, 0.075, hi - lo) * sqrt(clamp(min(lo, 1.0 - hi) / max(hi, 1e-4), 0.0, 1.0));
  c = clamp((c + (n + s + e + w) * k) / (1.0 + 4.0 * k), 0.0, 1.0); gl_FragColor = vec4(c * c, 1.0);
  #include <colorspace_fragment>
}`;
export class Finish extends Pass {
  private look = new THREE.ShaderMaterial({ name: "Finish", vertexShader, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { tPicture: { value: null }, uStep: { value: new THREE.Vector2(1, 1) }, uWhole: { value: 1 }, /** 0.2 is as crisp as it may get. */ uBite: { value: 0.12 } } });
  constructor() { super("Finish"); this.fullscreenMaterial = this.look; }
  render(gl: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget, output: THREE.WebGLRenderTarget) {
    const u = this.look.uniforms, to = this.renderToScreen ? null : output, whole = !to && input.width === gl.domElement.width && input.height === gl.domElement.height;
    u.tPicture.value = input.texture; u.uStep.value.set(1 / input.width, 1 / input.height); u.uWhole.value = whole ? 1 : 0; u.uBite.value = whole ? 0.12 : 0.17; gl.setRenderTarget(to); gl.render(this.scene, this.camera);
  }
}
