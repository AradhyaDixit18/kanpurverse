"use client";
/** Painted lettering for signs, boards and banners, drawn with the device's own Hindi and English fonts. No font file is downloaded. */
import { useEffect, useMemo, type ReactNode } from "react";
import type { ThreeElements } from "@react-three/fiber";
import * as THREE from "three";

export const SIGN_FONT = "'Mukta','Noto Sans Devanagari','Kohinoor Devanagari','Devanagari Sangam MN','Nirmala UI','Mangal',system-ui,sans-serif";
type Align = "left" | "center" | "right";
interface Lettering { fontSize: number; color: string; maxWidth?: number; outlineWidth: number; outlineColor: string; letterSpacing: number; align: Align; weight: number }
export interface SignTextProps extends Omit<ThreeElements["mesh"], "children" | "geometry" | "material"> {
  children?: ReactNode;
  /** Height of one line of letters, in metres. */
  fontSize?: number; color?: string; maxWidth?: number; anchorX?: Align; anchorY?: "top" | "middle" | "bottom";
  outlineWidth?: number; outlineColor?: string; letterSpacing?: number; textAlign?: Align; weight?: number;
}
const words = (node: ReactNode): string => Array.isArray(node) ? node.map(words).join("") : typeof node === "string" || typeof node === "number" ? String(node) : "";
/** Break text into lines no wider than the limit, given a way to measure it. */
export function wrapLines(text: string, limit: number, measure: (s: string) => number): string[] {
  const out: string[] = [];
  for (const paragraph of text.split("\n")) { let line = ""; for (const word of paragraph.split(" ")) { const next = line ? line + " " + word : word; if (line && measure(next) > limit) { out.push(line); line = word; } else line = next; } out.push(line); }
  return out;
}
const EM = 72; // canvas pixels per line height
function paint(text: string, s: Lettering) {
  if (!text || typeof document === "undefined") return null;
  const canvas = document.createElement("canvas"), x = canvas.getContext("2d"); if (!x) return null;
  const px = EM / s.fontSize, font = s.weight + " " + EM + "px " + SIGN_FONT, dress = () => { x.font = font; x.textBaseline = "alphabetic"; x.lineJoin = "round"; x.textAlign = s.align; if ("letterSpacing" in x) x.letterSpacing = s.letterSpacing * EM + "px"; };
  dress(); const lines = wrapLines(text, s.maxWidth ? s.maxWidth * px : Infinity, t => x.measureText(t).width), wide = Math.max(1, ...lines.map(l => x.measureText(l).width));
  const stroke = s.outlineWidth * px, pad = Math.ceil(stroke + EM * 0.14), lineH = EM * 1.34, W = wide + pad * 2, H = lineH * lines.length + pad * 2, k = Math.min(1, 2048 / W);
  canvas.width = Math.ceil(W * k); canvas.height = Math.ceil(H * k); x.scale(k, k); dress();
  const at = s.align === "left" ? pad : s.align === "right" ? W - pad : W / 2;
  lines.forEach((line, i) => { const y = pad + lineH * i + EM * 1.0; if (stroke > 0) { x.strokeStyle = s.outlineColor; x.lineWidth = stroke * 2; x.strokeText(line, at, y); } x.fillStyle = s.color; x.fillText(line, at, y); });
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  return { texture, w: W / px, h: H / px, pad: pad / px };
}

/** A line (or a few) of lettering on a transparent plane facing +Z. Lit like paint, with a little glow so it still reads at dusk. */
export function SignText({ children, fontSize = 1, color = "#ffffff", maxWidth, anchorX = "center", anchorY = "middle", outlineWidth = 0, outlineColor = "#000000", letterSpacing = 0, textAlign, weight = 700, ...mesh }: SignTextProps) {
  const text = words(children), align = textAlign ?? anchorX;
  const sign = useMemo(() => paint(text, { fontSize, color, maxWidth, outlineWidth, outlineColor, letterSpacing, align, weight }), [text, fontSize, color, maxWidth, outlineWidth, outlineColor, letterSpacing, align, weight]);
  const geometry = useMemo(() => {
    if (!sign) return null;
    const g = new THREE.PlaneGeometry(sign.w, sign.h), dx = sign.w / 2 - sign.pad, dy = sign.h / 2 - sign.pad;
    return g.translate(anchorX === "left" ? dx : anchorX === "right" ? -dx : 0, anchorY === "top" ? -dy : anchorY === "bottom" ? dy : 0, 0);
  }, [sign, anchorX, anchorY]);
  useEffect(() => () => { sign?.texture.dispose(); }, [sign]);
  useEffect(() => () => { geometry?.dispose(); }, [geometry]);
  if (!sign || !geometry) return null;
  return <mesh {...mesh} geometry={geometry}><meshStandardMaterial map={sign.texture} emissive="#ffffff" emissiveMap={sign.texture} emissiveIntensity={0.16} transparent depthWrite={false} roughness={0.7} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} /></mesh>;
}
