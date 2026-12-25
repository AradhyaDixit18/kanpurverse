"use client";
/**
 * Playing with two thumbs. The left thumb gets a stick wherever it lands (push past the rim to run, sideways to steer); the right thumb looks
 * around anywhere else on the screen, even while it holds a button. Buttons change with what she is doing: fighting, driving, near a door.
 */
import { useEffect, useRef, useState, type PointerEvent as P, type ReactNode } from "react";
import { item } from "@kanpurverse/shared";
import { useStore } from "../state/store";
import { input, touchPress } from "../game/input";
import { playerMotion } from "../game/refs";
import { RANGED, styleOf } from "../game/playerCombat";
import { stage } from "../game/stage";
import { buzz } from "./phone";
import { weaponIcon } from "./modelIcon";
import { Pic } from "./Pic";

const I: Record<string, string> = {
  fist: "M7 12q0-3 2.500-3 2 0 2.200 2 .3-3 2.800-3 2.500 0 2.800 3 .5-2 2.500-2 2.400 0 2.400 3v2q2-.6 2.400 1.400 0 5.600-3.800 8.600-2.400 1.800-6 1.800-5.500 0-7.800-4.800-1.200-2.600 0-9Z", guard: "M16 4l10 4v8q0 8-10 13Q6 24 6 16V8Z", aim: "M15 3h2v6h-2ZM15 23h2v6h-2ZM3 15h6v2H3ZM23 15h6v2h-6ZM16 13.500a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5Z", jump: "M16 5l9 10h-5v5h-8v-5H7ZM8 24h16v3H8Z",
  sneak: "M11 5a3 3 0 1 1 6 0 3 3 0 0 1-6 0ZM9 11l8-1 4 5 5 1-.500 2.500-6.500-1.200-2-2.500-1.500 4 5 3.200v6h-3v-4.500L13 21l-4 7-2.800-1.500 4.300-8 .800-4-2.300.7-1 4L5.200 18l1.300-5.800Z", swap: "M8 9h13l-3-3 2-2 6.500 6.500L20 17l-2-2 3-3H8ZM24 23H11l3 3-2 2-6.500-6.500L12 15l2 2-3 3h13Z",
  gas: "M10 4h12l2 24H8Z", brake: "M7 9h18v14H7Z", hand: "M16 4a12 12 0 1 1 0 24 12 12 0 0 1 0-24Zm0 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12.500 10H17a4 4 0 0 1 0 8h-1.500v4h-3Zm3 2.800v2.500H17a1.250 1.250 0 0 0 0-2.500Z", horn: "M5 13h5l9-6v18l-9-6H5ZM21.500 11q4 5 0 10ZM24 8q6.500 8 0 16l-1.500-1.500q5-6.500 0-13Z", eye: "M16 8q9 0 13 8-4 8-13 8T3 16q4-8 13-8Zm0 3.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9Z", lamp: "M14 7q8 1 8 9t-8 9q-6-9 0-18ZM11 9l-7-2M10 16H3M11 23l-7 2",
  radio: "M12 23.500a3.500 3.500 0 1 1-2-3.160V8l14-3v15.500a3.500 3.500 0 1 1-2-3.160V10.600l-10 2.200Z",
  menu: "M6 8h20v3H6ZM6 14.500h20v3H6ZM6 21h20v3H6Z", map: "M4 8l8-3 8 3 8-3v19l-8 3-8-3-8 3Zm8-.500v14.500l8 3V10.500Z",
};
const Icon = ({ n }: { n: string }) => <svg viewBox="0 0 32 32" aria-hidden><path d={I[n]} fill="currentColor" stroke={n === "lamp" ? "currentColor" : "none"} strokeWidth="2" /></svg>;
/** Turning a drag into looking about: gentle for small moves, quick for a flick. */
const look = (dx: number, dy: number) => { const k = 2.1 * (1 + Math.min(1.1, Math.hypot(dx, dy) / 26)); input.look.dx += dx * k; input.look.dy += dy * k; };
function Hold({ icon, label, cls = "", down, up, children }: { icon?: string; label: string; cls?: string; down: () => void; up?: () => void; children?: ReactNode }) {
  const at = useRef<{ x: number; y: number } | null>(null), end = () => { if (!at.current) return; at.current = null; up?.(); }; useEffect(() => () => { if (at.current) up?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <button type="button" aria-label={label} className={"t-btn " + cls} onPointerDown={e => { e.preventDefault(); e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); at.current = { x: e.clientX, y: e.clientY }; buzz(); down(); }} onPointerMove={e => { const a = at.current; if (!a) return; look(e.clientX - a.x, e.clientY - a.y); at.current = { x: e.clientX, y: e.clientY }; }} onPointerUp={end} onPointerCancel={end} onContextMenu={e => e.preventDefault()}>{icon ? <Icon n={icon} /> : null}{children}</button>;
}
export function Touch({ onPause, onMap, onWheel }: { onPause: () => void; onMap: () => void; onWheel: () => void }) {
  const driving = useStore(s => !!s.inVehicle && s.seat === "driver"), riding = useStore(s => !!s.inVehicle), nearby = useStore(s => s.nearby), equipped = useStore(s => s.game.equipped), armed = useStore(s => s.game.weapons.length > 0), en = useStore(s => s.settings.lang === "english"), t = (e: string, h: string) => (en ? e : h), ride = useStore(s => (s.inVehicle ? s.vehicles[s.inVehicle]?.kind : undefined)), flies = ride === "khatola", boosts = flies || ride === "rocketauto" || ride === "supercar", fires = !!equipped && !!item(equipped)?.weapon?.drive;
  const base = useRef<HTMLDivElement>(null), knob = useRef<HTMLDivElement>(null), stick = useRef<{ id: number; x: number; y: number } | null>(null), eye = useRef<{ id: number; x: number; y: number } | null>(null), [aim, setAim] = useState(false), [low, setLow] = useState(false), shoots = RANGED.has(styleOf(equipped));
  useEffect(() => { input.touch.pedals = driving; return () => { input.touch.pedals = false; input.touch.gas = input.touch.brake = 0; }; }, [driving]);
  useEffect(() => { input.touchAim = aim && !riding; return () => { input.touchAim = false; }; }, [aim, riding]); useEffect(() => { setAim(false); }, [equipped, riding]); useEffect(() => { const i = setInterval(() => setLow((playerMotion.low ?? 0) > 0.5), 250); return () => clearInterval(i); }, []);
  const [lens, setLens] = useState(false); useEffect(() => { const i = setInterval(() => setLens(!!stage.finder?.on), 120); return () => { clearInterval(i); input.touch.use = false; }; }, []);
  const letGo = () => { stick.current = null; input.touch.joy.x = input.touch.joy.y = 0; input.touch.sprint = false; base.current?.classList.remove("on", "run"); if (knob.current) knob.current.style.transform = ""; };
  useEffect(() => letGo, []);
  const moveStick = (e: P) => { const s = stick.current; if (!s || e.pointerId !== s.id) return; const R = 54; let x = (e.clientX - s.x) / R, y = (e.clientY - s.y) / R; const l = Math.hypot(x, y), run = !riding && l > 1.45 && y < -0.7; if (l > 1) { x /= l; y /= l; } if (knob.current) knob.current.style.transform = `translate(${x * 38}px,${y * 38}px)`; const dead = l < 0.12 ? 0 : 1; input.touch.joy.x = x * dead; input.touch.joy.y = driving ? 0 : y * dead; if (run !== input.touch.sprint) { input.touch.sprint = run; base.current?.classList.toggle("run", run); if (run) buzz(12); } };
  return <div className={"h-touch" + (riding ? " riding" : "")}>
    <div className="t-move" onPointerDown={e => { if (stick.current) return; e.currentTarget.setPointerCapture(e.pointerId); stick.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; const b = base.current; if (b) { b.style.left = e.clientX + "px"; b.style.top = e.clientY + "px"; b.classList.add("on"); } }} onPointerMove={moveStick} onPointerUp={e => { if (stick.current?.id === e.pointerId) letGo(); }} onPointerCancel={e => { if (stick.current?.id === e.pointerId) letGo(); }} />
    <div className="t-look" onPointerDown={e => { if (eye.current) return; e.currentTarget.setPointerCapture(e.pointerId); eye.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; input.touch.lookActive = true; }} onPointerMove={e => { const s = eye.current; if (!s || s.id !== e.pointerId) return; look(e.clientX - s.x, e.clientY - s.y); s.x = e.clientX; s.y = e.clientY; }} onPointerUp={e => { if (eye.current?.id === e.pointerId) eye.current = null; }} onPointerCancel={e => { if (eye.current?.id === e.pointerId) eye.current = null; }} />
    <div ref={base} className="t-stick"><i /><div ref={knob} /></div>
    <div className="t-top"><Hold icon="map" label={t("Map", "नक्शा")} cls="s" down={() => undefined} up={onMap} /><Hold icon="menu" label={t("Pause", "रोको")} cls="s" down={() => undefined} up={onPause} /></div>
    {nearby && !(riding && (nearby.kind === "vehicle" || nearby.kind === "traffic")) && <button type="button" className="t-do" onPointerDown={e => { e.preventDefault(); e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); buzz(14); touchPress("KeyE"); input.touch.use = true; }} onPointerUp={() => { input.touch.use = false; }} onPointerCancel={() => { input.touch.use = false; }}>{nearby.label}{nearby.id === "stage" && stage.offer?.secs ? <small>{t("keep holding", "दबाए रखो")}</small> : null}</button>}
    {lens ? <div className="t-right"><Hold label={t("Take the picture", "फ़ोटो लो")} cls="xl shutter" down={() => touchPress("KeyK")} /><Hold label={t("Put it away", "कैमरा नीचे")} cls="b1" down={() => touchPress("KeyF")}>✕</Hold></div> : !riding ? <div className="t-right">
      <Hold icon={shoots ? undefined : "fist"} label={t("Strike", "वार")} cls="xl hot" down={() => { touchPress("KeyK"); input.touchFire = true; }} up={() => { input.touchFire = false; }}>{equipped && <Pic src={weaponIcon(equipped)} />}</Hold>
      <Hold icon={shoots ? "aim" : "guard"} label={shoots ? t("Aim", "निशाना") : t("Guard", "बचाव")} cls={"b1" + (aim ? " lit" : "")} down={() => (shoots ? setAim(v => !v) : setAim(true))} up={() => { if (!shoots) setAim(false); }} />
      <Hold icon="jump" label={t("Jump, climb", "कूदो, चढ़ो")} cls="b2" down={() => { touchPress("Space"); input.touch.jump = true; }} up={() => { input.touch.jump = false; }} />
      <Hold icon="sneak" label={t("Sneak", "दबे पाँव")} cls={"b3 s" + (low ? " lit" : "")} down={() => touchPress("KeyX")} />{armed && <Hold icon="swap" label={t("Weapons", "हथियार")} cls="b4 s" down={() => undefined} up={onWheel} />}</div>
    : <div className="t-right">
      {driving && <><Hold icon="gas" label={t("Go", "चलो")} cls="pedal gas" down={() => { input.touch.gas = 1; }} up={() => { input.touch.gas = 0; }} /><Hold icon="brake" label={t("Brake, reverse", "ब्रेक, पीछे")} cls="pedal brake" down={() => { input.touch.brake = 1; }} up={() => { input.touch.brake = 0; }} />
      <Hold icon="hand" label={t("Handbrake", "हैंडब्रेक")} cls="v1 s" down={() => { input.touch.jump = true; }} up={() => { input.touch.jump = false; }} /><Hold icon="horn" label={t("Horn", "हॉर्न")} cls="v2 s" down={() => touchPress("KeyH")} /><Hold icon="lamp" label={t("Headlamps", "हेडलाइट")} cls="v3 s" down={() => touchPress("KeyL")} /><Hold icon="radio" label={t("Radio", "रेडियो")} cls="v8 s" down={() => touchPress("KeyN")} /></>}
      <Hold icon="eye" label={t("Camera", "कैमरा")} cls="v4 s" down={() => touchPress("KeyC")} />{driving && fires && <Hold label={t("Fire", "गोली")} cls="v5 hot" down={() => { touchPress("KeyK"); input.touchFire = true; }} up={() => { input.touchFire = false; }}><Pic src={weaponIcon(equipped!)} /></Hold>}{driving && boosts && <Hold icon="jump" label={flies ? t("Down", "नीचे") : t("Boost", "बूस्ट")} cls={"v6" + (flies ? " flip" : "")} down={() => { input.touch.sprint = true; }} up={() => { input.touch.sprint = false; }} />}{driving && flies && <Hold icon="jump" label={t("Up", "ऊपर")} cls="v7" down={() => { input.touch.jump = true; }} up={() => { input.touch.jump = false; }} />}</div>}
    {riding && <button type="button" className="t-do out" onPointerDown={e => { e.preventDefault(); buzz(14); touchPress("KeyF"); }}>{t("Get out", "उतरो")}</button>}
  </div>;
}
