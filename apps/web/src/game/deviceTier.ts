/** Picks starting graphics from what the browser says about the device; play then moves it up or down if the guess was wrong. */
import type { Quality } from "./graphics";

export interface Device { gpu: string; touch: boolean; /** Shorter side of the screen in CSS pixels. */ side: number; cores: number; /** Gigabytes, as far as the browser will say. */ memory: number }
export function readDevice(): Device {
  const nav = navigator as Navigator & { deviceMemory?: number }; let gpu = "";
  try { const c = document.createElement("canvas"), gl = (c.getContext("webgl2") ?? c.getContext("webgl")) as WebGLRenderingContext | null; if (gl) { const ext = gl.getExtension("WEBGL_debug_renderer_info"); gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || "unnamed"); if (withheld(gpu) && /mac/i.test(nav.platform ?? "") && !nav.maxTouchPoints && gl.getExtension("WEBGL_compressed_texture_astc")) gpu = "Apple M (name withheld)"; gl.getExtension("WEBGL_lose_context")?.loseContext(); } } catch { /* no graphics information */ }
  return { gpu, touch: matchMedia("(pointer: coarse)").matches, side: Math.min(screen.width, screen.height), cores: nav.hardwareConcurrency || 4, memory: nav.deviceMemory ?? 4 };
}
/** Some browsers, Brave among them, keep the name of the graphics chip to themselves. On a Mac the kinds of picture it can unpack still tell Apple's own chips from the older ones. */
export const withheld = (gpu: string) => /^(brave|unnamed|webkit webgl|apple gpu|generic renderer)?$/i.test(gpu.trim());
export const isPhone = (d: Device) => d.touch && d.side < 600;
export function guessQuality(d: Device): Quality {
  const g = d.gpu.toLowerCase(); if (/swiftshader|llvmpipe|softpipe|basic render/.test(g)) return "low";
  if (d.touch) { // phones and tablets: memory runs out before speed does
    const adreno = Number(/adreno[^0-9]*(\d{3})/.exec(g)?.[1] ?? 0), mali = Number(/mali-g(\d{2,3})/.exec(g)?.[1] ?? 0), strong = adreno >= 730 || mali >= 710 || /immortalis|xclipse 9|apple m\d/.test(g) || (/apple gpu/.test(g) && d.side >= 740); return strong && d.memory >= 6 ? "medium" : strong && !isPhone(d) ? "medium" : "low";
  }
  if (/apple m\d+ (pro|max|ultra)|apple m \(|rtx|radeon rx [67]\d{3}|geforce gtx 1[06][678]\d/.test(g)) return "high"; if (/apple|nvidia|geforce|radeon rx|arc/.test(g)) return d.cores >= 8 ? "high" : "medium"; if (/iris|radeon/.test(g)) return "medium"; if (/intel|uhd|hd graphics/.test(g)) return "low";
  return d.cores >= 8 && d.memory >= 8 ? "medium" : "low";
}
