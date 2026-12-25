/**
 * The green boards over the main roads before the big crossings: which way to go for what, and how far. The crossings and what lies down
 * each of their roads are written here as they are in Kanpur; where each board stands is worked out from the map, on the left of the
 * traffic that is coming up to the crossing.
 */
import type { Mesher } from "./mesher";
import type { GeoData } from "./roads";
import type { Place, Sign } from "./landmarkPlaces";

type P2 = [number, number];
interface Arm { /** Somewhere down that road, to tell which way it leaves. */ via: P2; hi: string; en: string; /** The place itself, for the distance. */ at: P2 }
interface Crossing { id: string; p: P2; arms: Arm[] }
const A = (via: P2, hi: string, en: string, at: P2): Arm => ({ via, hi, en, at });
export const CROSSINGS: Crossing[] = [
  { id: "bada", p: [467, -333], arms: [A([180, -425], "परेड", "PARADE", [-242, -321]), A([800, -205], "फूल बाग़", "PHOOL BAGH", [1290, 160]), A([283, -97], "मूलगंज", "MOOLGANJ", [60, 372]), A([620, -520], "सिविल लाइंस", "CIVIL LINES", [647, -689])] },
  { id: "naveen", p: [-240, -472], arms: [A([-700, -665], "चुन्नीगंज", "CHUNNIGANJ", [-990, -784]), A([100, -430], "बड़ा चौराहा", "BADA CHAURAHA", [467, -333]), A([-242, -321], "घंटाघर", "GHANTAGHAR", [290, 1395])] },
  { id: "moolganj", p: [62, 376], arms: [A([-100, 100], "नवीन मार्केट", "NAVEEN MARKET", [-155, -453]), A([125, 200], "बड़ा चौराहा", "BADA CHAURAHA", [467, -333]), A([180, 640], "घंटाघर", "GHANTAGHAR", [290, 1395]), A([-110, 600], "बाँसमंडी", "BANSMANDI", [-906, 1263])] },
  { id: "phoolbagh", p: [1262, 420], arms: [A([1290, 170], "बड़ा चौराहा", "BADA CHAURAHA", [467, -333]), A([1260, 760], "छावनी", "CANTONMENT", [1610, 1990]), A([1080, 560], "घंटाघर", "GHANTAGHAR", [290, 1395])] },
  { id: "nayaganj", p: [1252, 770], arms: [A([1262, 480], "फूल बाग़", "PHOOL BAGH", [1290, 160]), A([1450, 640], "शुक्लागंज", "SHUKLAGANJ", [2900, -100]), A([1290, 1100], "छावनी", "CANTONMENT", [1610, 1990]), A([960, 980], "कानपुर सेंट्रल", "KANPUR CENTRAL", [437, 1720])] },
  { id: "ghantaghar", p: [290, 1412], arms: [A([285, 1150], "मूलगंज", "MOOLGANJ", [62, 376]), A([700, 1130], "नयागंज", "NAYAGANJ", [1252, 770]), A([60, 1405], "अफ़ीम कोठी", "AFIM KOTHI", [-1203, 1554]), A([170, 1580], "टाटमिल", "TATMILL", [-52, 2386])] },
  { id: "chunniganj", p: [-1100, -852], arms: [A([-800, -690], "नवीन मार्केट", "NAVEEN MARKET", [-155, -453]), A([-1330, -760], "मोती झील", "MOTI JHEEL", [-3270, -1000]), A([-1160, -1000], "ग्वालटोली", "GWALTOLI", [-1282, -1636])] },
  { id: "hallet", p: [-4050, -1088], arms: [A([-4400, -1290], "रावतपुर", "RAWATPUR", [-4676, -1432]), A([-3800, -1046], "मोती झील", "MOTI JHEEL", [-3270, -1000]), A([-3820, -800], "गुमटी नं. 5", "GUMTI NO. 5", [-2990, 130])] },
  { id: "gumti", p: [-2996, 118], arms: [A([-3200, -110], "रावतपुर", "RAWATPUR", [-4676, -1432]), A([-2820, 330], "जरीब चौकी", "JAREEB CHOWKI", [-2430, 772]), A([-2800, -20], "सीसामऊ", "SISAMAU", [-1866, 46])] },
  { id: "jareeb", p: [-2424, 770], arms: [A([-2650, 520], "गुमटी नं. 5", "GUMTI NO. 5", [-2990, 130]), A([-2180, 950], "टाटमिल", "TATMILL", [-52, 2386]), A([-2750, 790], "फ़ज़लगंज", "FAZALGANJ", [-4364, 1212]), A([-2100, 772], "घंटाघर", "GHANTAGHAR", [290, 1395])] },
  { id: "rawatpur", p: [-4800, -1500], arms: [A([-5150, -1720], "कल्याणपुर", "KALYANPUR", [-7600, -3300]), A([-4500, -1350], "मोती झील", "MOTI JHEEL", [-3270, -1000]), A([-4560, -1600], "कंपनी बाग़", "COMPANY BAGH", [-3080, -2345])] },
  { id: "company", p: [-3078, -2338], arms: [A([-3400, -2280], "रावतपुर", "RAWATPUR", [-4676, -1432]), A([-2700, -2370], "ग्रीन पार्क", "GREEN PARK", [77, -1342]), A([-2850, -2220], "चुन्नीगंज", "CHUNNIGANJ", [-990, -784]), A([-3190, -2560], "चिड़ियाघर", "ZOO", [-4363, -3662]), ] },
  { id: "tatmill", p: [-330, 2320], arms: [A([-600, 2090], "जरीब चौकी", "JAREEB CHOWKI", [-2430, 772]), A([-180, 2100], "घंटाघर", "GHANTAGHAR", [290, 1395]), A([-120, 2510], "रामादेवी", "RAMADEVI", [2700, 4700])] },
];
const MAIN = new Set(["trunk", "primary", "secondary", "tertiary"]), BACK = 58;
export interface Board { id: string; p: P2; yaw: number; /** Metres from the post to the middle of the carriageway. */ over: number; rows: { turn: number; hi: string; en: string; km: number }[] }
/** Where the boards stand and what is on them. */
export function boards(roads: GeoData["roads"]): Board[] {
  const out: Board[] = []; for (const c of CROSSINGS) { const ways = c.arms.map(a => { const dx = a.via[0] - c.p[0], dz = a.via[1] - c.p[1], l = Math.hypot(dx, dz); return [dx / l, dz / l] as P2; });
    c.arms.forEach((_, i) => { const [ax, az] = ways[i], tx = c.p[0] + ax * BACK, tz = c.p[1] + az * BACK; let best: { d: number; x: number; z: number; ux: number; uz: number; w: number; pw: number } | null = null;
      for (const r of roads) { if (!MAIN.has(r.cls) || r.bridge) continue; for (let k = 0; k + 1 < r.pts.length; k++) { const [px, pz] = r.pts[k], [qx, qz] = r.pts[k + 1]; if (Math.min(px, qx) > tx + 45 || Math.max(px, qx) < tx - 45 || Math.min(pz, qz) > tz + 45 || Math.max(pz, qz) < tz - 45) continue; const l = Math.hypot(qx - px, qz - pz) || 1, ux = (qx - px) / l, uz = (qz - pz) / l, dot = ux * ax + uz * az; if (Math.abs(dot) < 0.8 || (r.oneway && dot > 0)) continue; const t = Math.max(0, Math.min(l, (tx - px) * ux + (tz - pz) * uz)), x = px + ux * t, z = pz + uz * t, d = Math.hypot(x - tx, z - tz); if (d < 40 && (!best || d < best.d)) best = { d, x, z, ux: Math.sign(dot) * ux, uz: Math.sign(dot) * uz, w: r.w, pw: r.pw ?? 2 }; } }
      if (!best) return; const yaw = Math.atan2(best.ux, best.uz), side = best.w / 2 + Math.min(1, best.pw * 0.5), rows = c.arms.flatMap((o, j) => { if (j === i) return []; const [bx, bz] = ways[j], cross = -best!.ux * bz + best!.uz * bx, dot = -best!.ux * bx - best!.uz * bz; return [{ turn: Math.atan2(cross, dot), hi: o.hi, en: o.en, km: Math.max(0.3, Math.round(Math.hypot(o.at[0] - best!.x, o.at[1] - best!.z) * 1.18 / 100) / 10) }]; }).sort((a, b) => Math.abs(a.turn) - Math.abs(b.turn));
      out.push({ id: `sign_${c.id}_${i}`, p: [best.x - best.uz * side, best.z + best.ux * side], yaw, over: side, rows }); }); }
  return out;
}
const W = 4.5, ROW = 0.86, LOW = 5.5;
/** Post, arm and board; the arrows are cut from white sheet. Frame: +z faces the traffic, +x reaches over the road. */
function model(k: Mesher, b: Board) {
  const h = b.rows.length * ROW + 0.3, cx = Math.min(b.over, 4.2), top = LOW + h; k.paint(0x8d9698, 0.45, 0.7); k.cyl(0, 0, -0.12, 0.15, top - 0.2, 16, 0.12); k.box(0, 0.12, -0.12, 0.62, 0.24, 0.62, 0.03); for (const y of [LOW + h * 0.24, LOW + h * 0.78]) k.cyl((cx + W / 2 - 0.3) / 2, y, -0.12, 0.07, cx + W / 2 - 0.3, 12, 0.07, "x"); k.tube([[0, top - 1.5, -0.12], [1.1, LOW + h * 0.78, -0.12]], 0.05, 8, false, false);
  k.paint(0x5d666a, 0.5, 0.6); k.box(cx, LOW + h / 2, -0.03, W, h, 0.05, 0.02); k.paint(0x0c5a3c, 0.38, 0, 0.5); k.box(cx, LOW + h / 2, 0.012, W - 0.02, h - 0.02, 0.05, 0.02); k.paint(0xf2f4ef, 0.35, 0, 0.9); for (const s of [-1, 1]) { k.box(cx, LOW + h / 2 + s * (h / 2 - 0.09), 0.045, W - 0.18, 0.035, 0.012); k.box(cx + s * (W / 2 - 0.09), LOW + h / 2, 0.045, 0.035, h - 0.18, 0.012); }
  b.rows.forEach((r, i) => { const y = top - 0.15 - ROW * (i + 0.5); if (i) k.box(cx, y + ROW / 2, 0.045, W - 0.5, 0.015, 0.01); k.at([cx - W / 2 + 0.52, y, 0.04], () => k.slab([[-0.055, -0.27], [0.055, -0.27], [0.055, 0.03], [0.19, 0.03], [0, 0.29], [-0.19, 0.03], [-0.055, 0.03]], 0.014), [0, 0, -r.turn]); });
}
export function signPlaces(geo: GeoData): Place[] {
  return boards(geo.roads).map(b => { const cx = Math.min(b.over, 4.2), top = LOW + b.rows.length * ROW + 0.3; return { id: b.id, p: b.p, yaw: b.yaw, reach: 230, build: (k: Mesher) => model(k, b), solid: [[0, 2, -0.12, 0.16, 2, 0.16]], signs: b.rows.flatMap((r, i): Sign[] => { const y = top - 0.15 - ROW * (i + 0.5); return [{ text: r.hi, p: [cx + 0.3, y + 0.15, 0.06], size: 0.4, color: "#ffffff" }, { text: `${r.en}  ${r.km.toFixed(1)} km`, p: [cx + 0.3, y - 0.22, 0.06], size: 0.24, color: "#ffffff" }]; }) }; });
}
