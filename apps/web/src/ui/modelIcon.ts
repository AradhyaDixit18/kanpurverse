/** Small pictures of the game's own models for menus and the weapon wheel, drawn with a plain 2D canvas: no image files, no second 3D view. */
import * as THREE from "three";
import { coarsen } from "../game/coarsen";
import { weaponGeometry } from "../game/weaponModels";

const made = new Map<string, string>(), _v = new THREE.Vector3(), LIGHT = new THREE.Vector3(-0.45, 0.72, 0.55).normalize();
/** `turn` places the model in front of the viewer, who looks along -z. */
export function modelIcon(key: string, make: () => THREE.BufferGeometry, turn: THREE.Matrix4, w = 150, h = 84): string {
  const id = key + w + "x" + h, old = made.get(id); if (old !== undefined) return old; const c = document.createElement("canvas"); c.width = w * 2; c.height = h * 2; const x = c.getContext("2d"); if (!x) return "";
  const g = make(), P = g.getAttribute("position"), C = g.getAttribute("color"), I = g.getIndex(), n = P.count, at = new Float32Array(n * 3); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < n; i++) { _v.fromBufferAttribute(P, i).applyMatrix4(turn); at.set([_v.x, _v.y, _v.z], i * 3); x0 = Math.min(x0, _v.x); x1 = Math.max(x1, _v.x); y0 = Math.min(y0, _v.y); y1 = Math.max(y1, _v.y); }
  const k = Math.min((c.width * 0.9) / Math.max(1e-4, x1 - x0), (c.height * 0.86) / Math.max(1e-4, y1 - y0)), X = (i: number) => c.width / 2 + (at[i * 3] - (x0 + x1) / 2) * k, Y = (i: number) => c.height / 2 - (at[i * 3 + 1] - (y0 + y1) / 2) * k, tris: { a: number; b: number; c: number; z: number; lit: number }[] = [], count = I ? I.count : n;
  for (let t = 0; t < count; t += 3) { const [a, b, d] = [0, 1, 2].map(q => (I ? I.getX(t + q) : t + q)), ux = at[b * 3] - at[a * 3], uy = at[b * 3 + 1] - at[a * 3 + 1], uz = at[b * 3 + 2] - at[a * 3 + 2], vx = at[d * 3] - at[a * 3], vy = at[d * 3 + 1] - at[a * 3 + 1], vz = at[d * 3 + 2] - at[a * 3 + 2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-12) continue; nx /= l; ny /= l; nz /= l; if (nz <= 0) continue; tris.push({ a, b, c: d, z: at[a * 3 + 2] + at[b * 3 + 2] + at[d * 3 + 2], lit: 0.42 + 0.72 * Math.max(0, nx * LIGHT.x + ny * LIGHT.y + nz * LIGHT.z) }); }
  tris.sort((p, q) => p.z - q.z); const shade = (v: number, lit: number) => Math.round(255 * Math.pow(Math.min(1, Math.max(0, v * lit * 1.5 + 0.012)), 1 / 2.2)); x.lineWidth = 0.8;
  for (const t of tris) { const col = C ? `rgb(${shade(C.getX(t.a), t.lit)},${shade(C.getY(t.a), t.lit)},${shade(C.getZ(t.a), t.lit)})` : "#d8cbb0"; x.fillStyle = x.strokeStyle = col; x.beginPath(); x.moveTo(X(t.a), Y(t.a)); x.lineTo(X(t.b), Y(t.b)); x.lineTo(X(t.c), Y(t.c)); x.closePath(); x.fill(); x.stroke(); }
  const url = c.toDataURL("image/png"); made.set(id, url); return url;
}
const LONG = new THREE.Matrix4().makeRotationZ(0.42).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)), HANDLED = new THREE.Matrix4().makeRotationZ(0.08).multiply(new THREE.Matrix4().set(0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1)), UPRIGHT = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
export const weaponIcon = (id: string, w = 150, h = 84) => modelIcon(id, () => coarsen(weaponGeometry(id), 0.006), id === "w_gulel" ? UPRIGHT : id === "w_pellet" || id === "w_spray" ? HANDLED : LONG, w, h);
