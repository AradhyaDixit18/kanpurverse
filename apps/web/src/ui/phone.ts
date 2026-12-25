/** Phones and tablets: fill the screen and turn it sideways, where the browser allows it. */
export const isTouch = () => typeof window !== "undefined" && matchMedia("(pointer: coarse)").matches;
/** Must be called from a tap. Browsers that refuse simply carry on as they are. */
export function goBig() {
  if (!isTouch()) return; const root = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> }, turn = () => { const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }; void o?.lock?.("landscape").catch(() => undefined); };
  if (document.fullscreenElement) { turn(); return; } try { const p = root.requestFullscreen ? root.requestFullscreen({ navigationUI: "hide" }) : root.webkitRequestFullscreen?.(); void Promise.resolve(p).then(turn).catch(() => undefined); } catch { /* not allowed here */ }
}
export const buzz = (ms = 8) => { try { navigator.vibrate?.(ms); } catch { /* no motor */ } };
