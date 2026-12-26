/**
 * Who and what is where in the game's Kanpur: famous places, people, parked vehicles, missions. Streets, rails, water and building outlines
 * come from open map data (apps/web/public/geo) and every position here was checked against them. ROADS and generateBuildings are only a
 * small stand-in for when that map cannot be loaded. People, shops and events are invented.
 * Units: metres. X east, Z south, Y up.
 */
export interface RoadSeg { a: [number, number]; b: [number, number]; w: number; name?: string }
export interface Landmark { id: string; name: string; nameHi: string; p: [number, number]; r: number; kind: "lake" | "park" | "mall" | "market" | "temple" | "station" | "ghat" | "cafe" | "viewpoint" | "garage" | "college"; blurb: string; blurbHi: string }
export interface Building { p: [number, number]; w: number; d: number; h: number; style: number; sign?: string; signHi?: string }

import { ANCHORS, GEO_WORLD_SIZE } from "./geo";
import { VEHICLE_SPECS } from "./vehicles";
import { SHOPS } from "./shops";
import { HOMES } from "./homes";
import type { VehicleKind } from "./protocol";
export const WORLD_SIZE = GEO_WORLD_SIZE; // playable square, centred at origin (OSM extract)
export const RAIL_Z = 190; // hand-authored fallback district only (OSM rails replace this)

export const ROADS: RoadSeg[] = [
  // Mall Road (east–west spine) and parallel avenues
  { a: [-250, 0], b: [250, 0], w: 16, name: "Mall Road" },
  { a: [-250, -120], b: [250, -120], w: 12, name: "Canal Road" },
  { a: [-250, 120], b: [250, 120], w: 12, name: "Birhana Road" },
  { a: [-250, -230], b: [250, -230], w: 10, name: "Ghat Road" },
  { a: [-250, 230], b: [250, 230], w: 10, name: "Station Road" },
  // north–south cross streets
  { a: [-180, -250], b: [-180, 250], w: 12, name: "Nawabganj Marg" },
  { a: [-60, -250], b: [-60, 250], w: 14, name: "Civil Lines Road" },
  { a: [60, -250], b: [60, 250], w: 12, name: "Sarvodaya Nagar Marg" },
  { a: [180, -250], b: [180, 250], w: 12, name: "Rawatpur Marg" },
];

export const LANDMARKS: Landmark[] = [
  { id: "moti_jheel", name: "Moti Jheel", nameHi: "मोती झील", p: ANCHORS.moti_jheel.p, r: 70, kind: "lake",
    blurb: "A lake and gardens; the place for evening walks.", blurbHi: "झील और बाग़ — शाम की सैर की जगह।" },
  { id: "jheel_park", name: "Moti Jheel Park", nameHi: "मोती झील पार्क", p: ANCHORS.moti_jheel.p, r: 110, kind: "park",
    blurb: "Lawns, benches and a sunset viewpoint.", blurbHi: "लॉन, बेंच और सूर्यास्त का नज़ारा।" },
  { id: "sunset_point", name: "Sunset Point", nameHi: "सनसेट पॉइंट", p: [-3216, -674], r: 6, kind: "viewpoint",
    blurb: "Best light in the city around 6 pm.", blurbHi: "शाम छह बजे शहर की सबसे अच्छी रोशनी।" },
  { id: "z_square", name: "Z Square Mall", nameHi: "ज़ेड स्क्वायर मॉल", p: ANCHORS.z_square.p, r: 40, kind: "mall",
    blurb: "Kanpur's big mall on The Mall Road.", blurbHi: "मॉल रोड का बड़ा मॉल।" },
  { id: "naveen_market", name: "Naveen Market", nameHi: "नवीन मार्केट", p: ANCHORS.naveen_market.p, r: 45, kind: "market",
    blurb: "Street stalls, chai, and the best bargaining in town.", blurbHi: "ठेले, चाय और शहर का सबसे अच्छा मोलभाव।" },
  { id: "phool_bagh", name: "Phool Bagh", nameHi: "फूल बाग़", p: ANCHORS.phool_bagh.p, r: 60, kind: "park",
    blurb: "The old garden by the Mall.", blurbHi: "मॉल के पास पुराना बाग़।" },
  { id: "jk_temple", name: "JK Temple", nameHi: "जे.के. मंदिर", p: ANCHORS.jk_temple.p, r: 30, kind: "temple",
    blurb: "The white marble temple of Sarvodaya Nagar.", blurbHi: "सर्वोदय नगर का सफ़ेद संगमरमर का मंदिर।" },
  { id: "central", name: "Kanpur Central", nameHi: "कानपुर सेंट्रल", p: ANCHORS.kanpur_central.p, r: 80, kind: "station",
    blurb: "One of the busiest stations in the country. Trains run on the mapped tracks.", blurbHi: "देश के सबसे व्यस्त स्टेशनों में से एक। ट्रेनें असली पटरियों पर चलती हैं।" },
  { id: "ganga_ghat", name: "Parmat Ghat", nameHi: "परमट घाट", p: [-320, -1933], r: 60, kind: "ghat",
    blurb: "The Ganga bank below Baba Anandeshwar Temple.", blurbHi: "बाबा आनंदेश्वर मंदिर के नीचे गंगा किनारा।" },
  { id: "cafe_mall", name: "Cafe Chowk", nameHi: "कैफ़े चौक", p: [542.2, -282.3], r: 10, kind: "cafe",
    blurb: "Sit, order chai, talk.", blurbHi: "बैठो, चाय मंगाओ, बातें करो।" },
  { id: "garage", name: "Chauraha Car Park", nameHi: "चौराहा पार्किंग", p: [ANCHORS.bada_chauraha.p[0] + 60, ANCHORS.bada_chauraha.p[1] + 40], r: 16, kind: "garage",
    blurb: "Cars and bikes for whoever needs one. Walk up to it and get in.", blurbHi: "जिसको गाड़ी चाहिए, यहाँ खड़ी है। पास जाओ और बैठ जाओ।" },
  { id: "green_park", name: "Green Park Stadium", nameHi: "ग्रीन पार्क स्टेडियम", p: ANCHORS.green_park.p, r: 90, kind: "college",
    blurb: "Kanpur's international cricket ground.", blurbHi: "कानपुर का अंतरराष्ट्रीय क्रिकेट मैदान।" },
  { id: "christ_church", name: "Christ Church", nameHi: "क्राइस्ट चर्च", p: ANCHORS.christ_church.p, r: 20, kind: "temple",
    blurb: "The old church at the Civil Lines turn.", blurbHi: "सिविल लाइंस मोड़ का पुराना चर्च।" },
  { id: "nana_rao", name: "Nana Rao Park", nameHi: "नाना राव पार्क", p: ANCHORS.nana_rao_park.p, r: 70, kind: "park",
    blurb: "The old Company Bagh on The Mall.", blurbHi: "मॉल रोड का पुराना कंपनी बाग़।" },
];

/** Deterministic procedural buildings in the blocks between roads. */
export function generateBuildings(seed = 7): Building[] {
  let s = seed;
  const rnd = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
  const out: Building[] = [];
  const xs = [-250, -180, -60, 60, 180, 250];
  const zs = [-230, -120, 0, 120, 230];
  const signs: [string, string][] = [["Sharma Sweets", "शर्मा स्वीट्स"], ["Mobile Point", "मोबाइल पॉइंट"], ["Chai Adda", "चाय अड्डा"],
    ["Gupta Cloth House", "गुप्ता क्लॉथ हाउस"], ["Kanpur Book Depot", "कानपुर बुक डिपो"], ["Thaggu ke Laddu", "ठग्गू के लड्डू"],
    ["Royal Tailors", "रॉयल टेलर्स"], ["Cyber Cafe", "साइबर कैफ़े"], ["Verma Medical", "वर्मा मेडिकल"], ["Lucky Bakery", "लकी बेकरी"]];
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
    const x0 = xs[i] + 12, x1 = xs[i + 1] - 12, z0 = zs[j] + 10, z1 = zs[j + 1] - 10;
    // keep landmark areas clear
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (LANDMARKS.some(l => l.kind !== "cafe" && l.kind !== "viewpoint" && Math.hypot(l.p[0] - cx, l.p[1] - cz) < l.r + 30)) continue;
    const n = 14 + Math.floor(rnd() * 10);
    for (let k = 0; k < n; k++) {
      const w = 10 + rnd() * 14, d = 10 + rnd() * 12;
      const px = x0 + w / 2 + rnd() * Math.max(1, x1 - x0 - w), pz = z0 + d / 2 + rnd() * Math.max(1, z1 - z0 - d);
      if (Math.abs(pz - RAIL_Z) < d / 2 + 7) continue; // railway corridor
      if (clearZones().some(z => Math.hypot(z.x - px, z.z - pz) < z.r + Math.max(w, d) / 2)) continue; // spawn, NPCs, vehicles, missions, cafe
      if (out.some(b => Math.abs(b.p[0] - px) < (b.w + w) / 2 + 1.2 && Math.abs(b.p[1] - pz) < (b.d + d) / 2 + 1.2)) continue;
      const h = 6 + Math.floor(rnd() * 4) * 3.2 + (rnd() < 0.15 ? 12 : 0);
      const sg = rnd() < 0.55 ? signs[Math.floor(rnd() * signs.length)] : undefined;
      out.push({ p: [px, pz], w, d, h, style: Math.floor(rnd() * 5), sign: sg?.[0], signHi: sg?.[1] });
    }
  }
  return out;
}

export interface NpcDef { id: string; name: string; nameHi: string; role: "pedestrian" | "shopkeeper" | "auto" | "cafe" | "police" | "guide"; voice: string; path: [number, number][]; speed: number; appearanceSeed: number }
export const NPCS: NpcDef[] = [
  { id: "guide_babloo", name: "Babloo Bhaiya", nameHi: "बबलू भैया", role: "guide", voice: "male_local", path: [[496.9, -298.4]], speed: 0, appearanceSeed: 1 },
  { id: "chai_munna", name: "Munna Chaiwala", nameHi: "मुन्ना चायवाला", role: "cafe", voice: "shopkeeper", path: [[542.2, -282.3]], speed: 0, appearanceSeed: 2 },
  { id: "auto_raju", name: "Raju Auto", nameHi: "राजू ऑटो", role: "auto", voice: "auto_driver", path: [[553.7, -278.9]], speed: 0, appearanceSeed: 3 },
  { id: "paan_chacha", name: "Nukkad Paan Chacha", nameHi: "नुक्कड़ पान चाचा", role: "shopkeeper", voice: "shopkeeper", path: [[488.5, -302.7]], speed: 0, appearanceSeed: 81 },
  { id: "shop_gupta", name: "Gupta ji", nameHi: "गुप्ता जी", role: "shopkeeper", voice: "shopkeeper", path: [[-150, -440]], speed: 0, appearanceSeed: 4 },
  { id: "police_singh", name: "Singh Saheb", nameHi: "सिंह साहब", role: "police", voice: "police", path: [[530, -320]], speed: 0, appearanceSeed: 5 },
  { id: "ped_priya", name: "Priya", nameHi: "प्रिया", role: "pedestrian", voice: "female_young", path: [[-3206, -852], [-3211, -812], [-3214, -776], [-3207, -772], [-3202, -826]], speed: 1.2, appearanceSeed: 6 },
  { id: "ped_aman", name: "Aman", nameHi: "अमन", role: "pedestrian", voice: "male_young", path: [[521.2, -332.1], [545, -323.5], [578, -311.5], [550, -321.7]], speed: 1.3, appearanceSeed: 7 },
  { id: "ped_sunita", name: "Sunita ji", nameHi: "सुनीता जी", role: "pedestrian", voice: "female_local", path: [[-133, -441.9], [-170, -448.3], [-200, -453.6], [-152, -445.2]], speed: 1.0, appearanceSeed: 8 },
  { id: "ped_vikas", name: "Vikas", nameHi: "विकास", role: "pedestrian", voice: "male_young", path: [[570.2, -274.1], [583, -269.4], [595.2, -264.8], [581, -269.8]], speed: 1.4, appearanceSeed: 9 },
  { id: "ped_rekha", name: "Rekha", nameHi: "रेखा", role: "pedestrian", voice: "female_young", path: [[405, 1836.5], [422, 1831.8], [438, 1827.4], [420, 1834.5]], speed: 1.1, appearanceSeed: 10 },
  { id: "boat_kallu", name: "Kallu Mallah", nameHi: "कल्लू मल्लाह", role: "guide", voice: "auto_driver", path: [[-320.4, -1920.2]], speed: 0, appearanceSeed: 14 },
];

/** Body height per kind (metres); the physics body centre sits at height/2 above the road. */
export const VEHICLE_HEIGHT = Object.fromEntries(Object.entries(VEHICLE_SPECS).map(([k, v]) => [k, v.size[1]])) as Record<VehicleKind, number>;
export interface VehicleSpawn { id: string; kind: VehicleKind; p: [number, number]; ry: number; color: number }
export const VEHICLE_SPAWNS: VehicleSpawn[] = [
  // boats, moored where a walker can step in: two at Parmat Ghat, one at the Moti Jheel pier
  { id: "v_boat_1", kind: "rowboat", p: [-319.3, -1949.6], ry: 1.036, color: 0x2f5f86 },
  { id: "v_motorboat_1", kind: "motorboat", p: [-307.2, -1942.6], ry: 1.036, color: 0xb3231d },
  { id: "v_boat_2", kind: "rowboat", p: [-3249, -731.6], ry: 1.57, color: 0x8a3a26 },
  { id: "v_auto_1", kind: "auto", p: [551.3, -283.9], ry: -1.922, color: 0x2e8b57 },
  { id: "v_hatch_1", kind: "hatchback", p: [493.1, -305.3], ry: -1.922, color: 0xc8102e },
  { id: "v_scooter_1", kind: "scooter", p: [501.1, -299.7], ry: 2.79, color: 0x3d8bff },
  { id: "v_sedan_1", kind: "sedan", p: [590, -250], ry: 0, color: 0xe8e8e8 },
  { id: "v_suv_1", kind: "suv", p: [584.4, -254], ry: 0, color: 0x1c1d22 },
  { id: "v_bike_1", kind: "bike", p: [585, -268], ry: 0, color: 0xffd23f },
  { id: "v_auto_2", kind: "auto", p: [450, 1828.5], ry: 1.875, color: 0xf2b134 },
  { id: "v_hatch_2", kind: "hatchback", p: [-140, -470], ry: Math.PI / 2, color: 0x4b7bec },
  { id: "v_erick_1", kind: "erickshaw", p: [558.8, -281.2], ry: -1.922, color: 0x2f6fb0 },
  { id: "v_taxi_1", kind: "taxi", p: [457.5, 1826], ry: 1.875, color: 0xffd23f },
  { id: "v_bus_1", kind: "bus", p: [560, -270], ry: 0, color: 0xe07b1a },
  { id: "v_truck_1", kind: "truck", p: [-820, -760], ry: Math.PI / 2, color: 0x3a7d44 },
  // Phase B collection: one of every class, parked where the story already takes the player.
  { id: "v_cruiser_1", kind: "cruiser", p: [503, -299], ry: 2.79, color: 0x1f2a1f },
  { id: "v_sport_1", kind: "sportbike", p: [504.9, -298.3], ry: 2.79, color: 0xff6a13 },
  { id: "v_csuv_1", kind: "compactsuv", p: [573.4, -258], ry: 0, color: 0x2b6cb0 },
  { id: "v_muv_1", kind: "muv", p: [578.9, -256], ry: 0, color: 0x8a8d91 },
  { id: "v_thar_1", kind: "offroader", p: [567.9, -260], ry: 0, color: 0x7a1f1f },
  { id: "v_cycler_1", kind: "cyclerickshaw", p: [564.4, -279.1], ry: -1.922, color: 0x2e7d6b },
  { id: "v_csuv_2", kind: "compactsuv", p: [-130, -470], ry: Math.PI / 2, color: 0xf3f3f0 },
  { id: "v_van_1", kind: "van", p: [-120, -470], ry: Math.PI / 2, color: 0x1e5aa8 },
  { id: "v_school_1", kind: "schoolbus", p: [479, 1819.4], ry: 1.875, color: 0xf2b705 },
  { id: "v_sedan_2", kind: "sedan", p: [465.5, 1823.6], ry: 1.875, color: 0x5b1a2a },
];

/** The story's own sets stand on the south footpath of The Mall Road, opposite Z Square. `yaw` turns their front (+z) to the road. */
export const SETS = { mithai: { x: 522.9, z: -281.9, yaw: 2.79 }, paan: { x: 486, z: -303.3, yaw: 2.79 }, chai: { x: 541.6, z: -280.7, yaw: 2.79 }, rest: { x: 514.7, z: -288.8, yaw: 2.79 }, stand: { x: 556.4, z: -276.2, yaw: 2.79 } } as const;

export const SPAWN_POINT: [number, number, number] = [493.6, 1, -300.8]; // south footpath of The Mall Road at Bada Chauraha

export interface MissionDef { id: string; name: string; nameHi: string; kind: "tutorial" | "explore" | "delivery" | "race" | "photo" | "taxi" | "social"; giver?: string; start: [number, number]; checkpoints: [number, number][]; radius: number; timeLimitSec?: number; reward: { coins: number; xp: number }; needsVehicle?: boolean; coop?: boolean; desc: string; descHi: string;
  /** Combat objective: at checkpoint `index`, `count` goons appear at `at` and must be knocked out before it counts. */
  enemies?: { index: number; count: number; at: [number, number] }[];
  /** Items granted on first completion (weapons, ammo, medical). */
  rewardItems?: string[];
  /** Mission category for the map and log. */
  category?: "main" | "side" | "combat" | "delivery" | "driving" | "investigation" | "photo" | "social" | "challenge" }
export const MISSIONS: MissionDef[] = [
  // ── Kanpur Chronicles main story (see story.ts for order, cutscenes and objectives) ──
  { id: "story_01_wapsi", name: "CHAPTER 1: The Return to Kanpur", nameHi: "अध्याय 1: कानपुर वापसी", kind: "explore", giver: "guide_babloo", start: [496.9, -298.4], checkpoints: [[542.2, -282.3], [519, -322], [537.5, -318]], radius: 8, reward: { coins: 200, xp: 100 }, desc: "Kanupriya is back after four years. Walk Mall Road: Munna's chai stall, Bada Chauraha, then Z Square.", descHi: "चार साल बाद कनुप्रिया लौटी है। मॉल रोड घूमो: मुन्ना की चाय, बड़ा चौराहा, फिर ज़ेड स्क्वायर।" },
  { id: "story_03_mall_road", name: "CHAPTER 3: Mall Road Trouble", nameHi: "अध्याय 3: मॉल रोड पे बवाल", kind: "race", giver: "auto_raju", start: [553.7, -278.9], checkpoints: [[613, -172], [602, -202], [553.7, -278.9]], radius: 12, timeLimitSec: 420, reward: { coins: 500, xp: 250 }, desc: "Tear down the fake mela posters near Christ Church, catch the boy who puts them up, and report to Raju.", descHi: "क्राइस्ट चर्च के पास नकली मेले के पोस्टर फाड़ो, चिपकाने वाले लड़के को पकड़ो, फिर राजू को बताओ।" },
  { id: "story_04_railway", name: "CHAPTER 4: Railway Run", nameHi: "अध्याय 4: रेलवे रन", kind: "race", giver: "police_singh", start: [530, -320], checkpoints: [[1246, 650], [1104, 1553], [441, 1826.5], [431, 1831]], radius: 14, timeLimitSec: 660, reward: { coins: 700, xp: 350 }, enemies: [{ index: 3, count: 2, at: [426, 1829] }], rewardItems: ["w_lathi"], desc: "Beat the train to Kanpur Central via Nayaganj. Wait at the railway crossing; never jump a closed gate.", descHi: "नयागंज होते हुए ट्रेन से पहले कानपुर सेंट्रल पहुँचो। फाटक पर रुको, बंद फाटक कभी मत फाँदो।" },
  { id: "story_05_naveen", name: "CHAPTER 5: Naveen Market Mystery", nameHi: "अध्याय 5: नवीन मार्केट का राज़", kind: "explore", giver: "shop_gupta", start: [-150, -440], checkpoints: [[-155, -453], [-133, -441.9], [-792, -805], [-1003, -776]], radius: 14, reward: { coins: 600, xp: 300 }, rewardItems: ["w_spray", "a_spray"], desc: "Follow the printing-press trail from Naveen Market to the Lal Imli mills and Chunniganj.", descHi: "छापाख़ाने का सुराग़: नवीन मार्केट से लाल इमली मिल और चुन्नीगंज तक।" },
  { id: "story_06_ghat", name: "CHAPTER 6: Ganga Ghat", nameHi: "अध्याय 6: गंगा घाट", kind: "explore", giver: "chai_munna", start: [542.2, -282.3], checkpoints: [[-3288, -712], [-320, -1933]], radius: 25, reward: { coins: 600, xp: 300 }, desc: "Row out to Munna's brother on Moti Jheel, then scout the mela stage at Parmat Ghat.", descHi: "नाव खेकर मोती झील में मुन्ना के भाई से मिलो, फिर परमट घाट पर मेले का मंच देखो।" },
  { id: "story_07_danger", name: "CHAPTER 7: The City in Danger", nameHi: "अध्याय 7: शहर ख़तरे में", kind: "race", giver: "police_singh", start: [530, -320], checkpoints: [[-150, -440], [-4, -1263], [12, -1255], [1286, 320]], radius: 16, timeLimitSec: 840, reward: { coins: 900, xp: 450 }, enemies: [{ index: 1, count: 2, at: [2, -1257] }], desc: "Fourteen minutes: get the statement, run the courier down for the recording, and bring the evidence to Singh Saheb at Phool Bagh.", descHi: "चौदह मिनट: बयान लो, रिकॉर्डिंग लेकर भागते कूरियर को पकड़ो और सबूत फूल बाग़ में सिंह साहब तक पहुँचाओ।" },
  { id: "story_08_finale", name: "CHAPTER 8: The Final Chapter", nameHi: "अध्याय 8: आख़िरी अध्याय", kind: "race", giver: "guide_babloo", start: [496.9, -298.4], checkpoints: [[523.2, -282.8], [431, 1831], [-155, -453], [-320, -1933], [-291.2, -1910.6], [-309.7, -1938.3]], radius: 16, timeLimitSec: 1500, reward: { coins: 2000, xp: 1000 }, enemies: [{ index: 1, count: 2, at: [426, 1829] }, { index: 3, count: 3, at: [-327, -1922] }], desc: "Mela night. Sunehri Mithai → Kanpur Central → Naveen Market → Parmat Ghat. Expose Lalten Seth before he escapes.", descHi: "मेले की रात। सुनहरी मिठाई → कानपुर सेंट्रल → नवीन मार्केट → परमट घाट। लालटेन सेठ के भागने से पहले सच दिखाओ।" },
  { id: "laddoo_chakkar", name: "CHAPTER 2: Laddoo Ka Chakkar", nameHi: "अध्याय 2: लड्डू का चक्कर", kind: "photo", giver: "guide_babloo", start: [496.9, -298.4], checkpoints: [[526.3, -291.3], [523.2, -282.8], [553.7, -278.9], [496.9, -298.4]], radius: 3, timeLimitSec: 240, reward: {coins:650,xp:300}, desc: "A fictional festival caper: visit Sunehri Mithai, find the golden laddoo, escape through the fair and return to Babloo. Press E at each objective.", descHi: "काल्पनिक मेले का नाटक: सुनहरी मिठाई पहुँचो, सुनहरा लड्डू खोजो, मेले से निकलो और बबलू के पास लौटो। हर लक्ष्य पर E दबाओ।" },
  { id: "tut_walk", name: "Pehla Kadam", nameHi: "पहला कदम", kind: "tutorial", giver: "guide_babloo", start: [496.9, -298.4], checkpoints: [[542.2, -282.3], [613, -172], [546, -317]], radius: 6, reward: { coins: 100, xp: 50 }, desc: "Learn to move: the chai stall, Christ Church, then Z Square.", descHi: "चलना सीखो: चाय की दुकान, क्राइस्ट चर्च, फिर ज़ेड स्क्वायर।" },
  { id: "jheel_walk", name: "Moti Jheel Chalo", nameHi: "मोती झील चलो", kind: "explore", giver: "guide_babloo", start: [496.9, -298.4], checkpoints: [[-3199, -930], [-3209, -752], [-3280, -674], [-3352, -700], [-3216, -674]], radius: 10, reward: { coins: 250, xp: 120 }, desc: "Walk the lake loop and end at Sunset Point.", descHi: "झील का चक्कर लगाओ और सनसेट पॉइंट पर रुको।" },
  { id: "delivery_sweets", name: "Laddu Delivery", nameHi: "लड्डू डिलीवरी", kind: "delivery", giver: "shop_gupta", start: [-150, -440], checkpoints: [[-155, -453], [546, -317]], radius: 10, timeLimitSec: 200, reward: { coins: 400, xp: 200 }, needsVehicle: true, desc: "Take the sweets from Naveen Market to Z Square before they go cold.", descHi: "नवीन मार्केट से ज़ेड स्क्वायर तक मिठाई पहुँचाओ, ठंडी होने से पहले।" },
  { id: "race_mall", name: "Mall Road Dash", nameHi: "मॉल रोड डैश", kind: "race", giver: "auto_raju", start: [553.7, -278.9], checkpoints: [[538, -299], [1354.5, -196], [1268, 314], [620, -197], [492, -311.3]], radius: 12, timeLimitSec: 380, reward: { coins: 600, xp: 300 }, needsVehicle: true, desc: "Bada Chauraha → Nana Rao Park → Phool Bagh → Christ Church → back to Z Square. Fastest wins.", descHi: "बड़ा चौराहा → नाना राव पार्क → फूल बाग़ → क्राइस्ट चर्च → वापस ज़ेड स्क्वायर। सबसे तेज़ जीतेगा।" },
  { id: "photo_city", name: "Shehar ki Tasveer", nameHi: "शहर की तस्वीर", kind: "photo", giver: "ped_priya", start: [-3206, -852], checkpoints: [[-3209, -752], [613, -172], [431, 1831]], radius: 25, reward: { coins: 350, xp: 180 }, desc: "Photograph Moti Jheel, Christ Church and Kanpur Central (press E at each).", descHi: "मोती झील, क्राइस्ट चर्च और कानपुर सेंट्रल की फ़ोटो लो (हर जगह E दबाओ)।" },
  { id: "taxi_station", name: "Station Drop", nameHi: "स्टेशन ड्रॉप", kind: "taxi", giver: "auto_raju", start: [553.7, -278.9], checkpoints: [[542.2, -282.3], [431, 1831]], radius: 12, timeLimitSec: 420, reward: { coins: 300, xp: 150 }, needsVehicle: true, desc: "Pick up a passenger at Cafe Chowk and drop them at Kanpur Central.", descHi: "कैफ़े चौक से सवारी लो और कानपुर सेंट्रल छोड़ो।" },
  { id: "crossing_patience", name: "Phatak pe Sabra", nameHi: "फाटक पे सब्र", kind: "explore", giver: "police_singh", start: [530, -320], checkpoints: [[1104, 1553]], radius: 14, reward: { coins: 220, xp: 110 }, desc: "Reach the railway crossing near Nayaganj and wait for the train to pass. Never jump a closed gate.", descHi: "नयागंज वाले फाटक तक जाओ और ट्रेन निकलने का इंतज़ार करो। बंद फाटक कभी मत फाँदो।" },
  { id: "ghantaghar_trial", name: "Ghantaghar Time Trial", nameHi: "घंटाघर टाइम ट्रायल", kind: "race", giver: "auto_raju", start: [553.7, -278.9], checkpoints: [[620, -197], [1246, 650], [431, 1831], [-155, -453], [492, -311.3]], radius: 14, timeLimitSec: 900, reward: { coins: 800, xp: 400 }, needsVehicle: true, desc: "Civil Lines → Nayaganj → Kanpur Central → Naveen Market → back to Z Square. Fifteen minutes.", descHi: "सिविल लाइंस → नयागंज → कानपुर सेंट्रल → नवीन मार्केट → वापस ज़ेड स्क्वायर। पंद्रह मिनट।" },
  { id: "sabzi_run", name: "Sabzi Run", nameHi: "सब्ज़ी रन", kind: "delivery", giver: "ped_sunita", start: [-133, -441.9], checkpoints: [[6, -1272], [1277.5, 317]], radius: 16, timeLimitSec: 500, reward: { coins: 450, xp: 220 }, needsVehicle: true, desc: "Sunita ji's vegetables: Naveen Market → Green Park gate → Phool Bagh, before the evening rush.", descHi: "सुनीता जी की सब्ज़ी: नवीन मार्केट → ग्रीन पार्क गेट → फूल बाग़, शाम की भीड़ से पहले।" },
  { id: "station_taxi", name: "Central Pickup", nameHi: "सेंट्रल पिकअप", kind: "taxi", giver: "ped_rekha", start: [405, 1836.5], checkpoints: [[431, 1831], [538, -299]], radius: 14, timeLimitSec: 420, reward: { coins: 380, xp: 190 }, needsVehicle: true, desc: "A passenger just got off at Kanpur Central and needs Bada Chauraha. Mall Road traffic is yours to beat.", descHi: "एक सवारी अभी कानपुर सेंट्रल उतरी है, बड़ा चौराहा जाना है। मॉल रोड का ट्रैफ़िक तुम्हारा इम्तिहान है।" },
  { id: "lal_imli_hunt", name: "Lal Imli ki Khoj", nameHi: "लाल इमली की खोज", kind: "explore", giver: "guide_babloo", start: [496.9, -298.4], checkpoints: [[-800, -800], [-990, -784], [-3205, -800]], radius: 20, reward: { coins: 500, xp: 260 }, desc: "Treasure hunt: the old Lal Imli mills, then Chunniganj, then the jheel. Follow the clues Babloo gives.", descHi: "खज़ाने की खोज: पुरानी लाल इमली मिल, फिर चुन्नीगंज, फिर झील। बबलू के इशारे समझो।" },
  { id: "park_photo", name: "Nana Rao Park Selfie", nameHi: "नाना राव पार्क सेल्फ़ी", kind: "photo", giver: "ped_aman", start: [521.2, -332.1], checkpoints: [[1351, -206], [1367, 307]], radius: 30, reward: { coins: 260, xp: 130 }, desc: "Two photos: Nana Rao Park and Phool Bagh. Press E at each.", descHi: "दो फ़ोटो: नाना राव पार्क और फूल बाग़। हर जगह E दबाओ।" },
  { id: "evening_jheel", name: "Shaam-e-Jheel", nameHi: "शाम-ए-झील", kind: "social", giver: "chai_munna", start: [542.2, -282.3], checkpoints: [[-3216, -674]], radius: 12, reward: { coins: 300, xp: 150 }, desc: "Visit Moti Jheel's edge for a quiet moment. Best after 5 pm Kanpur time.", descHi: "मोती झील किनारे कुछ पल बिताओ। शाम पाँच बजे के बाद सबसे अच्छा।" },
  { id: "cafe_date", name: "Chai pe Charcha", nameHi: "चाय पे चर्चा", kind: "social", giver: "chai_munna", start: [542.2, -282.3], checkpoints: [[542.2, -282.3]], radius: 6, reward: { coins: 150, xp: 100 }, desc: "Visit the cafe and enjoy a quiet chai break.", descHi: "कैफ़े पहुँचो और चाय का विराम लो।" },
  { id: "side_ghat_guard", category: "combat", name: "Guarding the Ghat", nameHi: "घाट की हिफ़ाज़त", kind: "explore", giver: "chai_munna", start: [542.2, -282.3], checkpoints: [[-325, -1925], [-325, -1939]], radius: 9, reward: { coins: 800, xp: 380 }, rewardItems: ["m_firstaid"], enemies: [{ index: 0, count: 3, at: [-330, -1921] }], desc: "The Seth's goons are bullying the diya-sellers at Parmat Ghat. Clear them out, then check on the stall.", descHi: "सेठ के गुंडे परमट घाट पे दीये वालों को धमका रहे हैं। उन्हें भगाओ, फिर दुकान का हाल पूछो।" },
  { id: "side_stolen_goods", category: "investigation", name: "Stolen Stock", nameHi: "चोरी का माल", kind: "explore", giver: "shop_gupta", start: [-150, -440], checkpoints: [[-144.5, -414], [-144.5, -414], [-150, -444]], radius: 9, reward: { coins: 650, xp: 300 }, enemies: [{ index: 0, count: 2, at: [-144.5, -411] }], desc: "Two men walked off with Gupta ji's cloth bales. Get them back from the lane and return to the shop.", descHi: "दो लोग गुप्ता जी के कपड़े के थान लेकर भागे। गली से वापस लाओ और दुकान पहुँचाओ।" },
  { id: "side_mechanic_tow", category: "driving", name: "Pappu's Test Drive", nameHi: "पप्पू का टेस्ट ड्राइव", kind: "race", giver: "auto_raju", start: [553.7, -278.9], checkpoints: [[1354.5, -196], [620, -197], [464, -372]], radius: 14, timeLimitSec: 300, needsVehicle: true, reward: { coins: 700, xp: 320 }, desc: "Pappu mistri fixed a car and needs it road-tested: Nana Rao Park, Christ Church, back to the workshop. Bring it back in one piece.", descHi: "पप्पू मिस्त्री ने गाड़ी ठीक की है, टेस्ट चाहिए: नाना राव पार्क, क्राइस्ट चर्च, फिर वर्कशॉप। साबुत वापस लाना।" },
  { id: "gali_cricket", category: "challenge", name: "Last Over, Street Rules", nameHi: "आखिरी ओवर, गली के नियम", kind: "explore", giver: "ped_vikas", start: [570.2, -274.1], checkpoints: [[525, -262]], radius: 6, reward: { coins: 500, xp: 240 }, rewardItems: ["w_bat"], desc: "Street cricket behind the sweet shop: twenty runs off nine balls, two wickets in hand. Hit over the wall is six.", descHi: "मिठाई की दुकान के पीछे गली क्रिकेट: नौ गेंद, बीस रन, दो विकेट हाथ में। दीवार पार मतलब छक्का।" },
  { id: "mela_nishana", category: "challenge", name: "Fairground Marksman", nameHi: "मेले का निशानेबाज़", kind: "explore", giver: "paan_chacha", start: [488.5, -302.7], checkpoints: [[560.4, -246]], radius: 6, reward: { coins: 450, xp: 220 }, rewardItems: ["w_gulel", "a_kanche"], desc: "The balloon stall has never paid out its big prize. Burst fourteen in forty-five seconds.", descHi: "गुब्बारे वाले ने आज तक बड़ा इनाम नहीं दिया। पैंतालीस सेकंड में चौदह गुब्बारे फोड़ो।" },
  { id: "purse_snatcher", category: "challenge", name: "Stop, Thief!", nameHi: "पकड़ो पकड़ो!", kind: "explore", giver: "ped_rekha", start: [405, 1836.5], checkpoints: [[404, 1858], [405, 1836.5]], radius: 10, reward: { coins: 480, xp: 240 }, desc: "Someone has grabbed Rekha's purse outside Central and is off down the road. Run him down.", descHi: "सेंट्रल के बाहर कोई रेखा का पर्स लेकर भागा है। दौड़कर पकड़ो।" },
  { id: "stolen_car", category: "driving", name: "Black Sedan", nameHi: "काली सिडान", kind: "race", giver: "police_singh", start: [530, -320], checkpoints: [[463, -322]], radius: 14, needsVehicle: true, reward: { coins: 850, xp: 400 }, desc: "A stolen sedan is sitting at Bada Chauraha with its engine running. Get a car and stay on its tail until the driver gives up.", descHi: "चोरी की सिडान बड़े चौराहे पर चालू खड़ी है। गाड़ी लो और तब तक पीछा करो जब तक चोर हार न माने।" },
  { id: "metro_ride", category: "side", name: "Under the City", nameHi: "शहर के नीचे से", kind: "explore", giver: "ped_aman", start: [521.2, -332.1], checkpoints: [[498.8, -277.6], [-2868, -1000], [-3206, -852]], radius: 16, reward: { coins: 350, xp: 180 }, desc: "Priya is waiting at Moti Jheel and the roads are jammed. Take the new metro from Bada Chauraha.", descHi: "प्रिया मोती झील पर इंतज़ार कर रही है और सड़कें जाम हैं। बड़ा चौराहा से नई मेट्रो पकड़ो।" },
  { id: "boat_race", category: "driving", name: "Ganga Dash", nameHi: "गंगा डैश", kind: "race", giver: "boat_kallu", start: [-320.4, -1920.2], checkpoints: [[-262, -1994], [-150, -2068], [-20, -2060], [60, -1990], [-70, -2100], [-290, -1978]], radius: 15, timeLimitSec: 170, reward: { coins: 700, xp: 320 }, desc: "Kallu's record for the six river flags is two minutes fifty. Take the motor boat and beat it.", descHi: "नदी के छह झंडों का कल्लू का रिकॉर्ड दो मिनट पचास है। मोटर बोट लो और तोड़ दो।" },
];

/**
 * Velto Petroleum, the fuel station beside the tertiary road north-west of Cafe Chowk. The site was checked against
 * the OSM extract: no mapped building, road, story vehicle, shop or mission point within its footprint. `yaw` is the
 * road's heading; the forecourt faces the road. Generated buildings, stalls, poles and animals stay out of `r`.
 */
export const PETROL_PUMP = { x: 435, z: -271.6, yaw: -0.636, r: 17 } as const;

/** Areas that must stay free of generated buildings (gameplay spots). */
let _clear: { x: number; z: number; r: number; hard?: boolean }[] | null = null;
/** `hard` spots have their own structure on them; the rest only need standing room. */
export function clearZones() {
  if (_clear) return _clear;
  const out: { x: number; z: number; r: number; hard?: boolean }[] = [{ x: SETS.mithai.x, z: SETS.mithai.z, r: 9, hard: true }, { x: SETS.paan.x, z: SETS.paan.z, r: 4, hard: true }, { x: SETS.chai.x, z: SETS.chai.z, r: 5, hard: true }, { x: SETS.rest.x, z: SETS.rest.z, r: 5, hard: true },{ x: SPAWN_POINT[0], z: SPAWN_POINT[2], r: 10 }];
  for (const n of NPCS) for (const p of n.path) out.push({ x: p[0], z: p[1], r: 5 });
  for (const v of VEHICLE_SPAWNS) out.push({ x: v.p[0], z: v.p[1], r: 6 });
  for (const m of MISSIONS) { out.push({ x: m.start[0], z: m.start[1], r: 6 }); for (const c of m.checkpoints) out.push({ x: c[0], z: c[1], r: m.radius + 3 }); }
  for (const l of LANDMARKS) if (l.kind === "cafe" || l.kind === "viewpoint" || l.kind === "garage") out.push({ x: l.p[0], z: l.p[1], r: l.r + 8 });
  for (const sh of [...SHOPS, ...HOMES]) out.push({ x: sh.p[0], z: sh.p[1], r: 9, hard: true });
  for (let i = -2; i <= 2; i++) out.push({ x: -319 + i * 19.4, z: -1934.5 + i * 11.5, r: 17, hard: true }); // Parmat Ghat, along the bank
  out.push({ x: PETROL_PUMP.x, z: PETROL_PUMP.z, r: PETROL_PUMP.r + 3, hard: true });
  return (_clear = out);
}
