"use client";
/** What the police mean for her, on the screen: the stars, how near they are to taking her, and the two ways a bad day ends. */
import { useEffect, useRef, useState } from "react";
import { useStore } from "../state/store";
import { law } from "../game/law";
import { fading } from "../game/wanted";

const STAR = "M0-10.500L3.050-3.600 10.500-3 4.850 2 6.550 9.400 0 5.450-6.550 9.400-4.850 2-10.500-3-3.050-3.600Z";
/** Five stars. The earned ones are filled; while nobody can see her they blink, and a line shows how nearly they have given up. */
export function Stars() {
  const n = useStore(s => s.wanted), lost = useStore(s => !!s.searching), en = useStore(s => s.settings.lang === "english"), bar = useRef<HTMLElement>(null), [shown, setShown] = useState(0); useEffect(() => { if (n) { setShown(n); return; } const t = setTimeout(() => setShown(0), 900); return () => clearTimeout(t); }, [n]);
  useEffect(() => { if (!n) return; const i = setInterval(() => { if (bar.current) bar.current.style.transform = `scaleX(${(1 - fading(law.w)).toFixed(3)})`; }, 120); return () => clearInterval(i); }, [n]); if (!n && !shown) return null;
  return <div className={"h-stars" + (lost ? " lost" : "") + (n ? "" : " off")} role="status" aria-label={en ? `Wanted: ${n} stars` : `पुलिस: ${n} सितारे`}><div>{[5, 4, 3, 2, 1].map(i => <svg key={i} viewBox="-12 -12 24 24" className={i <= n ? "on" : ""}><path d={STAR} /></svg>)}</div>{lost && n > 0 && <><u><i ref={bar} /></u><small>{en ? "They have lost sight of you" : "नज़र से ओझल: छिपी रहो"}</small></>}</div>;
}
/** The ring that closes while an officer has hold of her. */
export function Grip() {
  const ring = useRef<SVGCircleElement>(null), [on, setOn] = useState(false), en = useStore(s => s.settings.lang === "english"); useEffect(() => { let raf = 0; const tick = () => { raf = requestAnimationFrame(tick); const g = law.grip; setOn(g > 0.04); if (ring.current) ring.current.style.strokeDashoffset = String(100 - g * 100); }; tick(); return () => cancelAnimationFrame(raf); }, []); if (!on) return null;
  return <div className="h-hold grip" aria-live="assertive"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.915" /><circle ref={ring} className="on" cx="18" cy="18" r="15.915" pathLength={100} strokeDasharray="100" strokeDashoffset="100" /></svg><span>{en ? "Being arrested. Move!" : "पकड़ी जा रही हो, भागो!"}</span></div>;
}
/** Down, or taken in. The picture drains and one word comes up. */
export function Fate() {
  const dead = useStore(s => s.dead), arrest = useStore(s => s.arrest), en = useStore(s => s.settings.lang === "english"); if (!dead && !arrest) return null;
  return <div className={"fate " + (dead ? "down" : "caught")} key={dead?.at ?? arrest?.at}><h1>{dead ? (en ? "WASTED" : "ढेर") : en ? "BUSTED" : "धर ली गईं"}</h1><p>{dead ? (en ? `City Hospital will want ₹${dead.bill}.` : `सिटी हॉस्पिटल का बिल ₹${dead.bill}`) : en ? `Off to the station. Fine: ₹${arrest!.fine}.` : `चलो थाने। जुर्माना ₹${arrest!.fine}`}</p></div>;
}
