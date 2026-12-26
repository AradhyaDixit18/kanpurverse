/** Has every sound of the bank made in a worker while the world is being got ready; on a browser without one they are made here, one between two pictures. */
import { EARLY, has, keep, RECIPES, sound } from "./bank";

let going: Promise<void> | null = null;
export function makeSounds(): Promise<void> {
  return (going ??= new Promise(done => {
    const names = [...EARLY, ...Object.keys(RECIPES).filter(n => !EARLY.includes(n))].filter(n => !has(n)), here = async () => { for (const n of names) if (!has(n)) { sound(n); await new Promise(r => setTimeout(r, 0)); } done(); };
    try { const w = new Worker(new URL("./bank.worker.ts", import.meta.url)), late = setTimeout(() => { w.terminate(); void here(); }, 15000); /* it has never said a word */ w.onmessage = (e: MessageEvent<[string, Float32Array] | null>) => { clearTimeout(late); if (e.data) keep(e.data[0], e.data[1]); else { w.terminate(); done(); } }; w.onerror = e => { e.preventDefault?.(); clearTimeout(late); w.terminate(); void here(); }; w.postMessage(names); } catch { void here(); }
  }));
}
