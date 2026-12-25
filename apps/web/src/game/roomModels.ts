/**
 * The shops and houses she can walk into, as models ready to travel. The map worker makes them while she is still a street or two away
 * (rooms.ts), so that walking or driving up to one never stops the picture. Pure geometry.
 */
import { SHOPS, type ShopSite } from "@kanpurverse/shared";
import { coarsen } from "./coarsen";
import { homeDoor, homeInside, homeShell } from "./homeModels";
import { Mesher } from "./mesher";
import { packModel, type Packed } from "./packing";
import { shopGlass, shopInside, shopShell } from "./shopModels";

/** `plain` is the outside again, for when she is some way off. */
export type RoomPart = "shell" | "plain" | "glass" | "inside" | "door";
export type RoomKit = [RoomPart, Packed][];
/** The first five shops stand where the story begins and look like nowhere else; the rest share a few models of their trade. */
const lookalike = (s: ShopSite, i: number) => (i < 5 ? s.id : s.type + (i % 2));
/** Which model a shop has: the number of the first shop that looks like it. */
export function shopRoom(site: ShopSite, index: number) { const me = lookalike(site, index); return "shop:" + SHOPS.findIndex((s, i) => lookalike(s, i) === me); }
export const homeRoom = (style: number) => "home:" + style;
export function makeRoom(id: string): RoomKit {
  const [what, n] = [id.slice(0, 4), Number(id.slice(5))], out: RoomKit = [], add = (part: RoomPart, build: (k: Mesher) => void, far = false) => { const k = new Mesher(); build(k); const p = packModel(k); if (!p) return; out.push([part, p]); if (far) { const g = coarsen(k.geometry(), 0.09, true), f = packModel({ pos: g.getAttribute("position").array, nor: g.getAttribute("normal").array, col: g.getAttribute("color").array, pbr: g.getAttribute("aPbr").array, idx: g.getIndex()!.array }); if (f) out.push(["plain", f]); } };
  if (what === "home") { add("shell", k => homeShell(k, n), true); add("inside", k => homeInside(k, n)); add("door", k => homeDoor(k, n)); return out; }
  const site = SHOPS[n]; if (!site) return out; add("shell", k => shopShell(k, site, n), true); if (site.type !== "garage") add("glass", k => shopGlass(k, site)); add("inside", k => shopInside(k, site)); return out;
}
