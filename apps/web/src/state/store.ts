"use client";
import { create } from "zustand";
import { DEFAULT_APPEARANCE, PROTAGONIST, newGameState, type GameState, type TxResult, type Outfit, type CutsceneLine, type Appearance, type Language, type PlayerProfile, type PlayerSnapshot, type VehicleSnapshot, type MissionDef } from "@kanpurverse/shared";

import { resolveGraphics, type Quality, type GraphicsOverrides, type ResolvedGraphics } from "../game/graphics";
export type { Quality };
export interface Settings { atmosphere: "cycle" | "day" | "sunset" | "night"; /** Left out or "auto", it changes by itself. */ weather?: "auto" | "clear" | "overcast" | "rain" | "fog" | "storm" | "dust"; season?: "auto" | "summer" | "monsoon" | "winter"; cleanLanguage: boolean; langChosen?: boolean; lang: Language; subtitles: boolean; voice: boolean; master: number; music: number; sfx: number; ambience: number; dialogue: number; quality: Quality; /** Graphics are chosen and adjusted by the game until the player picks a level. */ autoQuality?: boolean; englishSubs?: boolean; /** Arrows painted on the road as well as the route on the radar. */ gpsArrows?: boolean; gfx?: GraphicsOverrides; headlights?: "auto" | "on" | "off"; sensitivity: number; invertY: boolean; largeText: boolean; reduceMotion: boolean; colorblind: boolean; showFps: boolean; touch: boolean;
  /** Playing with thumbs: how far a drag looks round, how large and how solid the buttons are, which hand they are for, how to steer. */ thumbLook?: number; thumbSize?: number; thumbFade?: number; lefty?: boolean; steer?: "stick" | "arrows" | "tilt"; autoGas?: boolean; aimHelp?: boolean; followCam?: boolean; noBuzz?: boolean }
export interface Subtitle { speaker: string; text: string; roman?: string; until: number }
export interface MissionState { def: MissionDef; index: number; startedAt: number; status: "started" | "completed" | "failed" }

const LS = "kanpurverse.v1";
function loadLocal(): Partial<{ settings: Settings; appearance: Appearance; name: string; token: string }> { try { return JSON.parse(localStorage.getItem(LS) ?? "{}"); } catch { return {}; } }

interface Store {
  saveState?: "saved" | "error"; lastSavedAt?: number;
  /** Phase D gameplay state (single authority, persisted in save v2). Money stays in profile.coins. */
  game: GameState; cleared: string[]; waypoint?: { p: [number, number]; label: string }; route?: { pts: [number, number][]; length: number; ok: boolean; dest: [number, number]; label: string; at: number }; lastVehicle?: string; previewOutfit?: Outfit; shop?: string; notice?: { text: string; sub?: string; at: number }; dead?: { at: number; bill: number };
  /** Stars the police have on her, and whether they have lost sight of her. */ wanted: number; searching?: boolean; /** Taken in: the screen fades and she comes out of the station house. */ arrest?: { at: number; fine: number; stars: number };
  /** Story cutscene currently on screen (input and mission timers pause while set). */
  cutscene?: { title: string; lines: CutsceneLine[]; i: number; then?: "credits" }; credits?: boolean;
  missionResult?: {id:string;success:boolean;coins:number;xp:number}; health: number; ownedVehicles: string[]; collectibles: string[];
  screen: "landing" | "menu" | "character" | "loading" | "play" | "error";
  name: string; appearance: Appearance; token?: string; settings: Settings;
  connected: boolean; selfId?: string; profile?: PlayerProfile; players: Record<string, PlayerSnapshot>; vehicles: Record<string, VehicleSnapshot>; worldTime: number;
  subtitle?: Subtitle; toasts: { id: number; text: string; kind: string }[]; mission?: MissionState;
  dialogue?: { npc: string; lineId: string }; nearby?: { kind: "npc" | "vehicle" | "traffic" | "landmark" | "checkpoint" | "shop" | "metro" | "job" | "biz" | "home" | "train"; id: string; label: string };
  /** What F gets into while E is for whoever or whatever else is near. */ mount?: { kind: "vehicle" | "traffic"; id: string; label: string };
  /** Something in her hand that is not a weapon: a glass of chai, a borrowed bat. */
  prop?: string;
  /** Metro station whose ticket window is open. */
  metro?: string;
  streetAction?: { action: "consume" | "spit"; at: number };
  paused: boolean; fps: number; renderScale?: number; inVehicle?: string; seat?: "driver" | "passenger"; vehicleTransition?: "entering" | "exiting"; errorText?: string; loadStage?: "engine" | "connecting" | "auth" | "joining" | "done"; loadProgress?: number; /** The curtain is up: streets stand, shaders are built. */ worldReady?: boolean;
  set: (p: Partial<Store>) => void; saveLocal: () => void; toast: (text: string, kind?: string) => void;
  setSettings: (s: Partial<Settings>) => void;
}

const DEFAULT_SETTINGS: Settings = { atmosphere: "cycle", cleanLanguage: true, lang: "kanpuriya", subtitles: true, voice: true, master: 1, music: 0.45, sfx: 0.8, ambience: 0.6, dialogue: 1, quality: "medium", sensitivity: 1, invertY: false, largeText: false, reduceMotion: false, colorblind: false, showFps: false,
  touch: typeof window !== "undefined" && ("ontouchstart" in window || navigator.maxTouchPoints > 0) };

/** Kanupriya Tommy's signature look (editable in the character studio). */
export const PROTAGONIST_LOOK: Appearance = { ...DEFAULT_APPEARANCE, body: "f", skin: 2, hair: 5, hairColor: 0, top: 2, bottom: 1, shoes: 2, accessory: 1 };

export const useStore = create<Store>((set, get) => {
  const local = typeof window !== "undefined" ? loadLocal() : {};
  return {
    health: 100, game: newGameState(), wanted: 0, cleared: [], ownedVehicles: ["v_scooter_1"], collectibles: [], screen: "landing", name: local.name ?? PROTAGONIST.handle, appearance: local.appearance ?? PROTAGONIST_LOOK, token: local.token, settings: { ...DEFAULT_SETTINGS, ...(local.settings ?? {}) },
    connected: false, players: {}, vehicles: {}, worldTime: 0.3, toasts: [], paused: false, fps: 0,
    set: (p) => set(p),
    saveLocal: () => { const { settings, appearance, name, token } = get(); try { localStorage.setItem(LS, JSON.stringify({ settings, appearance, name, token })); } catch { /* private mode */ } },
    toast: (text, kind = "info") => { const id = Date.now() + Math.random(); set(s => ({ toasts: [...s.toasts.slice(-4), { id, text, kind }] })); setTimeout(() => set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })), 3500); },
    setSettings: (p) => { set(s => ({ settings: { ...s.settings, ...p } })); get().saveLocal(); },
  };
});

/** Resolved renderer configuration (preset + advanced overrides). */
export function useGraphics(): ResolvedGraphics { const q = useStore(s => s.settings.quality); const o = useStore(s => s.settings.gfx); return resolveGraphicsCached(q, o); }
let _gk = "", _gv: ResolvedGraphics | null = null;
export function resolveGraphicsCached(q: Quality, o?: GraphicsOverrides) { const k = q + JSON.stringify(o ?? {}); if (k !== _gk || !_gv) { _gk = k; _gv = resolveGraphics(q, o); } return _gv; }
export function graphicsNow() { const s = useStore.getState().settings; return resolveGraphicsCached(s.quality, s.gfx); }

/** Kanpuriya/Hindi by default; English only when the player chose English. */
export function tl(hi: string, en: string) { return useStore.getState().settings.lang === "english" ? en : hi; }

/** Apply an economy transaction atomically to money + game state, with feedback. Returns success. */
export function applyTx(r: TxResult & { health?: number }) {
  const s = useStore.getState(); const [hi, en] = r.message; s.toast(s.settings.lang === "english" ? en : hi, r.ok ? "reward" : "error");
  if (!r.ok || !s.profile) return false;
  s.set({ profile: { ...s.profile, coins: r.wallet.coins }, game: r.wallet.game, ...(r.health !== undefined ? { health: r.health } : {}) }); return true;
}
export const wallet = () => { const s = useStore.getState(); return { coins: s.profile?.coins ?? 0, game: s.game }; };
