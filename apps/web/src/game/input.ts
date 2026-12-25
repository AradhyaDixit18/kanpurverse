"use client";
/** Unified input: keyboard + mouse look + touch joystick/buttons. Read by the controller each frame. */
import { Gaze } from "./thumbs";
/** Which way she looks when the story opens: across The Mall Road to Z Square, with Babloo beside her. */
export const START_YAW = 2.44, START_PITCH = 0.02;
export const camYaw = { v: START_YAW - Math.PI, pitch: START_PITCH, dist: 3.6, mode: 0 as 0 | 1 | 2 | 3, lookBack: false };
/** Where the right thumb is looking. */
export const gaze = new Gaze();
export const input = {
  fwd: 0, right: 0, /** Asked for by a stick, which knows slow from fast. */ analog: false, jump: false, sprint: false, interact: false, horn: false, exit: false, look: { dx: 0, dy: 0 }, zoom: 0, pointerLocked: false,
  touch: { joy: { x: 0, y: 0 }, lookActive: false, jump: false, use: false, /** Thumb pushed past the rim of the stick. */ sprint: false, /** Pedals, shown while driving. */ pedals: false, gas: 0, brake: 0, /** The buttons are on the screen. */ on: false, /** Steering with two buttons: the wheel turns over a moment. */ arrows: false, /** Goes by itself until the brake is touched. */ auto: false, /** Wheel and pedals as they are now. */ wheel: 0, power: 0, /** Put the camera behind her again. */ recentre: false }, lookBackHeld: false,
  /** The weapon wheel is open: the mouse points at a weapon instead of turning the camera. */
  wheel: false, wheelAt: { x: 0, y: 0 },
  /** The action key is held down: tear, open, drink. */
  use: false,
  /** Held Alt/Option: stroll instead of jog. */
  walk: false,
  /** The trigger is held: left mouse button, K, the strike button on a phone, or the right trigger. */
  fire: false, mouseFire: false, touchFire: false, padFire: false,
  /** Right mouse button, left trigger on foot, or the aim button on a phone: sights or guard. */
  aim: false, touchAim: false, padAim: false, mouseAim: false,
  pressedOnce: new Set<string>(),
};
const keys = new Set<string>();
let bound = false;
export function bindInput(canvas: HTMLElement) {
  if (bound) return; bound = true;
  const down = (e: KeyboardEvent) => { if ((e.target as HTMLElement)?.tagName === "INPUT" || (e.target as HTMLElement)?.tagName === "TEXTAREA") return; keys.add(e.code); if (!e.repeat) input.pressedOnce.add(e.code); if (e.code === "Tab" || ["Space", "KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault(); };
  // macOS never sends keyup for a key that was held while Cmd was down (Cmd+Tab, Cmd+`), so releasing Cmd drops every
  // held key; otherwise the throttle would stay stuck on when the window came back.
  const up = (e: KeyboardEvent) => { keys.delete(e.code); if (e.code === "MetaLeft" || e.code === "MetaRight") keys.clear(); };
  window.addEventListener("keydown", down); window.addEventListener("keyup", up);
  const blur = () => { keys.clear(); input.mouseAim = false; input.touchAim = false; input.mouseFire = input.touchFire = input.padFire = false; input.pressedOnce.clear(); Object.assign(input.touch, { jump: false, use: false, sprint: false, gas: 0, brake: 0, wheel: 0, power: 0 }); gaze.still(); input.touch.joy.x = 0; input.touch.joy.y = 0; };
  // Losing focus in any form releases every control: window blur, a hidden tab (Chrome can switch tabs without a blur
  // reaching the page in time), the page being frozen or put in the back/forward cache, and the context menu.
  const hidden = () => { if (document.visibilityState === "hidden") blur(); };
  window.addEventListener("blur", blur); window.addEventListener("pagehide", blur);
  // the right button aims, so on the game itself it must not open a menu or let go of the keys
  const menu = (e: MouseEvent) => { if (e.target === canvas || input.pointerLocked) e.preventDefault(); else blur(); }; window.addEventListener("contextmenu", menu);
  document.addEventListener("visibilitychange", hidden);
  const mousemove = (e: MouseEvent) => { if (!input.pointerLocked) return; if (input.wheel) { const w = input.wheelAt; w.x += e.movementX; w.y += e.movementY; const l = Math.hypot(w.x, w.y); if (l > 130) { w.x *= 130 / l; w.y *= 130 / l; } return; } input.look.dx += e.movementX; input.look.dy += e.movementY; };
  canvas.addEventListener("mousemove", mousemove);
  const wheel = (e: WheelEvent) => { input.zoom += Math.sign(e.deltaY); };
  canvas.addEventListener("wheel", wheel, { passive: true });
  const pointerlock = () => { input.pointerLocked = document.pointerLockElement === canvas; };
  document.addEventListener("pointerlockchange", pointerlock);
  const mdown = (e: MouseEvent) => { if (e.button === 0 && input.pointerLocked && !input.wheel) { input.pressedOnce.add("Mouse0"); input.mouseFire = true; } if (e.button === 2) input.mouseAim = true; };
  const mup = (e: MouseEvent) => { if (e.button === 2) input.mouseAim = false; if (e.button === 0) input.mouseFire = false; };
  canvas.addEventListener("mousedown", mdown); window.addEventListener("mouseup", mup);
  const click = () => { if (!input.pointerLocked && !input.touch.lookActive && !matchMedia("(pointer: coarse)").matches) void (canvas.requestPointerLock?.() as unknown as Promise<void> | undefined)?.catch?.(() => undefined); };
  canvas.addEventListener("click", click);
  return () => {
    window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", blur);
    window.removeEventListener("pagehide", blur); window.removeEventListener("contextmenu", menu); window.removeEventListener("mouseup", mup); document.removeEventListener("visibilitychange", hidden);
    canvas.removeEventListener("mousemove", mousemove); canvas.removeEventListener("wheel", wheel); canvas.removeEventListener("click", click); canvas.removeEventListener("mousedown", mdown);
    document.removeEventListener("pointerlockchange", pointerlock); blur(); input.pointerLocked = false; bound = false;
  };
}
/**
 * Standard-layout gamepad mapping (Xbox/PlayStation order). Buttons map onto the same key codes the keyboard uses,
 * so every action stays in one place. Edit this table to remap.
 */
export const GAMEPAD_MAP: Record<number, { code: string; held?: boolean; key?: boolean }> = {
  0: { code: "Space", held: true }, // A / Cross: jump, handbrake
  1: { code: "KeyF" }, // B / Circle: exit vehicle
  2: { code: "KeyE", held: true }, // X / Square: talk, enter vehicle, story action
  3: { code: "KeyC" }, // Y / Triangle: camera mode
  4: { code: "KeyH", held: true }, // LB: horn
  5: { code: "KeyL" }, // RB: headlights
  8: { code: "KeyM", key: true }, // Back/Share: map
  9: { code: "Escape", key: true }, // Start/Options: pause
  10: { code: "ShiftLeft", held: true }, // left stick click: sprint
  14: { code: "KeyZ" }, // d-pad left: left indicator
  15: { code: "KeyX" }, // d-pad right: right indicator
  12: { code: "KeyR" }, // d-pad up: reset vehicle
};
const padPrev: boolean[] = []; let padFire = false;
const dz = (v: number) => (Math.abs(v) < 0.15 ? 0 : (v - Math.sign(v) * 0.15) / 0.85);
export const gamepad = { connected: false, id: "" };
function pollPad() {
  const pads = typeof navigator !== "undefined" && navigator.getGamepads ? navigator.getGamepads() : [];
  const p = Array.from(pads ?? []).find(Boolean); gamepad.connected = !!p; gamepad.id = p?.id ?? "";
  if (!p) { input.padAim = input.padFire = false; return { fwd: 0, right: 0, held: new Set<string>() }; }
  const held = new Set<string>();
  p.buttons.forEach((b, i) => { const m = GAMEPAD_MAP[i]; if (!m) return; const down = b.pressed || b.value > 0.5;
    if (down && m.held) held.add(m.code);
    if (down && !padPrev[i]) { if (m.key) window.dispatchEvent(new KeyboardEvent("keydown", { code: m.code, key: m.code })); else input.pressedOnce.add(m.code); }
    padPrev[i] = down; });
  const rt = p.buttons[7]?.value ?? 0, lt = p.buttons[6]?.value ?? 0; const trig = rt - lt; input.padAim = lt > 0.4; if (rt > 0.5 && !padFire) input.pressedOnce.add("KeyK"); padFire = rt > 0.5; input.padFire = padFire;
  input.look.dx += dz(p.axes[2] ?? 0) * 14; input.look.dy += dz(p.axes[3] ?? 0) * 10;
  return { fwd: Math.abs(trig) > 0.05 ? trig : -dz(p.axes[1] ?? 0), right: dz(p.axes[0] ?? 0), held };
}
export function pollKeys() {
  const k = (c: string) => keys.has(c); const pad = pollPad(); const h = (c: string) => k(c) || pad.held.has(c);
  const kf = (k("KeyW") || k("ArrowUp") ? 1 : 0) - (k("KeyS") || k("ArrowDown") ? 1 : 0);
  const kr = (k("KeyD") || k("ArrowRight") ? 1 : 0) - (k("KeyA") || k("ArrowLeft") ? 1 : 0);
  const T = input.touch, to = (v: number, want: number, step: number) => v + Math.min(step, Math.max(-step, want - v)); T.wheel = to(T.wheel, T.pedals ? T.joy.x : 0, T.arrows ? 0.075 : 0.25); T.power = to(T.power, T.pedals ? (T.auto && !T.brake ? 1 : T.gas) - T.brake : 0, 0.13);
  input.fwd = kf || pad.fwd || (T.pedals ? T.power : -T.joy.y); input.right = kr || pad.right || (T.pedals ? T.wheel : T.joy.x); input.analog = !kf && !kr;
  input.sprint = h("ShiftLeft") || k("ShiftRight") || T.sprint;
  input.jump = h("Space") || input.touch.jump; input.use = h("KeyE") || k("KeyF") || input.touch.use; input.horn = h("KeyH"); input.lookBackHeld = k("KeyQ"); input.walk = k("AltLeft") || k("AltRight"); input.aim = input.mouseAim || input.touchAim || input.padAim || k("KeyZ"); input.fire = input.mouseFire || input.touchFire || input.padFire || k("KeyK");
}
export function once(code: string) { const had = input.pressedOnce.has(code); if (had) input.pressedOnce.delete(code); return had; }
export function clearOnce() { input.pressedOnce.clear(); }
/** Touch helpers used by the HUD */
export function touchPress(code: string) { input.pressedOnce.add(code); }
/** How far to look round this frame: the mouse at once, a thumb evenly. */
export function consumeLook(dt = 1 / 60) { const g = gaze.take(dt), l = { dx: input.look.dx + g.dx, dy: input.look.dy + g.dy }; input.look.dx = 0; input.look.dy = 0; return l; }
export function consumeZoom() { const z = input.zoom; input.zoom = 0; return z; }
