/**
 * Heights and depth order of everything drawn flat on the ground. The ground itself (streets, footpaths, parks) is one surface per
 * tile at height 0, exactly where feet and tyres stand (cityGround.ts), so only paint and decals need to sit above it.
 */
export const CAMERA_NEAR = 0.3;
export const LAYER = { ground: 0, road: 0, pavement: 0, park: 0, marks: 0.012, decal: 0.024 } as const;
/** polygonOffset factor/units per layer (more negative draws in front). */
export const OFFSET: Record<keyof typeof LAYER, number> = { ground: 0, road: 0, pavement: 0, park: 0, marks: -3, decal: -6 };
/** Depth precision (m) of a 24-bit perspective depth buffer at distance z. */
export function depthStep(z: number, near = CAMERA_NEAR) { return (z * z) / (near * 2 ** 24); }
