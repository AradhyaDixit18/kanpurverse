/**
 * A dressed person as one mesh. Body, hair, every garment and everything carried are poured into a single skinned geometry with their
 * colours, so a crowd costs one draw each instead of a dozen. Rigid things (glasses, bags, caps) follow the bone they hang from.
 */
import * as THREE from "three";
import { modelMaterial } from "./mesher";
import { forget } from "./packing";

const made = new Map<string, THREE.BufferGeometry>(), MOST = 260;
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _m = new THREE.Matrix4(), _nm = new THREE.Matrix3();
function pour(root: THREE.Object3D, skeleton: THREE.Skeleton, figure: THREE.Object3D): THREE.BufferGeometry {
  root.updateMatrixWorld(true); const inv = figure.matrixWorld.clone().invert(), meshes: THREE.Mesh[] = []; root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && o.name !== "Eyes") meshes.push(m); }); let count = 0; const maps = meshes.map(m => { const g = m.geometry, i = g.getIndex(), n = g.getAttribute("position").count, map = new Int32Array(n).fill(-1); if (i) for (let k = 0; k < i.count; k++) { const v = i.getX(k); if (map[v] < 0) map[v] = count++; } else for (let k = 0; k < n; k++) map[k] = count++; return map; });
  const pos = new Float32Array(count * 3), nor = new Int8Array(count * 4), col = new Uint8Array(count * 4), pbr = new Uint8Array(count * 4), bone = new Uint8Array(count * 4), weight = new Uint8Array(count * 4), idx: number[] = [];
  meshes.forEach((m, k) => {
    const g = m.geometry, map = maps[k], P = g.getAttribute("position"), N = g.getAttribute("normal"), C = g.getAttribute("color"), I = g.getIndex(), mat = m.material as THREE.MeshStandardMaterial, skinned = (m as THREE.SkinnedMesh).isSkinnedMesh, J = g.getAttribute("skinIndex"), W = g.getAttribute("skinWeight"), dim = mat.map ? 0.86 : 1; let holder = 0; if (!skinned) { let p: THREE.Object3D | null = m; while (p && !(p as THREE.Bone).isBone) p = p.parent; holder = p ? skeleton.bones.indexOf(p as THREE.Bone) : 0; _m.multiplyMatrices(inv, m.matrixWorld); _nm.getNormalMatrix(_m); }
    for (let v = 0; v < P.count; v++) { const o = map[v]; if (o < 0) continue; _v.fromBufferAttribute(P, v); _n.fromBufferAttribute(N, v); if (!skinned) { _v.applyMatrix4(_m); _n.applyMatrix3(_nm).normalize(); } pos.set([_v.x, _v.y, _v.z], o * 3); nor.set([_n.x * 127, _n.y * 127, _n.z * 127], o * 4); const has = C && mat.vertexColors; for (let c = 0; c < 3; c++) col[o * 4 + c] = Math.max(0, Math.min(255, Math.round((c === 0 ? mat.color.r : c === 1 ? mat.color.g : mat.color.b) * dim * (has ? C.getComponent(v, c) : 1) * 255))); col[o * 4 + 3] = 255; pbr[o * 4] = mat.roughness * 255; pbr[o * 4 + 1] = mat.metalness * 255;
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
