"use client";
/**
 * What the player needs at a glance, kept to the corners: the radar with north, streets, the route and whoever is after her; round gauges
 * for health and stamina (engine and fuel when driving); the weapon in hand; money and the hour.
 */
import { useEffect, useRef, useState } from "react";
import { areaAt, FUEL_NAMES, item, streetAt, type Area, type Street } from "@kanpurverse/shared";
import { useStore } from "../state/store";
import { camYaw } from "../game/input";
import { playerPos, playerYaw } from "../game/refs";
import { runtime } from "../game/playerStatus";
import { enemies } from "../game/combatRuntime";
import { law } from "../game/law";
import { SEARCH } from "../game/wanted";
import { RACES } from "../game/jobRules";
import { BUSINESSES } from "../game/business";
import { fuelTelemetry } from "../game/fuelRuntime";
import { drawPlan, drawPoi, drawRoute, minimapRotation, planReach, usePois } from "./MapUI";
import { weaponIcon } from "./modelIcon";
import { Pic } from "./Pic";

const TAU = Math.PI * 2;
/** Turns with the camera. The streets are painted once per block and then only turned, so it costs next to nothing. */
export function Radar() {
  const ref = useRef<HTMLCanvasElement>(null), pois = usePois(), list = useRef(pois); list.current = pois;
  useEffect(() => {
    let raf = 0, zoom = 90, last = 0; const c = ref.current!, x = c.getContext("2d")!, plan = document.createElement("canvas"); let at: { x: number; z: number; v: number } | null = null;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw); if (now - last < 24) return; const dt = Math.min(0.1, (now - last) / 1000); last = now; const s = useStore.getState(), S = c.width, H = S / 2, wide = s.inVehicle ? 165 : 88; zoom += (wide - zoom) * Math.min(1, dt * 2.5); const k = (H - 9) / zoom;
      const px = playerPos.x, pz = playerPos.z, turn = minimapRotation(camYaw.v + Math.PI), v = drawPlan.version(); if (!at || at.v !== v || Math.hypot(px - at.x, pz - at.z) > 90) { at = { x: px, z: pz, v }; drawPlan(plan, px, pz); }
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, S, S); x.save(); x.beginPath(); x.arc(H, H, H - 7, 0, TAU); x.clip(); x.fillStyle = "rgba(20,24,23,.82)"; x.fillRect(0, 0, S, S); x.translate(H, H); x.rotate(turn); const f = (k * planReach * 2) / plan.width; x.save(); x.translate((at.x - px) * k, (at.z - pz) * k); x.scale(f, f); x.drawImage(plan, -plan.width / 2, -plan.height / 2); x.restore();
      x.save(); x.translate(-px * k, -pz * k); if (s.route) drawRoute(x, s.route.pts, k, 7);
      if (law.w.stars && !law.w.seen) { const r = SEARCH[law.w.stars] * k, a = 0.16 + 0.08 * Math.sin(now / 220); x.fillStyle = `rgba(70,120,255,${a})`; x.strokeStyle = "rgba(120,165,255,.75)"; x.lineWidth = 2; x.beginPath(); x.arc(law.w.x * k, law.w.z * k, r, 0, TAU); x.fill(); x.stroke(); } x.restore();
      const rim = zoom * 0.9, dot = (p: { x: number; z: number }, f2: (X: number, Y: number) => void, hold: boolean) => { let dx = p.x - px, dz = p.z - pz; const d = Math.hypot(dx, dz); if (d > rim) { if (!hold) return; dx *= rim / d; dz *= rim / d; } x.save(); x.translate(dx * k, dz * k); x.rotate(-turn); f2(0, 0); x.restore(); };
      for (const p of list.current) if (p.kind !== "locked" && p.kind !== "done" && p.kind !== "landmark") dot({ x: p.p[0], z: p.p[1] }, () => drawPoi(x, p.kind, 0, 0, p.kind === "objective" ? 13 : 10), p.kind === "objective" || p.kind === "main" || Math.hypot(p.p[0] - px, p.p[1] - pz) < zoom * 1.6);
      if (s.waypoint) dot({ x: s.waypoint.p[0], z: s.waypoint.p[1] }, () => drawPoi(x, "objective", 0, 0, 12), true); for (const e of enemies.values()) if (!e.knockedAt) dot(e.pos, () => { x.fillStyle = "#e23a2e"; x.strokeStyle = "rgba(0,0,0,.6)"; x.lineWidth = 2; x.beginPath(); x.arc(0, 0, 7, 0, TAU); x.fill(); x.stroke(); }, true);
      if (law.w.stars) { const red = Math.floor(now / 230) % 2 === 0; for (const e of law.eyes.values()) if (!e.down) dot(e, () => { x.fillStyle = red ? "#ff3b2e" : "#3f7bff"; x.strokeStyle = "rgba(0,0,0,.7)"; x.lineWidth = 2; x.beginPath(); if (e.air) { x.moveTo(-9, 0); x.lineTo(9, 0); x.moveTo(0, -9); x.lineTo(0, 9); x.strokeStyle = x.fillStyle as string; x.lineWidth = 3.4; x.stroke(); } else { x.arc(0, 0, 6.5, 0, TAU); x.fill(); x.stroke(); } }, true); }
      if (!s.mission) { for (const r of RACES) dot({ x: r.start[0], z: r.start[1] }, () => { x.fillStyle = "#fff"; x.fillRect(-7, -7, 14, 14); x.fillStyle = "#111"; x.fillRect(-7, -7, 7, 7); x.fillRect(0, 0, 7, 7); }, false); for (const b of BUSINESSES) dot({ x: b.p[0], z: b.p[1] }, () => { x.fillStyle = b.id in s.game.biz ? "#7fdc8f" : "#e8c15a"; x.strokeStyle = "rgba(0,0,0,.7)"; x.lineWidth = 2; x.beginPath(); x.arc(0, 0, 7.5, 0, TAU); x.fill(); x.stroke(); x.fillStyle = "#1a1204"; x.font = "800 11px system-ui,sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("₹", 0, 0.5); }, false); } x.restore();
      // herself, and the ground the camera sees
      x.save(); x.translate(H, H); const cone = x.createRadialGradient(0, 0, 4, 0, 0, 62); cone.addColorStop(0, "rgba(255,244,214,.34)"); cone.addColorStop(1, "rgba(255,244,214,0)"); x.fillStyle = cone; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 62, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55); x.fill(); x.rotate(turn + Math.PI - playerYaw.v); x.fillStyle = "#fff8e6"; x.strokeStyle = "rgba(0,0,0,.75)"; x.lineWidth = 3; x.beginPath(); x.moveTo(0, -14); x.lineTo(10, 11); x.lineTo(0, 5); x.lineTo(-10, 11); x.closePath(); x.stroke(); x.fill(); x.restore();
      // rim: a dark band with a brass edge, ticks, and the four winds
      x.save(); x.translate(H, H); x.lineWidth = 11; x.strokeStyle = "rgba(9,11,11,.88)"; x.beginPath(); x.arc(0, 0, H - 8, 0, TAU); x.stroke(); x.lineWidth = 2; const brass = x.createLinearGradient(-H, -H, H, H); brass.addColorStop(0, "#f3dda6"); brass.addColorStop(0.5, "#8d6a33"); brass.addColorStop(1, "#e2c17c"); x.strokeStyle = brass; x.beginPath(); x.arc(0, 0, H - 2.5, 0, TAU); x.stroke(); x.lineWidth = 1.2; x.beginPath(); x.arc(0, 0, H - 14, 0, TAU); x.stroke();
      x.rotate(turn); x.fillStyle = "#cbb58a"; for (let i = 0; i < 16; i++) if (i % 4) { const a = (i / 16) * TAU; x.beginPath(); x.arc(Math.sin(a) * (H - 8), -Math.cos(a) * (H - 8), 1.7, 0, TAU); x.fill(); } x.textAlign = "center"; x.textBaseline = "middle"; for (const [i, w] of ["N", "E", "S", "W"].entries()) { const a = (i / 4) * TAU; x.save(); x.translate(Math.sin(a) * (H - 8.5), -Math.cos(a) * (H - 8.5)); x.rotate(-turn); if (!i) { x.fillStyle = "#c8102e"; x.beginPath(); x.arc(0, 0, 10, 0, TAU); x.fill(); } x.fillStyle = i ? "#e6d5ae" : "#fff"; x.font = `800 ${i ? 13 : 15}px system-ui,sans-serif`; x.fillText(w, 0, 0.5); x.restore(); } x.restore();
    }; raf = requestAnimationFrame(draw); return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} width={384} height={384} className="h-radar" aria-label="Map" />;
}

const R = 25, LONG = TAU * R;
export const ICONS = {
  heart: "M0 10C-15-1-10-11-4.500-10.500-2-10.300-.6-8.500 0-6.500 .6-8.500 2-10.300 4.500-10.500 10-11 15-1 0 10Z", lungs: "M-1-11h2v9l3 3c1-7 3-9 5-7 3 3 4 9 3 14-1 3-9 2-9-2v-2l-3-3-3 3v2c0 4-8 5-9 2-1-5 0-11 3-14 2-2 4 0 5 7l3-3Z",
  engine: "M-8-3h3l2-3h-2v-3h7v3H0l2 3h3l3 3v2h3v-3h2v9h-2V8H9l-2 2h-8l-4-4h-3v3h-3v-9h3Z", fuel: "M-8-10h10v9h2c2 0 2 1 2 3v3c0 2 3 2 3 0V-3L6-6l1-2 4 4V5c0 6-7 6-7 1V1H2v9H-8Zm2 2v6H0v-6Z",
};
/** A round gauge: the ring drains, and the shape inside empties with it. */
function Core({ icon, read, tone, name }: { icon: keyof typeof ICONS; read: () => { v: number; warn?: boolean }; tone: string; name: string }) {
  const ring = useRef<SVGCircleElement>(null), fill = useRef<SVGRectElement>(null), box = useRef<HTMLDivElement>(null), get = useRef(read); get.current = read;
  useEffect(() => { let shown = -1, warn = false; const i = setInterval(() => { const r = get.current(), v = Math.max(0, Math.min(1, r.v)); if (Math.abs(v - shown) > 0.002) { box.current?.classList.toggle("drop", shown - v > 0.02); shown = v; ring.current?.setAttribute("stroke-dasharray", `${(v * LONG).toFixed(1)} ${LONG.toFixed(1)}`); fill.current?.setAttribute("y", String(12 - v * 24)); box.current?.setAttribute("aria-valuenow", String(Math.round(v * 100))); } const w = r.warn ?? v < 0.27; if (w !== warn) { warn = w; box.current?.classList.toggle("warn", w); } }, 80); return () => clearInterval(i); }, []);
  return <div ref={box} className="h-core" role="meter" aria-label={name} aria-valuenow={100} aria-valuemin={0} aria-valuemax={100} style={{ "--tone": tone } as React.CSSProperties}><svg viewBox="-32 -32 64 64" aria-hidden><defs><radialGradient id={"cg" + icon} cx=".36" cy=".28" r=".85"><stop offset="0" stopColor="#3c4442" /><stop offset=".55" stopColor="#171b1a" /><stop offset="1" stopColor="#070808" /></radialGradient><clipPath id={"cc" + icon}><path d={ICONS[icon]} /></clipPath></defs>
    <circle r="30" fill={`url(#cg${icon})`} /><circle r="30" fill="none" stroke="#c9a764" strokeOpacity=".55" strokeWidth="1" /><circle r={R} fill="none" stroke="#000" strokeOpacity=".55" strokeWidth="5.500" /><circle ref={ring} className="ring" r={R} fill="none" strokeWidth="4.400" strokeLinecap="round" transform="rotate(-90)" /><path d={ICONS[icon]} fill="#f6ecd5" fillOpacity=".17" /><g clipPath={`url(#cc${icon})`}><rect ref={fill} className="core" x="-16" y="-12" width="32" height="30" /></g><path d="M-23-14A27 27 0 0 1 14-23" fill="none" stroke="#fff" strokeOpacity=".2" strokeWidth="1.600" strokeLinecap="round" /></svg></div>;
}
function Cores() {
  const id = useStore(s => s.inVehicle), driving = useStore(s => !!s.inVehicle && s.seat === "driver"), en = useStore(s => s.settings.lang === "english"), [fuel, setFuel] = useState(false);
  useEffect(() => { const i = setInterval(() => { setFuel(fuelTelemetry.on); const s = useStore.getState(); if (Math.abs(s.game.stamina - runtime.stamina) > 2) s.set({ game: { ...s.game, stamina: Math.round(runtime.stamina) } }); }, 300); return () => clearInterval(i); }, []);
  return <div className="h-cores"><Core icon="heart" name={en ? "Health" : "सेहत"} tone="#e8503a" read={() => ({ v: useStore.getState().health / 100 })} />
    {!driving && <Core icon="lungs" name={en ? "Stamina" : "दम"} tone="#e2b04a" read={() => ({ v: runtime.stamina / 100, warn: runtime.exhausted })} />}
    {driving && <Core icon="engine" name={en ? "Vehicle condition" : "गाड़ी की हालत"} tone="#8fb7c4" read={() => { const h = id ? useStore.getState().game.vehicleHealth[id] : undefined; return { v: h ? Math.min(h.engine, h.body) / 100 : 1 }; }} />}
    {driving && fuel && <Core icon="fuel" name={en ? FUEL_NAMES[fuelTelemetry.type].en : FUEL_NAMES[fuelTelemetry.type].hi} tone="#8ccf7a" read={() => ({ v: fuelTelemetry.level, warn: fuelTelemetry.low || fuelTelemetry.dead })} />}</div>;
}
/** The weapon in hand, drawn from its own model, with rounds left and rounds carried. */
export function InHand({ onOpen }: { onOpen?: () => void }) {
  const id = useStore(s => s.game.equipped), clip = useStore(s => (id ? s.game.clip[id] : undefined)), items = useStore(s => s.game.items), driving = useStore(s => !!s.inVehicle), en = useStore(s => s.settings.lang === "english"); const it = id ? item(id) : undefined, ammo = it?.weapon?.ammo; if (driving && !it?.weapon?.drive) return null;
  return <button type="button" className="h-hand" onClick={onOpen} tabIndex={-1} aria-label={it ? (en ? it.name : it.nameHi) : en ? "Unarmed" : "खाली हाथ"}>{it && id ? <Pic src={weaponIcon(id)} /> : <svg viewBox="0 0 48 40" aria-hidden><path d="M13 15q0-5 4-5 3 0 3.500 3 .5-5 4.500-5 4 0 4.500 5 1-3 4-3 4 0 4 5v3q3-1 4 2 0 9-6 14-4 3-10 3-9 0-13-8-2-4-1-9 0-3 1.500-5Z" fill="#f6ecd5" fillOpacity=".85" /><path d="M20.500 14v7M29.500 14v7M37 17v4" stroke="#1a1e1d" strokeWidth="1.600" /></svg>}{it?.weapon?.clip ? <span><b>{clip ?? 0}</b><small>{ammo ? items[ammo] ?? 0 : 0}</small></span> : null}</button>;
}
const clock = (t: number) => { const h = Math.floor(t * 24), m = Math.floor((t * 24 - h) * 60); return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`; };
/** Money and the hour; money swells for a moment when it changes. */
export function Purse() {
  const coins = useStore(s => s.profile?.coins ?? 0), time = useStore(s => clock(s.worldTime)), fps = useStore(s => (s.settings.showFps ? s.fps : 0)), was = useRef(coins), [diff, setDiff] = useState(0); useEffect(() => { const d = coins - was.current; was.current = coins; if (!d) return; setDiff(d); const t = setTimeout(() => setDiff(0), 2600); return () => clearTimeout(t); }, [coins]);
  return <div className="h-purse"><b>₹{coins.toLocaleString("en-IN")}</b>{diff !== 0 && <em className={diff > 0 ? "up" : "down"}>{diff > 0 ? "+" : "−"}{Math.abs(diff)}</em>}<small>{time}{fps ? ` · ${fps} fps` : ""}</small></div>;
}
/** Which part of the city this is, and the road she is on. A new name comes up large and settles. */
function Where() {
  const en = useStore(s => s.settings.lang === "english"), [at, setAt] = useState<{ area: Area | null; road: Street | null }>({ area: null, road: null });
  useEffect(() => { let off = 0; const look = () => { const { x, z } = playerPos, near = areaAt(x, z), found = streetAt(x, z, 24); off = found ? 0 : off + 1; setAt(o => { const area = o.area && near && Math.hypot(o.area.p[0] - x, o.area.p[1] - z) < Math.hypot(near.p[0] - x, near.p[1] - z) + 22 ? o.area : near, road = found ?? (off < 4 ? o.road : null); return area === o.area && road === o.road ? o : { area, road }; }); }; look(); const i = setInterval(look, 450); return () => clearInterval(i); }, []);
  if (!at.area) return null; return <div className="h-where" aria-live="polite"><b key={at.area.name}>{en ? at.area.name : at.area.nameHi}</b>{at.road && <span key={at.road.name}>{en ? at.road.name : at.road.nameHi}</span>}</div>;
}
export function Dock() { return <div className="h-dock"><Radar /><Cores /><Where /></div>; }
