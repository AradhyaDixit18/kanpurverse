/**
 * Houses whose door is open to her. Each stands on a free plot beside a real street (found by a script: nothing mapped within 9 m, clear
 * of water, parks and rails); `yaw` turns the door to the road. Inside she can sleep, eat, change and lie low until the police move on.
 */
export interface HomeSite { id: string; name: string; nameHi: string; p: [number, number]; yaw: number; /** Colour and furniture, 0 to 3. */ style: number; /** Whoever lives there, and what they say as she comes in: Hindi, English. */ host?: { seed: number; body: "m" | "f"; name: string; nameHi: string; say: [string, string][] } }
/** Outer size, inside height and the floor's height above the street. The door is `door.x` right of the middle of the front. */
export const HOME_SIZE = { w: 9.6, d: 8.4, h: 3.15, floor: 0.16, wall: 0.2, door: { x: -0.55, w: 1.12, h: 2.2 } } as const;
export const HOMES: HomeSite[] = [
  { id: "home_nani", name: "Nani's house", nameHi: "नानी का घर", p: [427.7, -420.1], yaw: -0.565, style: 0, host: { seed: 12, body: "f", name: "Nani", nameHi: "नानी", say: [["आ गई बिटिया? हाथ-मुँह धो लो, खाना गरम है।", "Home at last? Wash up, the food is hot."], ["पुलिस-वुलिस का चक्कर छोड़, थोड़ा सो ले।", "Never mind the police. Get some sleep."]] } },
  { id: "home_babloo", name: "Babloo's rooms", nameHi: "बबलू का कमरा", p: [987.6, -365.1], yaw: 2.736, style: 3 },
  { id: "home_naveen", name: "House behind Naveen Market", nameHi: "नवीन मार्केट वाला घर", p: [-230.2, -510.9], yaw: -0.502, style: 1, host: { seed: 27, body: "f", name: "Sushma aunty", nameHi: "सुषमा आंटी", say: [["अरे आओ, चाय चढ़ी है।", "Come in, the tea is on."], ["बाहर बहुत शोर है, अंदर बैठो।", "So much noise outside. Sit in here."]] } },
  { id: "home_mall", name: "The Civil Lines quarters", nameHi: "सिविल लाइंस क्वार्टर", p: [-971.1, -820.6], yaw: 0.887, style: 2 },
  { id: "home_ghanta", name: "House by the clock tower", nameHi: "घंटाघर वाला मकान", p: [217.9, 1334.1], yaw: 3.106, style: 3, host: { seed: 33, body: "m", name: "Chacha", nameHi: "चाचा", say: [["दरवाज़ा उढ़का देना बिटिया, ठंडी हवा आती है।", "Push the door to, child, there is a draught."], ["घंटा बजे तो समझो रात हो गई।", "When the clock strikes, it is night."]] } },
  { id: "home_parmat", name: "The boatman's house", nameHi: "नाव वाले का घर", p: [-326.8, -1716.4], yaw: -2.283, style: 1, host: { seed: 45, body: "m", name: "Ramu kaka", nameHi: "रामू काका", say: [["गंगा मइया की कृपा है, बैठो।", "By the grace of Mother Ganga, sit."], ["छत से नदी दिखती है, देख आओ।", "You can see the river from the roof."]] } },
  { id: "home_swaroop", name: "Swaroop Nagar house", nameHi: "स्वरूप नगर वाला घर", p: [-3000.8, -1117.9], yaw: 0.129, style: 2, host: { seed: 58, body: "f", name: "Bua", nameHi: "बुआ", say: [["कितनी दुबली हो गई है! कुछ खा ले।", "Look how thin you are! Eat something."]] } },
  { id: "home_gumti", name: "Gumti No. 5 house", nameHi: "गुमटी नं. 5 वाला घर", p: [-3047.6, 283.6], yaw: -0.804, style: 0, host: { seed: 61, body: "m", name: "Sardar ji", nameHi: "सरदार जी", say: [["आओ जी आओ, अपना ही घर समझो।", "Come, come, treat it as your own."]] } },
  { id: "home_kakadev", name: "Kakadev hostel room", nameHi: "काकादेव हॉस्टल", p: [-4561.1, 159.5], yaw: -1.6, style: 3 },
  { id: "home_govind", name: "Govind Nagar house", nameHi: "गोविंद नगर वाला घर", p: [-3996.6, 1945.3], yaw: 3.099, style: 1 },
  { id: "home_cantt", name: "The Cantonment bungalow", nameHi: "छावनी वाला बंगला", p: [1744.5, 1718.4], yaw: -2.273, style: 2, host: { seed: 77, body: "m", name: "Major sahab", nameHi: "मेजर साहब", say: [["यहाँ कोई पुलिस नहीं आती। आराम करो।", "No policeman comes here. Rest."]] } },
  { id: "home_arya", name: "Arya Nagar house", nameHi: "आर्य नगर वाला घर", p: [-2183.1, -1472.6], yaw: -0.572, style: 0 },
];
/** House frame (+z faces the street) to the world, and back. */
export function homeToWorld(h: { p: [number, number]; yaw: number }, lx: number, lz: number): [number, number] { const c = Math.cos(h.yaw), n = Math.sin(h.yaw); return [h.p[0] + lx * c + lz * n, h.p[1] - lx * n + lz * c]; }
export function worldToHome(h: { p: [number, number]; yaw: number }, x: number, z: number): [number, number] { const c = Math.cos(h.yaw), n = Math.sin(h.yaw), dx = x - h.p[0], dz = z - h.p[1]; return [dx * c - dz * n, dx * n + dz * c]; }
/** The house she is inside of, walls included, at whatever height. */
export const homeAt = (x: number, z: number, margin = 0) => HOMES.find(h => { if (Math.abs(x - h.p[0]) > 9 || Math.abs(z - h.p[1]) > 9) return false; const [a, b] = worldToHome(h, x, z); return Math.abs(a) < HOME_SIZE.w / 2 + margin && Math.abs(b) < HOME_SIZE.d / 2 + margin; });
/** The hour she wakes: next morning after an evening, otherwise six hours on. Times of day run 0 to 1 from midnight. */
export function wakeAt(t: number): { time: number; hours: number } { const h = t * 24; if (h >= 19 || h < 4.5) { const hours = (30.5 - h) % 24; return { time: 6.5 / 24, hours }; } return { time: ((h + 6) % 24) / 24, hours: 6 }; }
