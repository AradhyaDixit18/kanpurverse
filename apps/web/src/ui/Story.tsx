"use client";
/** Story presentation: letterboxed chapter cutscenes and the end credits roll. */
import { useEffect } from "react";
import { CREDITS, GAME_TITLE, GAME_TITLE_HI, NPCS, PROTAGONIST, SPEAKERS, STUDIO } from "@kanpurverse/shared";
import { useStore, tl } from "../state/store";
import { sfx } from "../audio/sfx";
import { net } from "../net/client";
import { speak, stopVoice } from "../audio/voice";
import { isTouch } from "./phone";

export function Cutscene() {
  const c = useStore(s => s.cutscene); const lang = useStore(s => s.settings.lang); const set = useStore(s => s.set);
  const advance = () => {
    const cur = useStore.getState().cutscene; if (!cur) return; sfx.ui();
    if (cur.i + 1 < cur.lines.length) set({ cutscene: { ...cur, i: cur.i + 1 } });
    else { set({ cutscene: undefined, credits: cur.then === "credits" ? true : undefined }); net.save(); }
  };
  const skip = () => { const cur = useStore.getState().cutscene; set({ cutscene: undefined, credits: cur?.then === "credits" ? true : undefined }); net.save(); };
  useEffect(() => {
    if (!c) return; if (document.pointerLockElement) document.exitPointerLock();
    const k = (e: KeyboardEvent) => { if (e.code === "KeyE" || e.code === "Space" || e.code === "Enter") { e.preventDefault(); e.stopPropagation(); advance(); } if (e.code === "Escape") { e.preventDefault(); e.stopPropagation(); skip(); } };
    window.addEventListener("keydown", k, true); return () => window.removeEventListener("keydown", k, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!c]);
  // each line is said aloud and gives way to the next by itself; a key or a tap only hurries it on
  useEffect(() => {
    if (!c) return; const l = c.lines[c.i]; let on = true; const who = NPCS.find(n => n.name === l.speaker)?.id ?? (l.speaker === PROTAGONIST.name ? "k" : Object.entries(SPEAKERS).find(([, v]) => v.en === l.speaker)?.[0]), text = useStore.getState().settings.lang === "english" ? l.en : l.hi, said = who ? speak({ id: "film", npc: who, text, category: "social", emotion: "warm" }, who) : new Promise<void>(r => setTimeout(r, Math.max(2800, 1300 + text.length * 62)));
    void said.then(() => setTimeout(() => { if (on) advance(); }, 550)); return () => { on = false; stopVoice(); if (useStore.getState().subtitle?.text === text) set({ subtitle: undefined }); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c?.lines, c?.i]);
  if (!c) return null;
  const line = c.lines[c.i]; const en = lang === "english";
  return <div className="cutscene" role="dialog" aria-label="Story cutscene" onClick={advance}>
    <div className="cs-bar top"><span className="cs-title">{c.title}</span></div>
    <div className="cs-words" key={c.i}>{line.speaker && <b>{en ? line.speaker : line.speakerHi}</b>}<p className={line.speaker ? "" : "narration"}>{en ? line.en : line.hi}</p>{!en && useStore.getState().settings.englishSubs && <small>{line.en}</small>}</div>
    <div className="cs-bar bottom">{isTouch() ? <button type="button" className="btn-ghost" onClick={e => { e.stopPropagation(); skip(); }}>{en ? "Skip" : "छोड़ो"}</button> : <span className="cs-foot"><kbd>Space</kbd> {en ? "next" : "आगे"} &nbsp; <kbd>Esc</kbd> {en ? "skip" : "छोड़ो"}</span>}</div>
  </div>;
}

export function Credits() {
  const on = useStore(s => s.credits); const set = useStore(s => s.set);
  useEffect(() => { if (!on) return; const k = (e: KeyboardEvent) => { if (e.code === "Escape" || e.code === "Enter") set({ credits: undefined }); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [on, set]);
  if (!on) return null;
  return <div className="credits" role="dialog" aria-label="Credits">
    <div className="credits-roll">
      <h1>{GAME_TITLE}</h1><h2>{GAME_TITLE_HI}</h2>
      <p className="credits-end">THE END · समाप्त</p>
      <p>{tl(`${PROTAGONIST.nameHi} फिर लौटेगी।`, `${PROTAGONIST.name} will return.`)}</p>
      {CREDITS.map(([a, b]) => <div key={a} className="credit"><small>{a}</small><b>{b}</b></div>)}
      <p className="muted">{tl("सभी किरदार, दुकानें और घटनाएँ काल्पनिक हैं। जगहें असली कानपुर से प्रेरित हैं।", "All characters, shops and events are fictional. Landmarks are stylised tributes.")}</p>
      <p className="credits-studio">{STUDIO}</p>
    </div>
    <button className="btn btn-accent credits-btn" onClick={() => set({ credits: undefined })}>{tl("कानपुर घूमते रहो", "Keep exploring Kanpur")}</button>
  </div>;
}
