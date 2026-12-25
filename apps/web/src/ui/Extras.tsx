"use client";
/** Pages of the pause and start menus that are not about playing itself: cheat codes, achievements, the running counts, and saved games. */
import { useEffect, useMemo, useRef, useState } from "react";
import { CHEATS, enterCheat, knownCheats } from "../game/cheats";
import { factsNow, lately, TROPHIES, trophies, type Facts, type Won } from "../game/trophies";
import { newGameState, STORY_CHAPTERS, type GameState } from "@kanpurverse/shared";
import { activeSlot, readSlot, SLOTS, pickSlot as chooseSlot, wipeSlot } from "../state/soloSave";
import { useStore } from "../state/store";
import { sfx } from "../audio/sfx";

const useSay = () => { const en = useStore(s => s.settings.lang === "english"); return (e: string, h: string) => (en ? e : h); };
/** A box to type a code in, and the codes that have worked here before. */
export function CheatPanel() {
  const t = useSay(), [text, setText] = useState(""), [said, setSaid] = useState<{ ok: boolean; line: string } | null>(null), [known, setKnown] = useState<string[]>([]), box = useRef<HTMLInputElement>(null); useEffect(() => { setKnown(knownCheats()); if (!matchMedia("(pointer: coarse)").matches) box.current?.focus(); }, []);
  const go = (code: string) => { const c = enterCheat(code); setSaid(c ? { ok: true, line: `${t(c.name[1], c.name[0])}. ${t(c.what[1], c.what[0])}` } : { ok: false, line: t("That code does nothing.", "ये कोड नहीं चलता।") }); if (c) { setText(""); setKnown(knownCheats()); } };
  return <div className="x-cheats"><h2>{t("Cheat codes", "चीट कोड")}</h2><form onSubmit={e => { e.preventDefault(); go(text); }}><input ref={box} value={text} onChange={e => setText(e.target.value.toUpperCase())} maxLength={24} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} placeholder={t("Type a code", "कोड लिखो")} aria-label={t("Cheat code", "चीट कोड")} /><button className="btn btn-accent" type="submit">{t("Enter", "चलाओ")}</button></form>
    <p className={"x-said" + (said ? (said.ok ? " ok" : " no") : "")} role="status">{said?.line ?? t("While playing, press ` (the key left of 1) to type a code without opening this menu.", "खेलते-खेलते ` (1 के बाईं वाला बटन) दबाओ, कोड वहीं लिख सकते हो।")}</p>
    <ul>{CHEATS.map(c => { const has = known.includes(c.code); return <li key={c.code} className={has ? "known" : ""}><button disabled={!has} onClick={() => go(c.code)}><b>{has ? c.code : "• • • • • •"}</b><span>{has ? t(c.what[1], c.what[0]) : t(HINT[c.kind][1], HINT[c.kind][0])}</span></button></li>; })}</ul><p className="muted small">{t(`${known.length} of ${CHEATS.length} found. A code you have used once stays here, ready to press.`, `${CHEATS.length} में से ${known.length} मिले। एक बार चला हुआ कोड यहीं रहेगा, बस दबाओ।`)}</p></div>;
}
const HINT = { money: ["जेब भारी करने वाला", "Something for your pocket"], health: ["सेहत वाला", "Something for your health"], weapons: ["हथियारों वाला", "Something for a fight"], vehicle: ["पागल गाड़ी वाला", "Something crazy to drive"], police: ["पुलिस वाला", "Something about the police"], body: ["पैरों में पंख वाला", "Something for your feet"] } as const;
/** The same box while playing. */
export function QuickCheat({ close }: { close: () => void }) {
  const t = useSay(), [text, setText] = useState(""), box = useRef<HTMLInputElement>(null); useEffect(() => { if (document.pointerLockElement) document.exitPointerLock(); box.current?.focus(); }, []);
  return <form className="x-quick" onSubmit={e => { e.preventDefault(); if (text) enterCheat(text); close(); }} onKeyDown={e => { e.stopPropagation(); if (e.key === "Escape" || e.key === "`") { e.preventDefault(); close(); } }}><input ref={box} value={text} onChange={e => setText(e.target.value.toUpperCase().replace(/[^A-Z]/g, ""))} onBlur={close} maxLength={20} autoComplete="off" spellCheck={false} placeholder={t("Cheat code, then Enter", "चीट कोड, फिर Enter")} aria-label={t("Cheat code", "चीट कोड")} /></form>;
}

const CUP = "M-7-9H7V-7H11Q11 0 5 1.500 3.500 4.500 1.500 5V8H5V10H-5V8H-1.500V5Q-3.500 4.500-5 1.500-11 0-11-7H-7ZM-7-5H-9Q-8.500-1.500-5.800-.600-6.800-2.600-7-5ZM7-5Q6.800-2.600 5.800-.600 8.500-1.500 9-5Z", TIER = ["", "#cf8a4e", "#cdd3d8", "#f4c542"];
export function Cup({ tier, dim }: { tier: number; dim?: boolean }) { return <svg viewBox="-13 -12 26 25" aria-hidden><path d={CUP} fill={dim ? "#ffffff24" : TIER[tier]} stroke={dim ? "#ffffff30" : "#0007"} strokeWidth=".6" /></svg>; }
/** All achievements, the nearest ones first, with how far along each is. */
export function TrophyPanel({ facts }: { facts?: Facts }) {
  const t = useSay(), have = trophies(), f = facts ?? factsNow(), rows = useMemo(() => [...TROPHIES].sort((a, b) => { const x = have[a.id] ? 2 : a.at(f)[0] / a.at(f)[1], y = have[b.id] ? 2 : b.at(f)[0] / b.at(f)[1]; return y - x; }), [have, f]), got = TROPHIES.filter(q => have[q.id]).length;
  return <div className="x-trophies"><h2>{t("Achievements", "उपलब्धियाँ")} · {got}/{TROPHIES.length}</h2><ul>{rows.map(q => { const [a, b] = q.at(f), ok = !!have[q.id]; return <li key={q.id} className={ok ? "won" : ""}><Cup tier={q.tier} dim={!ok} /><div><b>{t(q.name[1], q.name[0])}</b><small>{t(q.how[1], q.how[0])}</small>{!ok && b > 1 && <u><i style={{ width: `${(100 * a) / b}%` }} /></u>}</div><em>{ok ? new Date(have[q.id]).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "2-digit" }) : b > 1 ? `${Math.floor(a).toLocaleString("en-IN")}/${b.toLocaleString("en-IN")}` : ""}</em></li>; })}</ul></div>;
}
const km = (m: number) => `${(m / 1000).toFixed(1)} km`, hours = (s: number) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h} h ${m} min` : `${m} min`; };
export function StatsPanel({ facts }: { facts?: Facts }) {
  const t = useSay(), f = facts ?? factsNow(), s = f.game.stats, rows: [string, string | number][] = [[t("Time played", "खेल का समय"), hours(f.playtime)], [t("Missions finished", "मिशन पूरे"), f.done.length], [t("On foot", "पैदल"), km(s.walked)], [t("At the wheel", "गाड़ी से"), km(s.driven)], [t("Vehicles taken", "गाड़ियाँ छीनीं"), s.stolen], [t("The Seth's men laid out", "सेठ के गुंडे गिराए"), s.knockouts], [t("People killed", "लोग मारे"), s.kills], [t("Most stars", "सबसे ज़्यादा सितारे"), s.topStars], [t("Police shaken off", "पुलिस को चकमा"), s.escapes], [t("Arrests", "गिरफ़्तारी"), s.busted], [t("Hospital visits", "अस्पताल"), s.deaths], [t("Explosions", "धमाके"), s.booms], [t("Fares carried", "सवारियाँ"), s.fares], [t("Races won", "रेस जीतीं"), s.races], [t("Best drift", "बेस्ट ड्रिफ़्ट"), Math.round(s.driftBest)], [t("Longest time in the air", "सबसे लंबी उड़ान"), `${s.airBest.toFixed(1)} s`], [t("Cheat codes used", "चीट कोड चलाए"), s.cheats]];
  return <div className="x-stats"><h2>{t("The story so far", "अब तक का हिसाब")}</h2><dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{typeof v === "number" ? v.toLocaleString("en-IN") : v}</dd></div>)}</dl></div>;
}
/** An achievement as it is won: slides in under the stars for a few seconds. */
export function TrophyToast() {
  const [now, setNow] = useState<Won | null>(null), t = useSay(); useEffect(() => { let timer: ReturnType<typeof setTimeout> | undefined; const next = () => { const w = lately.list.shift() ?? null; setNow(w); timer = w ? setTimeout(next, 4600) : undefined; }, on = () => { if (!timer) next(); }; window.addEventListener("kv:trophy", on); return () => { window.removeEventListener("kv:trophy", on); clearTimeout(timer); }; }, []); if (!now) return null;
  return <div className="x-won" key={now.t.id} role="status"><Cup tier={now.t.tier} /><div><small>{t("Achievement", "उपलब्धि")}</small><b>{t(now.t.name[1], now.t.name[0])}</b><span>{t(now.t.how[1], now.t.how[0])}</span></div></div>;
}

/** Three places to keep a game, all in this browser. */
export function SavesPanel({ onPlay }: { onPlay: (slot: number, fresh: boolean) => void }) {
  const t = useSay(), [, redraw] = useState(0), [sure, setSure] = useState(0), now = activeSlot();
  return <div className="x-saves"><h2>{t("Saved games", "सेव किए हुए गेम")}</h2><p className="muted">{t("Kept in this browser on this device. The game saves by itself every few seconds; come back any time and carry on from the same spot.", "इसी डिवाइस के ब्राउज़र में रहते हैं। गेम हर कुछ सेकंड में ख़ुद सेव होता है; जब मन हो आओ, उसी जगह से खेलो।")}</p><ul>{SLOTS.map(i => { const s = readSlot(i), done = s?.profile.missionsCompleted ?? [], next = STORY_CHAPTERS.find(c => !done.includes(c.missionId)); return <li key={i} className={i === now && s ? "now" : ""}><div><small>{t(`Game ${i}`, `गेम ${i}`)}{i === now && s ? ` · ${t("last played", "आख़िरी बार खेला")}` : ""}</small>{s ? <><b>{next ? t(`Chapter ${next.n}`, `अध्याय ${next.n}`) : t("Story complete", "कहानी पूरी")} · ₹{s.profile.coins.toLocaleString("en-IN")}</b><span>{t(`${done.length} missions`, `${done.length} मिशन`)} · {hours(s.profile.playtimeSec)} · {new Date(s.savedAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span></> : <b className="muted">{t("Empty", "ख़ाली")}</b>}</div>
    <div className="row">{s ? <><button className="btn btn-accent" onClick={() => { chooseSlot(i); onPlay(i, false); }}>{t("Continue", "जारी रखो")}</button><button className="btn" onClick={() => { if (sure !== i) { sfx.ui(); setSure(i); return; } wipeSlot(i); setSure(0); sfx.back(); redraw(n => n + 1); }}>{sure === i ? t("Really delete?", "सच में मिटाएँ?") : t("Delete", "मिटाओ")}</button></> : <button className="btn btn-accent" onClick={() => { chooseSlot(i); onPlay(i, true); }}>{t("New game", "नई शुरुआत")}</button>}</div></li>; })}</ul></div>;
}
/** What the last save on this device knows, for the pages of the start menu. */
export function savedFacts(): Facts { const s = readSlot(activeSlot()); return s ? { game: s.game as unknown as GameState, coins: s.profile.coins, done: s.profile.missionsCompleted, level: s.profile.level, playtime: s.profile.playtimeSec } : { game: newGameState(), coins: 0, done: [], level: 1, playtime: 0 }; }
