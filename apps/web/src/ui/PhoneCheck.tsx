"use client";
/**
 * A test drive for a phone that nobody here has in hand. Open /play?check on it, tap once, and a minute later a card says how it went: she
 * runs up the street by herself while every picture is timed, then three touches and a tune are asked for. It plays a story of its own that
 * is never saved, so a game kept on the phone stays as it is.
 */
import { useEffect, useRef, useState } from "react";
import { unlock, note } from "../audio/bus";
import { readDevice } from "../game/deviceTier";
import { preloadGameEngine } from "../game/engineLoader";
import { picture } from "../game/graphics";
import { camYaw, input } from "../game/input";
import { runtime } from "../game/playerStatus";
import { net } from "../net/client";
import { useSay } from "./say";
import { useStore } from "../state/store";
import { canFill, goBig, isApp } from "./phone";

type Step = "hello" | "load" | "run" | "walk" | "look" | "hit" | "tune" | "card";
/** Seconds of play that are timed, and how long a finger is waited for. */
const RUN = 40, WAIT = 20;
export interface Pace { /** Pictures a second, on the whole and in the worst twentieth. */ fps: number; low: number; /** Longest stop (ms), and stops of more than a tenth of a second. */ worst: number; stops: number; /** The usual time between two pictures (ms). */ usual: number }
/** What a list of gaps between pictures (ms) amounts to. */
export function paceOf(gaps: number[]): Pace {
  if (gaps.length < 2) return { fps: 0, low: 0, worst: 0, stops: 0, usual: 0 }; const s = [...gaps].sort((a, b) => a - b), sum = s.reduce((a, b) => a + b, 0), tail = s.slice(Math.floor(s.length * 0.95)), slow = tail.reduce((a, b) => a + b, 0) / tail.length;
  return { fps: (s.length * 1000) / sum, low: 1000 / slow, worst: s[s.length - 1], stops: gaps.filter(g => g > 100).length, usual: s[Math.floor(s.length / 2)] };
}
export type Verdict = "good" | "fair" | "slow";
/** Thirty even pictures a second are a game that can be played; under twenty-four it is work. */
export const verdictOf = (p: Pace): Verdict => (p.fps >= 48 && p.stops <= 6 ? "good" : p.fps >= 26 ? "fair" : "slow");
/** The make of the phone, as far as its browser will say. */
export async function whichPhone(ua = navigator.userAgent): Promise<string> {
  const nav = navigator as Navigator & { userAgentData?: { getHighEntropyValues?: (k: string[]) => Promise<{ model?: string; platform?: string; platformVersion?: string }> } }; const apple = /(iPhone|iPad|iPod).*? OS (\d+[_\d]*)/.exec(ua); if (apple) return `${apple[1]}, iOS ${apple[2].replace(/_/g, ".")}`;
  try { const h = await nav.userAgentData?.getHighEntropyValues?.(["model", "platformVersion"]); if (h?.model) return `${h.model}, ${h.platform ?? "Android"} ${h.platformVersion ?? ""}`.trim(); } catch { /* it would rather not say */ }
  const droid = /Android (\d+[.\d]*); ([^;)]+)/.exec(ua); return droid ? `${droid[2]}, Android ${droid[1]}` : /Macintosh/.test(ua) ? (navigator.maxTouchPoints > 1 ? "iPad" : "Mac") : /Windows/.test(ua) ? "Windows" : "?";
}
const press = (code: string, on: boolean) => window.dispatchEvent(new KeyboardEvent(on ? "keydown" : "keyup", { code, bubbles: true }));

export function PhoneCheck() {
  const say = useSay(), chosen = useStore(s => s.settings.langChosen), t = (en: string, hi: string) => (chosen ? say(en, hi) : en), [step, setStep] = useState<Step>("hello"), [left, setLeft] = useState(RUN), [card, setCard] = useState<{ lines: [string, string][]; verdict: Verdict | "broken"; text: string } | null>(null), [told, setTold] = useState("");
  const log = useRef({ from: 0, boot: 0, gaps: [] as number[], errors: [] as string[], lost: 0, did: {} as Record<string, boolean>, heard: null as boolean | null, began: "", ended: "" }), device = useRef<ReturnType<typeof readDevice> | null>(null);
  useEffect(() => { // whatever goes wrong is written down
    device.current = readDevice(); const L = log.current, bad = (m: string) => { if (L.errors.length < 4 && !L.errors.includes(m)) L.errors.push(m.slice(0, 140)); }, err = (e: ErrorEvent) => bad(String(e.message || e.error)), rej = (e: PromiseRejectionEvent) => bad(String((e.reason as Error)?.message ?? e.reason)), lost = () => { L.lost++; };
    window.addEventListener("error", err); window.addEventListener("unhandledrejection", rej); document.addEventListener("webglcontextlost", lost, true); return () => { window.removeEventListener("error", err); window.removeEventListener("unhandledrejection", rej); document.removeEventListener("webglcontextlost", lost, true); };
  }, []);
  const sharp = () => { const c = document.querySelector("canvas"), s = useStore.getState().settings; return `${s.quality} ${c ? `${Math.round(c.width * picture.scale)}×${Math.round(c.height * picture.scale)}` : ""}`; };
  const start = () => { unlock(); goBig(); runtime.trial = true; const L = log.current, s = useStore.getState(); L.from = performance.now(); preloadGameEngine(); s.set({ screen: "loading", errorText: undefined, loadStage: "engine" }); net.newGame(); setStep("load"); };
  useEffect(() => { // until the curtain is up
    if (step !== "load") return; const i = setInterval(() => { const s = useStore.getState(), L = log.current; if (s.screen === "error" || performance.now() - L.from > 150000) { L.errors.push(s.errorText ?? "did not start in 150 s"); setStep("card"); } else if (s.screen === "play" && s.worldReady) { L.boot = (performance.now() - L.from) / 1000; L.began = sharp(); setStep("run"); } }, 200); return () => clearInterval(i);
  }, [step]);
  useEffect(() => { // she looks about, runs, and looks about again
    if (step !== "run") return; const L = log.current, from = performance.now(); let last = 0, id = 0, running = false; const go = (on: boolean) => { if (on === running) return; running = on; press("KeyW", on); press("ShiftLeft", on); };
    const frame = (now: number) => { const at = (performance.now() - from) / 1000; if (last && document.visibilityState === "visible") L.gaps.push(now - last); const dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now; go(at > 8 && at < 30); if (at < 8 || at > 30) camYaw.v += dt * 0.55; else if (at > 18 && at < 20) camYaw.v += dt * 0.5; setLeft(Math.max(0, Math.ceil(RUN - at))); if (at < RUN) id = requestAnimationFrame(frame); else { go(false); L.ended = sharp(); setStep(device.current?.touch ? "walk" : "tune"); } };
    id = requestAnimationFrame(frame); return () => { cancelAnimationFrame(id); go(false); };
  }, [step]);
  useEffect(() => { // the thumbs
    const next: Partial<Record<Step, Step>> = { walk: "look", look: "hit", hit: "tune" }, to = next[step]; if (!to) return; const L = log.current, from = performance.now(), yaw = camYaw.v; const i = setInterval(() => { const J = input.touch.joy, ok = step === "walk" ? Math.hypot(J.x, J.y) > 0.4 : step === "look" ? Math.abs(camYaw.v - yaw) > 0.35 : input.touchFire; if (!ok && performance.now() - from < WAIT * 1000) return; L.did[step] = ok; clearInterval(i); setTimeout(() => setStep(to), ok ? 500 : 0); }, 60); return () => clearInterval(i);
  }, [step]);
  const tune = () => { unlock(); [262, 294, 330, 392, 330, 392, 523].forEach((f, i) => note(f, 0.34, "triangle", 0.34, f, i * 0.26)); };
  useEffect(() => { if (step === "tune") { const h = setTimeout(tune, 400); return () => clearTimeout(h); } }, [step]);
  useEffect(() => { // the card
    if (step !== "card") return; let on = true; void whichPhone().then(phone => { if (!on) return; const L = log.current, p = paceOf(L.gaps), d = device.current!, verdict: Verdict | "broken" = L.boot ? verdictOf(p) : "broken", yes = (v: boolean | null | undefined) => (v === true ? "✓" : v === false ? "✗" : "–"), even = p.usual > 30 && p.usual < 36 ? " (30 Hz)" : "";
      const lines: [string, string][] = [["Phone", phone], ["Graphics chip", d.gpu || "none"], ["Screen", `${screen.width}×${screen.height} @${devicePixelRatio}`], ["Browser", isApp() ? "home screen app" : canFill() ? "full screen possible" : "no full screen"], ["Ready to play in", L.boot ? `${L.boot.toFixed(1)} s` : "did not start"], ["Pictures a second", `${p.fps.toFixed(0)}, worst moments ${p.low.toFixed(0)}${even}`], ["Longest stop", `${(p.worst / 1000).toFixed(2)} s, ${p.stops} over 0.1 s`], ["Drawn at", L.began === L.ended ? L.ended : `${L.began} → ${L.ended}`], ["Walk · look · strike", d.touch ? `${yes(L.did.walk)} ${yes(L.did.look)} ${yes(L.did.hit)}` : "no touch screen"], ["Sound", yes(L.heard)], ["Faults", [...L.errors, ...(L.lost ? [`graphics lost ${L.lost}×`] : [])].join(" | ") || "none"]];
      setCard({ lines, verdict, text: `Kanpur Chronicles phone check: ${verdict}\n` + lines.map(([a, b]) => `${a}: ${b}`).join("\n") }); }); return () => { on = false; };
  }, [step]);
  const send = async () => { if (!card) return; const nav = navigator as Navigator & { share?: (d: { text: string }) => Promise<void> }; try { if (nav.share) await nav.share({ text: card.text }); else { await navigator.clipboard.writeText(card.text); setTold(t("Copied", "कॉपी हो गया")); } } catch { /* she thought better of it */ } };
  const ask: Partial<Record<Step, string>> = { load: t("Building the city…", "शहर बन रहा है…"), run: t(`Hands off, she runs by herself. ${left} s`, `हाथ मत लगाओ, वो ख़ुद दौड़ेगी। ${left} से.`), walk: t("Left side: push your thumb upwards so she walks.", "बायीं तरफ़: अंगूठा ऊपर खिसकाओ, वो चलेगी।"), look: t("Right side: drag your thumb to look around.", "दायीं तरफ़: अंगूठा घसीटो, चारों ओर देखो।"), hit: t("Press the big red button.", "बड़ा लाल बटन दबाओ।") };
  const head = { good: t("Runs well on this phone", "इस फ़ोन पर बढ़िया चलता है"), fair: t("Runs on this phone, though not at its smoothest", "इस फ़ोन पर चलता है, पर पूरा स्मूथ नहीं"), slow: t("Too slow on this phone", "इस फ़ोन पर बहुत धीमा है"), broken: t("Did not start on this phone", "इस फ़ोन पर चालू नहीं हुआ") };
  return <div className={"pc " + step}><style>{CSS}</style>
    {step === "hello" && <div className="pc-box"><h2>{t("Phone check", "फ़ोन की जाँच")}</h2><p>{t("One minute. Turn the phone sideways and the sound on, tap, and watch. Your saved game is not touched.", "एक मिनट लगेगा। फ़ोन आड़ा करो, आवाज़ खोलो, टैप करो और देखो। आपका सेव गेम जैसा है वैसा रहेगा।")}</p><button className="btn btn-accent" onClick={start}>{t("Start the check", "जाँच शुरू करो")}</button></div>}
    {ask[step] && <div className="pc-say">{ask[step]}</div>}
    {step === "tune" && <div className="pc-box"><h2>{t("Do you hear a tune?", "क्या धुन सुनाई दी?")}</h2><div className="pc-row"><button className="btn btn-accent" onClick={() => { log.current.heard = true; setStep("card"); }}>{t("Yes", "हाँ")}</button><button className="btn" onClick={() => { log.current.heard = false; setStep("card"); }}>{t("No", "नहीं")}</button><button className="btn" onClick={tune}>{t("Again", "फिर से")}</button></div></div>}
    {step === "card" && card && <div className={"pc-box pc-card " + card.verdict}><h2>{head[card.verdict]}</h2><dl>{card.lines.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl><div className="pc-row"><button className="btn btn-accent" onClick={() => void send()}>{told || t("Send this card", "ये कार्ड भेजो")}</button><button className="btn" onClick={() => { window.location.href = "/play"; }}>{t("Play the game", "गेम खेलो")}</button></div></div>}
  </div>;
}
const CSS = `.pc { position: fixed; inset: 0; z-index: 90; pointer-events: none; display: flex; align-items: center; justify-content: center; color: #f7ecd2; } .pc.hello, .pc.tune, .pc.card { background: #070a09c9; pointer-events: auto; } .pc.hello { background: #0a0e0d; }
.pc-box { pointer-events: auto; max-width: min(92vw, 640px); max-height: 96vh; overflow: auto; padding: 18px 24px; border-radius: 18px; background: #14201ef2; border: 1px solid #ffe3a03d; text-align: center; } .pc-box h2 { margin: 0 0 10px; font-size: 22px; } .pc-box p { margin: 0 0 16px; font-size: 16px; line-height: 1.45; }
.pc-say { position: absolute; top: max(14px, env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); max-width: 60vw; padding: 9px 18px; border-radius: 999px; background: #14201eeb; border: 1px solid #ffe3a066; font-size: 15px; font-weight: 700; text-align: center; } .pc-row { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; }
.pc-card h2 { font-size: 20px; } .pc-card.good h2 { color: #9fd88a; } .pc-card.fair h2 { color: #ffd36b; } .pc-card.slow h2, .pc-card.broken h2 { color: #ff9b85; } .pc-card dl { margin: 0 0 12px; display: grid; grid-template-columns: 1fr 1fr; gap: 3px 22px; text-align: left; font-size: 13px; } .pc-card dl div { display: flex; justify-content: space-between; gap: 12px; border-bottom: 1px solid #ffffff17; padding: 3px 0; } .pc-card dt { opacity: .7; white-space: nowrap; } .pc-card dd { margin: 0; text-align: right; overflow-wrap: anywhere; } @media (max-width: 560px) { .pc-card dl { grid-template-columns: 1fr; } }`;
