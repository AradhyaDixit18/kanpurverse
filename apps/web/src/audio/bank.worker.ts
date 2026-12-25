/** Works the sounds out beside the page, so that neither the loading screen nor play has to wait for them. */
import { sound } from "./bank";

const post = (m: unknown, cargo: Transferable[] = []) => (self as unknown as { postMessage: (m: unknown, t: Transferable[]) => void }).postMessage(m, cargo);
self.onmessage = (e: MessageEvent<string[]>) => { for (const n of e.data) { const b = sound(n).slice(); post([n, b], [b.buffer]); } post(null); };
