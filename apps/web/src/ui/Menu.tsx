"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useStore } from "../state/store";
import { net } from "../net/client";
import { leaveToMenu } from "../state/restart";
import { readSoloSave } from "../state/soloSave";
import { unlockAudio, sfx } from "../audio/sfx";
import { faders } from "../audio/bus";
import { conduct } from "../audio/radio";
import { SettingsPanel } from "./Settings";
import { ControlsGuide } from "./Controls";
import dynamic from "next/dynamic";
const CharacterPage = dynamic(() => import("./Character").then(m => m.CharacterPage), { ssr: false, loading: () => null });
import { preloadGameEngine } from "../game/engineLoader";
import { Title } from "./Brand";
import { LoadingTrain } from "./LoadingTrain";
import { CREDITS, STORY_CHAPTERS, VEHICLE_SPECS, VEHICLE_INFO, VEHICLE_PRICES, type VehicleKind } from "@kanpurverse/shared";
import { loadGeo } from "../game/roads";
import { WorldMap } from "./MapUI";
import { savedFacts, SavesPanel, StatsPanel, TrophyPanel } from "./Extras";
const MenuScene = dynamic(() => import("./MenuScene"), { ssr: false, loading: () => null });
type View = "main" | "saves" | "trophies" | "settings" | "character" | "howto" | "story" | "vehicles" | "credits" | "map";
function StoryList() { const lang = useStore(s => s.settings.lang); const done = readSoloSave()?.profile.missionsCompleted ?? []; const en = lang === "english";
  return <ol className="story-list">{STORY_CHAPTERS.map(c => { const ok = done.includes(c.missionId); const next = !ok && (c.n === 1 || done.includes(STORY_CHAPTERS[c.n - 2].missionId)); return <li key={c.n} className={ok ? "done" : next ? "next" : "locked"}><b>{c.n}. {en ? c.title : c.titleHi}</b><small>{ok ? (en ? "complete" : "पूरा") : next ? (en ? "next up" : "अगला") : (en ? "locked" : "बंद")}</small></li>; })}</ol>; }
function VehicleList() { const en = useStore(s => s.settings.lang === "english");
  return <div className="vehicle-list">{(Object.keys(VEHICLE_SPECS) as VehicleKind[]).map(k => { const v = VEHICLE_SPECS[k], i = VEHICLE_INFO[k]; return <div key={k} className="vrow"><b>{en ? i.name : i.nameHi}</b><small>{en ? i.cls : i.clsHi}</small><span>{Math.round(v.max * 3.6)} km/h · {v.accel} m/s² · {v.grip}g{VEHICLE_PRICES[k] ? ` · ₹${VEHICLE_PRICES[k]!.toLocaleString("en-IN")}` : ""}</span></div>; })}</div>; }
function MenuMap({ close }: { close: () => void }) { const [ready, setReady] = useState(false); useEffect(() => { loadGeo().then(() => setReady(true)); }, []); return ready ? <WorldMap close={close} /> : <div className="spinner" />; }

/** First visit: which tongue the city speaks. */
function LanguageGate() {
  const set = useStore(s => s.setSettings), [sel, setSel] = useState(0), pick = (lang: "english" | "hindi" | "kanpuriya") => { unlockAudio(); sfx.ui(); set({ lang, langChosen: true }); };
  const tongues = [["kanpuriya", "कनपुरिया", "असली कानपुर वाली बोली: का हो भइया!"], ["hindi", "हिंदी", "मेन्यू, सबटाइटल और आवाज़ सामान्य हिंदी में"], ["english", "English", "Menus and subtitles in English"]] as const;
  return <div className="m3-side"><Title /><p className="m3-ask">अपनी भाषा चुनो · Choose your language<small>सेटिंग्स में कभी भी बदल सकते हो · You can change it any time in Settings</small></p>
    <nav className="m3-nav open">{tongues.map(([k, name, hint], i) => <button key={k} className={"m3-item" + (i === sel ? " sel" : "")} onPointerEnter={() => setSel(i)} onFocus={() => setSel(i)} onClick={() => pick(k)}><span>{name}</span><small>{hint}</small></button>)}</nav></div>;
}

/** The city stays standing behind the menu while one page of it gives way to another. */
export function MainMenu() {
  const chosen = useStore(s => s.settings.langChosen), named = useStore(s => !!s.name), [view, setView] = useState<View>(named ? "main" : "character");
  return <div className="screen m3"><MenuScene /><div className="m3-veil" />{chosen ? <MenuPages view={view} setView={setView} /> : <LanguageGate />}
    <footer className="m3-foot"><Link href="/">{chosen ? "Kanpur Chronicles" : ""}</Link><span>Maps © OpenStreetMap contributors · building outlines © Microsoft · ODbL</span></footer></div>;
}

interface Entry { k: View | "play" | "new"; label: string; hint: string }
/** The next chapter to play, from the save on this device. */
function NextChapter({ t, en }: { t: (en: string, hi: string) => string; en: boolean }) {
  const save = useMemo(() => readSoloSave(), []), done = save?.profile.missionsCompleted ?? [], next = STORY_CHAPTERS.find(c => !done.includes(c.missionId)), n = STORY_CHAPTERS.filter(c => done.includes(c.missionId)).length;
  return <aside className="m3-card"><small>{next ? t(`Chapter ${next.n} of ${STORY_CHAPTERS.length}`, `अध्याय ${next.n} / ${STORY_CHAPTERS.length}`) : t("Story complete", "कहानी पूरी")}</small><b>{next ? (en ? next.title : next.titleHi).replace(/^[^:：]*[:：]\s*/, "") : t("The mela is safe. The city is yours.", "मेला बच गया। शहर तुम्हारा है।")}</b>
    <div className="m3-dots" aria-hidden>{STORY_CHAPTERS.map((c, i) => <i key={c.n} className={i < n ? "on" : next?.n === c.n ? "next" : ""} />)}</div>{save && <span>₹{save.profile.coins.toLocaleString("en-IN")} · {t(`${done.length} missions done`, `${done.length} मिशन पूरे`)}</span>}</aside>;
}
function MenuPages({ view, setView }: { view: View; setView: (v: View) => void }) {
  const s = useStore(); const lang = s.settings.lang; const t = (en: string, hi: string) => lang === "english" ? en : hi;
  const [sel, setSel] = useState(0), nav = useRef<HTMLElement>(null), saved = useMemo(() => !!readSoloSave(), []);
  const play = () => { preloadGameEngine(); unlockAudio(); sfx.ui(); if (!s.name) return setView("character"); withStill(() => { s.set({ screen: "loading", errorText: undefined, loadStage: "engine" }); net.connect(); }); };
  const list: Entry[] = [
    { k: "play", label: t(saved ? "Continue" : "Start the story", saved ? "कहानी जारी रखो" : "कहानी शुरू करो"), hint: t(saved ? "from where you stopped, saved on this device" : "Kanupriya comes home to Kanpur", saved ? "जहाँ छोड़ा था वहीं से, इसी डिवाइस पर सेव" : "कनुप्रिया कानपुर लौट रही है") },
    ...(saved ? [{ k: "new" as const, label: t("New game", "नई शुरुआत"), hint: t("your last save is kept as a backup", "पिछला सेव बैकअप में रहेगा") }] : []), { k: "saves", label: t("Saved games", "सेव गेम"), hint: t("three places to keep a story, in this browser", "इसी ब्राउज़र में तीन कहानियाँ रखो") }, { k: "trophies", label: t("Achievements", "उपलब्धियाँ"), hint: t("what you have done in the city so far", "शहर में अब तक क्या-क्या किया") },
    { k: "story", label: t("Story", "कहानी"), hint: t("eight chapters and your progress", "आठ अध्याय और आपकी प्रगति") }, { k: "map", label: t("Map", "नक्शा"), hint: t("the whole city, its shops and missions", "पूरा शहर, दुकानें और मिशन") },
    { k: "vehicles", label: t("Vehicles", "गाड़ियाँ"), hint: t(`${Object.keys(VEHICLE_SPECS).length} to drive, ride and row`, `${Object.keys(VEHICLE_SPECS).length} तरह की, नाव समेत`) }, { k: "character", label: t("Character", "किरदार"), hint: t("who you play, looks and clothes", "कौन खेलोगे, रूप और कपड़े") },
    { k: "settings", label: t("Settings", "सेटिंग्स"), hint: t("language, sound, graphics", "भाषा, आवाज़, ग्राफ़िक्स") }, { k: "howto", label: t("Controls", "कंट्रोल"), hint: t("keyboard, mouse and touch", "कीबोर्ड, माउस और टच") }, { k: "credits", label: t("Credits", "क्रेडिट्स"), hint: t("who made it, and the maps it stands on", "किसने बनाया, और नक्शे कहाँ से हैं") },
  ];
  useEffect(() => { // an evening raga while the menu is up, from the first click on
    const wake = () => unlockAudio(), on = setInterval(() => { faders(); conduct({ menu: true, riding: false, stars: 0, near: 99, quiet: false }); }, 350); window.addEventListener("pointerdown", wake, { once: true }); window.addEventListener("keydown", wake, { once: true }); return () => { clearInterval(on); window.removeEventListener("pointerdown", wake); window.removeEventListener("keydown", wake); };
  }, []);
  const go = (k: Entry["k"]) => { sfx.ui(); if (k === "play") play(); else if (k === "new") { preloadGameEngine(); withStill(() => net.newGame()); } else setView(k); };
  useEffect(() => { // arrow keys walk the list, Escape comes back to it
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && view !== "main") { sfx.back(); setView("main"); return; } if (view !== "main" || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return; e.preventDefault(); const b = nav.current?.querySelectorAll("button"); if (!b?.length) return; const n = (sel + (e.key === "ArrowDown" ? 1 : b.length - 1)) % b.length; setSel(n); b[n].focus(); };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  }, [view, sel, setView]);
  const back = <button className="btn" onClick={() => { sfx.back(); setView("main"); }}>{t("Back", "वापस")}</button>;
  if (view === "character") return <CharacterPage onDone={() => setView("main")} />;
  return <>
    <div className="m3-side"><Title />
      {view === "main" && <nav className="m3-nav" ref={nav}>{list.map((e, i) => <button key={e.k} className={"m3-item" + (i === sel ? " sel" : "")} onPointerEnter={() => setSel(i)} onFocus={() => setSel(i)} onClick={() => go(e.k)}><span>{e.label}</span><small>{e.hint}</small></button>)}</nav>}
      {view === "story" && <div className="m3-panel"><h2>{t("Story", "कहानी")}</h2><StoryList />{back}</div>}
      {view === "saves" && <div className="m3-panel"><SavesPanel onPlay={(_, fresh) => { preloadGameEngine(); unlockAudio(); sfx.ui(); if (fresh) withStill(() => { s.set({ screen: "loading", errorText: undefined, loadStage: "engine" }); net.newGame(); }); else play(); }} />{back}</div>}
      {view === "trophies" && <div className="m3-panel wide"><div className="x-two"><TrophyPanel facts={savedFacts()} /><StatsPanel facts={savedFacts()} /></div>{back}</div>}
      {view === "vehicles" && <div className="m3-panel"><h2>{t("Vehicles", "गाड़ियाँ")}</h2><VehicleList />{back}</div>}
      {view === "credits" && <div className="m3-panel"><h2>{t("Credits", "क्रेडिट्स")}</h2>{CREDITS.map(([a, b]) => <p key={a}><small className="muted">{a}</small><br /><b>{b}</b></p>)}
        <p>{t("Kanpur Chronicles is made by Velto Studios, a digital product studio from Kanpur.", "कानपुर क्रॉनिकल्स को कानपुर के डिजिटल प्रोडक्ट स्टूडियो, वेल्टो स्टूडियोज़ ने बनाया है।")}</p><p className="muted small">{t("Streets, rails and building outlines come from open maps. The landmarks are drawn from them in code; the shops, boards and people are invented. Nothing here costs real money and nothing is tracked.", "सड़कें, रेल और इमारतों की रूपरेखा खुले नक्शों से हैं। मशहूर जगहें उन्हीं पर कोड से बनी हैं; दुकानें, बोर्ड और लोग काल्पनिक हैं। यहाँ असली पैसा नहीं लगता और कोई ट्रैकिंग नहीं।")}</p><p className="muted small">three.js · React Three Fiber · Rapier · Next.js · @velto_studios</p>{back}</div>}
      {view === "map" && <div className="m3-panel wide"><MenuMap close={() => setView("main")} /></div>}
      {view === "settings" && <div className="m3-panel"><h2>{t("Settings", "सेटिंग्स")}</h2><SettingsPanel />{back}</div>}
      {view === "howto" && <div className="m3-panel"><h2>{t("Controls", "कंट्रोल")}</h2><ControlsGuide />
        <p className="muted">{t("Babloo Bhaiya, under the golden star across from Z Square, starts the story. Missions pay; the shops round Bada Chauraha sell. On a phone: the stick on the left walks, dragging looks around, the buttons on the right act.", "ज़ेड स्क्वायर के सामने, सुनहरे तारे के नीचे खड़े बबलू भैया कहानी शुरू करेंगे। पैसे मिशन से मिलते हैं और बड़ा चौराहा की दुकानों में ख़र्च होते हैं। फ़ोन पर: बायीं स्टिक से चलो, खींच कर देखो, दायें बटन से काम।")}</p>{back}</div>}
    </div>
    {view === "main" && <NextChapter t={t} en={lang === "english"} />}
  </>;
}
/** Takes the picture the loading screen stands on, then goes on whatever happens. */
function withStill(go: () => void) { let gone = false; const on = () => { if (!gone) { gone = true; go(); } }; void import("./MenuScene").then(m => { if (m.still.ask) m.still.ask(on); else on(); }, on); setTimeout(on, 700); }

/** Shown until the engine is in and every generated thing (streets, people, clothes) has been built; see game/prepare.ts. */
export function LoadingScreen() {
  const en = useStore(s => s.settings.lang === "english"), progress = useStore(s => s.loadProgress), [elapsed, setElapsed] = useState(0), [art, setArt] = useState<string | null>(null);
  useEffect(() => { const t0 = Date.now(); const i = setInterval(() => setElapsed((Date.now() - t0) / 1000), 500); return () => clearInterval(i); }, []);
  useEffect(() => { let on = true; void import("./MenuScene").then(m => { if (on) setArt(m.still.url); }, () => undefined); return () => { on = false; }; }, []);
  const next = useMemo(() => { const done = readSoloSave()?.profile.missionsCompleted ?? []; return STORY_CHAPTERS.find(c => !done.includes(c.missionId)); }, []), plain = (v: string) => v.replace(/^[^:：]*[:：]\s*/, "");
  return <div className="screen ld">{art && <div className="ld-art" style={{ backgroundImage: `url(${art})` }} />}<div className="ld-veil" />
    <button className="ld-back" onClick={() => { net.disconnect(); leaveToMenu(); }}>{en ? "Back to menu" : "मेन्यू पर वापस"}</button>
    <div className="ld-text">{next && <><small>{en ? `Chapter ${next.n}` : `अध्याय ${next.n}`}</small><h2>{plain(en ? next.title : next.titleHi)}</h2></>}<Tips />{elapsed > 15 && <p className="ld-slow">{en ? "Still building. A slower device needs a little longer the first time." : "अभी बन रहा है। धीमे डिवाइस पर पहली बार थोड़ा समय लगता है।"}</p>}</div>
    <LoadingTrain pct={Math.min(100, Math.max(3, Math.round(progress ?? 3)))} en={en} /></div>;
}
export function ErrorScreen() { const s = useStore(); const en = s.settings.lang === "english";
  return <div className="screen center dusk"><Title /><h2>{en ? "Couldn't start the game" : "गेम शुरू नहीं हो पाया"}</h2><p>{s.errorText}</p>
    <div className="row"><button className="btn btn-accent" onClick={() => { preloadGameEngine(); s.set({ screen: "loading", errorText: undefined, loadStage: "connecting" }); net.connect(net.room); }}>{en ? "Retry" : "फिर कोशिश"}</button><button className="btn" onClick={() => { net.disconnect(); s.set({ screen: "menu" }); }}>{en ? "Back to menu" : "मेन्यू"}</button></div></div>; }
function Tips() { const en = useStore(s => s.settings.lang === "english"); const tips = useMemo(() => en ? ["Press E near anyone to talk.", "Your progress saves automatically on this device.", "Sunset Point is prettiest around 18:00 in-game.", "Space is the handbrake when driving.", "Press I for your inventory, M for the map."] : ["किसी के पास E दबाओ, बात होगी।", "आपकी प्रगति इसी डिवाइस पर अपने आप सेव होती है।", "सनसेट पॉइंट शाम 6 बजे सबसे सुंदर।", "गाड़ी में Space हैंडब्रेक है।", "I से इन्वेंटरी, M से नक्शा।"], [en]); const [i, setI] = useState(0); useEffect(() => { const t = setInterval(() => setI(x => x + 1), 3500); return () => clearInterval(t); }, []); return <p className="tip">{tips[i % tips.length]}</p>; }
