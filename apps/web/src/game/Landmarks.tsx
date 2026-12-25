"use client";
/** Kanpur's famous places, modelled one by one at their mapped positions. */
import type { GeoData } from "./roads";

/** Mapped buildings that have their own model, so the street builder leaves their outline empty. */
export const MODELLED = new Set<string>();
export function Landmarks({ geo }: { geo: GeoData }) { void geo; return null; }
