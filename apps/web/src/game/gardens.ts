/**
 * Grounds of Kanpur's best-known places that the open map leaves blank: the lawns and walks round the JK Temple, and the walks inside the
 * circle of Nana Rao Park where the memorial well was. No drawing code here: the map worker reads it too. Models are in gardenModels.ts.
 */
import type { TreeSite } from "@kanpurverse/shared";
import type { GeoData } from "./roads";

type P2 = [number, number];
/** The fountain court before the temple's steps. */
export const COURT = { x: -4192, z: -395.3 };
/** The middle of the circle in Nana Rao Park, and the old banyan beside it. */
export const WELL = { x: 1308.2, z: -270.8 };
export const BANYAN = { x: 1351, z: -321 };
/** The temple's compound: west, east, north and south walls. */
export const COMPOUND = { w: -4272, e: -4112, n: -462, s: -330 };
/** Openings in the wall: the main gate on the west and a wicket on the south, by where their middle is and how wide they are. */
export const GATES = { west: { z: -393.5, w: 9 }, south: { x: -4172, w: 5 } };

const { w, e, n, s } = COMPOUND;
export const LAWNS: GeoData["parks"] = [{ id: 900000002, name: "JK Temple gardens", kind: "garden", pts: [[w, n], [e, n], [e, s], [w, s], [w, n]] }];
let id = 900001000;
/** One short piece per road: a walk, not a street, so nobody drives there. */
const walk = (wide: number, ...pts: P2[]): GeoData["roads"] => pts.slice(1).map((p, i) => ({ id: id++, cls: "service", w: wide, pw: 0, lanes: 1, oneway: false, bridge: false, pts: [pts[i], p] }));
const ring = (x: number, z: number, r: number, k: number): P2[] => Array.from({ length: k + 1 }, (_, i) => [x + Math.cos((i / k) * Math.PI * 2) * r, z + Math.sin((i / k) * Math.PI * 2) * r]);
export const WALKS: GeoData["roads"] = [
  ...walk(7, [-4176.5, COURT.z], [COURT.x + 9, COURT.z]), ...walk(6.4, ...ring(COURT.x, COURT.z, 8.6, 14)), ...walk(7, [COURT.x - 9, COURT.z], [-4207, COURT.z]),
  ...walk(4.6, [-4208, -416], [-4208, -371], [-4266, -371], [-4266, -416], [-4208, -416]), ...walk(6, [-4266, GATES.west.z], [-4314, GATES.west.z]),
  ...walk(3.4, [COURT.x, -405], [COURT.x, -431], [-4126, -431], [-4126, -359.6], [COURT.x, -359.6], [COURT.x, -386]), ...walk(3.4, [GATES.south.x, -359.6], [GATES.south.x, -322]),
  ...[0.55, 2.12, 3.69, 5.26].flatMap(a => walk(3.2, [WELL.x + Math.cos(a) * 35, WELL.z + Math.sin(a) * 35], [WELL.x + Math.cos(a) * 9.6, WELL.z + Math.sin(a) * 9.6])),
];
/** Ground the models stand on: no house, tree, cart or washing line there. */
export const PLOTS = [{ ...COURT, r: 17 }, { x: -4210, z: COURT.z, r: 9 }, { x: -4178, z: -367, r: 8 }, { ...WELL, r: 12 }, { ...BANYAN, r: 5 }, { x: w, z: GATES.west.z, r: 9 }];
const tree = (x: number, z: number, species: TreeSite["species"], scale: number) => ({ x, z, species, scale });
/** Royal palms round the temple's pond and court, clipped hedges along the plinth, and the old banyan of 1857. */
export const PLANTED: { x: number; z: number; species: TreeSite["species"]; scale: number }[] = [
  ...[-4262, -4252, -4242, -4232, -4222, -4212].flatMap((x, i) => [tree(x, -419.6, "palm", 0.86 + (i % 3) * 0.07), tree(x, -367.4, "palm", 0.9 + ((i + 1) % 3) * 0.07)]),
  ...[0.9, 2.24, 4.04, 5.38].map((a, i) => tree(COURT.x + Math.cos(a) * 15.4, COURT.z + Math.sin(a) * 15.4, "palm", 0.92 + (i % 2) * 0.06)),
  ...[-425, -414.5, -376, -365.5].flatMap(z => [tree(COURT.x - 3.2, z, "ashoka", 0.86), tree(COURT.x + 3.2, z, "ashoka", 0.86)]),
  ...Array.from({ length: 46 }, (_, i) => -4184.5 + i * 1.16).flatMap(x => [tree(x, -428.4, "hedge", 0.84), tree(x, -362.2, "hedge", 0.84)]),
  tree(BANYAN.x, BANYAN.z, "banyan", 1.62),
];
/** Playing fountains: where the water comes out, how wide the bowl is, and how high they reach. */
export const FOUNTAINS = [{ x: COURT.x, y: 0.62, z: COURT.z, r: 4.3, high: 4.6 }];
