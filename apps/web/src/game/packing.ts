/**
 * Compact geometry that travels between threads. Vertex data is squeezed into the smallest type that still looks right (a normal needs
 * four bytes, not twelve), and the page's own copy is thrown away once the graphics card has it.
 */
import * as THREE from "three";

/** f: as it is. n: whole numbers standing for -1..1 or 0..1. h: half precision. */
export type AttrKind = "f" | "n" | "h";
export interface Packed { attrs: [name: string, data: Float32Array | Uint8Array | Int8Array | Uint16Array, size: number, kind: AttrKind][]; index: Uint16Array | Uint32Array; ball: [number, number, number, number] }
type List = ArrayLike<number>;

function ball(pos: List): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity; const n = pos.length;
  for (let i = 0; i < n; i += 3) { const x = pos[i], y = pos[i + 1], z = pos[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  const x = (x0 + x1) / 2, y = (y0 + y1) / 2, z = (z0 + z1) / 2; let r = 0; for (let i = 0; i < n; i += 3) r = Math.max(r, (pos[i] - x) ** 2 + (pos[i + 1] - y) ** 2 + (pos[i + 2] - z) ** 2); return [x, y, z, Math.sqrt(r)];
}
const HALF = THREE.DataUtils.toHalfFloat;
/** Unit vectors as signed bytes, four to a vertex so every vertex starts on a word. */
export function bytesOfNormals(nor: List) { const n = nor.length / 3, out = new Int8Array(n * 4); for (let i = 0; i < n; i++) { out[i * 4] = Math.round(nor[i * 3] * 127); out[i * 4 + 1] = Math.round(nor[i * 3 + 1] * 127); out[i * 4 + 2] = Math.round(nor[i * 3 + 2] * 127); } return out; }
/** Linear colours 0..1 as bytes on a square-root scale would need a shader; these stay linear, which is fine for paint and plaster. */
export function bytesOfColours(col: List) { const n = col.length / 3, out = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) out[i * 4 + k] = Math.max(0, Math.min(255, Math.round(col[i * 3 + k] * 255))); out[i * 4 + 3] = 255; } return out; }
export function halves(a: List) { const out = new Uint16Array(a.length); for (let i = 0; i < a.length; i++) out[i] = HALF(Math.max(-65000, Math.min(65000, a[i]))); return out; }

/** Positions, normals and whatever else a surface carries. `half` lists keep about three significant digits; `paint` lists are colours. */
export function pack(pos: List, nor: List, idx: List, extra: { half?: Record<string, [List, number]>; paint?: Record<string, List>; full?: Record<string, [List, number]> } = {}): Packed | null {
  if (!idx.length) return null; const count = pos.length / 3, attrs: Packed["attrs"] = [["position", Float32Array.from(pos), 3, "f"], ["normal", bytesOfNormals(nor), 4, "n"]];
  for (const [name, [list, size]] of Object.entries(extra.half ?? {})) attrs.push([name, halves(list), size, "h"]); for (const [name, list] of Object.entries(extra.paint ?? {})) attrs.push([name, bytesOfColours(list), 4, "n"]); for (const [name, [list, size]] of Object.entries(extra.full ?? {})) attrs.push([name, Float32Array.from(list), size, "f"]);
  return { attrs, index: count < 65535 ? Uint16Array.from(idx) : Uint32Array.from(idx), ball: ball(pos) };
}
/** A Mesher model (mesher.ts), ready to travel. */
export function packModel(k: { pos: List; nor: List; col: List; pbr: List; idx: List }): Packed | null { const n = k.pos.length / 3, pbr = new Float32Array(n * 4); for (let i = 0; i < n; i++) { pbr[i * 4] = k.pbr[i * 3]; pbr[i * 4 + 1] = k.pbr[i * 3 + 1]; pbr[i * 4 + 2] = k.pbr[i * 3 + 2]; } return pack(k.pos, k.nor, k.idx, { half: { aPbr: [pbr, 4] }, paint: { color: k.col } }); }
export const buffersOf = (p: Packed | null | undefined): ArrayBuffer[] => (p ? [...p.attrs.map(a => a[1].buffer as ArrayBuffer), p.index.buffer as ArrayBuffer] : []);

/** Once the card has the data the page can forget it. */
export function forget(this: THREE.BufferAttribute) { (this as unknown as { array: unknown }).array = null; }
export function unpack(p: Packed, keep = false): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(); for (const [name, data, size, kind] of p.attrs) { const a = kind === "h" ? new THREE.Float16BufferAttribute(data as Uint16Array, size) : new THREE.BufferAttribute(data, size, kind === "n"); if (!keep) a.onUpload(forget); g.setAttribute(name, a); }
  const i = new THREE.BufferAttribute(p.index, 1); if (!keep) i.onUpload(forget); g.setIndex(i); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(p.ball[0], p.ball[1], p.ball[2]), p.ball[3]); return g;
}
/** A finished geometry from anywhere, squeezed in place: float normals and colours become bytes, and its arrays are dropped after upload. */
export function slim(g: THREE.BufferGeometry, colours = ["color"], keep = false): THREE.BufferGeometry {
  if (!g.boundingSphere) g.computeBoundingSphere(); const n = g.getAttribute("normal"); if (n && n.array instanceof Float32Array) g.setAttribute("normal", new THREE.BufferAttribute(bytesOfNormals(n.array), 4, true));
  for (const c of colours) { const a = g.getAttribute(c); if (a && a.itemSize === 3 && a.array instanceof Float32Array && !a.array.some(v => v > 1)) g.setAttribute(c, new THREE.BufferAttribute(bytesOfColours(a.array), 4, true)); }
  const i = g.getIndex(); if (i && i.array instanceof Uint32Array && g.getAttribute("position").count < 65535) g.setIndex(new THREE.BufferAttribute(Uint16Array.from(i.array), 1));
  if (!keep) { for (const a of Object.values(g.attributes)) (a as THREE.BufferAttribute).onUpload?.(forget); g.getIndex()?.onUpload(forget); } return g;
}
