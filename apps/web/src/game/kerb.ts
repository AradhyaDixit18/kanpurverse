/**
 * What stands where between the tarmac and the walls. The compound walls (cityBlocks), the stalls and cycles (Props), the people walking
 * past (Crowd) and the things in the yards behind all read it from here: when each had its own idea, carts stood in the walls.
 * Every figure is metres from the edge of the carriageway.
 */
export interface Side { w: number; pw?: number }
/** A footpath as wide as this has open ground behind it: no house front was found there. */
const OPEN = 2.1, FOOT = 2.2;
/** The street face of the wall that closes off the plots, where there is one. */
export const wallGap = (r: Side) => { const pw = r.pw ?? FOOT; return pw + 0.4 + (pw > OPEN ? 1.6 : 0); };
/** The line people walk on: between the kerb and the stalls, or down the side of a lane that has no footpath. */
export const footLine = (r: Side) => { const pw = r.pw ?? FOOT; return pw > OPEN ? 1.15 : pw > 1 ? pw * 0.6 : -0.5; };
/** How far something may reach back from the kerb before it touches a wall or a house. */
export const kerbRoom = (r: Side) => wallGap(r) - 0.12;
