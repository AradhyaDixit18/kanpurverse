/**
 * A dressed person as one mesh. Body, hair, every garment and everything carried are poured into a single skinned geometry with their
 * colours, so a crowd costs one draw each instead of a dozen. Rigid things (glasses, bags, caps) follow the bone they hang from.
 */
import * as THREE from "three";
import { modelMaterial } from "./mesher";
import { forget } from "./packing";
import { scalp } from "./proceduralHuman";

const means = new WeakMap<THREE.Texture, [number, number, number]>(), PLAIN: [number, number, number] = [1, 1, 1];
/** What a pattern comes to when it is seen from so far away that it is one shade: strands of hair, checks, stripes. */
export function shadeOf(t: THREE.Texture | null): [number, number, number] {
  if (!t) return PLAIN; let m = means.get(t); if (m) return m; const d = (t.image as { data?: ArrayLike<number> } | undefined)?.data, sum = [0, 0, 0], lin = (v: number) => (t.colorSpace === THREE.SRGBColorSpace ? (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)) : v); let n = 0;
  if (d && d.length >= 4) for (let i = 0, step = (Math.max(1, Math.floor(d.length / 4 / 2048)) | 1) * 4; i + 3 < d.length; i += step, n++) for (let c = 0; c < 3; c++) sum[c] += lin(d[i + c] / 255); m = n ? [sum[0] / n, sum[1] / n, sum[2] / n] : [0.86, 0.86, 0.86]; means.set(t, m); return m;
}
const made = new Map<string, THREE.BufferGeometry>(), MOST = 260;
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _m = new THREE.Matrix4(), _nm = new THREE.Matrix3();
function pour(root: THREE.Object3D, skeleton: THREE.Skeleton, figure: THREE.Object3D): THREE.BufferGeometry {
  root.updateMatrixWorld(true); const inv = figure.matrixWorld.clone().invert(), meshes: THREE.Mesh[] = []; root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && o.name !== "Eyes") meshes.push(m); }); let count = 0; const maps = meshes.map(m => { const g = m.geometry, i = g.getIndex(), n = g.getAttribute("position").count, map = new Int32Array(n).fill(-1); if (i) for (let k = 0; k < i.count; k++) { const v = i.getX(k); if (map[v] < 0) map[v] = count++; } else for (let k = 0; k < n; k++) map[k] = count++; return map; });
  const pos = new Float32Array(count * 3), nor = new Int8Array(count * 4), col = new Uint8Array(count * 4), pbr = new Uint8Array(count * 4), bone = new Uint8Array(count * 4), weight = new Uint8Array(count * 4), idx: number[] = [];
  meshes.forEach((m, k) => {
    const g = m.geometry, map = maps[k], P = g.getAttribute("position"), N = g.getAttribute("normal"), C = g.getAttribute("color"), I = g.getIndex(), mat = m.material as THREE.MeshStandardMaterial, skinned = (m as THREE.SkinnedMesh).isSkinnedMesh, J = g.getAttribute("skinIndex"), W = g.getAttribute("skinWeight"), dim = shadeOf(mat.map), roots = m.name === "Body" ? (mat.userData.roots as THREE.Color | undefined) : undefined; let holder = 0; if (!skinned) { let p: THREE.Object3D | null = m; while (p && !(p as THREE.Bone).isBone) p = p.parent; holder = p ? skeleton.bones.indexOf(p as THREE.Bone) : 0; _m.multiplyMatrices(inv, m.matrixWorld); _nm.getNormalMatrix(_m); }
    for (let v = 0; v < P.count; v++) { const o = map[v]; if (o < 0) continue; _v.fromBufferAttribute(P, v); _n.fromBufferAttribute(N, v); if (!skinned) { _v.applyMatrix4(_m); _n.applyMatrix3(_nm).normalize(); } pos.set([_v.x, _v.y, _v.z], o * 3); nor.set([_n.x * 127, _n.y * 127, _n.z * 127], o * 4); const has = C && mat.vertexColors; for (let c = 0; c < 3; c++) col[o * 4 + c] = Math.max(0, Math.min(255, Math.round((c === 0 ? mat.color.r : c === 1 ? mat.color.g : mat.color.b) * dim[c] * (has ? C.getComponent(v, c) : 1) * 255))); if (roots) { const h = scalp(P.getX(v), P.getY(v), P.getZ(v), !!mat.userData.female); if (h > 0) for (let c = 0; c < 3; c++) col[o * 4 + c] = Math.round(col[o * 4 + c] * (1 - h) + Math.min(1, (c === 0 ? roots.r : c === 1 ? roots.g : roots.b) * 0.7) * 255 * h); } col[o * 4 + 3] = 255; pbr[o * 4] = mat.roughness * 255; pbr[o * 4 + 1] = mat.metalness * 255;
      if (skinned) { let left = 255; for (let q = 3; q > 0; q--) { const w = Math.round(W.getComponent(v, q) * 255); weight[o * 4 + q] = w; left -= w; bone[o * 4 + q] = J.getComponent(v, q); } weight[o * 4] = Math.max(0, left); bone[o * 4] = J.getComponent(v, 0); } else { bone[o * 4] = holder; weight[o * 4] = 255; } }
    if (I) for (let i = 0; i < I.count; i++) idx.push(map[I.getX(i)]); else for (let i = 0; i < P.count; i++) idx.push(map[i]);
  });
  const g = new THREE.BufferGeometry(), at = (n: string, a: THREE.BufferAttribute) => { a.onUpload(forget); g.setAttribute(n, a); }; at("position", new THREE.BufferAttribute(pos, 3)); at("normal", new THREE.BufferAttribute(nor, 4, true)); at("color", new THREE.BufferAttribute(col, 4, true)); at("aPbr", new THREE.BufferAttribute(pbr, 4, true)); at("skinIndex", new THREE.BufferAttribute(bone, 4)); at("skinWeight", new THREE.BufferAttribute(weight, 4, true)); const index = new THREE.BufferAttribute(count < 65535 ? Uint16Array.from(idx) : Uint32Array.from(idx), 1); index.onUpload(forget); g.setIndex(index); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.6); return g;
}
/** One mesh for a whole person, on the skeleton of `root`. The first time a look is needed `make` dresses a (coarser) model to pour it from. */
export function onePiece(root: THREE.Object3D, key: string, make: () => THREE.Object3D): THREE.SkinnedMesh {
  const body = bodyOf(root); let g = made.get(key); if (g) { made.delete(key); made.set(key, g); } else { g = poured(make()); made.set(key, g); if (made.size > MOST) { const [old, dead] = made.entries().next().value!; made.delete(old); dead.dispose(); } }
  const m = new THREE.SkinnedMesh(g, modelMaterial(true)); m.name = "Simple"; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.6); body.parent!.add(m); m.bind(body.skeleton, body.bindMatrix); return m;
}
const bodyOf = (root: THREE.Object3D) => { let body: THREE.SkinnedMesh | null = null; root.traverse(o => { if (!body && o.name === "Body") body = o as THREE.SkinnedMesh; }); return body! as THREE.SkinnedMesh; };
const poured = (root: THREE.Object3D) => { const b = bodyOf(root); return pour(root, b.skeleton, b.parent!); };
/** Makes a look ahead of time, while the loading screen is up. */
export function rehearse(key: string, make: () => THREE.Object3D) { if (!made.has(key)) made.set(key, poured(make())); }

const crowd = new Map<string, [THREE.BufferGeometry, THREE.BufferGeometry]>();
/** A person as the distant crowd needs him: two plainer figures in which every corner follows a single bone, for across the street and for further off. Kept apart from the others, which come and go. */
export function distant(key: string, make: () => THREE.Object3D): [THREE.BufferGeometry, THREE.BufferGeometry] {
  let two = crowd.get(key); if (two) return two; const had = made.get(key), whole = had?.getAttribute("position").array ? had : poured(make()); two = [outline(whole, 0.05), outline(whole, 0.095)]; crowd.set(key, two); return two;
}
/** Corners in one small cube that move together and share a colour become one. */
export function outline(g: THREE.BufferGeometry, cell: number): THREE.BufferGeometry {
  const P = g.getAttribute("position").array, N = g.getAttribute("normal").array, C = g.getAttribute("color").array, F = g.getAttribute("aPbr").array, J = g.getAttribute("skinIndex").array, W = g.getAttribute("skinWeight").array, I = g.getIndex()!.array, n = P.length / 3, seat = new Map<number, number>(), of = new Int32Array(n), sum: number[][] = [], at = (v: number) => Math.max(0, Math.min(255, Math.floor(v / cell) + 64));
  for (let i = 0; i < n; i++) { let b = 0; for (let k = 1; k < 4; k++) if (W[i * 4 + k] > W[i * 4 + b]) b = k; const bone = J[i * 4 + b], shade = (Math.floor(Math.sqrt(C[i * 4] / 255) * 5.99) * 36) + Math.floor(Math.sqrt(C[i * 4 + 1] / 255) * 5.99) * 6 + Math.floor(Math.sqrt(C[i * 4 + 2] / 255) * 5.99), key = (((at(P[i * 3]) * 256 + at(P[i * 3 + 1])) * 256 + at(P[i * 3 + 2])) * 32 + bone) * 216 + shade; let s = seat.get(key); if (s === undefined) { s = sum.length; seat.set(key, s); sum.push([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, bone]); } of[i] = s; const q = sum[s]; q[0] += P[i * 3]; q[1] += P[i * 3 + 1]; q[2] += P[i * 3 + 2]; q[3] += N[i * 4]; q[4] += N[i * 4 + 1]; q[5] += N[i * 4 + 2]; q[6] += C[i * 4]; q[7] += C[i * 4 + 1]; q[8] += C[i * 4 + 2]; q[9] += F[i * 4]; q[10] += F[i * 4 + 1]; q[11]++; }
  const idx: number[] = [], seen = new Set<string>(); for (let t = 0; t < I.length; t += 3) { const a = of[I[t]], b = of[I[t + 1]], c = of[I[t + 2]]; if (a === b || b === c || a === c) continue; const k = [a, b, c].sort((x, y) => x - y).join(); if (seen.has(k)) continue; seen.add(k); idx.push(a, b, c); }
  const m = sum.length, pos = new Float32Array(m * 3), nor = new Int8Array(m * 4), col = new Uint8Array(m * 4), pbr = new Uint8Array(m * 4), bone = new Uint8Array(m * 4), weight = new Uint8Array(m * 4); sum.forEach((q, i) => { const k = q[11], l = Math.hypot(q[3], q[4], q[5]) || 1; for (let c = 0; c < 3; c++) { pos[i * 3 + c] = q[c] / k; nor[i * 4 + c] = Math.round((q[3 + c] / l) * 127); col[i * 4 + c] = Math.round(q[6 + c] / k); } col[i * 4 + 3] = 255; pbr[i * 4] = Math.round(q[9] / k); pbr[i * 4 + 1] = Math.round(q[10] / k); bone[i * 4] = q[12]; weight[i * 4] = 255; });
  const o = new THREE.BufferGeometry(), put = (name: string, a: THREE.BufferAttribute) => { a.onUpload(forget); o.setAttribute(name, a); }; put("position", new THREE.BufferAttribute(pos, 3)); put("normal", new THREE.BufferAttribute(nor, 4, true)); put("color", new THREE.BufferAttribute(col, 4, true)); put("aPbr", new THREE.BufferAttribute(pbr, 4, true)); put("skinIndex", new THREE.BufferAttribute(bone, 4)); put("skinWeight", new THREE.BufferAttribute(weight, 4, true)); const i = new THREE.BufferAttribute(Uint16Array.from(idx), 1); i.onUpload(forget); o.setIndex(i); o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.6); return o;
}
