/**
 * Work that need not be done. three.js measures out the place of every object in the scene anew for every picture, six thousand of them in a
 * busy street, two thirds of which are hidden just then; and the physics library notes down where every wall stands before each step, sixty
 * times a second, in case it has moved. Both now look only at what is seen or can move. And three.js keeps one shader ready for each
 * material: one worn by all sorts of things (one by one, a hundred at once, with bones) had its shader looked up afresh at every change of
 * wearer, forty-six times a picture, a megabyte of litter each time round. Every kind of wearer now has a twin of the material.
 */
import * as THREE from "three";
import type { World } from "@dimforge/rapier3d-compat";

const each = THREE.Object3D.prototype.updateMatrixWorld; let on = false;
/** Hidden things are left where they are; showing one again brings it and all it holds up to date, because its own place is measured then. */
export function thriftyScene(scene: THREE.Object3D) {
  scene.matrixAutoUpdate = false; if (on) return; on = true;
  THREE.Object3D.prototype.updateMatrixWorld = function (this: THREE.Object3D, force?: boolean) { if (!this.visible && this.parent) { if (force) this.matrixWorldNeedsUpdate = true; return; } each.call(this, force); };
}
/** For something put up once and never moved: its place is worked out the first time and kept. */
export function still<T extends THREE.Object3D>(o: T): T { o.updateMatrix(); o.matrixAutoUpdate = false; o.matrixWorldNeedsUpdate = true; return o; }
type Twin = THREE.Material & { twin?: true };
const families = new WeakMap<THREE.Material, { first: number; twins: Map<number, Twin> }>();
/** What three.js builds a different shader for, as one number. */
function wearer(m: THREE.Material, g: THREE.BufferGeometry, o: THREE.Object3D): number {
  const i = o as THREE.InstancedMesh, a = g.morphAttributes, c = m.vertexColors ? (g.attributes.color as THREE.BufferAttribute | undefined) : undefined, morph = a.position ?? a.normal ?? a.color;
  return (i.isInstancedMesh ? 1 + (i.instanceColor ? 2 : 0) + (i.morphTexture ? 4 : 0) : 0) + ((o as THREE.SkinnedMesh).isSkinnedMesh ? 8 : 0) + (c && c.itemSize === 4 ? 16 : 0) + (morph ? 32 + (a.position ? 64 : 0) + (a.normal ? 128 : 0) + (a.color ? 256 : 0) + 512 * morph.length : 0) + (g.attributes.tangent ? 65536 : 0);
}
/** The material as this kind of thing wears it: the first kind gets the material itself, others a stand-in that reads everything from it, so a change to one is a change to all. */
export function twin(m: THREE.Material, g: THREE.BufferGeometry, o: THREE.Object3D): THREE.Material {
  if ((m as Twin).twin) return m; const kind = wearer(m, g, o), f = families.get(m); if (!f) { families.set(m, { first: kind, twins: new Map() }); return m; } if (f.first === kind) return m;
  let t = f.twins.get(kind); if (!t) { t = Object.create(m, { twin: { value: true }, id: { value: (new THREE.Material() as THREE.Material & { id: number }).id } }) as Twin; f.twins.set(kind, t); } return t;
}
interface List { push: (o: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, order: number, z: number, group: unknown) => void }
/** Everything is drawn with the twin that suits it: in the lists of what to draw, so that like stands next to like, and in the shadows, which have no such list. */
export function thriftyShaders(gl: THREE.WebGLRenderer) {
  const lists = gl.renderLists as unknown as { get(scene: THREE.Object3D, depth: number): List; thrifty?: true }; if (!lists?.get || lists.thrifty) return; lists.thrifty = true;
  const get = lists.get, known = new WeakSet<List>(), draw = gl.renderBufferDirect;
  lists.get = (scene, depth) => { const l = get(scene, depth); if (!known.has(l)) { known.add(l); const push = l.push; l.push = (o, g, m, order, z, group) => push(o, g, twin(m, g, o), order, z, group); } return l; };
  gl.renderBufferDirect = (camera, scene, g, m, o, group) => draw(camera, scene, g, twin(m, g, o), o, group);
}
interface Shown { object: THREE.Object3D }
/** Nothing but colliders in it; a group counts as something to show even while it is empty. */
const bare = (o: THREE.Object3D): boolean => o.children.every(c => c.type === "Object3D" && bare(c));
/** Only what can move is asked where it was before a step; and after it only bodies with something to show carry it along at every picture. Walls, and the unseen shells of people whose figures walk by themselves, are looked at every half second. */
export function thriftyPhysics(world: World, states?: Map<number, Shown>) {
  world.forEachRigidBody = f => { world.bodies.forEach(b => { if (!b.isFixed() && !b.isSleeping()) f(b); }); }; if (!states) return;
  const plain = new WeakMap<Shown, boolean>(); let turn = 0;
  world.forEachRigidBody = f => { for (const [h, s] of states) { if (plain.get(s)) continue; const b = world.bodies.get(h as never); if (b && !b.isFixed() && !b.isSleeping()) f(b); } }; // where things were is only used to draw them between two steps
  world.forEachActiveRigidBody = () => undefined; // it would ask for another picture on behalf of everything that moves, and one is coming anyway
  states.forEach = (f, self) => { let i = ++turn; for (const [h, s] of states) { const look = (i++ & 31) === 0, b = world.bodies.get(h as never); if (look || !plain.has(s)) plain.set(s, !!b?.isFixed() || bare(s.object)); else if (plain.get(s)) continue; f.call(self, s, h, states); } };
}
