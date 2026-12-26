/**
 * Central graphics configuration. Every renderer feature reads its value from `resolveGraphics`, so presets
 * (Low/Medium/High/Ultra) and the individual advanced overrides change the same knobs. Nothing here is decorative:
 * each field is consumed by Game.tsx, Sky.tsx, Effects.tsx, Traffic.tsx, NPCs.tsx or Dust.tsx.
 */
export type Quality = "low" | "medium" | "high" | "ultra";
export type ShadowQuality = "off" | "low" | "medium" | "high" | "ultra";
export type AAMode = "off" | "smaa" | "msaa";
export type AOMode = "off" | "half" | "full";
export type Level = "low" | "medium" | "high";

export interface GraphicsOverrides {
  shadows?: ShadowQuality;
  aa?: AAMode;
  ao?: AOMode;
  /** Fog / far-plane distance in metres. */
  viewDistance?: number;
  /** Bloom, grading and vignette. */
  post?: boolean;
  /** Particles, crowd and traffic density. */
  effects?: Level;
  /** Render resolution multiplier on top of device pixel ratio (0.5 – 1.0). */
  resScale?: number;
  /** Drop resolution automatically when frame time is too high. */
  adaptive?: boolean;
  /** Image-based lighting (HDR sky reflections). */
  ibl?: boolean;
}

export interface ResolvedGraphics {
  shadows: ShadowQuality; shadowMap: number; shadowExtent: number; softShadows: boolean; /** Reach (m) and size of the second shadow map, of buildings only; 0 is none. */ farShadow: number; farMap: number; /** Corners and the feet of things are a little darker, as light has less room to get there. */ contact: boolean;
  aa: AAMode; ao: AOMode; post: boolean; ibl: boolean;
  viewDistance: number; fogNear: number; cameraFar: number;
  effects: Level; traffic: number; /** How many different passers-by there are, and how many people are about in a busy street at most. */ crowd: number; throng: number; dustScale: number;
  /** Sharpness: least and most device pixels per CSS pixel, and the millions of pixels a frame may have. */ dpr: [number, number]; pixels: number; resScale: number; adaptive: boolean;
  /** 250 m map tiles kept standing in each direction, and the size of each one's ground mask in pixels. */
  tiles: number; groundMask: number;
  /** Full tree models inside the first distance, light ones to the second, pictures beyond; and how leafy they are. */
  treesNear: number; treesMid: number; treeDetail: number;
  /** Clumps of grass, and how far they reach (m). */
  grass: number; grassReach: number;
  /** Lamps and headlamp beams that throw real light at once. */
  lamps: number; beams: number;
  /** How far away people are still drawn, and the sills, railings and tanks on buildings (m). */
  people: number; trims: number;
  /** How far fine models of things, vehicles and people reach, against High. */ near: number;
  /** How finely the player's own figure is modelled, and other people close by, 0..1. */ herself: number; figures: number;
  /** Small things throw shadows too. */ smallShadows: boolean;
}

/** AO is opt-in: measured on an Apple M2 (13 Nov 2026) N8AO cost High 59→44 FPS and Ultra 60→25 FPS. */
export const PRESETS: Record<Quality, Required<GraphicsOverrides>> = {
  low: { shadows: "low", aa: "off", ao: "off", viewDistance: 260, post: false, effects: "low", resScale: 1, adaptive: true, ibl: true },
  medium: { shadows: "medium", aa: "smaa", ao: "off", viewDistance: 480, post: true, effects: "medium", resScale: 1, adaptive: true, ibl: true },
  high: { shadows: "high", aa: "smaa", ao: "off", viewDistance: 600, post: true, effects: "high", resScale: 1, adaptive: true, ibl: true },
  ultra: { shadows: "ultra", aa: "msaa", ao: "off", viewDistance: 760, post: true, effects: "high", resScale: 1, adaptive: false, ibl: true },
};
const SHADOW_MAP: Record<ShadowQuality, number> = { off: 0, low: 1024, medium: 2048, high: 2048, ultra: 4096 };
const SHADOW_EXTENT: Record<ShadowQuality, number> = { off: 0, low: 30, medium: 42, high: 55, ultra: 70 };
/** How much of the city stands, and how green it is. */
const LAND: Record<Quality, Pick<ResolvedGraphics, "tiles" | "groundMask" | "treesNear" | "treesMid" | "treeDetail" | "grass" | "grassReach" | "lamps" | "beams" | "people" | "trims" | "near" | "herself" | "figures" | "smallShadows">> = {
  low: { tiles: 1, groundMask: 256, treesNear: 16, treesMid: 70, treeDetail: 0.6, grass: 2200, grassReach: 16, lamps: 1, beams: 1, people: 75, trims: 45, near: 0.42, herself: 0.6, figures: 0.5, smallShadows: false },
  medium: { tiles: 2, groundMask: 512, treesNear: 30, treesMid: 120, treeDetail: 0.85, grass: 5200, grassReach: 27, lamps: 3, beams: 2, people: 120, trims: 80, near: 0.75, herself: 0.85, figures: 0.6, smallShadows: true },
  high: { tiles: 2, groundMask: 512, treesNear: 44, treesMid: 160, treeDetail: 1, grass: 10500, grassReach: 34, lamps: 4, beams: 2, people: 160, trims: 110, near: 1, herself: 1, figures: 0.72, smallShadows: true },
  ultra: { tiles: 3, groundMask: 1024, treesNear: 60, treesMid: 210, treeDetail: 1, grass: 24000, grassReach: 42, lamps: 6, beams: 2, people: 210, trims: 160, near: 1.3, herself: 1, figures: 0.8, smallShadows: true },
};
/** Device-pixel-ratio ceiling per preset; the measured Ultra bottleneck was a 1.75 DPR SSAO pass. A phone's small screen needs a high ratio to look sharp, so there the pixel budget decides. */
const DPR_CAP: Record<Quality, number> = { low: 1.75, medium: 1.6, high: 1.5, ultra: 1.5 }, PIXELS: Record<Quality, number> = { low: 0.9, medium: 1.9, high: 3.4, ultra: 6 };
/** The picture may be worked out smaller than the canvas and stretched over it at the end, when time is short (Pace.tsx decides, Effects.tsx does it). The canvas keeps its size: a new one holds everything up for a twentieth of a second. */
export const picture = { scale: 1, /** What the menu's view of the city could be shown at and still run evenly. */ proven: 0.9 };
/** The share of the sharpest picture play begins with, each way. It grows from there where there is time to spare and the screen is coarse enough to show it; most eyes cannot tell the two apart, and it leaves a fifth of the work and the heat behind. */
export const EASY = 0.9;
/** The sharpest picture a window of this size may have. */
export const sharpest = (g: Pick<ResolvedGraphics, "dpr" | "pixels" | "resScale">, w: number, h: number, device: number) => Math.max(0.5, Math.min(device, g.dpr[1], Math.sqrt((g.pixels * 1e6) / Math.max(1, w * h)) * g.resScale));

export function resolveGraphics(quality: Quality, overrides: GraphicsOverrides = {}): ResolvedGraphics {
  const o = { ...PRESETS[quality], ...stripUndefined(overrides) };
  const viewDistance = Math.min(1000, Math.max(160, o.viewDistance));
  const resScale = Math.min(1, Math.max(0.5, o.resScale));
  const cap = DPR_CAP[quality] * resScale;
  return {
    shadows: o.shadows, shadowMap: SHADOW_MAP[o.shadows], shadowExtent: SHADOW_EXTENT[o.shadows], softShadows: o.shadows !== "low", farShadow: { off: 0, low: 0, medium: 190, high: 250, ultra: 330 }[o.shadows], farMap: { off: 0, low: 0, medium: 1024, high: 2048, ultra: 4096 }[o.shadows], contact: o.post && o.ao === "off",
    aa: o.aa, ao: o.post ? o.ao : "off", post: o.post, ibl: o.ibl,
    viewDistance, fogNear: Math.round(viewDistance * 0.3), cameraFar: Math.round(viewDistance * 1.9),
    effects: o.effects, traffic: o.effects === "low" ? 20 : o.effects === "medium" ? 42 : quality === "ultra" ? 92 : 74, crowd: o.effects === "low" ? 12 : o.effects === "medium" ? 20 : 28, throng: o.effects === "low" ? 42 : o.effects === "medium" ? 95 : quality === "ultra" ? 230 : 170,
    dustScale: o.effects === "low" ? 0 : o.effects === "medium" ? 0.6 : 1,
    dpr: [Math.min(0.75 * resScale, cap), cap], pixels: PIXELS[quality], resScale, adaptive: o.adaptive, ...LAND[quality],
  };
}
function stripUndefined<T extends object>(o: T): Partial<T> { const out: Partial<T> = {}; for (const k in o) if (o[k] !== undefined) out[k] = o[k]; return out; }

/**
 * Distance beyond which a whole vehicle is not drawn (or shadowed). Final QA: parked and traffic vehicles 100–600 m away
 * were ~350 of ~1,280 draw calls per frame on High, each 6–8 px wide. Tied to the view distance setting.
 */
export function vehicleCullDistance(viewDistance: number) { return Math.min(320, Math.max(120, viewDistance * 0.4)); }
