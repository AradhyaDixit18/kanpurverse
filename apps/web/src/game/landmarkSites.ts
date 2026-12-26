/** Places drawn by their own models (Landmarks.tsx), so the general city leaves room for them. No drawing code here: the map worker reads it too. */
/** Mapped buildings that have a model of their own. */
export const MODELLED = new Set(["JK Temple", "Christ Church", "Methodist Church", "St. Patricks Church", "All Souls Cawnpore Memorial Church", "Edward VII Memorial Hall Kanpur Sangrahalaya", "Baba Anandeshwar Temple", "Z Square Mall", "Rave@Moti"]);
import { PLOTS } from "./gardens";
/** Ground kept clear for models that are not mapped as buildings: Ghantaghar, the Moti Jheel pier, the whole of Green Park, and what stands in the gardens. */
export const RESERVED = [{ x: 299, z: 1352, r: 11 }, { x: -3249, z: -747, r: 20 }, { x: 77, z: -1342, r: 108 }, ...PLOTS];
