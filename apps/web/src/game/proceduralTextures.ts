/**
 * Every ground and wall surface in the city, generated from maths when the game starts. No image files are loaded.
 * All patterns tile seamlessly, because roads, pavements and the ground plane repeat them across the whole map.
 */
import * as THREE from "three";

export type SurfaceName = "asphalt" | "pavement" | "grass" | "concrete" | "plaster" | "dirt";
export const SURFACES: SurfaceName[] = ["asphalt", "pavement", "concrete", "plaster", "grass", "dirt"];
export const SURFACE_SIZE = 512;

/** Repeatable hash of two integers and a seed, 0..1. */
function hash2(x: number, y: number, seed: number) {
  let h = (x * 374761393 + y * 668265263 + seed * 982451653) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Value noise that repeats exactly after one tile (u, v in 0..1). */
export function tileNoise(u: number, v: number, period: number, seed: number) {
  const x = u * period, y = v * period, xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const x0 = ((xi % period) + period) % period, y0 = ((yi % period) + period) % period, x1 = (x0 + 1) % period, y1 = (y0 + 1) % period;
  const a = hash2(x0, y0, seed), b = hash2(x1, y0, seed), c = hash2(x0, y1, seed), d = hash2(x1, y1, seed);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}
export function tileFbm(u: number, v: number, period: number, octaves: number, seed: number) {
  let sum = 0, amp = 0.5, total = 0;
  for (let o = 0; o < octaves; o++) { sum += amp * tileNoise(u, v, period * 2 ** o, seed + o * 17); total += amp; amp *= 0.5; }
  return sum / total;
}
const step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 1 on the thin line where the noise crosses its middle value: cracks, veins, damp edges. */
const ridge = (n: number, width: number) => 1 - step(0, width, Math.abs(n - 0.5));

/** Writes red, green, blue (sRGB 0..1) and height (0..1) for one texel. */
type Painter = (u: number, v: number, px: number, py: number, out: number[]) => void;
const PAINT: Record<SurfaceName, Painter> = {
  // 8 m tile: tar with embedded stone chips, darker repair patches, dust in the hollows and hairline cracks
  asphalt: (u, v, px, py, o) => {
    const chip = tileNoise(u, v, 170, 3), grain = hash2(px, py, 5), patch = tileFbm(u, v, 3, 4, 11), repair = step(0.6, 0.63, tileFbm(u, v, 4, 2, 29)), crack = ridge(tileFbm(u, v, 5, 5, 41), 0.006);
    const g = 0.31 + (chip - 0.5) * 0.15 + (grain - 0.5) * 0.08 + (patch - 0.5) * 0.12 - repair * 0.06 - crack * 0.13, dust = step(0.5, 0.75, patch) * 0.045;
    o[0] = g + dust; o[1] = g + dust * 0.75; o[2] = g * 1.02; o[3] = 0.5 + (chip - 0.5) * 0.5 + (grain - 0.5) * 0.2 - crack * 0.5;
  },
  // 4 m tile: 50 cm cast pavers in grey and brick red with sandy joints; a few have sunk or chipped
  pavement: (u, v, px, py, o) => {
    const n = 8, cx = Math.floor(u * n), cy = Math.floor(v * n), fx = u * n - cx, fy = v * n - cy, edge = Math.min(fx, 1 - fx, fy, 1 - fy), joint = 1 - step(0.018, 0.05, edge);
    const tone = hash2(cx, cy, 7), red = (cx + cy) % 4 === 0 ? 1 : 0, sunk = hash2(cx, cy, 13), wear = tileFbm(u, v, 6, 4, 19), grain = hash2(px, py, 23);
    const g = 0.6 + (tone - 0.5) * 0.12 + (wear - 0.5) * 0.18 + (grain - 0.5) * 0.06;
    o[0] = (red ? g * 1.02 : g) * (1 - joint * 0.42); o[1] = (red ? g * 0.72 : g * 0.97) * (1 - joint * 0.42); o[2] = (red ? g * 0.6 : g * 0.9) * (1 - joint * 0.48); o[3] = 0.62 + (sunk - 0.5) * 0.12 + (grain - 0.5) * 0.08 - joint * 0.5;
  },
  // 8 m tile: short blades over dry earth, with yellowed patches
  grass: (u, v, px, py, o) => {
    const blade = tileNoise(u, v, 256, 31) * 0.5 + tileNoise(u, v, 128, 37) * 0.5, clump = tileFbm(u, v, 8, 4, 43), dry = step(0.52, 0.72, tileFbm(u, v, 4, 3, 47)), bare = step(0.7, 0.78, clump), grain = hash2(px, py, 53);
    const l = 0.62 + (blade - 0.5) * 0.75 + (grain - 0.5) * 0.16;
    o[0] = (0.36 + dry * 0.2) * l * (1 - bare) + 0.5 * bare * l; o[1] = (0.52 + dry * 0.02) * l * (1 - bare) + 0.42 * bare * l; o[2] = 0.2 * l * (1 - bare) + 0.3 * bare * l; o[3] = blade * 0.8 + clump * 0.2;
  },
  // roofs and platforms: trowelled cement with rain streaks and water stains
  concrete: (u, v, px, py, o) => {
    const cloud = tileFbm(u, v, 4, 5, 59), stain = ridge(tileFbm(u, v, 3, 3, 61), 0.03), grain = hash2(px, py, 67), pit = step(0.86, 0.93, tileNoise(u, v, 90, 71));
    const g = 0.66 + (cloud - 0.5) * 0.28 + (grain - 0.5) * 0.07 - stain * 0.07 - pit * 0.12;
    o[0] = g; o[1] = g * 0.975; o[2] = g * 0.93; o[3] = 0.6 + (cloud - 0.5) * 0.3 + (grain - 0.5) * 0.14 - pit * 0.45;
  },
  // walls: lime plaster with trowel sweeps, blisters and hairline cracks
  plaster: (u, v, px, py, o) => {
    const sweep = tileFbm(u, v, 6, 4, 73), crack = ridge(tileFbm(u, v, 4, 5, 79), 0.005), blister = step(0.72, 0.8, tileNoise(u, v, 26, 83)), grain = hash2(px, py, 89);
    const g = 0.82 + (sweep - 0.5) * 0.12 + (grain - 0.5) * 0.04 - crack * 0.16 - blister * 0.05;
    o[0] = g; o[1] = g * 0.98; o[2] = g * 0.94; o[3] = 0.55 + (sweep - 0.5) * 0.7 + (grain - 0.5) * 0.12 - crack * 0.4 + blister * 0.14;
  },
  // the open plain: pale Gangetic silt, pebbles, tyre-packed patches
  dirt: (u, v, px, py, o) => {
    const lump = tileFbm(u, v, 6, 5, 97), pebble = step(0.86, 0.95, tileNoise(u, v, 150, 101)), packed = tileFbm(u, v, 3, 3, 103), grain = hash2(px, py, 107);
    const g = 0.62 + (lump - 0.5) * 0.32 + (grain - 0.5) * 0.1 + (packed - 0.5) * 0.12 + pebble * 0.08;
    o[0] = g * 1.04; o[1] = g * 0.92; o[2] = g * 0.74; o[3] = 0.4 + (lump - 0.5) * 0.7 + pebble * 0.13 + (grain - 0.5) * 0.12;
  },
};
const BUMP: Record<SurfaceName, number> = { asphalt: 2.4, pavement: 4, grass: 3, concrete: 2, plaster: 2.6, dirt: 3.4 };

export interface SurfacePixels { color: Uint8Array<ArrayBuffer>; normal: Uint8Array<ArrayBuffer>; size: number }
const pixelCache = new Map<string, SurfacePixels>();
/** One that was painted elsewhere (paintShop.ts). */
export function keepSurface(name: SurfaceName, px: SurfacePixels) { const key = name + px.size; if (!pixelCache.has(key)) pixelCache.set(key, px); }
/** Colour and normal pixels for a surface. Pure data, so tests can read it without a GPU. */
export function surfacePixels(name: SurfaceName, size = SURFACE_SIZE): SurfacePixels {
  const key = name + size; const hit = pixelCache.get(key); if (hit) return hit;
  const color = new Uint8Array(size * size * 4), normal = new Uint8Array(size * size * 4), height = new Float32Array(size * size), out = [0, 0, 0, 0], paint = PAINT[name];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    paint((x + 0.5) / size, (y + 0.5) / size, x, y, out); const i = y * size + x; height[i] = out[3];
    for (let c = 0; c < 3; c++) color[i * 4 + c] = Math.max(0, Math.min(255, Math.round(out[c] * 255)));
    color[i * 4 + 3] = 255;
  }
  const k = BUMP[name];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const l = height[y * size + ((x + size - 1) % size)], r = height[y * size + ((x + 1) % size)], d = height[((y + size - 1) % size) * size + x], t = height[((y + 1) % size) * size + x];
    const nx = (l - r) * k, ny = (d - t) * k, len = Math.sqrt(nx * nx + ny * ny + 1), i = (y * size + x) * 4;
    normal[i] = Math.round((nx / len * 0.5 + 0.5) * 255); normal[i + 1] = Math.round((ny / len * 0.5 + 0.5) * 255); normal[i + 2] = Math.round((1 / len * 0.5 + 0.5) * 255); normal[i + 3] = 255;
  }
  const made = { color, normal, size }; pixelCache.set(key, made); return made;
}

const textureCache = new Map<string, THREE.DataTexture>();
/** GPU texture for a surface, shared by every material that asks for the same map and repeat. */
export function surfaceTexture(name: SurfaceName, kind: "color" | "normal", repeat = 1, anisotropy = 8) {
  const key = [name, kind, repeat].join(":"); let t = textureCache.get(key);
  if (!t) {
    const px = surfacePixels(name); t = new THREE.DataTexture(px[kind], px.size, px.size, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
    if (kind === "color") t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = anisotropy; t.needsUpdate = true; textureCache.set(key, t);
  }
  return t;
}
