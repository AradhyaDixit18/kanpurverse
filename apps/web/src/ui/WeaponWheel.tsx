"use client";
/** Hold Tab (or tap the weapon on a phone) and the street slows down while she picks what to hold, or what to say with her hands. */
import { useCallback, useEffect, useRef, useState } from "react";
import { item, ITEMS } from "@kanpurverse/shared";
import { useStore, tl } from "../state/store";
import { input } from "../game/input";
import { tempo } from "../game/Pace";
import { sfx } from "../audio/sfx";
import { weaponIcon } from "./modelIcon";
import { codeOf, SIGNS } from "../game/gestures";
import { isTouch } from "./phone";

const SLOTS: (string | undefined)[] = [undefined, "w_lathi", "w_bat", "w_baton", "w_spray", "w_gulel", "w_pellet", "w_katta", "w_pistol", "w_smg", "w_shotgun", "w_rifle", "w_rocket", "w_sutli"], N = SLOTS.length;
/** Outline of one slice of the wheel. */
const slice = (i: number, r0: number, r1: number) => { const a = ((i - 0.5) / N) * Math.PI * 2 - Math.PI / 2 + 0.018, b = ((i + 0.5) / N) * Math.PI * 2 - Math.PI / 2 - 0.018, p = (r: number, t: number) => `${(Math.cos(t) * r).toFixed(1)} ${(Math.sin(t) * r).toFixed(1)}`; return `M${p(r0, a)}L${p(r1, a)}A${r1} ${r1} 0 0 1 ${p(r1, b)}L${p(r0, b)}A${r0} ${r0} 0 0 0 ${p(r0, a)}Z`; };
export function equip(id: string | undefined) { const s = useStore.getState(); if (id && !s.game.weapons.includes(id)) return; if (s.game.equipped === id) return; s.set({ game: { ...s.game, equipped: id } }); sfx.ui(); }

export function WeaponWheel({ open, setOpen }: { open: boolean; setOpen: (v: boolean) => void }) {
  const game = useStore(s => s.game), en = useStore(s => s.settings.lang === "english"), [pick, setPick] = useState(0), latest = useRef(0); latest.current = pick;
  const show = useCallback((v: boolean) => { if (v === input.wheel) return; input.wheel = v; input.wheelAt.x = input.wheelAt.y = 0; tempo.v = v ? 0.16 : 1; if (v) { const i = SLOTS.indexOf(useStore.getState().game.equipped); setPick(i < 0 ? 0 : i); sfx.ui(); } setOpen(v); }, [setOpen]);
  useEffect(() => { if (open !== input.wheel) show(open); }, [open, show]);
  useEffect(() => {
    const free = () => { const s = useStore.getState(); return !s.paused && !s.dialogue && !s.shop && !s.metro && !s.cutscene && !s.dead && !s.arrest; };
    const down = (e: KeyboardEvent) => { if (e.code !== "Tab") return; e.preventDefault(); if (!e.repeat && free()) show(true); }, up = (e: KeyboardEvent) => { if (e.code !== "Tab" || !input.wheel) return; e.preventDefault(); equip(SLOTS[latest.current]); show(false); }, away = () => show(false);
    window.addEventListener("keydown", down); window.addEventListener("keyup", up); window.addEventListener("blur", away); return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", away); show(false); };
  }, [show]);
  useEffect(() => { if (!open) return; const i = setInterval(() => { const w = input.wheelAt; if (Math.hypot(w.x, w.y) < 26) return; const a = Math.atan2(w.y, w.x) + Math.PI / 2, n = ((Math.round((a / (Math.PI * 2)) * N) % N) + N) % N; if (n !== latest.current) { setPick(n); sfx.ui(); } }, 30); return () => clearInterval(i); }, [open]);
  if (!open) return null; const id = SLOTS[pick], it = id ? item(id) : undefined, have = !id || game.weapons.includes(id), ammo = it?.weapon?.ammo;
  return <div className="h-wheel" onPointerDown={e => { if (e.target === e.currentTarget) show(false); }}><svg viewBox="-250 -250 500 500" role="listbox" aria-label={en ? "Weapons" : "हथियार"}><defs><radialGradient id="wg" r="1"><stop offset="0" stopColor="#2f3836" /><stop offset="1" stopColor="#0b0e0d" /></radialGradient></defs>
    {SLOTS.map((w, i) => { const own = !w || game.weapons.includes(w), on = i === pick, a = (i / N) * Math.PI * 2 - Math.PI / 2, x = Math.cos(a) * 178, y = Math.sin(a) * 178, clip = w && item(w)?.weapon?.clip ? `${game.clip[w] ?? 0} · ${game.items[item(w)!.weapon!.ammo!] ?? 0}` : ""; return <g key={i} role="option" aria-selected={on} style={{ cursor: "pointer" }} onPointerEnter={() => setPick(i)} onClick={() => { if (!own) return; equip(w); show(false); }}>
      <path d={slice(i, 112, on ? 246 : 238)} fill={on ? "#c9973a" : "url(#wg)"} fillOpacity={on ? 0.94 : 0.86} stroke={on ? "#ffe9b8" : "#c9a7642e"} strokeWidth={on ? 2 : 1} />
      {w ? <image href={weaponIcon(w)} x={x - 43} y={y - 28} width="86" height="48" opacity={own ? 1 : 0.18} /> : <path transform={`translate(${x - 24} ${y - 24})`} d="M13 15q0-5 4-5 3 0 3.500 3 .5-5 4.500-5 4 0 4.500 5 1-3 4-3 4 0 4 5v3q3-1 4 2 0 9-6 14-4 3-10 3-9 0-13-8-2-4-1-9 0-3 1.500-5Z" fill="#f6ecd5" />}
      {own && clip && <text x={x} y={y + 33} textAnchor="middle" fontSize="12.500" fontWeight="700" fill={on ? "#1a1204" : "#e8d9b4"}>{clip}</text>}{!own && <path d={`M${x - 7} ${y + 30}v-5a7 7 0 0 1 14 0v5h3v13h-20v-13Zm4 0h6v-5a3 3 0 0 0-6 0Z`} fill="#cfc09a" fillOpacity=".55" />}</g>; })}
    <circle r="104" fill="url(#wg)" fillOpacity=".95" stroke="#c9a764" strokeOpacity=".5" /></svg>
    <div className="h-wheel-name"><b>{it ? (en ? it.name : it.nameHi) : en ? "Bare hands" : "खाली हाथ"}</b><small>{!have ? `₹${ITEMS.find(q => q.id === id)?.price} · ${tl("शेरा स्पोर्ट्स", "Shera Sports")}` : it?.weapon?.clip ? `${game.clip[id!] ?? 0} / ${ammo ? game.items[ammo] ?? 0 : 0}` : it ? (en ? it.desc : it.descHi) : en ? "Jab, cross, hook, kick" : "मुक्का, हुक, लात"}</small></div>
    <div className="h-signs" role="group" aria-label={en ? "Gestures" : "इशारे"}>{SIGNS.map(g => <button key={g.key} type="button" onClick={() => { input.pressedOnce.add(codeOf(g)); sfx.ui(); show(false); }}>{!isTouch() && <kbd>{g.key}</kbd>}{en ? g.name[1] : g.name[0]}</button>)}</div></div>;
}
