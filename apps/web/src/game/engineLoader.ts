import { useStore } from "../state/store";
let pending: Promise<typeof import("./Game")> | undefined;
/** While the menu is on show the preparations take one small step every few frames; Play sets them going at full speed. */
export const haste = { gentle: false };
/** Start the lazy engine download early (menu hover / Play) so the world appears sooner. */
export function loadGameEngine() {
  if (!pending) {
    useStore.getState().set({ loadProgress: 0 });
    pending = import("./Game").then(async module => {
      const report = (fraction: number) => useStore.getState().set({ loadProgress: Math.round(20 + 58 * fraction) });
      report(0); await module.prepareWorld(report); return module; // people, clothes and vehicles first; Opening.tsx then waits for the streets
    }).catch(error => { pending = undefined; throw error; });
  }
  return pending;
}
export function preloadGameEngine(gentle = false) { haste.gentle = gentle; void loadGameEngine().catch(() => { /* The visible engine boundary supplies recovery on render. */ }); }
