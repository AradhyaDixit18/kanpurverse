/**
 * Chance, worked out once. Stains on plaster, tones of brick, clouds, bark and the grime on a cart all come from smooth random noise. The
 * sums behind it used to be done afresh for every point of every picture, a hundred times over on a painted wall; now two small sheets of it
 * are made while the city loads, and every shader reads from those. The patterns are of the same kind as before. The map worker brings this
 * file along with the materials, so nothing here may ask for the page or its settings.
 */
import * as THREE from "three";

/** Steps along one side of the fine sheet, how far apart in it two layers of space lie, and steps along one side of the ready-mixed one. */
const N = 256, LAYER = [37, 17] as const, SPAN = 32;
const dice = (seed: number) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
/** One random number for each whole step (red), and the number one layer further up beside it (green), so that a point in space needs a single look. */
export function grainPixels(): Uint8Array<ArrayBuffer> {
  const rnd = dice(20261226), one = new Uint8Array(N * N), out = new Uint8Array(N * N * 2); for (let i = 0; i < one.length; i++) one[i] = Math.floor(rnd() * 256);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; out[i * 2] = one[i]; out[i * 2 + 1] = one[((y + LAYER[1]) % N) * N + ((x + LAYER[0]) % N)]; } return out;
}
/** Four layers of it, each twice as fine as the last, 0..1; it repeats after SPAN steps. */
export function mottleField(size: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(size * size), fx = new Float32Array(size), x0 = new Uint16Array(size), x1 = new Uint16Array(size);
  [0.5, 0.27, 0.15, 0.08].forEach((weight, k) => {
    const n = SPAN << k, rnd = dice(911 + k * 37), dots = new Float32Array(n * n); for (let i = 0; i < dots.length; i++) dots[i] = rnd(); const step = n / size, ease = (f: number) => f * f * (3 - 2 * f);
    for (let x = 0; x < size; x++) { const p = (x + 0.5) * step, i = Math.floor(p); x0[x] = i % n; x1[x] = (i + 1) % n; fx[x] = ease(p - i); }
    for (let y = 0; y < size; y++) { const p = (y + 0.5) * step, i = Math.floor(p), a = (i % n) * n, b = ((i + 1) % n) * n, fy = ease(p - i), row = y * size; for (let x = 0; x < size; x++) { const l = x0[x], r = x1[x], f = fx[x], lo = dots[a + l] + (dots[a + r] - dots[a + l]) * f, hi = dots[b + l] + (dots[b + r] - dots[b + l]) * f; out[row + x] += (lo + (hi - lo) * fy) * weight; } }
  }); return out;
}
/** The same at half the size, for walls seen from afar. */
function halved(a: Float32Array, size: number) { const n = size >> 1, out = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * 2 * size + x * 2; out[y * n + x] = (a[i] + a[i + 1] + a[i + size] + a[i + size + 1]) / 4; } return out; }
/** Numbers from 0 to 1 as the card's half-precision ones. */
const packed = (() => { let table: Uint16Array | null = null; return (a: Float32Array) => { const T = (table ??= Uint16Array.from({ length: 4097 }, (_, i) => THREE.DataUtils.toHalfFloat(i / 4096))), out = new Uint16Array(a.length); for (let i = 0; i < a.length; i++) out[i] = T[Math.round(a[i] * 4096)]; return out; }; })();

/** Uniforms for whoever uses GRAIN_GLSL. */
export const grain = { uGrain: { value: null as THREE.Texture | null }, uMottle: { value: null as THREE.Texture | null } };
/** Makes the sheets; costs a twentieth of a second, once. `fine`: for a card that can afford the sharper one; whoever asks first decides. */
export function grainSheets(fine = true) {
  if (grain.uGrain.value) return grain;
  const g = new THREE.DataTexture(grainPixels(), N, N, THREE.RGFormat); g.wrapS = g.wrapT = THREE.RepeatWrapping; g.magFilter = THREE.LinearFilter; g.minFilter = THREE.LinearMipmapLinearFilter; g.generateMipmaps = true; g.unpackAlignment = 1; g.needsUpdate = true; grain.uGrain.value = g;
  let size = fine ? 1024 : 512, field: Float32Array = mottleField(size); const mips: { data: Uint16Array; width: number; height: number }[] = []; for (;;) { mips.push({ data: packed(field), width: size, height: size }); if (size <= 1) break; field = halved(field, size); size >>= 1; }
  const m = new THREE.DataTexture(mips[0].data, mips[0].width, mips[0].height, THREE.RedFormat, THREE.HalfFloatType); m.mipmaps = mips as never; m.wrapS = m.wrapT = THREE.RepeatWrapping; m.magFilter = THREE.LinearFilter; m.minFilter = THREE.LinearMipmapLinearFilter; m.generateMipmaps = false; m.unpackAlignment = 1; m.needsUpdate = true; grain.uMottle.value = m; return grain;
}
/**
 * grain2, grain3: smooth noise, one hill or hollow to a step, in the plane and in space. mottle: four of them on top of each other. Those
 * ending in "At" always read the finest grade, for places where the shader has taken a turn and the card cannot tell how fast things change.
 */
export const GRAIN_GLSL = /* glsl */`
  uniform sampler2D uGrain, uMottle;
  vec2 grainSpot(vec2 p) { vec2 i = floor(p), f = p - i; return (i + f * f * (3.0 - 2.0 * f) + 0.5) / ${N.toFixed(1)}; }
  float grain2(vec2 p) { return texture2D(uGrain, grainSpot(p)).r; }
  float grain2At(vec2 p) { return textureLod(uGrain, grainSpot(p), 0.0).r; }
  float grain3(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); vec2 a = textureLod(uGrain, (i.xy + vec2(${LAYER[0].toFixed(1)}, ${LAYER[1].toFixed(1)}) * i.z + f.xy + 0.5) / ${N.toFixed(1)}, 0.0).rg; return mix(a.x, a.y, f.z); }
  float mottle(vec2 p) { return texture2D(uMottle, p / ${SPAN.toFixed(1)}).r; }
  float mottleAt(vec2 p) { return textureLod(uMottle, p / ${SPAN.toFixed(1)}, 0.0).r; }
`;
