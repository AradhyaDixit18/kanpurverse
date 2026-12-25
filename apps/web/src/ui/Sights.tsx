"use client";
/** Marks over the picture that follow the action every frame: the sights, a tick when a blow lands, where a hit came from, and the way to the objective. */
import { useEffect, useRef } from "react";
import { useStore } from "../state/store";
import { sights } from "../game/playerCombat";
import { camYaw } from "../game/input";
import { playerPos } from "../game/refs";
import { waypoint } from "../game/Waypoint";

export function Sights() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!, x = c.getContext("2d")!, hurts: { a: number; t: number }[] = []; let raf = 0, dirty = false;
    const hurt = (e: Event) => { const d = (e as CustomEvent<{ x?: number; z?: number }>).detail; if (d && typeof d === "object" && d.x !== undefined) hurts.push({ a: Math.atan2(d.x - playerPos.x, d.z! - playerPos.z), t: 1 }); }; window.addEventListener("kv:hurt", hurt);
    const tick = () => {
      raf = requestAnimationFrame(tick); const on = sights.on || sights.loose, hit = sights.hit; if (!on && hit <= 0 && !hurts.length) { if (dirty) { x.clearRect(0, 0, 440, 440); dirty = false; } return; } dirty = true; x.clearRect(0, 0, 440, 440); x.save(); x.translate(220, 220); x.lineCap = "round";
      if (on) { const gap = 9 + sights.spread * 20, tint = sights.target ? "#ff5b45" : "#fff6e2"; for (const [w, col] of [[5, "rgba(0,0,0,.5)"], [2.4, tint]] as [number, string][]) { x.lineWidth = w; x.strokeStyle = col; for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; x.beginPath(); x.moveTo(Math.cos(a) * gap, Math.sin(a) * gap); x.lineTo(Math.cos(a) * (gap + 11), Math.sin(a) * (gap + 11)); x.stroke(); } } x.fillStyle = tint; x.beginPath(); x.arc(0, 0, 2.6, 0, 7); x.fill(); if (sights.charge > 0) { x.lineWidth = 4; x.strokeStyle = "rgba(255,246,226,.25)"; x.beginPath(); x.arc(0, 0, 36, 0, 7); x.stroke(); x.strokeStyle = sights.charge >= 1 ? "#ffd35a" : "#fff6e2"; x.beginPath(); x.arc(0, 0, 36, -Math.PI / 2, -Math.PI / 2 + sights.charge * Math.PI * 2); x.stroke(); } }
      if (hit > 0) { x.globalAlpha = Math.min(1, hit * 1.4); x.lineWidth = sights.fatal ? 4.4 : 3.4; x.strokeStyle = sights.fatal ? "#ff4a34" : "#fff"; x.shadowColor = "#000"; x.shadowBlur = 6; const r = 11 + (1 - hit) * 9; for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2; x.beginPath(); x.moveTo(Math.cos(a) * r, Math.sin(a) * r); x.lineTo(Math.cos(a) * (r + 12), Math.sin(a) * (r + 12)); x.stroke(); } x.shadowBlur = 0; x.globalAlpha = 1; }
      for (let i = hurts.length - 1; i >= 0; i--) { const h = hurts[i]; h.t -= 0.016; if (h.t <= 0) { hurts.splice(i, 1); continue; } const a = camYaw.v - h.a + Math.PI / 2; x.globalAlpha = Math.min(1, h.t * 1.6); x.lineWidth = 13; const g = x.createRadialGradient(0, 0, 150, 0, 0, 185); g.addColorStop(0, "rgba(214,32,24,0)"); g.addColorStop(0.5, "rgba(226,40,28,.95)"); g.addColorStop(1, "rgba(214,32,24,0)"); x.strokeStyle = g; x.beginPath(); x.arc(0, 0, 168, a - 0.42, a + 0.42); x.stroke(); x.globalAlpha = 1; } x.restore();
    }; tick(); return () => { cancelAnimationFrame(raf); window.removeEventListener("kv:hurt", hurt); };
  }, []);
  return <canvas ref={ref} width={440} height={440} className="h-sights" aria-hidden />;
}
/** The objective in the world itself: a marker over the place, or an arrow at the edge of the screen when it is out of view. */
export function WayMark() {
  const box = useRef<HTMLDivElement>(null), text = useRef<HTMLSpanElement>(null), arrow = useRef<SVGSVGElement>(null);
  useEffect(() => { let raf = 0, shown = ""; const tick = () => { raf = requestAnimationFrame(tick); const b = box.current; if (!b) return; const w = waypoint, live = w.on && !useStore.getState().cutscene; b.style.opacity = live ? String(w.fade) : "0"; if (!live) return; const mx = 46, my = 60, W = window.innerWidth, H = window.innerHeight; let x = w.x * W, y = w.y * H, edge = w.behind; if (w.behind || x < mx || x > W - mx || y < my || y > H - my) { edge = true; let dx = x - W / 2, dy = y - H / 2; if (w.behind) { dx = -dx; dy = Math.abs(dy) + H * 0.2; } const k = Math.min((W / 2 - mx) / Math.max(1, Math.abs(dx)), (H / 2 - my) / Math.max(1, Math.abs(dy))); x = W / 2 + dx * k; y = H / 2 + dy * k; if (arrow.current) arrow.current.style.transform = `rotate(${Math.atan2(dy, dx) + Math.PI / 2}rad)`; } b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; b.classList.toggle("edge", edge); const t = w.dist < 1000 ? `${Math.round(w.dist)} m` : `${(w.dist / 1000).toFixed(1)} km`; if (t !== shown && text.current) text.current.textContent = shown = t; }; tick(); return () => cancelAnimationFrame(raf); }, []);
  return <div ref={box} className="h-way" aria-hidden><svg className="pin" viewBox="-14 -20 28 34"><path d="M0 12L-10-3 0-18 10-3Z" fill="#f2b93b" stroke="#1a1405" strokeWidth="2" /><path d="M0 12L-10-3 0-7Z" fill="#c98a1c" /><path d="M0-18L-10-3 0-7Z" fill="#ffe08a" /></svg><svg ref={arrow} className="arrow" viewBox="-14 -14 28 28"><path d="M0-11L9 8 0 3-9 8Z" fill="#f2b93b" stroke="#1a1405" strokeWidth="2" /></svg><span ref={text} /></div>;
}
