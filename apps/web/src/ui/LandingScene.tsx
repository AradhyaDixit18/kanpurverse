"use client";
/** The live view of Bada Chauraha behind the front page, on computers that can draw it with ease. Phones and saving-data visitors get the evening sky alone. */
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
const MenuScene = dynamic(() => import("./MenuScene"), { ssr: false, loading: () => null });
export function LandingScene() {
  const [on, setOn] = useState(false);
  useEffect(() => { const link = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection; if (link?.saveData || !window.matchMedia("(min-width: 900px) and (pointer: fine)").matches) return; let gl: RenderingContext | null = null; try { gl = document.createElement("canvas").getContext("webgl2"); } catch { /* no graphics */ } if (!gl) return; const t = setTimeout(() => setOn(true), 500); return () => clearTimeout(t); }, []);
  return on ? <MenuScene /> : null;
}
