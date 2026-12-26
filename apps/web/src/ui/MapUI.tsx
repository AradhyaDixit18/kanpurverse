"use client";
/**
 * Navigation UI: points of interest from real world coordinates, the rotating minimap with the GPS route, turn-by-turn
 * guidance, and a full-screen map with pan, zoom, selection and "set route".
 */
import { BUSINESSES } from "../game/business";
import { RACES } from "../game/jobRules";
import { CIVIC } from "../game/civicSites";
import { useEffect, useMemo, useRef, useState } from "react";
import { AREAS, HOMES, SETS, LANDMARKS, MISSIONS, SHOPS, STREETS, chapterFor, storyUnlocked, sideMissionsOpen, streetAt, type MissionDef } from "@kanpurverse/shared";
import { useStore } from "../state/store";
import { getRoads, roadsNear, getGeo, drawableWater, roadsVersion, type Seg } from "../game/roads";
import { playerPos, playerYaw } from "../game/refs";
import { guidance } from "../game/gps";

export type PoiKind = "main" | "side" | "locked" | "done" | "weapons" | "clothing" | "food" | "home" | "biz" | "race" | "school" | "ward" | "police" | "worship" | "garage" | "hospital" | "dealership" | "landmark" | "ghat" | "vehicle" | "safe" | "objective";
export interface Poi { id: string; kind: PoiKind; p: [number, number]; hi: string; en: string; descHi?: string; desc?: string; mission?: MissionDef }
const COLOR: Record<PoiKind, string> = { main: "#ffc83d", side: "#4fa3ff", locked: "#6b6f78", done: "#5fc27a", weapons: "#e5483a", clothing: "#c46bff", food: "#ffb347", home: "#8be38b", biz: "#ffd23f", race: "#ffffff", school: "#e0a24a", ward: "#dfe8ea", police: "#5a86ff", worship: "#ff9a5a", garage: "#ff9a3c", hospital: "#ffffff", dealership: "#3dd6c4", landmark: "#d9c9a8", ghat: "#6fc3ff", vehicle: "#9ad0ff", safe: "#8be38b", objective: "#ffc83d" };
const GLYPH: Partial<Record<PoiKind, string>> = { main: "★", side: "◆", locked: "🔒", done: "✓", weapons: "⚔", clothing: "👗", food: "☕", home: "⌂", biz: "₹", race: "⚑", school: "✎", ward: "✚", police: "★", worship: "ॐ", garage: "🔧", hospital: "✚", dealership: "🚗", ghat: "≈", vehicle: "▣", safe: "⌂", objective: "◎" };

export function usePois(): Poi[] {
  const done = useStore(s => s.profile?.missionsCompleted); const vehicles = useStore(s => s.vehicles); const mission = useStore(s => s.mission); const bought = useStore(s => s.game.boughtVehicles);
  return useMemo(() => {
    const d = done ?? []; const out: Poi[] = [];
    for (const m of MISSIONS) { const ch = chapterFor(m.id); const open = ch ? storyUnlocked(m.id, d) : sideMissionsOpen(d); const kind: PoiKind = d.includes(m.id) ? "done" : !open ? "locked" : ch ? "main" : "side";
      out.push({ id: "m:" + m.id, kind, p: m.start, hi: m.nameHi, en: m.name, descHi: m.descHi, desc: m.desc, mission: m }); }
    for (const s of SHOPS) out.push({ id: "s:" + s.id, kind: s.type === "hospital" ? "hospital" : s.type === "garage" ? "garage" : s.type === "dealership" ? "dealership" : s.type === "clothing" ? "clothing" : s.type === "food" ? "food" : "weapons", p: s.p, hi: s.nameHi, en: s.name });
    for (const l of LANDMARKS) if (l.kind !== "cafe" && l.kind !== "viewpoint") out.push({ id: "l:" + l.id, kind: l.kind === "ghat" ? "ghat" : "landmark", p: l.p, hi: l.nameHi, en: l.name, descHi: l.blurbHi, desc: l.blurb });
    for (const c of CIVIC) out.push({ id: "c:" + c.id, kind: c.kind === "hospital" || c.kind === "clinic" ? "ward" : c.kind === "thana" ? "police" : c.kind === "school" || c.kind === "college" ? "school" : c.kind === "temple" || c.kind === "mosque" || c.kind === "gurdwara" || c.kind === "glass" || c.kind === "shivala" || c.kind === "devi" ? "worship" : c.kind === "dav" || c.kind === "hbtu" ? "school" : "landmark", p: c.p, hi: c.name[0], en: c.name[1] });
    for (const h of HOMES) out.push({ id: "h:" + h.id, kind: "home", p: h.p, hi: h.nameHi, en: h.name, descHi: "अंदर जाओ: सोओ, खाओ, छुपो, सेव करो।", desc: "Go in to sleep, eat, hide and save." });
    for (const b of BUSINESSES) out.push({ id: "b:" + b.id, kind: "biz", p: b.p, hi: b.name[0], en: b.name[1], descHi: b.line[0], desc: b.line[1] });
    for (const r of RACES) out.push({ id: "r:" + r.id, kind: "race", p: r.start, hi: r.name[0], en: r.name[1] });
    out.push({ id: "safe", kind: "safe", p: [SETS.rest.x, SETS.rest.z], hi: "सेफ़ हाउस (सेव + आराम)", en: "Safe house (save & heal)" });
    for (const k of bought) { const v = vehicles[`own_${k}`]; if (v) out.push({ id: "v:" + v.id, kind: "vehicle", p: [v.p[0], v.p[2]], hi: "आपकी गाड़ी", en: "Your vehicle" }); }
    if (mission) { const cp = mission.def.checkpoints[mission.index]; if (cp) out.push({ id: "obj", kind: "objective", p: cp, hi: "मिशन का लक्ष्य", en: "Mission objective" }); }
    return out;
  }, [done, vehicles, mission, bought]);
}
export function drawPoi(x: CanvasRenderingContext2D, kind: PoiKind, px: number, py: number, r = 7) {
  x.fillStyle = "rgba(8,10,10,0.8)"; x.beginPath(); x.arc(px, py, r + 2.5, 0, Math.PI * 2); x.fill();
  const g = x.createRadialGradient(px - r * 0.35, py - r * 0.45, r * 0.1, px, py, r * 1.05); g.addColorStop(0, "#ffffff"); g.addColorStop(0.28, COLOR[kind]); g.addColorStop(1, COLOR[kind]); x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
  const t = GLYPH[kind]; if (t) { x.fillStyle = kind === "hospital" ? "#c8102e" : "#111"; x.font = `bold ${Math.round(r * 1.25)}px system-ui`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(t, px, py + 0.5); }
}
export function drawRoute(x: CanvasRenderingContext2D, pts: [number, number][], k: number, width: number) {
  x.strokeStyle = "rgba(0,0,0,0.55)"; x.lineWidth = width + 3; x.lineJoin = "round"; x.lineCap = "round"; x.beginPath(); pts.forEach(([a, b], i) => i ? x.lineTo(a * k, b * k) : x.moveTo(a * k, b * k)); x.stroke();
  x.strokeStyle = "#f2b93b"; x.lineWidth = width; x.beginPath(); pts.forEach(([a, b], i) => i ? x.lineTo(a * k, b * k) : x.moveTo(a * k, b * k)); x.stroke();
}
const TONE = { land: "#252b29", water: "#2f6782", park: "#38543a", rail: "#0f1212", tie: "#b5a98c", edge: "#0d1010", main: "#e4d5ae", mid: "#bfb494", small: "#8b8674" };
/** Water, parks, rails and streets, north up. */
function drawGround(x: CanvasRenderingContext2D, k: number, roads: Seg[], detail: boolean) {
  const g = getGeo(), area = (p: [number, number][]) => { x.beginPath(); p.forEach(([a, b], i) => i ? x.lineTo(a * k, b * k) : x.moveTo(a * k, b * k)); x.closePath(); x.fill(); }; if (g) { x.fillStyle = TONE.park; for (const p of g.parks) area(p.pts); x.fillStyle = TONE.water; for (const w of drawableWater(g)) area(w.pts); x.lineCap = "butt"; for (const pass of [0, 1]) { x.strokeStyle = pass ? TONE.tie : TONE.rail; x.lineWidth = Math.max(pass ? 0.8 : 2.2, (pass ? 1.4 : 3.4) * k); x.setLineDash(pass ? [6 * k + 2, 6 * k + 2] : []); for (const r of g.rails) { x.beginPath(); r.pts.forEach(([a, b], i) => i ? x.lineTo(a * k, b * k) : x.moveTo(a * k, b * k)); x.stroke(); } } x.setLineDash([]); }
  const big = (r: Seg) => (r.cls === "primary" || r.cls === "trunk" ? 2 : r.cls === "secondary" || r.cls === "tertiary" ? 1 : 0); x.lineCap = "round"; if (detail) { x.strokeStyle = TONE.edge; for (const r of roads) { x.lineWidth = Math.max(1.5, r.w * k) + 2.6; x.beginPath(); x.moveTo(r.a[0] * k, r.a[1] * k); x.lineTo(r.b[0] * k, r.b[1] * k); x.stroke(); } }
  for (const level of [0, 1, 2]) { x.strokeStyle = [TONE.small, TONE.mid, TONE.main][level]; for (const r of roads) if (big(r) === level) { x.lineWidth = Math.max(level ? 1.6 : 1, r.w * k); x.beginPath(); x.moveTo(r.a[0] * k, r.a[1] * k); x.lineTo(r.b[0] * k, r.b[1] * k); x.stroke(); } }
}
/**
 * Heading-up maps. Canvas rotate(a) takes a world direction (sin yaw, cos yaw) to (sin(yaw - a), cos(yaw - a)) in screen space
 * (y down), so a = yaw - π puts the way she looks straight up.
 */
export const minimapRotation = (yaw: number) => yaw - Math.PI;
/** Unit screen offset of world north (−z) on such a map. */
export const minimapNorth = (yaw: number): [number, number] => { const a = minimapRotation(yaw); return [Math.sin(a), -Math.cos(a)]; };
/** Half the width of the ground kept painted for the radar (m). */
export const planReach = 280;
export function drawPlan(c: HTMLCanvasElement, px: number, pz: number) { const size = matchMedia("(pointer: coarse)").matches ? 820 : 1240; c.width = c.height = size; const x = c.getContext("2d")!, k = size / (planReach * 2); x.fillStyle = TONE.land; x.fillRect(0, 0, size, size); x.translate(size / 2 - px * k, size / 2 - pz * k); drawGround(x, k, roadsNear(px, pz, planReach * 1.42), true); }
drawPlan.version = () => roadsVersion();

/** The parts of the city and its main roads by name: the roads along their own line, the areas over the top. Nothing is written over anything else. */
export function drawNames(x: CanvasRenderingContext2D, k: number, v: { cx: number; cz: number; span: number }, H: number, en: boolean) {
  const W = v.span * k, taken: [number, number, number, number][] = [], free = (cx: number, cy: number, w: number, h: number) => { if (taken.some(t => Math.abs(t[0] - cx) < (t[2] + w) / 2 && Math.abs(t[1] - cy) < (t[3] + h) / 2)) return false; taken.push([cx, cy, w, h]); return true; }, inside = (px: number, py: number, m = 0) => Math.abs(px - v.cx * k) < W / 2 - m && Math.abs(py - v.cz * k) < H / 2 - m, write = (t: string, px: number, py: number) => { x.strokeText(t, px, py); x.fillText(t, px, py); };
  x.save(); x.textAlign = "center"; x.textBaseline = "middle"; x.lineJoin = "round"; const size = Math.max(11, W / 82); if (v.span < 7000) { x.font = `700 ${Math.round(size)}px system-ui`; x.lineWidth = size / 4; x.strokeStyle = "rgba(15,18,17,.82)"; x.fillStyle = "#d8cdb0"; for (const a of AREAS) { const t = en ? a.name : a.nameHi, px = a.p[0] * k, py = a.p[1] * k; if (inside(px, py, size) && free(px, py, x.measureText(t).width + size, size * 1.7)) write(t, px, py); } }
  if (v.span < 4200) { x.font = `600 ${Math.round(size * 0.86)}px system-ui`; x.fillStyle = "#1c1a14"; x.strokeStyle = "rgba(240,228,194,.9)"; for (const s of STREETS) { const t = en ? s.name : s.nameHi, w = x.measureText(t).width; let last = -Infinity, run = 0; for (let i = 0; i + 1 < s.pts.length; i++) { const [ax, az] = s.pts[i], [bx, bz] = s.pts[i + 1], l = Math.hypot(bx - ax, bz - az) * k; run += l; if (l < w * 0.45 || run - last < W * 0.5) continue; const px = ((ax + bx) / 2) * k, py = ((az + bz) / 2) * k; if (!inside(px, py, w / 2)) continue; let a = Math.atan2(bz - az, bx - ax); if (a > Math.PI / 2) a -= Math.PI; else if (a < -Math.PI / 2) a += Math.PI; const c = Math.abs(Math.cos(a)), q = Math.abs(Math.sin(a)); if (!free(px, py, w * c + size * q, w * q + size * c)) continue; last = run; x.save(); x.translate(px, py); x.rotate(a); write(t, 0, 0); x.restore(); } } } x.restore();
}
/** Turn-by-turn line under the compass. */
export function Guidance() {
  const route = useStore(s => s.route); const en = useStore(s => s.settings.lang === "english"); const [g, setG] = useState<ReturnType<typeof guidance> | null>(null);
  useEffect(() => { if (!route) { setG(null); return; } const tick = () => setG(guidance(route.pts, playerPos.x, playerPos.z)); tick(); const i = setInterval(tick, 300); return () => clearInterval(i); }, [route]);
  if (!route || !g || g.remaining < 20) return null; const m = (v: number) => v >= 1000 ? `${(v / 1000).toFixed(1)} km` : `${Math.round(v / 10) * 10} m`;
  const road = g.turn && streetAt(g.turn.onto[0], g.turn.onto[1], 10), turn = g.turn && g.turn.in < 400 ? (en ? `in ${m(g.turn.in)} turn ${g.turn.dir}${road ? ` onto ${road.name}` : ""}` : `${m(g.turn.in)} बाद ${g.turn.dir === "left" ? "बाएँ" : "दाएँ"} मुड़ें${road ? `, ${road.nameHi}` : ""}`) : (en ? "continue straight" : "सीधे चलते रहें");
  return <div className="gps-guide"><span className="gps-arrow">{g.turn && g.turn.in < 60 ? (g.turn.dir === "left" ? "↰" : "↱") : "↑"}</span><div><b>{turn}</b><small>{route.label} · {m(g.remaining)}{route.ok ? "" : en ? " · no road route, heading direct" : " · सड़क नहीं मिली, सीधा रास्ता"}</small></div></div>;
}

export function WorldMap({ close }: { close: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null); const pois = usePois(); const s = useStore(); const en = s.settings.lang === "english"; const t = (e: string, h: string) => en ? e : h;
  const [view, setView] = useState({ cx: playerPos.x, cz: playerPos.z, span: 1800 }); const [sel, setSel] = useState<Poi | { id: "custom"; p: [number, number] } | null>(null); const drag = useRef<{ x: number; y: number; cx: number; cz: number } | null>(null), fingers = useRef(new Map<number, { x: number; y: number }>()), pinch = useRef(0), box = useRef<HTMLDivElement>(null), [size, setSize] = useState({ w: 900, h: 640 });
  useEffect(() => { const b = box.current; if (!b) return; const fit = () => { const r = b.getBoundingClientRect(); if (r.width > 40 && r.height > 40) setSize({ w: Math.round(r.width * Math.min(2, devicePixelRatio)), h: Math.round(r.height * Math.min(2, devicePixelRatio)) }); }; fit(); const o = new ResizeObserver(fit); o.observe(b); return () => o.disconnect(); }, []);
  const [filter, setFilter] = useState<Record<string, boolean>>({});
  useEffect(() => {
    const c = ref.current!; const x = c.getContext("2d")!; const W = c.width, H = c.height; const k = W / view.span;
    x.fillStyle = TONE.land; x.fillRect(0, 0, W, H); x.save(); x.translate(W / 2, H / 2); x.translate(-view.cx * k, -view.cz * k);
    const half = view.span * 0.75; drawGround(x, k, getRoads().filter(r => Math.abs(r.a[0] - view.cx) < half && Math.abs(r.a[1] - view.cz) < half && (view.span < 5200 || r.w >= 7)), view.span < 2600);
    drawNames(x, k, view, H, en); if (s.route) drawRoute(x, s.route.pts, k, 4);
    const dot = Math.max(7.5, W / 120); x.font = `600 ${Math.round(dot * 1.5)}px system-ui`; x.textAlign = "center";
    for (const p of pois) { if (filter[p.kind] === false) continue; drawPoi(x, p.kind, p.p[0] * k, p.p[1] * k, sel && "kind" in sel && sel.id === p.id ? dot * 1.35 : dot); if (view.span < 1400 && p.kind !== "locked") { x.fillStyle = "#f2ead8"; x.lineWidth = 3; x.strokeStyle = "rgba(0,0,0,.75)"; x.strokeText(en ? p.en : p.hi, p.p[0] * k, p.p[1] * k - dot * 1.7); x.fillText(en ? p.en : p.hi, p.p[0] * k, p.p[1] * k - dot * 1.7); } }
    if (s.waypoint) drawPoi(x, "objective", s.waypoint.p[0] * k, s.waypoint.p[1] * k, dot * 1.1);
    if (sel && !("kind" in sel)) drawPoi(x, "objective", sel.p[0] * k, sel.p[1] * k, dot * 1.1);
    x.translate(playerPos.x * k, playerPos.z * k); x.rotate(-playerYaw.v + Math.PI); x.fillStyle = "#fff"; x.strokeStyle = "#c8102e"; x.lineWidth = 2; x.scale(dot / 7.5, dot / 7.5); x.beginPath(); x.moveTo(0, -12); x.lineTo(-8, 9); x.lineTo(0, 4); x.lineTo(8, 9); x.closePath(); x.fill(); x.stroke();
    x.restore();
  }, [view, pois, sel, s.route, s.waypoint, filter, en, size]);
  const toWorld = (e: React.MouseEvent) => { const c = ref.current!; const r = c.getBoundingClientRect(); const px = (e.clientX - r.left) / r.width * c.width, py = (e.clientY - r.top) / r.height * c.height; const k = c.width / view.span; return [view.cx + (px - c.width / 2) / k, view.cz + (py - c.height / 2) / k] as [number, number]; };
  const pick = (e: React.MouseEvent) => { const w = toWorld(e); const k = ref.current!.width / view.span; let best: Poi | null = null, bd = 14 / k; for (const p of pois) { if (filter[p.kind] === false) continue; const d = Math.hypot(p.p[0] - w[0], p.p[1] - w[1]); if (d < bd) { bd = d; best = p; } } setSel(best ?? { id: "custom", p: w }); };
  const setRoute = () => { if (!sel) return; const label = "kind" in sel ? (en ? sel.en : sel.hi) : t("Map marker", "नक्शे का निशान"); s.set({ waypoint: { p: sel.p, label }, route: undefined }); close(); };
  const zoom = (f: number) => setView(v => ({ ...v, span: Math.max(260, Math.min(12000, v.span * f)) }));
  const kinds: PoiKind[] = ["main", "side", "home", "clothing", "food", "weapons", "garage", "hospital", "dealership", "biz", "race", "school", "police", "worship", "ghat", "vehicle", "done", "locked"];
  return <div className="worldmap">
    <div className="wm-canvas" ref={box}><canvas ref={ref} width={size.w} height={size.h} className="bigmap" onWheel={e => zoom(e.deltaY > 0 ? 1.15 : 0.87)}
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); pinch.current = 0; drag.current = fingers.current.size > 1 ? null : { x: e.clientX, y: e.clientY, cx: view.cx, cz: view.cz }; }}
      onPointerMove={e => { const F = fingers.current; if (!F.has(e.pointerId)) return; F.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (F.size === 2) { const [a, b] = [...F.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch.current) zoom(pinch.current / Math.max(1, d)); pinch.current = d; return; } const from = drag.current; if (!from) return; const k = ref.current!.getBoundingClientRect().width / view.span; setView(v => ({ ...v, cx: from.cx - (e.clientX - from.x) / k, cz: from.cz - (e.clientY - from.y) / k })); }}
      onPointerUp={e => { fingers.current.delete(e.pointerId); const from = drag.current; drag.current = null; if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 7) pick(e); }} onPointerCancel={e => { fingers.current.delete(e.pointerId); drag.current = null; }} />
      <div className="wm-zoom"><button className="btn-sm" onClick={() => zoom(0.75)}>＋</button><button className="btn-sm" onClick={() => zoom(1.33)}>－</button><button className="btn-sm" onClick={() => setView(v => ({ ...v, cx: playerPos.x, cz: playerPos.z }))}>◎</button></div></div>
    <aside className="wm-side">
      <h2>{t("Kanpur map", "कानपुर का नक्शा")}</h2>
      {sel ? <div className="wm-sel">{"kind" in sel ? <><small style={{ color: COLOR[sel.kind] }}>{labelKind(sel.kind, en)}</small><h3>{en ? sel.en : sel.hi}</h3>{(sel.desc || sel.descHi) && <p>{en ? sel.desc : sel.descHi}</p>}{sel.mission && <p className="muted small">{t("Reward", "इनाम")} ₹{sel.mission.reward.coins} · {sel.mission.reward.xp} XP{sel.mission.timeLimitSec ? ` · ⏱ ${Math.round(sel.mission.timeLimitSec / 60)} min` : ""}</p>}</> : <h3>{t("Custom marker", "अपना निशान")}</h3>}
        <p className="muted small">{Math.round(Math.hypot(sel.p[0] - playerPos.x, sel.p[1] - playerPos.z))} m {t("away (straight line)", "दूर (सीधी दूरी)")}</p>
        <div className="row"><button className="btn btn-accent" onClick={setRoute}>{t("Set GPS route", "रास्ता लगाओ")}</button>{s.waypoint && <button className="btn" onClick={() => { s.set({ waypoint: undefined, route: s.mission ? s.route : undefined }); setSel(null); }}>{t("Clear route", "रास्ता हटाओ")}</button>}</div>
        {s.mission && <p className="muted small">{t("An active mission's objective takes priority for GPS.", "चल रहे मिशन का लक्ष्य GPS में पहले आता है।")}</p>}
      </div> : <p className="muted">{t("Pick a marker or any spot. Drag to move, wheel or pinch to zoom.", "किसी निशान या नक्शे पर कहीं भी छुओ। खींचो तो सरकेगा, व्हील या दो उँगलियों से ज़ूम।")}</p>}
      <div className="wm-legend">{kinds.map(k => <label key={k}><input type="checkbox" checked={filter[k] !== false} onChange={e => setFilter(f => ({ ...f, [k]: e.target.checked }))} /><span className="dot" style={{ background: COLOR[k] }}>{GLYPH[k]}</span>{labelKind(k, en)}</label>)}</div>
      <p className="muted small">{t("Map data © OpenStreetMap contributors (ODbL).", "नक्शा डेटा © OpenStreetMap योगदानकर्ता (ODbL)।")}</p>
      <button className="btn" onClick={close}>{t("Back to game (M)", "गेम पर लौटो (M)")}</button>
    </aside>
  </div>;
}
function labelKind(k: PoiKind, en: boolean) { const L: Record<PoiKind, [string, string]> = { main: ["Story chapter", "कहानी का अध्याय"], side: ["Side mission", "साइड मिशन"], locked: ["Locked", "बंद"], done: ["Completed", "पूरा"], weapons: ["Weapon store", "हथियार की दुकान"], clothing: ["Clothing store", "कपड़ों की दुकान"], food: ["Food and general store", "खाना और किराना"], home: ["House: sleep, hide, save", "घर: सोओ, छुपो, सेव"], biz: ["Business for sale", "बिकाऊ धंधा"], race: ["Race", "रेस"], school: ["School or college", "स्कूल, कॉलेज"], ward: ["Hospital on the map", "अस्पताल"], police: ["Police station", "थाना"], worship: ["Place of worship", "पूजा-इबादत की जगह"], garage: ["Garage", "गैराज"], hospital: ["Hospital", "अस्पताल"], dealership: ["Vehicle showroom", "गाड़ी शोरूम"], landmark: ["Landmark", "मशहूर जगह"], ghat: ["Ganga ghat", "गंगा घाट"], vehicle: ["Your vehicle", "आपकी गाड़ी"], safe: ["Safe house", "सेफ़ हाउस"], objective: ["Objective", "लक्ष्य"] }; return en ? L[k][0] : L[k][1]; }
