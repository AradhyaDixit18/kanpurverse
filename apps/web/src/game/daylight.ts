/** How bright something small and unlit should be drawn just now: a share of the sun, a share of the sky, a little left over at night. */
import type * as THREE from "three";
import { nightFactor } from "./NightLights";
import { film, sunNow } from "./skyTexture";
import { bolt, weatherNow } from "./weather";

export function daylight(out: THREE.Vector3, sun = 0.15, sky = 0.1) { const day = 1 - nightFactor(); return out.copy(sunNow.value).multiplyScalar(sun).addScalar(sky * day * Math.min(1, Math.pow(2.2 / film.exposure.value, 1.6)) * (1 - 0.35 * weatherNow.grey) + 0.012 + (0.5 * bolt.flash) / Math.max(1, film.exposure.value)); }
/** Brightness of a sign that floats in the air: strong in the sun, soft at dusk and after dark, when the camera has opened up. */
export const beaconGain = () => 1.3 * Math.pow(Math.min(1, shine() / 0.73), 1.25);
/** Light that has to look the same by day and by night: divide it by how far the camera has opened. */
export const shine = () => 1 / Math.max(1, film.exposure.value * 0.8);
