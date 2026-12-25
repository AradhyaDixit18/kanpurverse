/**
 * The air over Kanpur, computed. Sunlight is followed through a spherical atmosphere of molecules, haze and ozone, which gives the blue
 * of midday, the white band along a dusty horizon, the orange of evening and the violet after it, all from the position of the sun at
 * 26.47° north. One small table holds the whole sky; the dome, the haze over distant streets, the ambient light and the colour of the
 * sun itself are all read from it, so they always agree. Pure maths, tested in tests/atmosphere.test.ts.
 */
type V3 = [number, number, number];
const LAT = (26.47 * Math.PI) / 180, R = 6360, TOP = 6440; // km
/** Scattering per km at sea level (red, green, blue) and scale heights in km. */
const RAY: V3 = [0.0058, 0.0135, 0.0331], OZONE: V3 = [0.00065, 0.00188, 0.00009], HR = 8, HM = 1.2, MIE_ALBEDO = 0.93;
/** Strength of sunlight above the air, in the renderer's light units (a white wall in full sun comes out near 1). */
export const SUNLIGHT = 4.3;
/** Haze: optical depth of dust and smoke straight up. Kanpur's air is rarely clear. */
export const HAZE = { clear: 0.12, thick: 0.6 };

/** Sun direction (x east, y up, z south) at a time of day 0..1. `decl` is the sun's declination in degrees: about +23 in June, -23 in December. */
export function sunAt(t: number, decl = 6): V3 { const h = (t * 24 - 12.15) * (Math.PI / 12), d = (decl * Math.PI) / 180, n = Math.cos(LAT) * Math.sin(d) - Math.sin(LAT) * Math.cos(d) * Math.cos(h); return [-Math.cos(d) * Math.sin(h), Math.sin(LAT) * Math.sin(d) + Math.cos(LAT) * Math.cos(d) * Math.cos(h), -n]; }

// ---- light reaching a height from a direction ----
const TH = 24, TM = 64;
/** What is left of sunlight at each height (rows) for each angle to the vertical (columns). Rebuilt only when the haze changes. */
function lightTable(haze: number) {
  const out = new Float32Array(TH * TM * 3), bm = haze / HM;
  for (let i = 0; i < TH; i++) for (let j = 0; j < TM; j++) {
    const h = ((i / (TH - 1)) ** 2) * 60, u = (j / (TM - 1)) * 2 - 1, mu = Math.sign(u) * u * u, r = R + h, b = r * mu, q = r * r - R * R, hit = mu < 0 && b * b > q; let dr = 0, dm = 0, dz = 0;
    const far = -b + Math.sqrt(b * b - r * r + TOP * TOP), n = 20; for (let k = 0; k < n; k++) { const s0 = far * (k / n) ** 2, s1 = far * ((k + 1) / n) ** 2, s = (s0 + s1) / 2, a = Math.sqrt(r * r + s * s + 2 * r * s * mu) - R, ds = s1 - s0; dr += Math.exp(-Math.max(0, a) / HR) * ds; dm += Math.exp(-Math.max(0, a) / HM) * ds; dz += Math.max(0, 1 - Math.abs(a - 25) / 15) * ds; }
    // the ground hides the sun; ease it out over the width of the disc and a little refraction
    const dip = Math.acos(Math.min(1, R / r)), ang = Math.asin(Math.max(-1, Math.min(1, mu))) + dip, seen = hit ? Math.max(0, 1 + ang / 0.016) : 1; for (let c = 0; c < 3; c++) out[(i * TM + j) * 3 + c] = seen * Math.exp(-(RAY[c] * dr + (bm / MIE_ALBEDO) * dm + OZONE[c] * dz));
  }
  return out;
}
function readLight(T: Float32Array, h: number, mu: number, out: V3) { const a = Math.min(TH - 1.001, Math.sqrt(Math.max(0, h) / 60) * (TH - 1)), b = ((Math.sign(mu) * Math.sqrt(Math.abs(mu)) + 1) / 2) * (TM - 1), i = Math.floor(a), j = Math.min(TM - 2, Math.floor(b)), u = a - i, v = b - j; for (let c = 0; c < 3; c++) { const p = (i * TM + j) * 3 + c; out[c] = (T[p] * (1 - v) + T[p + 3] * v) * (1 - u) + (T[p + TM * 3] * (1 - v) + T[p + TM * 3 + 3] * v) * u; } return out; }

// ---- the sky table ----
/** Columns run from the sun's bearing round to the opposite one; rows from the horizon to straight up, closer together near the horizon. */
export const SKY = { w: 32, h: 32 };
export interface Air { /** Sunlight times density along each line of sight, without the glow around the sun: scattered by air, then by haze. rgba, row by row, haze half on top. */ table: Float32Array; sun: V3; sunColour: V3; haze: number }
export const newAir = (): Air => ({ table: new Float32Array(SKY.w * SKY.h * 2 * 4), sun: [0, 1, 0], sunColour: [1, 1, 1], haze: HAZE.clear });
const tables = new Map<number, Float32Array>();
const phaseR = (c: number) => (3 / (16 * Math.PI)) * (1 + c * c);
export const phaseM = (c: number, g = 0.78) => ((3 / (8 * Math.PI)) * (1 - g * g) * (1 + c * c)) / ((2 + g * g) * Math.pow(Math.max(1e-4, 1 + g * g - 2 * g * c), 1.5));
const tidy = (haze: number) => Math.round(haze * 50) / 50, lightFor = (hz: number) => { let T = tables.get(hz); if (!T) { T = lightTable(hz); tables.set(hz, T); } return T; };
/** After sunset daylight fades a thousandfold in half an hour, but eyes open up with it and dusk stays a time one can see in. Lamps are not raised by this. */
export const twilight = (up: number) => (up > 0.085 ? 1 : Math.min(9, Math.exp((0.085 - up) * 15)));
/** Colour of direct sunlight on the street. */
export function sunlight(sun: V3, haze: number): V3 { const l = readLight(lightFor(tidy(haze)), 0.13, sun[1], [0, 0, 0]), k = SUNLIGHT * twilight(sun[1]); return [l[0] * k, l[1] * k * 0.985, l[2] * k * 0.96]; }
/** Work out rows `from` to `to` of the sky table. */
function fillRows(table: Float32Array, sun: V3, hz: number, from: number, to: number) {
  const low = Math.min(1, Math.max(0, (0.03 - sun[1]) / 0.08)), blue = low * low * (3 - 2 * low), gain = SUNLIGHT * twilight(sun[1]), T = lightFor(hz), l: V3 = [0, 0, 0], bm = hz / HM, y0 = R + 0.13, flat = Math.hypot(sun[0], sun[2]) || 1e-6;
  for (let j = from; j < to; j++) for (let i = 0; i < SKY.w; i++) {
    const e = ((j / (SKY.h - 1)) ** 2 * Math.PI) / 2, az = (i / (SKY.w - 1)) * Math.PI, dy = Math.sin(e), dh = Math.cos(e), cosS = sun[1] * dy + flat * dh * Math.cos(az), sunUp = sun[1], sunAlong = flat * Math.cos(az), far = -y0 * dy + Math.sqrt(y0 * y0 * (dy * dy - 1) + TOP * TOP), n = 26; let dr = 0, dm = 0, dz = 0; const a: V3 = [0, 0, 0], m: V3 = [0, 0, 0], pr = phaseR(cosS);
    for (let k = 0; k < n; k++) {
      const s0 = far * (k / n) ** 2.2, s1 = far * ((k + 1) / n) ** 2.2, s = (s0 + s1) / 2, ds = s1 - s0, x = s * dh, y = y0 + s * dy, r = Math.sqrt(x * x + y * y), h = r - R, nr = Math.exp(-h / HR), nm = Math.exp(-h / HM), mu = (sunAlong * x + sunUp * y) / r; dr += nr * ds * 0.5; dm += nm * ds * 0.5; dz += Math.max(0, 1 - Math.abs(h - 25) / 15) * ds * 0.5; readLight(T, h, mu, l);
      for (let c = 0; c < 3; c++) { const t = Math.exp(-(RAY[c] * dr + (bm / MIE_ALBEDO) * dm + OZONE[c] * dz)) * ds, air1 = RAY[c] * nr, dust = bm * nm; a[c] += t * (l[c] * air1 * pr + /* light that has bounced more than once has no direction left */ (air1 * 0.55 + dust * 0.62) * 0.0796 * l[c]); m[c] += t * l[c] * dust; } dr += nr * ds * 0.5; dm += nm * ds * 0.5; dz += Math.max(0, 1 - Math.abs(h - 25) / 15) * ds * 0.5;
    }
    // the blue hour: light that has come a long way through the ozone, everywhere but low over the place where the sun went down
    const b = blue * (1 - 0.92 * Math.exp(-e * 4.5) * Math.max(0, Math.cos(az * 0.7))), tint = [1 - 0.52 * b, 1 - 0.1 * b, 1 + 0.75 * b]; const p = (j * SKY.w + i) * 4, q = p + SKY.w * SKY.h * 4; for (let c = 0; c < 3; c++) { table[p + c] = a[c] * gain * tint[c]; table[q + c] = m[c] * gain * tint[c]; } table[p + 3] = table[q + 3] = 1;
  }
}
/** Fill the whole table at once, about five milliseconds. */
export function fillAir(air: Air, sun: V3, haze: number) { air.sun = sun; air.haze = tidy(haze); air.sunColour = sunlight(sun, haze); fillRows(air.table, sun, air.haze, 0, SKY.h); return air; }
/** Keeps a sky up to date a few rows per frame, so the sun can move without a hitch. */
export class LiveAir {
  air = newAir(); private work = newAir(); private row = -1; private started = false;
  /** True when a finished sky is ready to show. */
  step(sun: V3, haze: number) {
    const a = this.air; a.sunColour = sunlight(sun, haze); if (!this.started || Math.hypot(sun[0] - a.sun[0], sun[1] - a.sun[1], sun[2] - a.sun[2]) > 0.3) { this.started = true; this.row = -1; fillAir(a, sun, haze); return true; } // the first sky, or a night slept through: all of it now
    if (this.row < 0) { if (Math.hypot(sun[0] - a.sun[0], sun[1] - a.sun[1], sun[2] - a.sun[2]) < 0.0025 && tidy(haze) === a.haze) return false; this.work.sun = sun; this.work.haze = tidy(haze); this.row = 0; }
    fillRows(this.work.table, this.work.sun, this.work.haze, this.row, Math.min(SKY.h, this.row + 4)); this.row += 4; if (this.row < SKY.h) return false; this.row = -1; [a.table, this.work.table] = [this.work.table, a.table]; a.sun = this.work.sun; a.haze = this.work.haze; return true;
  }
}
/** Brightness of the sky in a direction (the disc itself left out). Same reading as the shader's. */
export function skyAt(air: Air, d: V3): V3 {
  const s = air.sun, f = Math.hypot(d[0], d[2]) || 1e-6, g = Math.hypot(s[0], s[2]) || 1e-6, az = Math.acos(Math.max(-1, Math.min(1, (d[0] * s[0] + d[2] * s[2]) / (f * g)))), u = (az / Math.PI) * (SKY.w - 1), v = Math.sqrt(Math.max(0, Math.asin(Math.max(0, Math.min(1, d[1])))) / (Math.PI / 2)) * (SKY.h - 1), i = Math.min(SKY.w - 2, Math.floor(u)), j = Math.min(SKY.h - 2, Math.floor(v)), a = u - i, b = v - j, pm = phaseM(d[0] * s[0] + d[1] * s[1] + d[2] * s[2]);
  const at = (o: number, c: number) => { const p = o + (j * SKY.w + i) * 4 + c, T = air.table; return (T[p] * (1 - a) + T[p + 4] * a) * (1 - b) + (T[p + SKY.w * 4] * (1 - a) + T[p + SKY.w * 4 + 4] * a) * b; }; return [0, 1, 2].map(c => at(0, c) + at(SKY.w * SKY.h * 4, c) * pm) as V3;
}
/** Light falling on level ground from the whole sky, without the sun. */
export function skyLight(air: Air): V3 { const o: V3 = [0, 0, 0], n = 8, m = 10; for (let j = 0; j < n; j++) { const e = ((j + 0.5) / n) * (Math.PI / 2); for (let i = 0; i < m; i++) { const a = ((i + 0.5) / m) * Math.PI * 2, c = skyAt(air, [Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)]), w = Math.sin(e) * Math.cos(e) * (Math.PI / 2 / n) * ((Math.PI * 2) / m); for (let k = 0; k < 3; k++) o[k] += c[k] * w; } } return o; }

/** Shader side: `skyRadiance(direction)` reads the same table. Needs uniforms uSky (the table), uSunDir, uNightSky, uGrey (cloud cover that takes the colour and a good part of the light out) and uDust (sand in the air). */
export const SKY_GLSL = `uniform sampler2D uSky; uniform vec3 uSunDir; uniform float uNightSky; uniform float uGrey; uniform float uDust;
  vec3 skyRadiance(vec3 d) {
    float az = acos(clamp(dot(normalize(d.xz + 1e-5), normalize(uSunDir.xz + 1e-5)), -1.0, 1.0)) / 3.14159265, e = sqrt(asin(clamp(d.y, 0.0, 1.0)) / 1.5707963); vec2 uv = vec2((az * ${(SKY.w - 1).toFixed(1)} + 0.5) / ${SKY.w.toFixed(1)}, (e * ${(SKY.h - 1).toFixed(1)} + 0.5) / ${(SKY.h * 2).toFixed(1)});
    float c = dot(d, uSunDir), g = 0.78, pm = 0.1193662 * (1.0 - g * g) * (1.0 + c * c) / ((2.0 + g * g) * pow(max(1e-4, 1.0 + g * g - 2.0 * g * c), 1.5));
    vec3 night = mix(vec3(0.036, 0.026, 0.021), vec3(0.0075, 0.0105, 0.021), pow(clamp(d.y, 0.0, 1.0), 0.35)) * uNightSky; // the glow of the city under a dark sky
    vec3 sky = texture2D(uSky, uv).rgb + texture2D(uSky, uv + vec2(0.0, 0.5)).rgb * mix(pm, 0.11, uGrey * 0.8); sky = mix(sky, vec3(dot(sky, vec3(0.3, 0.5, 0.2))) * vec3(0.96, 0.99, 1.03), uGrey * 0.95) * (1.0 - 0.42 * uGrey); return mix(sky, vec3(dot(sky, vec3(0.4, 0.45, 0.15))) * vec3(1.42, 0.92, 0.48), uDust * 0.88) + night * (1.0 + 0.6 * uGrey);
  }`;
/** How far the camera opens up as the light goes, from the light on the ground plus whatever `extra` the moon and the city add. */
export function exposureFor(air: Air, extra = 0) { const s = skyLight(air), l = Math.max(0, air.sun[1]), e = extra + (s[0] * 0.21 + s[1] * 0.72 + s[2] * 0.07) + (air.sunColour[0] * 0.21 + air.sunColour[1] * 0.72 + air.sunColour[2] * 0.07) * l; return Math.min(6, 1.98 * Math.pow(2.6 / Math.max(0.02, e), 0.36)); }
