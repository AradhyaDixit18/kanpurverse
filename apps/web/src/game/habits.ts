/** Nobody carries himself quite like anybody else: the old stoop, the heavy keep their arms off their sides, the young roll their shoulders. */
import type { Appearance } from "@kanpurverse/shared";
import type { Habit } from "./bodyCues";
import type { PersonKit } from "./peopleKit";

export function habitOf(who: { app: Appearance; kit?: PersonKit }, seed: number): Habit {
  const r = (n: number) => { const v = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v); }, old = who.app.hairColor === 3;
  return { bow: old ? 0.12 + 0.1 * r(1) : -0.045 + 0.1 * r(1), strut: (who.app.body === "f" ? 0.02 : 0.03) + 0.075 * r(2) * (old ? 0.3 : 1), wide: Math.max(0, ((who.kit?.build ?? 1) - 1.02) * 1.6) + 0.04 * r(3), tip: (r(4) - 0.5) * 0.09 };
}
export const seedOf = (id: string) => { let h = 7; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 99991; return h; };
/** How the people of the story stand when nothing is going on: their own way first, then the usual ones, a while each. */
const WAYS: Record<string, string> = { guide_babloo: "Hands_Hips_Loop", auto_raju: "One_Hip_Loop", police_singh: "Hands_Back_Loop", shop_gupta: "Hands_Back_Loop", boat_kallu: "Hands_Hips_Loop", paan_chacha: "One_Hip_Loop", ped_aman: "One_Hip_Loop" };
export function standsAs(id: string, seconds: number, seed: number): string | undefined { const n = Math.floor(seconds / 11 + seed) % 4; return n === 1 || n === 2 ? WAYS[id] : undefined; }
