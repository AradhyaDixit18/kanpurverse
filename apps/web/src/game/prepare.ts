/**
 * Builds everything that is generated in code before the city appears: ground surfaces, bodies, hair, clothes, fabrics and
 * movements. The work is sliced so the loading screen keeps moving, its progress is real, and nobody's clothes have to be
 * cut in the middle of play.
 */
import { paintAhead } from "./paintShop";
import { HAIR_STYLES, humanBody, humanHair } from "./proceduralHuman";
import { halfClips, humanClips } from "./motionClips";
import { bandGeometry, bottomGeometry, cloth, shoeGeometry, topGeometry } from "./proceduralClothes";
import { haste } from "./engineLoader";
import { farPerson, rehearsePerson } from "./HumanAvatar";
import { movesTexture } from "./crowdMoves";
import { COMPANY, elder, npcLook, passers, POLICE, SQUAD, stallLook, stranger, STRANGERS } from "./cast";
import { graphicsNow } from "../state/store";
import { RIDER_DETAIL } from "./riders";
import { carGeometry, DESIGNS } from "./carBody";
import { kitGeometry, wheelLayout, wheelMesh } from "./vehicleKit";
import { plainly } from "./vehicleModels";
import { YARD } from "./yardModels";
import { yardGrades } from "./Yards";
import { fanGeometry } from "./vehicleKit";
import { PARKED, parkedModels } from "./ParkedBikes";
import { farCrew, farModels } from "./FarTraffic";
import { FLEET } from "./Traffic";
import { WEAPON_IDS, weaponGeometry } from "./weaponModels";
import { weaponIcon } from "../ui/modelIcon";
import { makeSounds } from "../audio/bankMaker";
import { wallAd, WALL_ADS } from "./Shops";
import { homeFan } from "./Homes";
import { roomsAhead } from "./rooms";
import { cityStream } from "./cityStream";
import { TILE } from "./groundMask";
import { homeRoom, shopRoom } from "./roomModels";
import { grainSheets } from "./grain";
import { playerPos } from "./refs";
import { HOMES, NPCS, SHOPS, VEHICLE_SPECS, type VehicleKind } from "@kanpurverse/shared";

/** Shops and houses near where she starts; the rest are made as she comes towards them (rooms.ts). */
const within = (p: [number, number]) => Math.hypot(p[0] - playerPos.x, p[1] - playerPos.z) < 260;
/** Bodies, hair and clothes at one fineness, for the many who wear them. */
const folk = (d: number) => [
  () => humanBody(true, d), () => humanBody(false, d), ...Object.keys(HAIR_STYLES).map(n => () => humanHair(n, d)),
  ...(["shirt", "fullshirt", "tee", "kurta", "tucked"] as const).map(c => () => topGeometry(c, false, d)), ...(["kurti", "blouse"] as const).map(c => () => topGeometry(c, true, d)),
  ...(["jeans", "salwar"] as const).map(c => () => bottomGeometry(c, false, d)), ...(["leggings", "salwar", "palazzo", "saree"] as const).map(c => () => bottomGeometry(c, true, d)),
  () => shoeGeometry("std", d), () => shoeGeometry("juttis", d), () => bandGeometry("dupatta", "kurti", true, d), () => bandGeometry("pallu", "blouse", true, d), () => bandGeometry("belt", "tucked", false, d),
];
/** Everything for one picture quality: `herself` and `figures` say how finely people are modelled. */
export const stepsFor = ({ herself, figures }: { herself: number; figures: number }): (() => unknown)[] => [
  () => grainSheets(graphicsNow().near >= 0.75), () => { humanClips(); halfClips(); },
  // Kanupriya
  () => humanBody(true, herself), () => humanHair("Hair_Plait", herself), () => topGeometry("kurti", true, herself), () => bottomGeometry("jeans", true, herself), () => shoeGeometry("std", herself), () => bandGeometry("strap", "kurti", true, herself),
  // everyone else, and the same people coarser, across the street or riding in the traffic
  ...[...new Set([figures, ...RIDER_DETAIL])].flatMap(folk),
  // every vehicle, near and far
  ...(Object.keys(VEHICLE_SPECS) as VehicleKind[]).flatMap(k => [() => (DESIGNS[k] ? kitGeometry(k) : plainly(kitGeometry(k))), () => { for (const w of wheelLayout(k)) plainly(wheelMesh(VEHICLE_SPECS[k].wheelR, w.width, w.style)); }, ...(DESIGNS[k] ? [() => carGeometry(k), () => carGeometry(k, 0.1)] : [])]),
  ...PARKED.map(k => () => parkedModels(k)),
  ...(["plain", "check", "stripe", "print", "denim", "silk", "leather", "knit"] as const).map(w => () => cloth(0xffffff, w)),
  ...Object.keys(YARD).map(n => () => yardGrades(n)), () => fanGeometry(), ...WEAPON_IDS.flatMap(w => [() => weaponGeometry(w), () => weaponIcon(w)]),
  // shops and houses, near and far
  () => homeFan(), ...WALL_ADS.map((_, i) => () => wallAd(i)),
];
/** The shops and houses round about, and the streets she will stand in, are built by workers meanwhile. */
const nearRooms = () => [...new Set([...SHOPS.map((s, i) => (within(s.p) ? shopRoom(s, i) : "")), ...HOMES.map(h => (within(h.p) ? homeRoom(h.style) : ""))])].filter(Boolean);
function streetsAhead() { const g = graphicsNow(), tx = Math.floor(playerPos.x / TILE), tz = Math.floor(playerPos.z / TILE), list: { key: string; close: boolean; d: number }[] = []; for (let a = -g.tiles; a <= g.tiles; a++) for (let b = -g.tiles; b <= g.tiles; b++) list.push({ key: tx + a + "," + (tz + b), close: g.tiles > 1 && Math.abs(a) <= 1 && Math.abs(b) <= 1 || (a === 0 && b === 0), d: a * a + b * b }); cityStream().ahead(list.sort((p, q) => p.d - q.d), g.groundMask); }
/** Everyone who can turn up in the street, dressed in advance. */
const cast = () => [...HOMES.flatMap(h => (h.host ? [elder(h.host.seed, h.host.body === "f")] : [])), ...passers(graphicsNow().crowd), ...NPCS.map(npcLook), ...STRANGERS.map(stranger), ...POLICE, ...SQUAD, ...Array.from({ length: COMPANY }, (_, i) => stallLook("vendor", i)), ...Array.from({ length: COMPANY }, (_, i) => stallLook("customer", i))].map(l => () => rehearsePerson(l.app, l.kit)).concat(() => { movesTexture(); }, ...passers(graphicsNow().crowd).map(l => () => { farPerson(l.app, l.kit); }));
/** Every kind of vehicle in the traffic with everybody who rides it, as seen from far off. */
const fleet = () => [...new Map(FLEET.slice(0, graphicsNow().traffic).map((k, i) => [k + farCrew(k, i), [k, farCrew(k, i)] as const])).values()].map(([k, c]) => () => { farModels(k, c); });
/** Let the page breathe between two steps. A timer would wait four milliseconds each time, four hundred times over. */
const breathe = () => new Promise<void>(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
let ready: Promise<void> | null = null;
/** Run every step once, reporting 0..1. Later calls share the same promise. */
export function prepareWorld(report: (fraction: number) => void = () => undefined): Promise<void> {
  return (ready ??= (async () => {
    const sounds = makeSounds(), paint = paintAhead(), rooms = roomsAhead(nearRooms(), graphicsNow().near >= 0.75); streetsAhead(); let last = performance.now(); const things = stepsFor(graphicsNow()), steps = [...things, ...cast(), ...fleet()], rest = (ms: number) => new Promise(r => setTimeout(r, ms));
    for (let i = 0; i < steps.length; i++) {
      while (haste.gentle && i >= things.length) { await rest(80); last = performance.now(); } // dressing people is the heavy part: it waits for Play
      steps[i]();
      if (haste.gentle) { await rest(80); last = performance.now(); continue; }
      if (performance.now() - last > 28) { report((i + 1) / steps.length); await breathe(); last = performance.now(); }
    }
    await Promise.race([Promise.all([sounds, rooms, paint]), rest(9000)]); report(1);
  })());
}
