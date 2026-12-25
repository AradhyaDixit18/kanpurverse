/** Rockets in the air: launched here, flown and drawn by Carnage.tsx. */
import * as THREE from "three";
export interface Rocket { p: THREE.Vector3; v: THREE.Vector3; damage: number; r: number; by: "you" | "them"; age: number }
export const rockets: Rocket[] = [];
export function launch(p: THREE.Vector3, way: THREE.Vector3, damage: number, r: number, by: "you" | "them") { rockets.push({ p: p.clone(), v: way.clone().multiplyScalar(46), damage, r, by, age: 0 }); if (rockets.length > 6) rockets.shift(); }
