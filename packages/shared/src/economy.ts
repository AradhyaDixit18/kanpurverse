/**
 * Kanpur Chronicles economy: one catalogue for every purchasable thing, and pure, atomic transactions.
 * A transaction either returns a complete new state or a reason it failed; the input is never mutated, so a failed
 * purchase can never change money or inventory. All weapons are fictional game items: invented names, no real models and
 * no real-world specifications.
 */
import type { VehicleKind } from "./protocol";

export type ItemKind = "weapon" | "ammo" | "clothing" | "medical" | "food" | "mission";
export type WeaponClass = "melee" | "nonlethal" | "ranged";
export interface WeaponDef { cls: WeaponClass; damage: number; range: number; cooldown: number; clip?: number; ammo?: string; stun?: number; /** Keeps firing while the button is held. */ auto?: boolean; /** Pellets in one shot, and how far they spread (rad). */ pellets?: number; spread?: number; /** Reach of the blast (m) when what it fires explodes. */ blast?: number; /** How hard it kicks, 0..1. */ kick?: number; /** Seconds to reload. */ reload?: number; /** May be fired from a vehicle. */ drive?: boolean }
export interface ClothingDef { slot: "top" | "bottom" | "shoes" | "acc"; color: number; cut?: "kurti" | "tee" | "shirt" | "jacket" | "jeans" | "palazzo" | "cargo" | "sneakers" | "juttis" | "boots" | "shades" | "cap" | "dupatta" }
export interface Item {
  id: string; kind: ItemKind; nameHi: string; name: string; descHi: string; desc: string; price: number;
  shop?: ShopType; max?: number; weapon?: WeaponDef; clothing?: ClothingDef; heal?: number; stamina?: number; packOf?: number;
}
export type ShopType = "weapons" | "clothing" | "medical" | "food" | "garage" | "hospital" | "dealership";

export const ITEMS: Item[] = [
  // ── weapons (fictional) ──
  { id: "w_lathi", kind: "weapon", shop: "weapons", nameHi: "बाँस की लाठी", name: "Bamboo lathi", descHi: "भरोसेमंद, लंबी पहुँच। एक वार से गुंडा पीछे हटता है।", desc: "Reliable reach; pushes a goon back.", price: 300, weapon: { cls: "melee", damage: 20, range: 2.1, cooldown: 0.75 } },
  { id: "w_bat", kind: "weapon", shop: "weapons", nameHi: "क्रिकेट बैट", name: "Cricket bat", descHi: "ग्रीन पार्क वाला शॉट, सड़क पे।", desc: "A Green Park cover drive, on the street.", price: 650, weapon: { cls: "melee", damage: 28, range: 1.8, cooldown: 0.9 } },
  { id: "w_spray", kind: "weapon", shop: "weapons", nameHi: "मिर्च स्प्रे", name: "Pepper spray", descHi: "बिना चोट के रोको: सामने वाला कुछ सेकंड कुछ नहीं कर पाता।", desc: "Non-lethal: stuns for a few seconds.", price: 450, weapon: { cls: "nonlethal", damage: 0, range: 3.5, cooldown: 1.2, clip: 5, ammo: "a_spray", stun: 4 } },
  { id: "w_baton", kind: "weapon", shop: "weapons", nameHi: "स्टन बैटन", name: "Stun baton", descHi: "पास से झटका, बेहोश करने लायक।", desc: "Close-range shock; knocks out quickly.", price: 1100, weapon: { cls: "nonlethal", damage: 34, range: 1.6, cooldown: 1.0, stun: 2 } },
  { id: "w_pellet", kind: "weapon", shop: "weapons", nameHi: "वेल्टो P1 पेलेट पिस्टल", name: "Velto P1 pellet pistol", descHi: "काल्पनिक खेल-हथियार। रेंज बढ़िया, गोलियाँ अलग से।", desc: "Fictional game sidearm. Good range; pellets sold separately.", price: 2500, weapon: { cls: "ranged", damage: 18, range: 40, cooldown: 0.35, clip: 8, ammo: "a_pellet" } },
  { id: "w_gulel", kind: "weapon", shop: "weapons", nameHi: "गुलेल", name: "Slingshot (gulel)", descHi: "अमरूद की लकड़ी, साइकिल की ट्यूब, कंचे की गोली। खींचकर रुको, निशाना पक्का।", desc: "Guava wood, cycle-tube rubber, glass marbles. Hold to draw, then let go.", price: 380, weapon: { cls: "ranged", damage: 22, range: 34, cooldown: 0.75, clip: 10, ammo: "a_kanche" } },
  { id: "w_sutli", kind: "weapon", shop: "weapons", nameHi: "सुतली बम", name: "Sutli bomb", descHi: "दिवाली वाला धमाका: आवाज़ और धुएँ से गुंडे सन्न।", desc: "A Diwali cracker: the bang and smoke leave goons dazed.", price: 260, weapon: { cls: "ranged", damage: 30, range: 16, cooldown: 1.3, clip: 3, ammo: "a_sutli", stun: 2.6 } },
  { id: "w_katta", kind: "weapon", shop: "weapons", nameHi: "देसी कट्टा", name: "Desi katta", descHi: "एक गोली, ज़ोर का झटका। सस्ता और बदनाम।", desc: "One round, a hard kick. Cheap and infamous.", price: 1200, weapon: { cls: "ranged", damage: 52, range: 34, cooldown: 0.5, clip: 1, ammo: "a_9mm", kick: 0.8, spread: 0.02, reload: 0.95, drive: true } },
  { id: "w_pistol", kind: "weapon", shop: "weapons", nameHi: "वेल्टो P9 पिस्टल", name: "Velto P9 pistol", descHi: "बारह गोलियाँ, सधा हुआ निशाना। गाड़ी से भी चलती है।", desc: "Twelve rounds, steady aim. Works from a vehicle too.", price: 4500, weapon: { cls: "ranged", damage: 27, range: 62, cooldown: 0.2, clip: 12, ammo: "a_9mm", kick: 0.36, spread: 0.006, reload: 1.1, drive: true } },
  { id: "w_smg", kind: "weapon", shop: "weapons", nameHi: "वेल्टो तूफ़ान कार्बाइन", name: "Velto Toofan carbine", descHi: "बटन दबाए रखो, बौछार चालू। गाड़ी से चलाने लायक।", desc: "Hold the trigger for a storm of rounds. Fits in a car window.", price: 14000, weapon: { cls: "ranged", damage: 17, range: 58, cooldown: 0.078, clip: 32, ammo: "a_9mm", auto: true, kick: 0.2, spread: 0.018, reload: 1.5, drive: true } },
  { id: "w_shotgun", kind: "weapon", shop: "weapons", nameHi: "दोनाली बंदूक", name: "Donali shotgun", descHi: "ज़मींदार वाली दोनाली। पास में एक ही काफ़ी है।", desc: "The landlord's double barrel. Up close, one is enough.", price: 9500, weapon: { cls: "ranged", damage: 13, range: 27, cooldown: 0.42, clip: 2, ammo: "a_shell", pellets: 9, spread: 0.055, kick: 1, reload: 1.55 } },
  { id: "w_rifle", kind: "weapon", shop: "weapons", nameHi: "वेल्टो गरुड़ राइफ़ल", name: "Velto Garud rifle", descHi: "दूर तक सीधी मार, लगातार गोली।", desc: "Long, straight reach and steady automatic fire.", price: 28000, weapon: { cls: "ranged", damage: 31, range: 120, cooldown: 0.105, clip: 30, ammo: "a_rifle", auto: true, kick: 0.34, spread: 0.009, reload: 1.7 } },
  { id: "w_rocket", kind: "weapon", shop: "weapons", nameHi: "अग्नि रॉकेट लॉन्चर", name: "Agni rocket launcher", descHi: "एक रॉकेट, एक धमाका। थोड़ा दूर से, गुरु।", desc: "One rocket, one very large bang. Stand well back.", price: 75000, weapon: { cls: "ranged", damage: 170, range: 160, cooldown: 0.9, clip: 1, ammo: "a_rocket", blast: 8.5, kick: 1, reload: 1.9 } },
  // ── ammunition ──
  { id: "a_9mm", kind: "ammo", shop: "weapons", nameHi: "पिस्टल की गोलियाँ (24)", name: "Pistol rounds (24)", descHi: "कट्टा, पिस्टल और कार्बाइन, तीनों के लिए।", desc: "For the katta, the pistol and the carbine.", price: 220, packOf: 24, max: 480 },
  { id: "a_shell", kind: "ammo", shop: "weapons", nameHi: "कारतूस (10)", name: "Shells (10)", descHi: "दोनाली के दस कारतूस।", desc: "Ten shells for the Donali.", price: 260, packOf: 10, max: 100 },
  { id: "a_rifle", kind: "ammo", shop: "weapons", nameHi: "राइफ़ल की गोलियाँ (30)", name: "Rifle rounds (30)", descHi: "गरुड़ के लिए एक मैगज़ीन।", desc: "One magazine for the Garud.", price: 420, packOf: 30, max: 360 },
  { id: "a_rocket", kind: "ammo", shop: "weapons", nameHi: "रॉकेट (1)", name: "Rocket (1)", descHi: "अग्नि का एक रॉकेट।", desc: "One rocket for the Agni.", price: 1500, packOf: 1, max: 12 },
  { id: "a_spray", kind: "ammo", shop: "weapons", nameHi: "स्प्रे रीफ़िल (5)", name: "Spray refill (5)", descHi: "मिर्च स्प्रे के 5 छिड़काव।", desc: "Five bursts for the pepper spray.", price: 120, packOf: 5, max: 40 },
  { id: "a_pellet", kind: "ammo", shop: "weapons", nameHi: "पेलेट (16)", name: "Pellets (16)", descHi: "P1 के लिए 16 पेलेट।", desc: "Sixteen pellets for the P1.", price: 160, packOf: 16, max: 160 },
  { id: "a_kanche", kind: "ammo", shop: "weapons", nameHi: "कंचे (20)", name: "Glass marbles (20)", descHi: "गुलेल के लिए बीस कंचे।", desc: "Twenty marbles for the slingshot.", price: 60, packOf: 20, max: 120 },
  { id: "a_sutli", kind: "ammo", shop: "weapons", nameHi: "सुतली बम (3)", name: "Sutli bombs (3)", descHi: "तीन और सुतली बम।", desc: "Three more sutli bombs.", price: 150, packOf: 3, max: 18 },
  // ── clothing (Kanupriya) ──
  { id: "c_kurti_teal", kind: "clothing", shop: "clothing", nameHi: "टील कुर्ती", name: "Teal kurti", descHi: "टॉमी की पहचान।", desc: "Tommy's signature.", price: 0, clothing: { slot: "top", color: 0x1f6f78, cut: "kurti" } },
  { id: "c_kurti_maroon", kind: "clothing", shop: "clothing", nameHi: "मैरून कुर्ती", name: "Maroon kurti", descHi: "शाम के मेले के लिए।", desc: "For a mela evening.", price: 700, clothing: { slot: "top", color: 0x7a1f2b, cut: "kurti" } },
  { id: "c_kurti_mustard", kind: "clothing", shop: "clothing", nameHi: "सरसों पीली कुर्ती", name: "Mustard kurti", descHi: "धूप जैसा रंग।", desc: "Sunshine yellow.", price: 650, clothing: { slot: "top", color: 0xd29a1e, cut: "kurti" } },
  { id: "c_kurti_indigo", kind: "clothing", shop: "clothing", nameHi: "नील छाप कुर्ती", name: "Indigo kurti", descHi: "हाथ की छपाई, गहरा नीला।", desc: "Deep blue, block printed.", price: 780, clothing: { slot: "top", color: 0x22386e, cut: "kurti" } },
  { id: "c_kurti_rani", kind: "clothing", shop: "clothing", nameHi: "रानी गुलाबी कुर्ती", name: "Rani pink kurti", descHi: "दूर से पहचान में आओगी।", desc: "They will know you from afar.", price: 820, clothing: { slot: "top", color: 0xb81f63, cut: "kurti" } },
  { id: "c_kurti_green", kind: "clothing", shop: "clothing", nameHi: "मेहँदी हरी कुर्ती", name: "Henna green kurti", descHi: "सावन वाला रंग।", desc: "The colour of the monsoon.", price: 720, clothing: { slot: "top", color: 0x4b6b2a, cut: "kurti" } },
  { id: "c_kurti_white", kind: "clothing", shop: "clothing", nameHi: "सफ़ेद चिकन कुर्ती", name: "White chikan kurti", descHi: "लखनऊ का काम, कानपुर का दाम।", desc: "Lucknow needlework at a Kanpur price.", price: 1100, clothing: { slot: "top", color: 0xece8dd, cut: "kurti" } },
  { id: "c_shirt_check", kind: "clothing", shop: "clothing", nameHi: "लाल शर्ट", name: "Red shirt", descHi: "बाँहें चढ़ाओ और निकलो।", desc: "Roll up the sleeves and go.", price: 560, clothing: { slot: "top", color: 0x9b2a26, cut: "shirt" } },
  { id: "c_hoodie_black", kind: "clothing", shop: "clothing", nameHi: "काली जैकेट", name: "Black jacket", descHi: "भीड़ में गुम हो जाने के लिए।", desc: "For vanishing into a crowd.", price: 1250, clothing: { slot: "top", color: 0x17181b, cut: "jacket" } },
  { id: "c_tee_yellow", kind: "clothing", shop: "clothing", nameHi: "पीली टी-शर्ट", name: "Yellow tee", descHi: "क्रिकेट वाले दिन की।", desc: "For a cricket day.", price: 380, clothing: { slot: "top", color: 0xe3b21c, cut: "tee" } },
  { id: "c_tee_white", kind: "clothing", shop: "clothing", nameHi: "सफ़ेद टी-शर्ट", name: "White tee", descHi: "सिंपल और ठंडी।", desc: "Simple and cool.", price: 350, clothing: { slot: "top", color: 0xf1efe9, cut: "tee" } },
  { id: "c_denim_jacket", kind: "clothing", shop: "clothing", nameHi: "डेनिम जैकेट", name: "Denim jacket", descHi: "पत्रकार वाला लुक, जेबें ही जेबें।", desc: "Journalist look, pockets everywhere.", price: 1400, clothing: { slot: "top", color: 0x3e5f8a, cut: "jacket" } },
  { id: "c_leather_jacket", kind: "clothing", shop: "clothing", nameHi: "लेदर जैकेट", name: "Leather jacket", descHi: "बाइक वालों की पसंद।", desc: "Rider's favourite.", price: 2200, clothing: { slot: "top", color: 0x2a2220, cut: "jacket" } },
  { id: "c_jeans_blue", kind: "clothing", shop: "clothing", nameHi: "नीली जींस", name: "Blue jeans", descHi: "रोज़ वाली।", desc: "Everyday.", price: 0, clothing: { slot: "bottom", color: 0x2b4f7e, cut: "jeans" } },
  { id: "c_jeans_black", kind: "clothing", shop: "clothing", nameHi: "काली जींस", name: "Black jeans", descHi: "रात की शूटिंग के लिए।", desc: "For night shoots.", price: 800, clothing: { slot: "bottom", color: 0x1b1c20, cut: "jeans" } },
  { id: "c_palazzo_beige", kind: "clothing", shop: "clothing", nameHi: "बेज पलाज़ो", name: "Beige palazzo", descHi: "गर्मी में आराम।", desc: "Summer comfort.", price: 600, clothing: { slot: "bottom", color: 0xcdb48a, cut: "palazzo" } },
  { id: "c_palazzo_maroon", kind: "clothing", shop: "clothing", nameHi: "मैरून पलाज़ो", name: "Maroon palazzo", descHi: "शादी-ब्याह में भी चल जाएगा।", desc: "Good enough for a wedding.", price: 680, clothing: { slot: "bottom", color: 0x5e1a26, cut: "palazzo" } },
  { id: "c_jeans_grey", kind: "clothing", shop: "clothing", nameHi: "सलेटी जींस", name: "Grey jeans", descHi: "धूल छुप जाती है।", desc: "Hides the dust.", price: 760, clothing: { slot: "bottom", color: 0x5b6067, cut: "jeans" } },
  { id: "c_cargo_black", kind: "clothing", shop: "clothing", nameHi: "काली कार्गो", name: "Black cargo", descHi: "छह जेबें, सब काम की।", desc: "Six pockets, all useful.", price: 980, clothing: { slot: "bottom", color: 0x1d1f22, cut: "cargo" } },
  { id: "c_cargo_olive", kind: "clothing", shop: "clothing", nameHi: "ऑलिव कार्गो", name: "Olive cargo", descHi: "फ़ील्ड रिपोर्टिंग के लिए।", desc: "For field reporting.", price: 900, clothing: { slot: "bottom", color: 0x56603a, cut: "cargo" } },
  { id: "c_sneakers_white", kind: "clothing", shop: "clothing", nameHi: "सफ़ेद स्नीकर्स", name: "White sneakers", descHi: "भागने में तेज़।", desc: "Quick on the run.", price: 0, clothing: { slot: "shoes", color: 0xf2f0ea, cut: "sneakers" } },
  { id: "c_juttis_gold", kind: "clothing", shop: "clothing", nameHi: "सुनहरी जूतियाँ", name: "Golden juttis", descHi: "मेले की शान।", desc: "Pride of the mela.", price: 750, clothing: { slot: "shoes", color: 0xc9a13b, cut: "juttis" } },
  { id: "c_sneakers_red", kind: "clothing", shop: "clothing", nameHi: "लाल स्नीकर्स", name: "Red sneakers", descHi: "दौड़ में सबसे आगे।", desc: "First in every race.", price: 900, clothing: { slot: "shoes", color: 0xa81c22, cut: "sneakers" } },
  { id: "c_boots_black", kind: "clothing", shop: "clothing", nameHi: "काले बूट", name: "Black boots", descHi: "कानपुर का असली चमड़ा।", desc: "Real Kanpur leather.", price: 1900, clothing: { slot: "shoes", color: 0x17120f, cut: "boots" } },
  { id: "c_boots_brown", kind: "clothing", shop: "clothing", nameHi: "भूरे बूट", name: "Brown boots", descHi: "घाट की सीढ़ियों पे पक्की पकड़।", desc: "Sure grip on ghat steps.", price: 1600, clothing: { slot: "shoes", color: 0x5a3a22, cut: "boots" } },
  { id: "c_shades", kind: "clothing", shop: "clothing", nameHi: "काला चश्मा", name: "Shades", descHi: "धूप और भौकाल दोनों।", desc: "For sun and swagger.", price: 400, clothing: { slot: "acc", color: 0x0b0b0b, cut: "shades" } },
  { id: "c_cap_red", kind: "clothing", shop: "clothing", nameHi: "लाल टोपी", name: "Red cap", descHi: "कैमरा वाली टोपी।", desc: "Camera-crew cap.", price: 300, clothing: { slot: "acc", color: 0xb3122e, cut: "cap" } },
  // ── medical & food ──
  { id: "m_firstaid", kind: "medical", shop: "medical", nameHi: "फ़र्स्ट-एड किट", name: "First-aid kit", descHi: "+40 सेहत। H दबाकर नहीं, इन्वेंटरी (I) से इस्तेमाल करो।", desc: "+40 health. Use from the inventory (I).", price: 220, heal: 40, max: 5 },
  { id: "m_bandage", kind: "medical", shop: "medical", nameHi: "पट्टी", name: "Bandage", descHi: "+15 सेहत।", desc: "+15 health.", price: 70, heal: 15, max: 10 },
  { id: "f_chai", kind: "food", shop: "food", nameHi: "कुल्हड़ चाय", name: "Kulhad chai", descHi: "थकान दूर: पूरा स्टैमिना।", desc: "Restores full stamina.", price: 20, stamina: 100, max: 6 },
  { id: "f_samosa", kind: "food", shop: "food", nameHi: "समोसा", name: "Samosa", descHi: "+10 सेहत, +30 स्टैमिना।", desc: "+10 health, +30 stamina.", price: 25, heal: 10, stamina: 30, max: 6 },
  { id: "f_jalebi", kind: "food", shop: "food", nameHi: "गरम जलेबी", name: "Hot jalebi", descHi: "+15 सेहत, +45 स्टैमिना। सीधे कड़ाही से।", desc: "+15 health, +45 stamina. Straight from the pan.", price: 40, heal: 15, stamina: 45, max: 6 },
  { id: "f_lassi", kind: "food", shop: "food", nameHi: "मलाईदार लस्सी", name: "Lassi with cream", descHi: "+20 सेहत, पूरा स्टैमिना।", desc: "+20 health, full stamina.", price: 60, heal: 20, stamina: 100, max: 6 },
  { id: "f_laddoo", kind: "food", shop: "food", nameHi: "बूंदी के लड्डू", name: "Boondi laddoo", descHi: "+25 सेहत।", desc: "+25 health.", price: 70, heal: 25, stamina: 20, max: 8 },
  { id: "f_thali", kind: "food", shop: "food", nameHi: "पूरी थाली", name: "Full thali", descHi: "+60 सेहत, पूरा स्टैमिना। दाल, चावल, रोटी, सब्ज़ी।", desc: "+60 health, full stamina. Dal, rice, roti, sabzi.", price: 140, heal: 60, stamina: 100, max: 3 },
];
export const item = (id: string) => ITEMS.find(i => i.id === id);

/** Dealership prices (₹ in-game coins). Every kind is purchasable; parked city vehicles stay free to borrow. */
export const VEHICLE_PRICES: Partial<Record<VehicleKind, number>> = {
  scooter: 3500, bike: 4500, cruiser: 9000, sportbike: 12000, hatchback: 15000, sedan: 19000, compactsuv: 24000, offroader: 28000, muv: 30000, suv: 34000,
  auto: 8000, erickshaw: 6000, van: 16000, monster: 180000, supercar: 250000,
};

export interface Outfit { top: string; bottom: string; shoes: string; acc?: string }
export const DEFAULT_OUTFIT: Outfit = { top: "c_kurti_teal", bottom: "c_jeans_blue", shoes: "c_sneakers_white" };

export interface GameState {
  stamina: number;
  items: Record<string, number>;
  weapons: string[];
  equipped?: string;
  clip: Record<string, number>;
  wardrobe: string[];
  outfit: Outfit;
  boughtVehicles: VehicleKind[];
  vehicleHealth: Record<string, { engine: number; body: number }>;
  stats: Stats;
  /** Businesses she owns, and what each till holds. */
  biz: Record<string, number>;
}
export interface Stats {
  knockouts: number; deaths: number; driftBest: number; earned: number; spent: number;
  /** People killed, officers among them; vehicles taken; times arrested; police shaken off; the most stars; things blown up. */
  kills: number; cops: number; stolen: number; busted: number; escapes: number; topStars: number; booms: number;
  /** Fares carried, races won, stunt jumps, the longest flight through the air (s), metres driven and walked, cheats used. */
  fares: number; races: number; jumps: number; airBest: number; driven: number; walked: number; cheats: number;
}
export const NEW_STATS: Stats = { knockouts: 0, deaths: 0, driftBest: 0, earned: 0, spent: 0, kills: 0, cops: 0, stolen: 0, busted: 0, escapes: 0, topStars: 0, booms: 0, fares: 0, races: 0, jumps: 0, airBest: 0, driven: 0, walked: 0, cheats: 0 };
export const newGameState = (): GameState => ({
  stamina: 100, items: {}, weapons: [], clip: {}, wardrobe: ["c_kurti_teal", "c_jeans_blue", "c_sneakers_white"], outfit: { ...DEFAULT_OUTFIT },
  boughtVehicles: [], vehicleHealth: {}, stats: { ...NEW_STATS }, biz: {},
});

export interface Wallet { coins: number; game: GameState }
export type TxResult = { ok: true; wallet: Wallet; message: [string, string] } | { ok: false; reason: "unknown" | "funds" | "owned" | "full" | "needs-weapon"; message: [string, string] };
const clone = (w: Wallet): Wallet => ({ coins: w.coins, game: structuredClone(w.game) });
const fail = (reason: Exclude<TxResult, { ok: true }>["reason"], hi: string, en: string): TxResult => ({ ok: false, reason, message: [hi, en] });

/** Buy one catalogue item. Atomic: on any failure the original wallet is returned untouched. */
export function purchase(w: Wallet, id: string): TxResult {
  const it = item(id); if (!it) return fail("unknown", "ये सामान नहीं मिला।", "Item not found.");
  if (it.kind === "weapon" && w.game.weapons.includes(id)) return fail("owned", "ये तो पहले से आपके पास है।", "You already own this.");
  if (it.kind === "clothing" && w.game.wardrobe.includes(id)) return fail("owned", "ये कपड़ा पहले से अलमारी में है।", "Already in your wardrobe.");
  if (it.kind === "ammo" && !ITEMS.some(x => x.weapon?.ammo === id && w.game.weapons.includes(x.id))) return fail("needs-weapon", "पहिले हथियार लीजिए, फिर गोली-बारूद।", "Buy the matching weapon first.");
  const have = w.game.items[id] ?? 0, add = it.packOf ?? 1;
  if (it.max !== undefined && (it.kind === "ammo" || it.kind === "medical" || it.kind === "food") && have + add > it.max) return fail("full", "झोला भर गया, और नहीं आएगा।", "Inventory full for this item.");
  if (w.coins < it.price) return fail("funds", `पैसे कम पड़ रहे हैं: ₹${it.price - w.coins} और चाहिए। पहिले कोई मिशन पूरा कर लीजिए।`, `Not enough money: ₹${it.price - w.coins} short.`);
  const n = clone(w); n.coins -= it.price; n.game.stats.spent += it.price;
  if (it.kind === "weapon") { n.game.weapons.push(id); if (it.weapon?.clip) n.game.clip[id] = it.weapon.clip; }
  else if (it.kind === "clothing") n.game.wardrobe.push(id);
  else n.game.items[id] = have + add;
  return { ok: true, wallet: n, message: [`खरीद लिया: ${it.nameHi} (−₹${it.price})`, `Bought: ${it.name} (−₹${it.price})`] };
}
export function equipOutfit(w: Wallet, id: string): TxResult {
  const it = item(id); if (!it?.clothing) return fail("unknown", "ये कपड़ा नहीं है।", "Not clothing.");
  if (!w.game.wardrobe.includes(id)) return fail("funds", "पहिले खरीदिए, फिर पहनिए।", "Buy it first.");
  const n = clone(w); if (it.clothing.slot === "acc") n.game.outfit.acc = n.game.outfit.acc === id ? undefined : id; else n.game.outfit[it.clothing.slot] = id;
  return { ok: true, wallet: n, message: [`पहन लिया: ${it.nameHi}`, `Wearing: ${it.name}`] };
}
/** Clothes Kanupriya owns for one slot (the only ones any outfit picker may offer). */
export function wardrobeFor(game: Pick<GameState, "wardrobe">, slot: ClothingDef["slot"]): Item[] { return ITEMS.filter(i => i.clothing?.slot === slot && game.wardrobe.includes(i.id)); }
/** An outfit containing only owned items in their correct slots; anything else falls back to her default clothes. */
export function sanitizeOutfit(game: Pick<GameState, "wardrobe">, o: Partial<Outfit>): Outfit {
  const ok = (id: string | undefined, slot: ClothingDef["slot"]) => !!id && game.wardrobe.includes(id) && item(id)?.clothing?.slot === slot;
  const out: Outfit = { top: ok(o.top, "top") ? o.top! : DEFAULT_OUTFIT.top, bottom: ok(o.bottom, "bottom") ? o.bottom! : DEFAULT_OUTFIT.bottom, shoes: ok(o.shoes, "shoes") ? o.shoes! : DEFAULT_OUTFIT.shoes };
  if (ok(o.acc, "acc")) out.acc = o.acc; return out;
}
/** Use a consumable. Returns the new wallet plus health/stamina deltas for the caller to apply. */
export function consumeItem(w: Wallet, id: string, health: number): TxResult & { health?: number } {
  const it = item(id); if (!it || !(w.game.items[id] > 0) || (it.kind !== "medical" && it.kind !== "food")) return fail("unknown", "ये चीज़ आपके पास नहीं है।", "You don't have that.");
  const n = clone(w); n.game.items[id]--; if (!n.game.items[id]) delete n.game.items[id];
  n.game.stamina = Math.min(100, n.game.stamina + (it.stamina ?? 0));
  return { ok: true, wallet: n, health: Math.min(100, health + (it.heal ?? 0)), message: [`${it.nameHi} इस्तेमाल किया`, `Used ${it.name}`] };
}
export function buyVehicle(w: Wallet, kind: VehicleKind): TxResult {
  const price = VEHICLE_PRICES[kind]; if (price === undefined) return fail("unknown", "ये गाड़ी बिक्री के लिए नहीं है।", "Not for sale.");
  if (w.game.boughtVehicles.includes(kind)) return fail("owned", "ये गाड़ी आपकी हो चुकी है, गैराज से निकालिए।", "Already yours.");
  if (w.coins < price) return fail("funds", `पैसे कम हैं: ₹${price - w.coins} और चाहिए।`, `₹${price - w.coins} short.`);
  const n = clone(w); n.coins -= price; n.game.stats.spent += price; n.game.boughtVehicles.push(kind);
  return { ok: true, wallet: n, message: [`गाड़ी खरीदी! अब ये आपकी है।`, `Vehicle purchased.`] };
}
export const repairCost = (c: { engine: number; body: number }) => Math.round((200 - c.engine - c.body) * 6);
export function repairVehicle(w: Wallet, id: string): TxResult {
  const c = w.game.vehicleHealth[id] ?? { engine: 100, body: 100 }; const cost = repairCost(c);
  if (cost <= 0) return fail("owned", "गाड़ी तो चकाचक है, कुछ ठीक करने को नहीं।", "Nothing to repair.");
  if (w.coins < cost) return fail("funds", `मरम्मत ₹${cost} की है, पैसे कम हैं।`, `Repair costs ₹${cost}.`);
  const n = clone(w); n.coins -= cost; n.game.stats.spent += cost; n.game.vehicleHealth[id] = { engine: 100, body: 100 };
  return { ok: true, wallet: n, message: [`मरम्मत हो गई (−₹${cost})`, `Repaired (−₹${cost})`] };
}
export const HOSPITAL_FEE = 150;
export function hospitalTreat(w: Wallet, health: number): TxResult & { health?: number } {
  if (health >= 100) return fail("owned", "आप तो एकदम ठीक हैं।", "You're already healthy.");
  if (w.coins < HOSPITAL_FEE) return fail("funds", `इलाज ₹${HOSPITAL_FEE} का है।`, `Treatment costs ₹${HOSPITAL_FEE}.`);
  const n = clone(w); n.coins -= HOSPITAL_FEE; n.game.stats.spent += HOSPITAL_FEE; n.game.stamina = 100;
  return { ok: true, wallet: n, health: 100, message: ["इलाज हो गया, पूरी सेहत वापस।", "Treated: full health."] };
}
/** Respawn after being knocked out: hospital bill is 10% of cash, at most ₹500; no item loss. */
export function knockoutBill(coins: number) { return Math.min(500, Math.floor(coins * 0.1)); }
/** What the station house takes for letting her go: more with every star, never more than she has. */
export const FINES = [0, 200, 500, 1200, 2500, 5000] as const;
export const arrestFine = (stars: number, coins: number) => Math.min(coins, FINES[Math.max(0, Math.min(5, Math.round(stars)))]);
/** Paying somebody at the garage to paint over what the police are looking for. */
export const resprayCost = (stars: number) => 150 + Math.max(0, stars) * 250;
