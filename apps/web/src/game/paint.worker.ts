/** Paints ground, walls and faces beside the page (paintShop.ts). */
import { faceArt } from "./faceArt";
import { surfacePixels, SURFACES } from "./proceduralTextures";
import type { Painted } from "./paintShop";

const post = (m: Painted | null, cargo: Transferable[] = []) => (self as unknown as { postMessage: (m: unknown, t: Transferable[]) => void }).postMessage(m, cargo);
self.onmessage = () => {
  const face = (f: boolean) => { const a = faceArt(f); post({ face: f, art: a }, [a.colour.buffer as ArrayBuffer, a.relief.buffer as ArrayBuffer]); }; face(true);
  for (const s of SURFACES) { const p = surfacePixels(s); post({ surface: s, pixels: p }, [p.color.buffer, p.normal.buffer]); } face(false); post(null);
};
