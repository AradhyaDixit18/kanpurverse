/** Is something in front of the camera? The view is worked out once per frame, however many people ask. */
import * as THREE from "three";
const frustum = new THREE.Frustum(), m = new THREE.Matrix4(), ball = new THREE.Sphere(); let at = -1;
export function inView(camera: THREE.Camera, frame: number, x: number, y: number, z: number, radius: number) { if (frame !== at) { at = frame; frustum.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); } ball.center.set(x, y, z); ball.radius = radius; return frustum.intersectsSphere(ball); }
