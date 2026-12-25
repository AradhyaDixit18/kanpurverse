"use client";
/**
 * The sound of the place she is in: the hum of the city, people talking where there are people, engines going by with the rise and fall of
 * passing, sirens and the helicopter, sparrows in the morning, a koel at noon, crickets and dogs after dark, rain, wind and the river.
 * Looks round a dozen times a second and moves the faders; nothing here is drawn.
 */
import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { awake, faders, hear, Loop, play } from "./bus";
import { conduct, tune } from "./radio";
import { revs } from "./sfx";
import { street } from "../game/carjack";
import { sirens } from "../game/Police";
import { chopper } from "../game/Chopper";
import { folk } from "../game/folk";
import { about } from "../game/streetFolk";
import { law } from "../game/law";
import { once } from "../game/input";
import { playerPos, vehicleTelemetry } from "../game/refs";
import { roadsNear } from "../game/roads";
import { weatherNow } from "../game/weather";
import { nightFactor } from "../game/NightLights";
import { VEHICLE_SPECS, type VehicleKind } from "@kanpurverse/shared";
import { useStore, tl } from "../state/store";

const MOTOR: Partial<Record<VehicleKind, string>> = { erickshaw: "whine", cyclerickshaw: "", auto: "auto", cruiser: "thump", sportbike: "sport", scooter: "scooter", bike: "single", bus: "lorry", schoolbus: "lorry", truck: "lorry", van: "diesel", suv: "diesel", muv: "diesel", offroader: "diesel", policejeep: "diesel" };
const PACE: Record<string, { idle: number; top: number; gear: number; gain: number }> = { whine: { idle: 0.2, top: 2, gear: 99, gain: 0.05 }, auto: { idle: 0.62, top: 2.2, gear: 4.2, gain: 0.16 }, thump: { idle: 0.7, top: 2.8, gear: 7, gain: 0.2 }, sport: { idle: 0.4, top: 2.4, gear: 8, gain: 0.13 }, scooter: { idle: 0.6, top: 2.2, gear: 11, gain: 0.12 }, single: { idle: 0.6, top: 2.6, gear: 5.5, gain: 0.13 }, lorry: { idle: 0.8, top: 2.4, gear: 4, gain: 0.26 }, diesel: { idle: 0.75, top: 2.6, gear: 7, gain: 0.15 }, petrol: { idle: 0.6, top: 2.7, gear: 7.5, gain: 0.12 } };
export function Soundstage() {
  const kit = useRef({ hum: new Loop(), talk: new Loop(), birds: new Loop(), night: new Loop(), rain: new Loop(), wind: new Loop(), water: new Loop(), heli: new Loop("sfx"), cars: Array.from({ length: 5 }, () => ({ l: new Loop("motor"), i: -1, d: 0 })), alarms: [new Loop("sfx"), new Loop("sfx"), new Loop("sfx")], next: 0, call: 4, busy: 0, roads: 0 });
  useEffect(() => () => { const k = kit.current; for (const l of [k.hum, k.talk, k.birds, k.night, k.rain, k.wind, k.water, k.heli, ...k.cars.map(c => c.l), ...k.alarms]) l.stop(); }, []);
  useFrame(({ camera }, dt) => {
    const k = kit.current, s = useStore.getState(); if (s.inVehicle && !s.paused && once("KeyN")) { const st = tune(1); s.set({ notice: { text: st ? tl(st.name[0], st.name[1]) : tl("रेडियो बंद", "Radio off"), sub: st ? tl(st.line[0], st.line[1]) : undefined, at: Date.now() } }); }
    k.next -= dt; if (k.next > 0 || !awake()) return; const step = 0.08 - k.next; k.next = 0.08; faders(); const quiet = s.paused || !!s.dead || !!s.arrest, x = playerPos.x, z = playerPos.z, dark = nightFactor(), up = Math.min(1, Math.max(0, playerPos.y - 8) / 50);
    conduct({ menu: false, riding: !!s.inVehicle && vehicleTelemetry.kind !== "cyclerickshaw" && vehicleTelemetry.kind !== "rowboat", stars: s.wanted, near: law.near, quiet: quiet || !!s.dialogue || !!s.cutscene });
    // the hum of the streets round about, thinner at night and from high up
    k.roads -= step; if (k.roads <= 0) { k.roads = 1; k.busy = Math.min(1, roadsNear(x, z, 110).reduce((a, r) => a + r.len * r.w, 0) / 6500); } k.hum.set("rumble", (0.1 + 0.3 * k.busy) * (1 - 0.45 * dark) * (1 - 0.5 * up)); k.wind.set("gale", Math.min(0.5, 0.04 + weatherNow.wind * 0.12 + 0.4 * up + (s.inVehicle ? Math.min(0.3, Math.abs(vehicleTelemetry.speed) * 0.0085) : 0)), 0.9 + Math.min(0.7, Math.abs(vehicleTelemetry.speed) * 0.01 * (s.inVehicle ? 1 : 0))); k.rain.set("rain", weatherNow.rain * 0.42);
    let people = 0; for (const e of folk.values()) if (e.side === "folk" && !e.knockedAt) { const d = Math.hypot(e.pos.x - x, e.pos.z - z); if (d < 38) people += 1 - d / 38; } for (const e of about.now?.list ?? []) if (!e.real && !e.flee && e.away < 70) people += 0.6 * (1 - e.away / 70); k.talk.set("walla", s.wanted ? 0 : Math.min(0.22, people * 0.02) * (1 - 0.4 * dark), 1, 0, 3400); k.birds.set("sparrows", (1 - dark) * 0.055 * (1 - up) * (weatherNow.rain > 0.2 ? 0 : 1)); k.night.set("crickets", dark * 0.075 * (1 - 0.6 * k.busy) * (1 - up)); const bank = Math.max(0, 1 - Math.max(0, z + 1780) / 260); k.water.set("river", bank * 0.16);
    // now and then something further off
    k.call -= step; if (k.call < 0 && !quiet) { k.call = 7 + Math.random() * 15; const a = Math.random() * 6.28, r = 35 + Math.random() * 60, at = { x: x + Math.sin(a) * r, z: z + Math.cos(a) * r }, t = s.worldTime, pick = Math.random(); if (dark > 0.6) play(pick < 0.7 ? "bark" : "cooker", { gain: 0.5, at, reach: 26, vary: 5, echo: 0.4, bus: "city" }); else if (t > 0.22 && t < 0.36 && pick < 0.5) play("bell", { gain: 0.34, at, reach: 34, echo: 0.5, bus: "city" }); else play(pick < 0.34 ? "koel" : pick < 0.62 ? "crow" : pick < 0.8 ? "cooker" : "bark", { gain: 0.36, at, reach: 30, vary: 3, echo: 0.3, bus: "city" }); }
    // the nearest engines, each with a voice until something nearer needs it
    const sim = street.sim, seen = sim ? sim.movers.map((m, i) => ({ m, i, d: m.live && !m.empty ? Math.hypot(m.x - x, m.z - z, m.y - playerPos.y) : Infinity })).filter(c => c.d < 62 && MOTOR[street.kinds[c.i]] !== "").sort((a, b) => a.d - b.d).slice(0, k.cars.length) : []; for (const c of k.cars) if (!seen.some(q => q.i === c.i)) { c.l.set("motor.petrol", 0); c.i = -1; } for (const q of seen) { let c = k.cars.find(v => v.i === q.i); if (!c) { c = k.cars.find(v => v.i < 0); if (!c) continue; c.i = q.i; c.d = q.d; } const name = MOTOR[street.kinds[q.i]] ?? "petrol", p = PACE[name] ?? PACE.petrol, closing = (c.d - q.d) / Math.max(0.05, step); c.d = q.d; const bend = 343 / (343 - Math.max(-40, Math.min(40, closing))); c.l.at("motor." + name, q.m.x, q.m.z, quiet ? 0 : p.gain, revs(p, q.m.v, q.m.v > 1 ? 0.3 : 0) * bend, 9, q.m.y); }
    // police: each car's siren, and the thump of blades
    k.alarms.forEach((l, i) => { const c = sirens[i]; if (!c || quiet || !s.wanted) { l.set("siren.wail", 0); return; } const d = Math.hypot(c.x - x, c.z - z); l.at(d < 34 ? "siren.yelp" : "siren.wail", c.x, c.z, 0.26, 0.97 + i * 0.03, 34); }); const h = chopper.at; if (h && !quiet) { const p = hear(h.x, h.z, 46, h.y); k.heli.set("heli", 0.62 * p.gain, 1, p.pan, 1200 + p.cut * 0.3); } else k.heli.set("heli", 0); void camera; void VEHICLE_SPECS;
  });
  return null;
}
