"use client";
/** What the task at hand puts on the screen: the ring that fills while a key is held, counts and clocks, a chase bar, the watchmen's eye, a scoreboard, and the phone camera with the picture it has just taken. */
import { useEffect, useRef, useState } from "react";
import type { Say } from "@kanpurverse/shared";
import { stage } from "../game/stage";
import { useStore } from "../state/store";

interface Shown { tally: string; bar: Say | null; warn: boolean; line: Say | null; sub: Say | null; alert: boolean; clock: number | null; eye: boolean; lens: Say | null; ok: boolean; hold: Say | null }
const look = (): Shown => ({ tally: stage.tally ? `${stage.tally.n}/${stage.tally.of}` : "", bar: stage.bar?.label ?? null, warn: !!stage.bar?.warn, line: stage.board?.line ?? null, sub: stage.board?.sub ?? null, alert: !!stage.board?.warn, clock: stage.clock === null ? null : Math.ceil(stage.clock), eye: stage.alarm > 0.02, lens: stage.finder?.on ? stage.finder.what : null, ok: !!stage.finder?.ok, hold: stage.held > 0 && stage.offer ? stage.offer.label : null });
const same = (a: Shown, b: Shown) => (Object.keys(a) as (keyof Shown)[]).every(k => String(a[k]) === String(b[k]));
export function StageHud() {
  const [s, set] = useState<Shown>(look), en = useStore(q => q.settings.lang === "english"), t = (v: Say) => (en ? v[1] : v[0]), ring = useRef<SVGCircleElement>(null), bar = useRef<HTMLElement>(null), eye = useRef<HTMLDivElement>(null);
  useEffect(() => { let raf = 0, n = 0; const tick = () => { raf = requestAnimationFrame(tick); if (ring.current) ring.current.style.strokeDashoffset = String(100 - stage.held * 100); if (bar.current) bar.current.style.transform = `scaleX(${(stage.bar?.v ?? 0).toFixed(3)})`; if (eye.current) eye.current.style.setProperty("--a", stage.alarm.toFixed(2)); if (n++ % 4) return; const v = look(); set(o => (same(o, v) ? o : v)); }; tick(); return () => cancelAnimationFrame(raf); }, []);
  return <>
    {s.lens && <div className={"h-lens" + (s.ok ? " ok" : "")} aria-hidden><i /><i /><i /><i /><u /><span>{t(s.lens)}</span><small>{en ? "Click to take it · F to put it away" : "क्लिक: फ़ोटो लो · F: कैमरा नीचे"}</small></div>}
    {(s.line || s.bar || s.clock !== null || s.tally) && !s.lens && <div className="h-stage" role="status">{s.line && <b className={s.alert ? "alert" : ""}>{t(s.line)}</b>}{s.sub && <small>{t(s.sub)}</small>}{(s.tally || s.clock !== null) && <p>{s.tally && <span>{s.tally}</span>}{s.clock !== null && <span className={s.clock < 11 ? "late" : ""}>{Math.floor(s.clock / 60)}:{String(s.clock % 60).padStart(2, "0")}</span>}</p>}{s.bar && <div className={"h-bar" + (s.warn ? " warn" : "")}><em>{t(s.bar)}</em><div><i ref={bar} /></div></div>}</div>}
    {s.eye && <div className="h-eye" ref={eye} aria-hidden><svg viewBox="0 0 64 36"><path d="M2 18Q32-8 62 18 32 44 2 18Z" fill="#0b0d0ccc" stroke="currentColor" strokeWidth="2.500" /><circle cx="32" cy="18" r="9" fill="none" stroke="currentColor" strokeWidth="2.500" /><circle className="in" cx="32" cy="18" r="6" fill="currentColor" /></svg></div>}
    {s.hold && <div className="h-hold" aria-hidden><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.915" /><circle ref={ring} className="on" cx="18" cy="18" r="15.915" pathLength={100} strokeDasharray="100" strokeDashoffset="100" /></svg><span>{t(s.hold)}</span></div>}
    <Print />
  </>;
}
/** The picture itself, copied off the screen the moment the shutter goes. Nothing is stored. */
function Print() {
  const [shot, setShot] = useState<{ url: string; ok: boolean; id: number } | null>(null), [flash, setFlash] = useState(0);
  useEffect(() => {
    let gone: ReturnType<typeof setTimeout> | undefined; const take = (e: Event) => { const ok = !!(e as CustomEvent<{ ok: boolean }>).detail?.ok; setFlash(n => n + 1); if (!ok) return; queueMicrotask(() => { const c = document.querySelector<HTMLCanvasElement>('[data-engine="kanpurverse"] canvas'); if (!c) return; const p = document.createElement("canvas"), w = 420, h = 280, k = Math.min(c.width / w, c.height / h) * 0.86; p.width = w; p.height = h; p.getContext("2d")!.drawImage(c, (c.width - w * k) / 2, (c.height - h * k) / 2, w * k, h * k, 0, 0, w, h); setShot({ url: p.toDataURL("image/jpeg", 0.86), ok, id: Date.now() }); clearTimeout(gone); gone = setTimeout(() => setShot(null), 4200); }); };
    window.addEventListener("kv:photo", take); return () => { window.removeEventListener("kv:photo", take); clearTimeout(gone); };
  }, []);
  // eslint-disable-next-line @next/next/no-img-element
  return <>{flash > 0 && <div key={flash} className="h-flash" />}{shot && <div key={shot.id} className="h-print"><img src={shot.url} alt="" /><span>Kanpur · {new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span></div>}</>;
}
