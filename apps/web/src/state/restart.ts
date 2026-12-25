"use client";
/**
 * Leaving the city, and getting back into it. Going to the menu reloads the page, which hands every byte of graphics memory back at once;
 * phones need that. If the graphics card gives up, or the browser throws the tab away in the middle of play, the next start goes
 * straight back to the saved spot with lighter graphics.
 */
import { useStore, type Quality } from "./store";

const AGAIN = "kanpurverse.resume", ALIVE = "kanpurverse.playing", LOWER: Record<Quality, Quality> = { ultra: "high", high: "medium", medium: "low", low: "low" };
const box = { get: (k: string) => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { sessionStorage.setItem(k, v); } catch { /* private window */ } }, drop: (k: string) => { try { sessionStorage.removeItem(k); } catch { /* private window */ } } };
const pageReload = () => { window.location.reload(); };
/** Swapped out by tests. */
export const page = { reload: pageReload };

export function leaveToMenu() { box.drop(ALIVE); box.drop(AGAIN); page.reload(); }
/** The graphics card dropped the picture. */
export function comeBack() { box.set(AGAIN, "lost"); box.drop(ALIVE); page.reload(); }
/** Called every few seconds of play, so a tab that vanishes without a goodbye is noticed next time. */
export function stillPlaying(on: boolean) { if (on) box.set(ALIVE, String(Date.now())); else box.drop(ALIVE); }
/** What a fresh page should do: "resume" after trouble, else open the menu. Trouble also takes the graphics down one step. */
export function howToStart(): "menu" | "resume" {
  const lost = box.get(AGAIN), alive = Number(box.get(ALIVE) ?? 0); box.drop(AGAIN); box.drop(ALIVE); const died = alive > 0 && Date.now() - alive < 120000; if (!lost && !died) return "menu";
  const s = useStore.getState(), next = LOWER[s.settings.quality]; if (next !== s.settings.quality || s.settings.gfx) s.setSettings({ quality: next, gfx: undefined, autoQuality: true }); return "resume";
}
export const lowerQuality = (q: Quality) => LOWER[q];
