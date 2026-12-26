import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { thriftyPhysics, thriftyShaders, twin } from "../apps/web/src/game/thrift";

const g3 = new THREE.BoxGeometry(), g4 = new THREE.BoxGeometry(); g3.setAttribute("color", new THREE.BufferAttribute(new Float32Array(72), 3)); g4.setAttribute("color", new THREE.BufferAttribute(new Float32Array(96), 4));
describe("materials worn by different kinds of things", () => {
  it("gives the first kind the material itself and every other kind one twin of its own", () => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true }), one = new THREE.Mesh(g3, m), many = new THREE.InstancedMesh(g3, m, 4), tinted = new THREE.InstancedMesh(g3, m, 4); tinted.setColorAt(0, new THREE.Color(1, 0, 0));
    expect(twin(m, g3, one)).toBe(m); const a = twin(m, g3, many), b = twin(m, g3, tinted), c = twin(m, g4, new THREE.Mesh(g4, m)); expect(new Set([m, a, b, c]).size).toBe(4); expect(twin(m, g3, many)).toBe(a); expect(twin(a, g3, one)).toBe(a);
    expect(new Set([m.id, a.id, b.id, c.id]).size).toBe(4); expect((a as THREE.MeshStandardMaterial).isMeshStandardMaterial).toBe(true);
  });
  it("lets a twin follow the material in everything", () => {
    const m = new THREE.MeshStandardMaterial({ color: 0x336699 }), one = new THREE.Mesh(g3, m), many = new THREE.InstancedMesh(g3, m, 4); twin(m, g3, one); const t = twin(m, g3, many) as THREE.MeshStandardMaterial;
    m.roughness = 0.21; m.color.set(0xff0000); m.opacity = 0.4; expect([t.roughness, t.color.getHex(), t.opacity]).toEqual([0.21, 0xff0000, 0.4]); const was = t.version; m.needsUpdate = true; expect(t.version).toBe(was + 1);
  });
  it("puts the twins into the lists and the shadows of a renderer, once", () => {
    const drawn: THREE.Material[] = [], listed: THREE.Material[] = [], list = { push: (_o: unknown, _g: unknown, m: THREE.Material) => { listed.push(m); } }, gl = { renderLists: { get: () => list }, renderBufferDirect: (_c: unknown, _s: unknown, _g: unknown, m: THREE.Material) => { drawn.push(m); } } as unknown as THREE.WebGLRenderer;
    thriftyShaders(gl); thriftyShaders(gl); const m = new THREE.MeshDepthMaterial(), one = new THREE.Mesh(g3, m), many = new THREE.InstancedMesh(g3, m, 2), l = (gl.renderLists as unknown as { get(s: unknown, d: number): { push: (...a: unknown[]) => void } }).get(null, 0); l.push(one, g3, m, 0, 0, null); l.push(many, g3, m, 0, 0, null);
    for (const o of [one, many, one]) gl.renderBufferDirect(null as never, null as never, g3, m, o, null as never); expect(listed[0]).toBe(m); expect(listed[1]).not.toBe(m); expect(drawn).toEqual([m, listed[1], m]);
  });
});
describe("bodies with nothing to show", () => {
  it("carries along what is drawn at every picture, and walls and unseen shells now and then", () => {
    const body = (fixed: boolean) => ({ isFixed: () => fixed, isSleeping: () => false }), bodies = new Map([[1, body(false)], [2, body(true)], [3, body(false)]]);
    const shown = new THREE.Object3D(); shown.add(new THREE.Object3D(), new THREE.Group()); const wall = new THREE.Object3D(); wall.add(new THREE.Mesh()); const shell = new THREE.Object3D(); shell.add(new THREE.Object3D());
    const states = new Map([[1, { object: shown }], [2, { object: wall }], [3, { object: shell }]]), world = { bodies: { get: (h: number) => bodies.get(h), forEach: (f: (b: unknown) => void) => bodies.forEach(b => f(b)) }, forEachRigidBody: null as unknown };
    thriftyPhysics(world as never, states); const seen = [0, 0, 0, 0]; for (let i = 0; i < 64; i++) states.forEach((_, h) => { seen[h]++; }); expect(seen[1]).toBe(64); expect(seen[2]).toBeLessThan(5); expect(seen[2]).toBeGreaterThan(1); expect(seen[3]).toBeLessThan(5);
    let asked = 0; (world.forEachRigidBody as (f: () => void) => void)(() => { asked++; }); expect(asked).toBe(1); // where the wall and the empty shell were a moment ago is of no use to anybody
  });
});
