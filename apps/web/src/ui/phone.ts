/** Phones and tablets: fill the screen, turn it sideways, keep it lit, and keep the browser's own gestures out of the game. */
import { mixer } from "../audio/bus";
import { useStore } from "../state/store";

export const isTouch = () => typeof window !== "undefined" && matchMedia("(pointer: coarse)").matches;
type Root = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
/** Opened from the home screen, where there is no address bar to be rid of. */
export const isApp = () => typeof window !== "undefined" && (matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
/** iPhones have no full screen for a page: there it has to be put on the home screen. */
export const canFill = () => typeof document !== "undefined" && !!(document.documentElement.requestFullscreen || (document.documentElement as Root).webkitRequestFullscreen);
/** Must be called from a tap. Browsers that refuse simply carry on as they are. */
export function goBig() {
  if (!isTouch()) return; const root = document.documentElement as Root, turn = () => { const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }; void o?.lock?.("landscape").catch(() => undefined); };
  if (document.fullscreenElement) { turn(); return; } try { const p = root.requestFullscreen ? root.requestFullscreen({ navigationUI: "hide" }) : root.webkitRequestFullscreen?.(); void Promise.resolve(p).then(turn).catch(() => undefined); } catch { /* not allowed here */ }
}
export const buzz = (ms: number | number[] = 8) => { if (useStore.getState().settings.noBuzz) return; try { navigator.vibrate?.(ms); } catch { /* no motor */ } };

/** While the game is on: no pinching, no double-tap zoom, no pull to refresh; the screen stays lit; sound comes back after a call. Returns how to undo it. */
export function holdPhone(): () => void {
  if (typeof window === "undefined") return () => undefined; let lock: { release: () => Promise<void> } | null = null, over = false, tapAt = 0; const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
  const light = () => { if (over || document.visibilityState !== "visible") return; nav.wakeLock?.request("screen").then(l => { if (over) void l.release(); else lock = l; }).catch(() => undefined); };
  const stop = (e: Event) => e.preventDefault(), many = (e: TouchEvent) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, twice = (e: TouchEvent) => { const now = e.timeStamp, el = e.target as HTMLElement; if (now - tapAt < 320 && e.cancelable && !el.closest("input, select, textarea, button, a, [role=button]")) e.preventDefault(); tapAt = now; }, hear = () => { mixer(); };
  const plain = { passive: false } as const; document.addEventListener("gesturestart", stop, plain); document.addEventListener("touchmove", many, plain); document.addEventListener("touchend", twice, plain); document.addEventListener("visibilitychange", light); document.addEventListener("touchend", hear, { passive: true }); const root = document.documentElement, was = root.style.overscrollBehavior; root.style.overscrollBehavior = "none"; light();
  return () => { over = true; document.removeEventListener("gesturestart", stop); document.removeEventListener("touchmove", many); document.removeEventListener("touchend", twice); document.removeEventListener("visibilitychange", light); document.removeEventListener("touchend", hear); root.style.overscrollBehavior = was; void lock?.release().catch(() => undefined); };
}

/** The phone itself as a steering wheel: -1 full left, 1 full right. */
export const tilt = { v: 0, on: false };
const FULL = 26, REST = 2.2;
function read(e: DeviceOrientationEvent) {
  if (e.beta === null || e.gamma === null) return; const turned = screen.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0, a = turned === 90 ? e.beta : turned === 270 || turned === -90 ? -e.beta : e.gamma, l = Math.max(0, Math.abs(a) - REST) / (FULL - REST), want = Math.sign(a) * Math.pow(Math.min(1, l), 1.2); tilt.v += (want - tilt.v) * 0.35;
}
/** Must be called from a tap: iPhones ask the player first. False when there is nothing to read or she said no. */
export async function startTilt(): Promise<boolean> {
  if (tilt.on) return true; const D = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent; if (!D) return false; try { if (D.requestPermission && (await D.requestPermission()) !== "granted") return false; } catch { return false; } window.addEventListener("deviceorientation", read); tilt.on = true; return true;
}
export function stopTilt() { if (!tilt.on) return; window.removeEventListener("deviceorientation", read); tilt.on = false; tilt.v = 0; }
