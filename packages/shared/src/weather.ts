/**
 * Weather model. Pure and deterministic: no three.js, no React, no clock. The renderer reads a `WeatherLook` and applies it to
 * the sky, fog, lights, roads and rain; the driving model reads `grip`. Every field is a multiplier or a 0..1 amount, so
 * "clear" is the identity and the existing look is unchanged when weather is clear.
 */
export type WeatherKind = "clear" | "overcast" | "rain" | "fog" | "storm" | "dust";
export const WEATHER_KINDS: readonly WeatherKind[] = ["clear", "overcast", "rain", "fog", "storm", "dust"];

export interface WeatherLook {
  /** Multiplier on direct sunlight. */ sun: number;
  /** Multiplier on ambient and sky light (overcast skies light shadows from everywhere). */ ambient: number;
  /** 0..1 pull of sky and fog colour towards grey. */ grey: number;
  /** 0..1 cloud cover in the sky shader. */ cloud: number;
  /** Multipliers on the fog near and far distances. */ fogNear: number; fogFar: number;
  /** 0..1 rain intensity (drives the streaks). */ rain: number;
  /** 0..1 road wetness (lower roughness, darker asphalt, stronger reflections). */ wet: number;
  /** Multiplier on tyre grip on road surfaces. */ grip: number;
  /** 0..1 wind strength: sways leaves and branches and slants the rain. */ wind: number;
  /** 0..1 sand in the air: an andhi turns the sky brown. */ dust: number;
  /** 0..1 lightning about. */ thunder: number;
}

export const WEATHER_LOOKS: Record<WeatherKind, WeatherLook> = {
  clear: { sun: 1, ambient: 1, grey: 0, cloud: 0, fogNear: 1, fogFar: 1, rain: 0, wet: 0, grip: 1, wind: 0.28, dust: 0, thunder: 0 },
  overcast: { sun: 0.38, ambient: 1.2, grey: 0.45, cloud: 1, fogNear: 0.85, fogFar: 0.9, rain: 0, wet: 0, grip: 1, wind: 0.4, dust: 0, thunder: 0 },
  rain: { sun: 0.22, ambient: 1.15, grey: 0.6, cloud: 1, fogNear: 0.5, fogFar: 0.65, rain: 0.8, wet: 1, grip: 0.88, wind: 0.6, dust: 0, thunder: 0 },
  fog: { sun: 0.45, ambient: 1.2, grey: 0.4, cloud: 0.5, fogNear: 0.06, fogFar: 0.3, rain: 0, wet: 0.35, grip: 0.95, wind: 0.1, dust: 0, thunder: 0 },
  storm: { sun: 0.1, ambient: 1.05, grey: 0.8, cloud: 1, fogNear: 0.4, fogFar: 0.5, rain: 1, wet: 1, grip: 0.84, wind: 1, dust: 0, thunder: 1 },
  dust: { sun: 0.34, ambient: 1.1, grey: 0.15, cloud: 0.7, fogNear: 0.2, fogFar: 0.26, rain: 0, wet: 0, grip: 0.96, wind: 1, dust: 1, thunder: 0.12 },
};

export type SkySeason = "summer" | "monsoon" | "winter";
/** How often each kind of spell comes, by season. An andhi blows only on a hot afternoon, fog lies only in the small hours of winter. */
const ODDS: Record<SkySeason, [WeatherKind, number][]> = {
  summer: [["clear", 58], ["overcast", 12], ["dust", 18], ["storm", 12]],
  monsoon: [["clear", 38], ["overcast", 18], ["rain", 24], ["storm", 20]],
  winter: [["clear", 56], ["overcast", 14], ["rain", 14], ["storm", 6], ["fog", 10]],
};
const LONG: Record<WeatherKind, [number, number]> = { clear: [260, 420], overcast: [90, 170], rain: [120, 210], storm: [120, 190], fog: [170, 260], dust: [80, 130] };
/** What the weather does next: a list of kinds and how many seconds of play each lasts. Rain announces itself with clouds and leaves them behind. `r` gives numbers from 0 to 1. */
export function nextSpell(season: SkySeason, hour: number, last: WeatherKind, r: () => number): [WeatherKind, number][] {
  const list = ODDS[season].filter(([k]) => (k !== "fog" || hour < 9 || hour > 22) && (k !== "dust" || (hour > 11 && hour < 20)) && (k !== last || k === "clear")), sum = list.reduce((a, [, w]) => a + w, 0); let at = r() * sum, kind: WeatherKind = "clear"; for (const [k, w] of list) { at -= w; if (at <= 0) { kind = k; break; } }
  const long = Math.round(LONG[kind][0] + r() * (LONG[kind][1] - LONG[kind][0])); if (kind === "rain" || kind === "storm") return [["overcast", 34 + Math.round(r() * 20)], [kind, long], ["overcast", 45], ["clear", 200]]; if (kind === "dust") return [["dust", long], r() < 0.4 ? ["rain", 90] : ["overcast", 60], ["clear", 220]]; return [[kind, long]];
}

export const cloneLook = (l: WeatherLook): WeatherLook => ({ ...l });

/**
 * Move `cur` towards `target` in place and return it. Changes ease in over a few seconds. Roads dry far more slowly than rain
 * stops, so a wet street stays wet for a while after the shower ends.
 */
export function stepLook(cur: WeatherLook, target: WeatherLook, dt: number, rate = 0.45): WeatherLook {
  const k = 1 - Math.exp(-Math.max(0, dt) * rate);
  const dry = 1 - Math.exp(-Math.max(0, dt) * rate * 0.2);
  for (const key of Object.keys(cur) as (keyof WeatherLook)[]) {
    const kk = key === "wet" && target.wet < cur.wet ? dry : k;
    cur[key] += (target[key] - cur[key]) * kk;
    if (Math.abs(target[key] - cur[key]) < 1e-4) cur[key] = target[key];
  }
  return cur;
}
