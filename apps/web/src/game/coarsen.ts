/**
 * A lighter copy of a model for when it is far away. Corners that sit within one small cube, face the same way and share a colour become a
 * single corner, and triangles that shrink to nothing are dropped, so a cart heaped with oranges keeps its shape and shades at a tenth of
 * the cost.
 */
import * as THREE from "three";

/** `blunt` lets corners join whichever way they face: rounder shading, far fewer triangles. */
export function coarsen(g: THREE.BufferGeometry, cell: number, blunt = false): THREE.BufferGeometry {
  const P = g.getAttribute("position"), N = g.getAttribute("normal"), rest = Object.keys(g.attributes).filter(n => n !== "position" && n !== "normal"), C = g.getAttribute("color"), I = g.getIndex(), n = P.count, seat = new Map<number, number>(), of = new Int32Array(n), sum: number[][] = [];
  const widths = rest.map(r => g.getAttribute(r).itemSize), stride = 7 + widths.reduce((a, b) => a + b, 0);
  for (let i = 0; i < n; i++) {
    const nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i), ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), face = blunt ? (ny > 0.6 ? 2 : 0) : ax >= ay && ax >= az ? (nx > 0 ? 0 : 1) : ay >= az ? (ny > 0 ? 2 : 3) : nz > 0 ? 4 : 5, hue = C ? (Math.min(7, Math.floor(Math.sqrt(Math.max(0, C.getX(i))) * 8)) << 6) | (Math.min(7, Math.floor(Math.sqrt(Math.max(0, C.getY(i))) * 8)) << 3) | Math.min(7, Math.floor(Math.sqrt(Math.max(0, C.getZ(i))) * 8)) : 0;
    const q = (v: number) => Math.max(0, Math.min(1023, Math.floor(v / cell) + 512)), key = ((q(P.getX(i)) * 1024 + q(P.getY(i))) * 1024 + q(P.getZ(i))) * 3072 + hue * 6 + face; let k = seat.get(key); if (k === undefined) { k = sum.length; seat.set(key, k); sum.push(new Array(stride).fill(0)); }
    of[i] = k; const s = sum[k]; s[0] += P.getX(i); s[1] += P.getY(i); s[2] += P.getZ(i); s[3] += nx; s[4] += ny; s[5] += nz; s[6]++; let o = 7; rest.forEach((r, a) => { const at = g.getAttribute(r); for (let c = 0; c < widths[a]; c++) s[o + c] += at.getComponent(i, c); o += widths[a]; });
  }
  const idx: number[] = [], seen = new Set<number>(), m = sum.length, count = I ? I.count : n;
  for (let t = 0; t < count; t += 3) { const a = of[I ? I.getX(t) : t], b = of[I ? I.getX(t + 1) : t + 1], c = of[I ? I.getX(t + 2) : t + 2]; if (a === b || b === c || a === c) continue; const lo = Math.min(a, b, c), hi = Math.max(a, b, c), key = (lo * m + (a + b + c - lo - hi)) * m + hi; if (seen.has(key)) continue; seen.add(key); idx.push(a, b, c); }
  const used = new Int32Array(m).fill(-1); let left = 0; for (let i = 0; i < idx.length; i++) { if (used[idx[i]] < 0) used[idx[i]] = left++; idx[i] = used[idx[i]]; }
  const pos = new Float32Array(left * 3), nor = new Float32Array(left * 3), more = widths.map(w => new Float32Array(left * w));
  for (let k = 0; k < m; k++) { const to = used[k]; if (to < 0) continue; const s = sum[k], l = Math.hypot(s[3], s[4], s[5]) || 1; for (let c = 0; c < 3; c++) { pos[to * 3 + c] = s[c] / s[6]; nor[to * 3 + c] = s[3 + c] / l; } let o = 7; widths.forEach((w, a) => { for (let c = 0; c < w; c++) more[a][to * w + c] = s[o + c] / s[6]; o += w; }); }
  const out = new THREE.BufferGeometry(); out.setAttribute("position", new THREE.BufferAttribute(pos, 3)); out.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); rest.forEach((r, a) => out.setAttribute(r, new THREE.BufferAttribute(more[a], widths[a]))); out.setIndex(left < 65535 ? new THREE.BufferAttribute(Uint16Array.from(idx), 1) : new THREE.BufferAttribute(Uint32Array.from(idx), 1)); out.computeBoundingSphere(); return out;
}
