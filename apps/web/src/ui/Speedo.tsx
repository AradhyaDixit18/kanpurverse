"use client";
/** The dial shown while driving: speed, indicators, lamps, distance left in the tank and the way to the nearest pump. */
import { useEffect, useRef, useState } from "react";
import { FUEL_NAMES, VEHICLE_SPECS } from "@kanpurverse/shared";
import { useStore } from "../state/store";
import { vehicleTelemetry } from "../game/refs";
import { fuelTelemetry } from "../game/fuelRuntime";
import { driftHud } from "../game/Vehicles";

const TOP: Record<string, number> = Object.fromEntries(Object.entries(VEHICLE_SPECS).map(([k, v]) => [k, v.max * 3.6])), A0 = -128, SWEEP = 256;
const at = (deg: number, r: number): [number, number] => { const a = ((deg - 90) * Math.PI) / 180; return [Math.cos(a) * r, Math.sin(a) * r]; };
export function Speedo() {
  const kind = useStore(s => (s.inVehicle ? s.vehicles[s.inVehicle]?.kind : undefined)) ?? "hatchback", en = useStore(s => s.settings.lang === "english"), needle = useRef<SVGGElement>(null), digits = useRef<SVGTextElement>(null), trail = useRef<SVGPathElement>(null), [m, setM] = useState({ rev: false, ind: 0, lamp: "auto", name: "", drift: 0, fuel: { ...fuelTelemetry } });
  const max = Math.max(40, Math.ceil(((TOP[kind] ?? 120) * 1.08) / 20) * 20), step = max > 120 ? 20 : 10, marks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  useEffect(() => { let raf = 0, v = 0; const tick = () => { raf = requestAnimationFrame(tick); const to = Math.abs(vehicleTelemetry.speed) * 3.6; v += (to - v) * 0.2; const a = A0 + Math.min(1, v / max) * SWEEP; needle.current?.setAttribute("transform", `rotate(${a.toFixed(2)})`); if (digits.current) digits.current.textContent = String(Math.round(v)); const [x, y] = at(a, 62), [x0, y0] = at(A0, 62); trail.current?.setAttribute("d", `M${x0} ${y0}A62 62 0 ${a - A0 > 180 ? 1 : 0} 1 ${x.toFixed(1)} ${y.toFixed(1)}`); }; tick(); return () => cancelAnimationFrame(raf); }, [max]);
  useEffect(() => { const i = setInterval(() => setM({ rev: vehicleTelemetry.reverse, ind: vehicleTelemetry.indicator, lamp: useStore.getState().settings.headlights ?? "auto", name: vehicleTelemetry.name, drift: driftHud.active ? driftHud.score : 0, fuel: { ...fuelTelemetry } }), 140); return () => clearInterval(i); }, []);
  const f = m.fuel, n = FUEL_NAMES[f.type];
  return <div className="h-speedo"><svg viewBox="-80 -80 160 160" aria-hidden><defs><radialGradient id="sp" cx=".4" cy=".3" r=".9"><stop offset="0" stopColor="#333b39" /><stop offset=".6" stopColor="#141817" /><stop offset="1" stopColor="#050606" /></radialGradient><linearGradient id="sr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f5e2b4" /><stop offset=".5" stopColor="#7d5e2d" /><stop offset="1" stopColor="#dcb970" /></linearGradient></defs>
    <circle r="77" fill="url(#sp)" fillOpacity=".93" /><circle r="77" fill="none" stroke="url(#sr)" strokeWidth="2.400" /><path ref={trail} fill="none" stroke="#e8a83a" strokeWidth="5" strokeLinecap="round" strokeOpacity=".85" />
    {marks.map((v, i) => { const a = A0 + (v / max) * SWEEP, [x, y] = at(a, 70), [x2, y2] = at(a, i % 2 ? 65 : 61), [tx, ty] = at(a, 49); return <g key={v}><path d={`M${x} ${y}L${x2} ${y2}`} stroke="#f2e6c8" strokeWidth={i % 2 ? 1.2 : 2.2} />{i % 2 === 0 && <text x={tx} y={ty + 3.5} textAnchor="middle" fontSize="10" fontWeight="700" fill="#d8cbab">{v}</text>}</g>; })}
    <text ref={digits} y="35" textAnchor="middle" fontSize="27" fontWeight="800" fill="#fff6e0" /><text y="47" textAnchor="middle" fontSize="8.500" letterSpacing="1.200" fill="#b9ab88">km/h · {m.rev ? "R" : "D"}</text>
    <path d="M-34 58l-9 6 9 6v-4h7v-4h-7Z" fill={m.ind === -1 || m.ind === 2 ? "#5fe08a" : "#ffffff2e"} /><path d="M34 58l9 6-9 6v-4h-7v-4h7Z" fill={m.ind === 1 || m.ind === 2 ? "#5fe08a" : "#ffffff2e"} /><path d="M-4 58q8 0 8 6t-8 6q-4-6 0-12ZM-7 60h-6M-7 64h-7M-7 68h-6" fill={m.lamp === "off" ? "none" : "#8fc7ff"} stroke={m.lamp === "off" ? "#ffffff3d" : "#8fc7ff"} strokeWidth="1.500" />
    <g ref={needle}><path d="M-2.600 10L0-59 2.600 10Z" fill="#e8412c" /><path d="M0-59L2.600 10H0Z" fill="#a51f12" /></g><circle r="8" fill="#23282a" stroke="url(#sr)" strokeWidth="2" /></svg>
    <div className="h-ride"><b>{m.name}</b>{f.on && <small>{en ? n.en : n.hi} · {f.dead ? (en ? "empty" : "खाली") : `${f.rangeKm.toFixed(1)} km`}</small>}{f.on && f.station && <em className={f.stationServes ? "ok" : "no"}>{f.stationServes ? `Y · ${en ? "refuel" : "ईंधन भरो"}` : en ? `no ${n.en.toLowerCase()} here` : `यहाँ ${n.hi} नहीं`}</em>}{f.on && !f.station && (f.low || f.dead) && f.nearestM >= 0 && <em className="no">{f.nearestName} · {f.nearestM} m</em>}{m.drift > 0 && <em className="drift">{en ? "DRIFT" : "ड्रिफ्ट"} {m.drift}</em>}</div></div>;
}
