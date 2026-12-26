"use client";
/**
 * The game's own screen: quiet corners while playing (Dock.tsx, Speedo.tsx, Sights.tsx), the objective, prompts and subtitles, thumbs on a
 * phone (Touch.tsx), and the pause menu with its panels.
 */
import { useShallow } from "zustand/react/shallow";
import { useCallback, useEffect, useRef, useState } from "react";
import { item, MISSIONS, nextChapter, NPCS, SHOP_ITEMS, VEHICLE_SPECS, chapterFor, stepOf } from "@kanpurverse/shared";
import { useStore } from "../state/store";
import { net } from "../net/client";
import { leaveToMenu } from "../state/restart";
import { playerPos } from "../game/refs";
import { touchPress } from "../game/input";
import { enemies } from "../game/combatRuntime";
import { RANGED, styleOf } from "../game/playerCombat";
import { stage } from "../game/stage";
import { sfx } from "../audio/sfx";
import { DialoguePanel } from "./Dialogue";
import { Cutscene, Credits } from "./Story";
import { ControlsGuide } from "./Controls";
import { Guidance, WorldMap } from "./MapUI";
import { ShopPanel } from "./ShopPanel";
import { MetroPanel } from "./MetroPanel";
import { VehicleNotice, InventoryPanel } from "./StatusHud";
import { Fate, Grip, Stars } from "./Law";
import { CheatBox, CheatPanel, QuickCheat, StatsPanel, TrophyPanel, TrophyToast } from "./Extras";
import { SettingsPanel } from "./Settings";
import { Dock, InHand, Purse } from "./Dock";
import { Speedo } from "./Speedo";
import { Sights, WayMark } from "./Sights";
import { WeaponWheel } from "./WeaponWheel";
import { Touch } from "./Touch";
import { StageHud } from "./StageHud";
import { goBig, holdPhone, isTouch } from "./phone";

type Kind = "pause" | "cheats" | "trophies" | "map" | "shop" | "settings" | "help" | "inventory" | "quests";
const say = (en: string, hi: string) => (useStore.getState().settings.lang === "english" ? en : hi);

export function HUD() {
  const s = useStore(useShallow(s => ({ lang: s.settings.lang, large: s.settings.largeText, cb: s.settings.colorblind, touch: s.settings.touch, driving: !!s.inVehicle && s.seat === "driver", inVehicle: s.inVehicle, film: !!(s.cutscene || s.credits), talking: !!(s.dialogue || s.shop || s.metro || s.cutscene || s.credits || s.dead || s.arrest) })));
  const [panel, setPanel] = useState<Kind | null>(null), [photo, setPhoto] = useState(false), [wheel, setWheel] = useState(false), [quick, setQuick] = useState(false); void s.lang; const touch = s.touch || isTouch();
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === "INPUT") return; const st = useStore.getState(); if (e.code === "Escape" && (st.dialogue || st.shop || st.metro)) return; const flip = (p: Kind) => { sfx.ui(); setPanel(q => (q === p ? null : p)); };
      if (e.code === "Escape") { sfx.ui(); setPanel(p => (p ? null : "pause")); if (document.pointerLockElement) document.exitPointerLock(); } if (e.repeat) return; if (e.code === "Backquote" && !st.paused && !st.cutscene && !st.dead && !st.arrest) { e.preventDefault(); setQuick(true); return; } if (e.code === "KeyM") flip("map"); if (e.code === "F1") { e.preventDefault(); flip("help"); } if (e.code === "KeyI") flip("inventory"); if (e.code === "KeyJ") flip("quests"); if (e.code === "KeyP") setPhoto(v => !v);
    };
    const shop = () => setPanel("shop"); window.addEventListener("keydown", k); window.addEventListener("kv:shop", shop); return () => { window.removeEventListener("keydown", k); window.removeEventListener("kv:shop", shop); };
  }, []);
  useEffect(() => { useStore.getState().set({ paused: !!panel || quick }); if (panel && document.pointerLockElement) document.exitPointerLock(); }, [panel, quick]);
  useEffect(() => (touch ? holdPhone() : undefined), [touch]);
  const open = useCallback((k: Kind) => setPanel(k), []);
  if (photo) return <div className="hud photo"><div className="photo-hint">{say("Photo mode: P to leave · mouse to look · wheel to zoom", "फ़ोटो मोड: P से बाहर · माउस से देखो · व्हील से ज़ूम")}</div>{touch && <button className="t-do out" onPointerDown={() => setPhoto(false)}>{say("Done", "हो गया")}</button>}</div>;
  return <div className={`hud${s.large ? " large" : ""}${s.cb ? " cb" : ""}${touch ? " touch" : ""}${s.driving ? " driving" : ""}${panel ? " paused" : ""}${s.film ? " film" : ""}`}>
    <Pain />{!s.talking && !panel && <><WayMark /><Sights /><StageHud /><Grip /></>}{quick && <QuickCheat close={() => setQuick(false)} />}<TrophyToast />
    <div className="h-play" aria-hidden={!!panel}><Dock /><div className="h-left"><Task /><Lead /><Notes /><Street /></div><div className="h-right"><Stars /><Purse /></div>{s.driving && <Speedo />}{!touch && <InHand onOpen={() => setWheel(true)} />}<Guidance />{!touch && !s.talking && <Prompts />}</div>
    <Announce />{!s.talking && <Subtitles />}<Result /><VehicleNotice />{touch && !panel && !s.talking && <Touch onPause={() => setPanel("pause")} onMap={() => setPanel("map")} onWheel={() => setWheel(true)} />}{!panel && !s.talking && <WeaponWheel open={wheel} setOpen={setWheel} />}
    <DialoguePanel /><ShopPanel /><MetroPanel /><Fate /><Cutscene /><Credits />{panel && <Panel kind={panel} close={() => setPanel(null)} open={open} />}{touch && <TurnPhone />}
  </div>;
}

/** Red at the edges when she is hit, and a slow pulse while she is badly hurt. */
function Pain() {
  const low = useStore(s => s.health > 0 && s.health < 32), [hit, setHit] = useState(0); useEffect(() => { const h = () => setHit(n => n + 1); window.addEventListener("kv:hurt", h); return () => window.removeEventListener("kv:hurt", h); }, []);
  return <>{hit > 0 && <div key={hit} className="h-hurt" />}{low && <div className="h-low" />}</>;
}
const useTask = () => { const m = useStore(s => s.mission), en = useStore(s => s.settings.lang === "english"); if (!m) return null; const o = chapterFor(m.def.id)?.objectives[m.index] ?? stepOf(m.def, m.index).say, n = `${m.index + 1}/${m.def.checkpoints.length}`; return { m, title: en ? m.def.name : m.def.nameHi, line: o ? (en ? o[1] : o[0]) : m.index ? (en ? `On to checkpoint ${n}` : `अगला पड़ाव ${n}`) : en ? m.def.desc : m.def.descHi }; };
const far = (p: [number, number]) => { const d = Math.hypot(p[0] - playerPos.x, p[1] - playerPos.z); return d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`; };
/** What she is doing, in one line, with how far and how long. */
function Task() {
  const t = useTask(), [, tick] = useState(0); useEffect(() => { const i = setInterval(() => tick(n => n + 1), 400); return () => clearInterval(i); }, []); if (!t) return null; const { m } = t, p = m.def.checkpoints[m.index], left = m.def.timeLimitSec ? Math.max(0, m.def.timeLimitSec - (Date.now() - m.startedAt) / 1000) : null, foes = [...enemies.values()].filter(e => !e.knockedAt).length;
  return <div className="h-task"><small>{t.title}</small><b>{t.line}</b><span>{foes > 0 ? <em className="foes">{say(`${foes} still standing`, `${foes} अभी खड़े हैं`)}</em> : p && !stage.offRoad && <em>{far(p)}</em>}{m.def.checkpoints.length > 1 && <i>{m.def.checkpoints.map((_, i) => <u key={i} className={i < m.index ? "done" : i === m.index ? "now" : ""} />)}</i>}{left !== null && <em className={left < 20 ? "late" : ""}>{Math.floor(left / 60)}:{String(Math.floor(left % 60)).padStart(2, "0")}</em>}</span></div>;
}
/** Between two chapters: who has the next one and how far off he is. Before the first it stays for some minutes, so nobody is left standing about; later it is a hint, and then the city is hers. */
function Lead() {
  const idle = useStore(s => !s.mission && !s.wanted && !s.missionResult), done = useStore(s => s.profile?.missionsCompleted), c = done && nextChapter(done), id = c?.missionId, [fresh, setFresh] = useState(true), [, tick] = useState(0);
  useEffect(() => { setFresh(true); const i = setInterval(() => tick(n => n + 1), 400), t = setTimeout(() => { setFresh(false); clearInterval(i); }, c?.n === 1 ? 240000 : 26000); return () => { clearTimeout(t); clearInterval(i); }; }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!idle || !fresh || !c) return null; const who = NPCS.find(n => n.id === c.giver), p = MISSIONS.find(m => m.id === id)?.start; if (!who || !p) return null;
  return <div className="h-task"><small>{say(`Chapter ${c.n}: ${c.title}`, `अध्याय ${c.n}: ${c.titleHi}`)}</small><b>{say(`Talk to ${who.name}, under the golden star.`, `सुनहरे तारे के नीचे ${who.nameHi} से बात करो।`)}</b><span><em>{far(p)}</em></span></div>;
}
/** The same line large and clear for a few seconds whenever it changes. */
function Announce() {
  const t = useTask(), cut = useStore(s => !!s.cutscene), key = t && !cut ? t.m.def.id + t.m.index : "", [show, setShow] = useState(""), text = t?.line ?? ""; useEffect(() => { if (!key) { setShow(""); return; } setShow(text); const i = setTimeout(() => setShow(""), 5600); return () => clearTimeout(i); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return show ? <div className="h-now" key={key} role="status">{show}</div> : null;
}
function Notes() { const list = useStore(s => s.toasts); return <div className="h-notes" role="log">{list.map(x => <div key={x.id} className={x.kind}>{x.text}</div>)}</div>; }
function Street() { const n = useStore(s => s.profile?.inventory?.gutka ?? 0), civic = useStore(s => s.profile?.civic ?? 100), busy = useStore(s => !!(s.inVehicle || s.dialogue || s.paused)); if (busy || n <= 0) return null; return <div className="h-street"><span>गुटखा ×{n}</span><button onClick={() => touchPress("KeyG")}>G · {say("Chew", "खाओ")}</button><button onClick={() => touchPress("KeyV")}>V · {say("Spit", "थूको")}</button><small>{say("Civic score", "नागरिक स्कोर")} {civic}</small></div>; }
function Subtitles() {
  const sub = useStore(s => (s.settings.subtitles ? s.subtitle : undefined)), eng = useStore(s => !!s.settings.englishSubs), [now, setNow] = useState(0); useEffect(() => { if (!sub) return; setNow(Date.now()); const i = setTimeout(() => setNow(Date.now()), Math.max(0, sub.until - Date.now()) + 30); return () => clearTimeout(i); }, [sub]);
  if (!sub || sub.until <= Math.max(now, Date.now())) return null; return <div className="h-sub"><b>{sub.speaker}</b> {sub.text}{sub.roman && eng && <small>{sub.roman}</small>}</div>;
}
/** Keys that do something here and now. */
function Prompts() {
  const [task, setTask] = useState(""); useEffect(() => { const i = setInterval(() => setTask(stage.finder?.on ? "lens" : stage.pin ? (useStore.getState().prop ? "bat" : "sling") : ""), 150); return () => clearInterval(i); }, []);
  const near = useStore(s => s.nearby), mount = useStore(s => s.mount), riding = useStore(s => !!s.inVehicle), boat = useStore(s => !!s.inVehicle && VEHICLE_SPECS[s.vehicles[s.inVehicle]?.kind]?.cls === "boat"), kind = useStore(s => (s.inVehicle ? s.vehicles[s.inVehicle]?.kind : undefined)), gun = useStore(s => !!s.game.equipped && !!item(s.game.equipped)?.weapon?.drive), equipped = useStore(s => s.game.equipped), armed = useStore(s => s.game.weapons.length > 0), [fight, setFight] = useState(false), [fresh, setFresh] = useState(true);
  useEffect(() => { const i = setInterval(() => setFight([...enemies.values()].some(e => !e.knockedAt && Math.hypot(e.pos.x - playerPos.x, e.pos.z - playerPos.z) < 14)), 300), t = setTimeout(() => setFresh(false), 26000); return () => { clearInterval(i); clearTimeout(t); }; }, []); const [ride, setRide] = useState(false); useEffect(() => { if (!riding) return; setRide(true); const t = setTimeout(() => setRide(false), 9000); return () => clearTimeout(t); }, [riding]);
  const shoots = RANGED.has(styleOf(equipped)), rows: [string, string][] = []; if (task === "bat") return <div className="h-keys"><div><span>{say("Swing as the ball arrives", "गेंद पहुँचते ही घुमाओ")}</span><kbd>{say("Click", "क्लिक")}</kbd></div><div><span>{say("Lean left or right", "दिशा")}</span><kbd>A / D</kbd></div></div>; if (task === "sling") rows.push([say("Right click", "दायाँ क्लिक"), say("Hold to aim and draw", "दबाके निशाना, खींचो")], [say("Click", "क्लिक"), say("Let go", "छोड़ो")]); if (task === "lens") return null; if (near && !(riding && (near.kind === "vehicle" || near.kind === "traffic"))) rows.push([near.id === "stage" && stage.offer?.secs ? say("Hold E", "E दबाए रखो") : "E", near.label]); if (near && mount && !riding && !task) rows.push(["F", mount.label]);
  if (riding && ride) rows.push(...(boat ? ([["W", say("Row, throttle", "खेओ, रफ़्तार")], ["F", say("Step ashore", "किनारे उतरो")]] as [string, string][]) : kind === "khatola" ? ([["Space", say("Climb", "ऊपर उड़ो")], ["Shift", say("Come down", "नीचे आओ")], ["W S A D", say("Fly and turn", "उड़ो और मुड़ो")], ["F", say("Jump off", "कूद जाओ")]] as [string, string][]) : ([["Space", say("Handbrake", "हैंडब्रेक")], ...(kind === "supercar" || kind === "rocketauto" ? [["Shift", say("Boost", "बूस्ट")]] : []), ...(gun ? [[say("Click", "क्लिक"), say("Fire from the window", "खिड़की से गोली")]] : []), ["H", kind === "policejeep" ? say("Siren", "सायरन") : say("Horn", "हॉर्न")], ["L", say("Headlamps", "हेडलाइट")], ["C", say("Camera", "कैमरा")], ["F", say("Get out", "उतरो")]] as [string, string][])));
  else if (!riding && fight && !task) { rows.push([say("Left click", "बायाँ क्लिक"), say("Strike", "वार")], [say("Right click", "दायाँ क्लिक"), shoots ? say("Aim", "निशाना") : say("Guard", "बचाव")]); if (armed) rows.push(["Tab", say("Weapons", "हथियार")]); }
  else if (!riding && fresh && !near && !task) rows.push(["Shift", say("Run", "दौड़ो")], ["Space", say("Jump, climb", "कूदो, चढ़ो")], ["X", say("Sneak", "दबे पाँव")], ["M", say("Map", "नक्शा")]);
  return rows.length ? <div className="h-keys">{rows.map(([k, l]) => <div key={k + l}><span>{l}</span><kbd>{k}</kbd></div>)}</div> : null;
}
function Result() {
  const r = useStore(s => s.missionResult), dead = useStore(s => !!s.dead), cut = useStore(s => !!s.cutscene), set = useStore(s => s.set), live = !!r && !dead && !cut; useEffect(() => { if (!live) return; if (r.success) sfx.coin(); const t = setTimeout(() => set({ missionResult: undefined }), 6500); return () => clearTimeout(t); }, [live, r, set]); if (!live) return null; const def = MISSIONS.find(m => m.id === r.id);
  return <div className={"h-result" + (r.success ? "" : " lost")} role="status" onClick={() => set({ missionResult: undefined })}><small>{def ? say(def.name, def.nameHi) : ""}</small><h2>{r.success ? (chapterFor(r.id) ? say("Chapter complete", "अध्याय पूरा") : say("Mission passed", "मिशन पूरा")) : say("Mission failed", "मिशन फेल")}</h2><p>{r.success ? `+₹${r.coins}   +${r.xp} XP` : say("Go back to whoever gave it to you and try again.", "जिसने काम दिया था, उसी से फिर मिलो।")}</p></div>;
}
/** Held upright a phone shows too little of the street. */
function TurnPhone() { const [off, setOff] = useState(false); if (off) return null; return <div className="h-turn"><svg viewBox="0 0 64 64" aria-hidden><rect x="20" y="8" width="24" height="44" rx="4" fill="none" stroke="currentColor" strokeWidth="3" /><path d="M8 40q4 16 20 17M8 40l-3 8M8 40l7 5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg><b>{say("Turn your phone sideways", "फ़ोन को आड़ा करो")}</b><button className="btn" onClick={() => { goBig(); setOff(true); }}>{say("Play like this", "ऐसे ही खेलेंगे")}</button></div>; }

function Panel({ kind, close, open }: { kind: Kind; close: () => void; open: (k: Kind) => void }) {
  const mission = useStore(s => s.mission), profile = useStore(s => s.profile), time = useStore(s => s.worldTime), task = useTask(), done = profile?.missionsCompleted.length ?? 0, nav = useRef<HTMLDivElement>(null); useEffect(() => { nav.current?.querySelector("button")?.focus(); }, []);
  const item = (k: Kind, en: string, hi: string) => <button className={kind === k ? "on" : ""} onClick={() => { sfx.ui(); open(k); }}>{say(en, hi)}</button>, h = Math.floor(time * 24), m = Math.floor((time * 24 - h) * 60);
  return <div className="h-panel" onClick={e => { if (e.target === e.currentTarget) close(); }}><nav ref={nav}><h1>{say("Kanpur Chronicles", "कानपुर क्रॉनिकल्स")}</h1><button className="go" onClick={close}>{say("Resume", "जारी रखो")}</button>{item("map", "Map", "नक्शा")}{item("quests", "Missions", "मिशन")}{item("inventory", "Satchel", "झोला")}{item("trophies", "Achievements", "उपलब्धियाँ")}{item("cheats", "Cheat codes", "चीट कोड")}{item("settings", "Settings", "सेटिंग्स")}{item("help", "Controls", "कंट्रोल")}
      <button onClick={() => { if (net.save()) useStore.getState().toast(say("Saved on this device", "इसी डिवाइस पर सेव हुआ"), "reward"); }}>{say("Save", "सेव करो")}</button>{isTouch() && <button onClick={goBig}>{say("Full screen", "पूरी स्क्रीन")}</button>}{mission && <button className="dim" onClick={() => { net.send({ t: "mission.abandon" }); close(); }}>{say("Abandon mission", "मिशन छोड़ो")}</button>}<button className="dim" onClick={() => { net.disconnect(); leaveToMenu(); }}>{say("Quit to menu", "मेन्यू पर जाओ")}</button></nav>
    <section className={"h-page " + kind}>{kind === "pause" && <div className="h-sum"><small>{task ? task.title : say("Free in the city", "शहर में आज़ाद")}</small><h2>{task ? task.line : say("Yellow stars on the radar are people with a story for you.", "रडार पर पीले तारे वाले लोगों के पास आपके लिए कहानी है।")}</h2><dl><div><dt>{say("Money", "पैसे")}</dt><dd>₹{(profile?.coins ?? 0).toLocaleString("en-IN")}</dd></div><div><dt>{say("Level", "लेवल")}</dt><dd>{profile?.level ?? 1}</dd></div><div><dt>{say("Missions", "मिशन")}</dt><dd>{done}/{MISSIONS.length}</dd></div><div><dt>{say("Hour", "समय")}</dt><dd>{String(h).padStart(2, "0")}:{String(m).padStart(2, "0")}</dd></div></dl><h3>{say("Cheat code", "चीट कोड")}</h3><CheatBox /></div>}
      {kind === "cheats" && <CheatPanel />}{kind === "trophies" && <div className="x-two"><TrophyPanel /><StatsPanel /></div>}{kind === "map" && <WorldMap close={close} />}{kind === "settings" && <><h2>{say("Settings", "सेटिंग्स")}</h2><SettingsPanel /></>}{kind === "help" && <><h2>{say("Controls", "कंट्रोल")}</h2><ControlsGuide /></>}{kind === "quests" && <QuestPanel close={close} />}{kind === "shop" && <LegacyMarket close={close} />}{kind === "inventory" && <InventoryPanel close={close} />}</section></div>;
}

function QuestPanel({ close }: { close: () => void }) {
  const s = useStore(); const t = (en: string, hi: string) => s.settings.lang === "english" ? en : hi; const done = s.profile?.missionsCompleted ?? [];
  return <><h2>{t("Missions", "मिशन")} · {done.length}/{MISSIONS.length}</h2><div className="plist">{MISSIONS.map(m => { const d = Math.round(Math.hypot(m.start[0] - playerPos.x, m.start[1] - playerPos.z)); const active = s.mission?.def.id === m.id; return <div key={m.id} className={`prow ${active ? "active" : ""}`}><span><b>{t(m.name, m.nameHi)}</b> <small className="muted">{m.kind}{m.needsVehicle ? " · 🚗" : ""} · {d} m</small><div className="muted small">{t(m.desc, m.descHi)}</div></span><span>{done.includes(m.id) ? "✅" : active ? "▶" : <>+₹{m.reward.coins} <button className="btn-sm" onClick={() => { s.set({ waypoint: { p: m.start, label: t(m.name, m.nameHi) }, route: undefined }); close(); }}>{t("GPS", "रास्ता")}</button></>}</span></div>; })}</div><p className="muted">{t("Yellow diamonds in the world and ◆ on the compass mark mission givers and objectives.", "दुनिया में पीले हीरे और कंपास पर ◆ मिशन देने वालों और लक्ष्यों को दिखाते हैं।")}</p><button className="btn" onClick={close}>{t("Close", "बंद")}</button></>;
}

function LegacyMarket({ close, inventory }: { close: () => void; inventory?: boolean }) {
  const s = useStore(); const t = (en: string, hi: string) => s.settings.lang === "english" ? en : hi;
  const equip = (slot: string, value: number) => { const a = { ...s.appearance, [slot]: value } as typeof s.appearance; s.set({ appearance: a }); s.saveLocal(); net.send({ t: "profile.update", appearance: a }); };
  const items = inventory ? SHOP_ITEMS.filter(i => s.profile?.unlocked.includes(i.id)) : SHOP_ITEMS;
  return <><h2>{inventory ? t("Inventory", "इन्वेंटरी") : t("Naveen Market", "नवीन मार्केट")} · 🪙 {s.profile?.coins}</h2>{inventory && <p className="muted">{t("Basic outfits are always available in Character. Items bought at Naveen Market appear here.", "बेसिक कपड़े हमेशा किरदार में हैं। नवीन मार्केट से खरीदी चीज़ें यहाँ दिखेंगी।")}</p>}{inventory && items.length === 0 && <p>{t("Nothing yet — earn coins from missions and visit Naveen Market.", "अभी कुछ नहीं — मिशन से सिक्के कमाओ और नवीन मार्केट जाओ।")}</p>}<div className="shop">
    {items.map(it => { const owned = s.profile?.unlocked.includes(it.id); return <div key={it.id} className="shop-item"><b>{t(it.name, it.nameHi)}</b><span>{owned ? t("Owned", "आपका") : `${it.price} 🪙`}</span>
      {owned ? (it.slot === "top" || it.slot === "accessory") ? <button className="btn-sm" onClick={() => equip(it.slot, it.value)}>{t("Wear", "पहनो")}</button> : <span className="muted">✓</span> : <button className="btn-sm accent" onClick={() => { net.send({ t: "shop.buy", item: it.id }); sfx.coin(); }}>{t("Buy", "खरीदो")}</button>}</div>; })}
  </div>{inventory && <p>Gutka / गुटखा ×{s.profile?.inventory?.gutka ?? 0} · G से सेवन · V से थूकना · नुक्कड़ पान चाचा, मॉल रोड</p>}<p className="muted">{t("Coins come from missions only. No real money anywhere in KanpurVerse.", "सिक्के सिर्फ़ मिशन से मिलते हैं। कानपुरवर्स में असली पैसा कहीं नहीं।")}</p><button className="btn" onClick={close}>{t("Close", "बंद")}</button></>;
}
