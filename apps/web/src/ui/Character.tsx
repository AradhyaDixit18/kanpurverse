"use client";
/**
 * Who you play and how they look. The person stands in the street behind the menu and changes as you choose: drag to turn them, close-up for face
 * and hair, full length for clothes. The outfit is the same `game.outfit` the game, the shops and the save use.
 */
import { useEffect, useRef, useState } from "react";
import { isValidName, sanitizeOutfit, wardrobeFor, type Appearance, type AnimState, type Outfit } from "@kanpurverse/shared";
import { SKIN, HAIR_COLORS } from "../game/avatarPalette";
import { readSoloSave, writeSoloSave } from "../state/soloSave";
import { useStore, PROTAGONIST_LOOK } from "../state/store";
import { useDressing } from "./dressing";
import { sfx } from "../audio/sfx";

const POSES: [AnimState, string, string][] = [["idle", "Stand", "खड़े"], ["highfive", "Namaste", "नमस्ते"], ["laugh", "Laugh", "हँसी"], ["dance", "Dance", "नाच"]];
/** Hair styles offered, by the number the save keeps. */
const HAIR: Record<"f" | "m", [number, string, string][]> = { f: [[5, "Plait", "चोटी"], [4, "Open", "खुले"], [3, "Bun", "जूड़ा"]], m: [[1, "Side parting", "माँग"], [0, "Short", "छोटे"], [3, "With beard", "दाढ़ी"]] };
const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");

export function CharacterPage({ onDone }: { onDone: () => void }) {
  const s = useStore(), t = (en: string, hi: string) => s.settings.lang === "english" ? en : hi;
  const [saved] = useState(() => readSoloSave()), game = saved?.game ?? s.game;
  const [a, setA] = useState<Appearance>(s.appearance), [outfit, setOutfit] = useState<Outfit>(() => sanitizeOutfit(game, game.outfit)), [name, setName] = useState(s.name), [err, setErr] = useState("");
  const { anim, close } = useDressing();
  useEffect(() => { useDressing.setState({ on: { look: a, outfit } }); }, [a, outfit]);
  useEffect(() => { useDressing.setState({ anim: "idle", close: false, turn: 0 }); return () => useDressing.setState({ on: null, anim: "idle", close: false, turn: 0 }); }, []);
  const look = (p: Partial<Appearance>, near = true) => { setA({ ...a, ...p }); useDressing.setState({ close: near }); sfx.ui(); };
  const wear = (p: Partial<Outfit>) => { setOutfit({ ...outfit, ...p }); useDressing.setState({ close: false }); sfx.ui(); };
  const save = () => { const v = isValidName(name.trim()); if (!v.ok) { setErr(v.reason!); sfx.error(); return; } const o = sanitizeOutfit(game, outfit); s.set({ appearance: a, name: name.trim(), game: { ...s.game, outfit: o } }); s.saveLocal(); if (saved) writeSoloSave({ ...saved, game: { ...saved.game, outfit: o } }); sfx.ui(); onDone(); };
  const random = () => { const r = (n: number) => Math.floor(Math.random() * n); look({ skin: r(6), hair: HAIR[a.body][r(3)][0], hairColor: r(5) }); };
  const drag = useRef<number | null>(null), him = a.body === "m";
  const Colours = ({ label, k, list }: { label: string; k: "skin" | "hairColor"; list: number[] }) => <div className="opt"><span>{label}</span><div className="swatches">{list.map((c, i) => <button key={c} type="button" aria-label={`${label} ${i + 1}`} aria-pressed={a[k] === i} className={`sw ${a[k] === i ? "on" : ""}`} style={{ background: hex(c) }} onClick={() => look({ [k]: i })} />)}</div></div>;
  return <>
    <div className="m3-turn" onPointerDown={e => { drag.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={e => { if (drag.current === null) return; const dx = e.clientX - drag.current; drag.current = e.clientX; useDressing.setState(d => ({ turn: d.turn + dx * 0.011 })); }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} />
    <div className="m3-poses"><button className={close ? "on" : ""} onClick={() => useDressing.setState({ close: !close })}>{close ? t("Full length", "पूरा") : t("Close-up", "क़रीब से")}</button>{POSES.map(([k, en, hi]) => <button key={k} className={anim === k ? "on" : ""} onClick={() => useDressing.setState({ anim: k })}>{t(en, hi)}</button>)}</div>
    <div className="m3-side dress"><div className="m3-panel">
      <h2>{him ? t("Kartik Tommy", "कार्तिक टॉमी") : t("Kanupriya Tommy", "कनुप्रिया टॉमी")}</h2>
      <p className="bio">{him ? t("27, her elder brother. Ran the booking counter at Ghantaghar and knows every mechanic and shortcut. The story still speaks to Kanupriya.", "27, कनुप्रिया का बड़ा भाई। घंटाघर पर बुकिंग काउंटर चलाता था, हर मिस्त्री और शॉर्टकट जानता है। कहानी के संवाद कनुप्रिया के हिसाब से हैं।") : t("24, from Parmat Ghat. A video journalist back from Delhi after four years, who never lets go of a story.", "24, परमट घाट की। चार साल बाद दिल्ली से लौटी वीडियो पत्रकार, जो कहानी का पीछा नहीं छोड़ती।")}</p>
      <div className="opt"><span>{t("Play as", "कौन खेलोगे")}</span><div className="swatches"><button className={`sw wide ${him ? "" : "on"}`} onClick={() => look({ body: "f", hair: 5 }, false)}>{t("Kanupriya", "कनुप्रिया")}</button><button className={`sw wide ${him ? "on" : ""}`} onClick={() => look({ body: "m", hair: 1 }, false)}>{t("Kartik", "कार्तिक")}</button><button className="sw wide" onClick={() => { setA(PROTAGONIST_LOOK); setOutfit(sanitizeOutfit(game, {})); sfx.ui(); }}>{t("Signature look", "असली रूप")}</button><button className="sw wide" onClick={random}>{t("Surprise me", "कुछ भी")}</button></div></div>
      <Colours label={t("Skin", "त्वचा")} k="skin" list={SKIN} />
      <div className="opt"><span>{t("Hair", "बाल")}</span><div className="swatches">{HAIR[a.body].map(([i, en, hi]) => <button key={i} type="button" aria-pressed={a.hair === i} className={`sw wide ${a.hair === i ? "on" : ""}`} onClick={() => look({ hair: i })}>{t(en, hi)}</button>)}</div></div>
      <Colours label={t("Hair colour", "बालों का रंग")} k="hairColor" list={HAIR_COLORS} />
      {(["top", "bottom", "shoes", "acc"] as const).map(slot => <div key={slot} className="opt"><span>{({ top: t("Top", "ऊपर"), bottom: t("Bottom", "नीचे"), shoes: t("Shoes", "जूते"), acc: t("Accessory", "एक्सेसरी") })[slot]}</span><div className="swatches">
        {slot === "acc" && <button type="button" className={`sw wide ${!outfit.acc ? "on" : ""}`} onClick={() => wear({ acc: undefined })}>{t("None", "कुछ नहीं")}</button>}
        {wardrobeFor(game, slot).map(it => <button key={it.id} type="button" className={`sw wide ${outfit[slot] === it.id ? "on" : ""}`} style={{ borderBottom: `3px solid ${hex(it.clothing!.color)}` }} onClick={() => wear({ [slot]: it.id })}>{him ? t(it.name.replace(/kurti/i, "shirt"), it.nameHi.replace("कुर्ती", "शर्ट")) : t(it.name, it.nameHi)}</button>)}</div></div>)}
      <p className="muted small">{t("These are the clothes you own. Rangrez Fashion House, inside Z Square, sells more.", "ये अलमारी के कपड़े हैं। ज़ेड स्क्वायर के अंदर रंगरेज़ फ़ैशन हाउस में और मिलेंगे।")}</p>
      <label className="field"><span>{t("Name on your save (3 to 16 letters or digits)", "सेव का नाम (3 से 16 अक्षर या अंक)")}</span><input value={name} onChange={e => { setName(e.target.value); setErr(""); }} maxLength={16} placeholder="Kanupriya" /></label>{err && <div className="err">{err}</div>}
      <div className="row"><button className="btn btn-accent" onClick={save}>{t("Save", "सेव करो")}</button><button className="btn" onClick={() => { sfx.back(); onDone(); }}>{t("Back", "वापस")}</button></div>
    </div></div>
  </>;
}
