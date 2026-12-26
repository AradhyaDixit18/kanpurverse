/**
 * Asphalt, plaster, grass and faces are worked out point by point: a second and a half of arithmetic that used to hold up the menu and the
 * loading screen. A worker does it meanwhile. On a browser that cannot run one, whoever needs a surface or a face paints it on the spot.
 */
import { keepFace, type FaceArt } from "./faceArt";
import { keepSurface, type SurfaceName, type SurfacePixels } from "./proceduralTextures";

export type Painted = { face: boolean; art: FaceArt } | { surface: SurfaceName; pixels: SurfacePixels };
let going: Promise<void> | null = null;
export function paintAhead(): Promise<void> {
  return (going ??= new Promise(done => {
    try {
      const w = new Worker(new URL("./paint.worker.ts", import.meta.url)); const late = setTimeout(() => { w.terminate(); done(); }, 15000); /* it has never said a word */ w.onerror = e => { e.preventDefault?.(); clearTimeout(late); w.terminate(); done(); };
      w.onmessage = (e: MessageEvent<Painted | null>) => { const m = e.data; clearTimeout(late); if (!m) { w.terminate(); done(); } else if ("art" in m) keepFace(m.face, m.art); else keepSurface(m.surface, m.pixels); }; w.postMessage(null);
    } catch { done(); }
  }));
}
