import { useStore } from "../state/store";
let pending: Promise<typeof import("./Game")> | undefined;
/** Start the lazy engine download early (menu hover / Play) so the world appears sooner. */
export function loadGameEngine() {
  if (!pending) {
    useStore.getState().set({ loadProgress: 0 });
    pending = import("./Game").then(async module => {
      const report = (fraction: number) => useStore.getState().set({ loadProgress: Math.round(25 + 75 * fraction) });
      report(0); await module.prepareWorld(report); return module; // the city appears only when everything in it is built
    }).catch(error => { pending = undefined; throw error; });
  }
  return pending;
}
export function preloadGameEngine() { void loadGameEngine().catch(() => { /* The visible engine boundary supplies recovery on render. */ }); }
