"use client";
/** Ticket window of Kanpur Metro: the Orange Line drawn as a strip map. Pick a station, pay the fare, ride. */
import { useEffect, useState } from "react";
import { metroStops } from "../game/refs";
import { city } from "../game/tileYard";
import { useStore } from "../state/store";
import { net } from "../net/client";
import { sfx } from "../audio/sfx";

/** Ten rupees, and five more for every two stations. */
export const metroFare = (from: number, to: number) => 10 + 5 * Math.floor(Math.max(0, Math.abs(to - from) - 1) / 2);
const ORANGE = "#e8701c";
export function MetroPanel() {
  const at = useStore(s => s.metro), en = useStore(s => s.settings.lang === "english"), coins = useStore(s => s.profile?.coins ?? 0), [ride, setRide] = useState<{ to: number; done: number } | null>(null), t = (e: string, h: string) => (en ? e : h);
  const here = metroStops.findIndex(s => s.id === at), close = () => { sfx.back(); useStore.getState().set({ metro: undefined }); };
  useEffect(() => { if (here < 0 || ride) return; const k = (e: KeyboardEvent) => { if (e.code === "Escape") { e.stopImmediatePropagation(); close(); } }; window.addEventListener("keydown", k, true); return () => window.removeEventListener("keydown", k, true); }, [here, ride]);
  useEffect(() => {
    if (!ride || here < 0) return; const from = performance.now(), long = 2800 + 420 * Math.abs(ride.to - here), stop = metroStops[ride.to]; let out = false;
    const timer = setInterval(() => {
      const gone = performance.now() - from, k = Math.min(1, gone / long); setRide({ to: ride.to, done: k * k * (3 - 2 * k) });
      if (!out && gone > 900) { out = true; net.travel(stop.p, metroFare(here, ride.to)); } // she is moved while the tunnel is dark, so the streets are up when she steps out
      if (k < 1 || (city.yard && !city.yard.settled && gone < long + 5000)) return; clearInterval(timer);
      useStore.getState().set({ metro: undefined, notice: { text: t(stop.name, stop.nameHi), sub: t("Kanpur Metro · Orange Line", "कानपुर मेट्रो · ऑरेंज लाइन"), at: Date.now() } }); setRide(null);
    }, 40); return () => clearInterval(timer);
  }, [ride?.to, here]); // eslint-disable-line react-hooks/exhaustive-deps
  if (here < 0) return null; const n = metroStops.length, train = ride ? here + (ride.to - here) * ride.done : here;
  return <div role="dialog" aria-label={t("Kanpur Metro", "कानपुर मेट्रो")} style={{ position: "fixed", inset: 0, zIndex: 60, display: "grid", placeItems: "center", background: ride ? "rgb(6,7,10)" : "rgba(6,7,10,.62)", transition: "background .5s", pointerEvents: "auto" }}>
    <div style={{ width: "min(560px, 94vw)", maxHeight: "88vh", overflow: "auto", background: "#14171c", border: "1px solid #2b3038", borderTop: `4px solid ${ORANGE}`, borderRadius: 14, padding: "18px 20px", color: "#f4f2ec" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "start", gap: 12 }}><div><small style={{ color: ORANGE, letterSpacing: 1 }}>{t("ORANGE LINE", "ऑरेंज लाइन")}</small><h2 style={{ margin: "2px 0 0" }}>{ride ? t(`Next: ${metroStops[Math.round(train)].name}`, `अगला स्टेशन: ${metroStops[Math.round(train)].nameHi}`) : t(metroStops[here].name, metroStops[here].nameHi)}</h2></div>{!ride && <div>₹{coins.toLocaleString("en-IN")} <button className="btn-ghost" onClick={close} aria-label={t("Close", "बंद")}>✕</button></div>}</header>
      <ol style={{ listStyle: "none", margin: "14px 0 0", padding: 0, position: "relative" }}>
        <span aria-hidden style={{ position: "absolute", left: 10, top: 18, bottom: 18, width: 5, borderRadius: 3, background: ORANGE }} /><span aria-hidden style={{ position: "absolute", left: 3, top: `calc(${((train + 0.5) / n) * 100}% - 13px)`, width: 19, height: 26, borderRadius: 5, background: "#e9edf0", border: `3px solid ${ORANGE}`, zIndex: 2 }} />
        {metroStops.map((s, i) => { const fare = metroFare(here, i), own = i === here; return <li key={s.id} style={{ height: 44, display: "flex", alignItems: "center", gap: 14, paddingLeft: 34, position: "relative" }}><span aria-hidden style={{ position: "absolute", left: 7, width: 11, height: 11, borderRadius: 9, background: "#14171c", border: "3px solid #f4f2ec" }} />
          <span style={{ flex: 1 }}><b>{t(s.name, s.nameHi)}</b> <small style={{ color: "#9aa1ab" }}>{en ? s.nameHi : s.name}</small></span>{own ? <small style={{ color: ORANGE }}>{t("You are here", "आप यहाँ हैं")}</small> : !ride && <button className="btn-sm accent" disabled={coins < fare} onClick={() => { sfx.coin(); setRide({ to: i, done: 0 }); }}>₹{fare}</button>}</li>; })}
      </ol>
      {!ride && <p className="muted small" style={{ marginBottom: 0 }}>{t("Esc to leave", "Esc से बाहर")}</p>}
    </div>
  </div>;
}
