/**
 * Enterable businesses. Positions were chosen from the OSM extract (scripted search for open lots 6–9 m from a road
 * edge and ≥9 m clear of any mapped building near the Mall Road start area); `yaw` turns the door toward the road.
 */
import type { ShopType } from "./economy";
export interface ShopSite {
  id: string; type: ShopType; nameHi: string; name: string; p: [number, number]; yaw: number;
  /** Stands inside a shopping centre: no house above it, no awning. */ mall?: boolean;
  keeper: { nameHi: string; name: string; seed: number; body: "m" | "f" };
  greet: string[]; color: number; sign: string;
}
export const SHOP_SIZE = { w: 10, d: 8, h: 4.6, door: 2.4 } as const;
export const SHOPS: ShopSite[] = [
  { id: "shop_weapons", type: "weapons", nameHi: "शेरा स्पोर्ट्स एंड सेफ़्टी", name: "Shera Sports & Safety", p: [428, -356], yaw: -0.273, color: 0x7a2a1d, sign: "शेरा स्पोर्ट्स",
    keeper: { nameHi: "शेरा भाई", name: "Shera bhai", seed: 41, body: "m" },
    greet: ["आइए मैडम, का देखना है आपको? लाठी, बैट, स्प्रे, सब है।", "खेल-कूद हो या अपनी हिफ़ाज़त, बढ़िया सामान है। लाइसेंस वाला काम नहीं, सब खेल का माल है।", "पैसे कम पड़ रहे हैं तो पहले कोई मिशन पूरा कर लीजिए, माल कहीं भागा नहीं जा रहा।"] },
  { id: "shop_clothing", type: "clothing", nameHi: "रंगरेज़ फ़ैशन हाउस", name: "Rangrez Fashion House", p: [550.45, -327.3], yaw: -0.332, mall: true, color: 0x5b2a6e, sign: "रंगरेज़ फ़ैशन",
    keeper: { nameHi: "नसरीन आपा", name: "Nasreen apa", seed: 52, body: "f" },
    greet: ["आओ बिटिया! नई कुर्ती आई है, पहन के देखो।", "ये रंग तुम पे खूब जँचेगा, शीशे में देखो ज़रा।", "मॉल वाले दाम नहीं, रंगरेज़ वाले दाम हैं, बेफ़िक्र खरीदो।"] },
  { id: "shop_garage", type: "garage", nameHi: "पप्पू मोटर वर्क्स", name: "Pappu Motor Works", p: [464, -380], yaw: 1.132, color: 0x2d4a2b, sign: "पप्पू मोटर वर्क्स",
    keeper: { nameHi: "पप्पू मिस्त्री", name: "Pappu mistri", seed: 63, body: "m" },
    greet: ["गाड़ी ठुकी है का? लाओ, अभी चकाचक कर देते हैं।", "इंजन की आवाज़ सुनके बता देंगे का बीमारी है।", "पैसे फिक्स, काम पक्का। उधारी नहीं चलती, मैडम।"] },
  { id: "shop_hospital", type: "hospital", nameHi: "कानपुर सिटी हॉस्पिटल", name: "Kanpur City Hospital", p: [464, -290], yaw: 1.486, color: 0x1f5d7a, sign: "सिटी हॉस्पिटल",
    keeper: { nameHi: "रिसेप्शन: सिस्टर मेरी", name: "Sister Mary", seed: 74, body: "f" },
    greet: ["नमस्ते, बताइए का तकलीफ़ है? पहिले बैठ जाइए।", "पट्टी, फ़र्स्ट-एड, पूरा इलाज, सब मिलेगा।", "चोट को हल्के में मत लीजिए, जाँच करवा लीजिए।"] },
  { id: "shop_dealer", type: "dealership", nameHi: "वेल्टो मोटर्स शोरूम", name: "Velto Motors Showroom", p: [410, -326], yaw: 2.899, color: 0x1d2f4f, sign: "वेल्टो मोटर्स",
    keeper: { nameHi: "सेल्समैन विक्की", name: "Vicky (sales)", seed: 85, body: "m" },
    greet: ["वेल्टो मोटर्स में स्वागत है मैडम! टेस्ट ड्राइव भी करा देंगे।", "EMI नहीं, सीधा कैश। पर गाड़ी लाजवाब मिलेगी।", "कौन सी लेंगी? स्कूटी से लेकर बड़ी SUV तक, सब है।"] },
  // the rest of the city: free plots by real streets, chosen by the same kind of search
  { id: "shop_clothing_naveen", type: "clothing", nameHi: "नवीन वस्त्र महल", name: "Naveen Vastra Mahal", p: [-208, -431.8], yaw: -1.651, color: 0x8a1f3a, sign: "नवीन वस्त्र महल",
    keeper: { nameHi: "पिंकी दीदी", name: "Pinky didi", seed: 91, body: "f" }, greet: ["आओ दीदी, नया माल आज ही खुला है।", "पहन के देखो, पसंद न आए तो मत लेना।"] },
  { id: "shop_clothing_gumti", type: "clothing", nameHi: "गुमटी सूट हाउस", name: "Gumti Suit House", p: [-2928.8, 308.2], yaw: -0.813, color: 0x1f4f6e, sign: "गुमटी सूट हाउस",
    keeper: { nameHi: "हरप्रीत जी", name: "Harpreet ji", seed: 92, body: "m" }, greet: ["आओ जी, सूट देखो, जैकेट देखो, सब असली माल।", "रंग पक्का, सिलाई पक्की।"] },
  { id: "shop_clothing_kalyanpur", type: "clothing", nameHi: "कल्याणपुर फ़ैशन पॉइंट", name: "Kalyanpur Fashion Point", p: [-5305.7, 537.9], yaw: -1.185, color: 0x6a2d7a, sign: "फ़ैशन पॉइंट",
    keeper: { nameHi: "शालू", name: "Shalu", seed: 93, body: "f" }, greet: ["आओ दीदी, नया माल आज ही खुला है।", "पहन के देखो, पसंद न आए तो मत लेना।"] },
  { id: "shop_clothing_nayaganj", type: "clothing", nameHi: "नयागंज साड़ी महल", name: "Nayaganj Saree Mahal", p: [1267.1, 701.4], yaw: -1.597, color: 0x7a2420, sign: "साड़ी महल",
    keeper: { nameHi: "सेठ मोहनलाल", name: "Seth Mohanlal", seed: 94, body: "m" }, greet: ["आइए, थोक के भाव में फुटकर।", "तीन पीढ़ी से कपड़ा बेच रहे हैं, धोखा नहीं देंगे।"] },
  { id: "shop_clothing_govind", type: "clothing", nameHi: "गोविंद नगर बुटीक", name: "Govind Nagar Boutique", p: [-4021.4, 2075], yaw: -1.627, color: 0x2c5f50, sign: "रीता बुटीक",
    keeper: { nameHi: "रीता जी", name: "Reeta ji", seed: 95, body: "f" }, greet: ["आओ दीदी, नया माल आज ही खुला है।", "पहन के देखो, पसंद न आए तो मत लेना।"] },
  { id: "shop_food_chauraha", type: "food", nameHi: "चौराहा जनरल स्टोर", name: "Chauraha General Store", p: [609.2, -234.6], yaw: -1.69, color: 0xb3261e, sign: "चौराहा जनरल स्टोर",
    keeper: { nameHi: "सोनू", name: "Sonu", seed: 101, body: "m" }, greet: ["क्या दें दीदी? चाय, समोसा, लस्सी, सब तैयार है।", "पहले खा लो, पैसे बाद में गिनना।"] },
  { id: "shop_food_ghanta", type: "food", nameHi: "घंटाघर मिष्ठान", name: "Ghantaghar Sweets", p: [486.4, 1585.8], yaw: 2.685, color: 0xc4571f, sign: "घंटाघर मिष्ठान",
    keeper: { nameHi: "हलवाई जी", name: "The halwai", seed: 102, body: "m" }, greet: ["क्या दें दीदी? चाय, समोसा, लस्सी, सब तैयार है।", "पहले खा लो, पैसे बाद में गिनना।"] },
  { id: "shop_food_parmat", type: "food", nameHi: "परमट किराना", name: "Parmat Kirana", p: [138.3, -1496.3], yaw: -0.807, color: 0x1f7a4a, sign: "परमट किराना",
    keeper: { nameHi: "मुन्नी चाची", name: "Munni chachi", seed: 103, body: "f" }, greet: ["क्या दें दीदी? चाय, समोसा, लस्सी, सब तैयार है।", "पहले खा लो, पैसे बाद में गिनना।"] },
  { id: "shop_food_kakadev", type: "food", nameHi: "काकादेव कैंटीन", name: "Kakadev Canteen", p: [-4638.3, 241.2], yaw: 1.397, color: 0x1d4e89, sign: "काकादेव कैंटीन",
    keeper: { nameHi: "गोलू", name: "Golu", seed: 104, body: "m" }, greet: ["क्या दें दीदी? चाय, समोसा, लस्सी, सब तैयार है।", "पहले खा लो, पैसे बाद में गिनना।"] },
  { id: "shop_food_kidwai", type: "food", nameHi: "किदवई नगर किराना", name: "Kidwai Nagar Kirana", p: [-2634.8, 2122.4], yaw: -0.233, color: 0x7a4a1d, sign: "किदवई किराना",
    keeper: { nameHi: "गुड्डू भाई", name: "Guddu bhai", seed: 105, body: "m" }, greet: ["क्या दें दीदी? चाय, समोसा, लस्सी, सब तैयार है।", "पहले खा लो, पैसे बाद में गिनना।"] },
  { id: "shop_food_church", type: "food", nameHi: "छावनी बेकरी", name: "Chhavni Bakery", p: [1818.8, 822.5], yaw: 1.06, color: 0x8a2f5a, sign: "छावनी बेकरी",
    keeper: { nameHi: "मैरी आंटी", name: "Mary aunty", seed: 106, body: "f" }, greet: ["क्या दें दीदी? चाय, समोसा, लस्सी, सब तैयार है।", "पहले खा लो, पैसे बाद में गिनना।"] },
  { id: "shop_food_arya", type: "food", nameHi: "आर्य नगर लस्सी", name: "Arya Nagar Lassi", p: [-2222.2, -1467.3], yaw: 2.57, color: 0x2f62a8, sign: "पहलवान लस्सी",
    keeper: { nameHi: "पहलवान जी", name: "Pahalwan ji", seed: 107, body: "m" }, greet: ["क्या दें दीदी? चाय, समोसा, लस्सी, सब तैयार है।", "पहले खा लो, पैसे बाद में गिनना।"] },
  { id: "shop_food_motijheel", type: "food", nameHi: "मोती झील नाश्ता घर", name: "Moti Jheel Snacks", p: [-3208.1, -724.6], yaw: 1.514, color: 0x1f6f78, sign: "नाश्ता घर",
    keeper: { nameHi: "छोटू के पापा", name: "Chhotu's father", seed: 108, body: "m" }, greet: ["क्या दें दीदी? चाय, समोसा, लस्सी, सब तैयार है।", "पहले खा लो, पैसे बाद में गिनना।"] },
  { id: "shop_hospital_swaroop", type: "hospital", nameHi: "स्वरूप नर्सिंग होम", name: "Swaroop Nursing Home", p: [-3271.2, -1029], yaw: -0.007, color: 0x1f5d7a, sign: "स्वरूप नर्सिंग होम",
    keeper: { nameHi: "सिस्टर अनीता", name: "Sister Anita", seed: 111, body: "f" }, greet: ["घबराइए मत, डॉक्टर साहब अंदर ही हैं।", "पट्टी, दवा, पूरा इलाज, सब हो जाएगा।"] },
  { id: "shop_hospital_ghanta", type: "hospital", nameHi: "घंटाघर चिकित्सालय", name: "Ghantaghar Clinic", p: [513.4, 1599], yaw: 2.685, color: 0x1f5d7a, sign: "घंटाघर चिकित्सालय",
    keeper: { nameHi: "कंपाउंडर रफ़ीक", name: "Rafiq, compounder", seed: 112, body: "m" }, greet: ["घबराइए मत, डॉक्टर साहब अंदर ही हैं।", "पट्टी, दवा, पूरा इलाज, सब हो जाएगा।"] },
  { id: "shop_hospital_kalyanpur", type: "hospital", nameHi: "कल्याणपुर हॉस्पिटल", name: "Kalyanpur Hospital", p: [-5301.5, 753], yaw: 1.697, color: 0x1f5d7a, sign: "कल्याणपुर हॉस्पिटल",
    keeper: { nameHi: "सिस्टर रेखा", name: "Sister Rekha", seed: 113, body: "f" }, greet: ["घबराइए मत, डॉक्टर साहब अंदर ही हैं।", "पट्टी, दवा, पूरा इलाज, सब हो जाएगा।"] },
  { id: "shop_hospital_kidwai", type: "hospital", nameHi: "किदवई नगर क्लीनिक", name: "Kidwai Nagar Clinic", p: [-2698.2, 1993.6], yaw: -1.585, color: 0x1f5d7a, sign: "किदवई नगर क्लीनिक",
    keeper: { nameHi: "डॉ. वर्मा", name: "Dr. Verma", seed: 114, body: "m" }, greet: ["घबराइए मत, डॉक्टर साहब अंदर ही हैं।", "पट्टी, दवा, पूरा इलाज, सब हो जाएगा।"] },
  { id: "shop_hospital_cantt", type: "hospital", nameHi: "छावनी अस्पताल", name: "Cantonment Hospital", p: [1909.4, 1559.8], yaw: 0.767, color: 0x1f5d7a, sign: "छावनी अस्पताल",
    keeper: { nameHi: "सिस्टर जोसेफ़", name: "Sister Joseph", seed: 115, body: "f" }, greet: ["घबराइए मत, डॉक्टर साहब अंदर ही हैं।", "पट्टी, दवा, पूरा इलाज, सब हो जाएगा।"] },
  { id: "shop_garage_nayaganj", type: "garage", nameHi: "नयागंज ऑटो वर्क्स", name: "Nayaganj Auto Works", p: [1238.8, 734], yaw: 0.382, color: 0x2d4a2b, sign: "नयागंज ऑटो वर्क्स",
    keeper: { nameHi: "सलीम उस्ताद", name: "Salim ustad", seed: 121, body: "m" }, greet: ["ठोक-पीट के नई कर देंगे।", "रंग बदलवाना हो तो बोलो, कोई नहीं पहचानेगा।"] },
  { id: "shop_garage_jk", type: "garage", nameHi: "जेके मोटर गैराज", name: "JK Road Garage", p: [-4138.3, -315.9], yaw: 0.2, color: 0x2d4a2b, sign: "जेके मोटर गैराज",
    keeper: { nameHi: "बंटी मिस्त्री", name: "Bunty mistri", seed: 122, body: "m" }, greet: ["ठोक-पीट के नई कर देंगे।", "रंग बदलवाना हो तो बोलो, कोई नहीं पहचानेगा।"] },
  { id: "shop_garage_lalimli", type: "garage", nameHi: "मॉल रोड गैराज", name: "Mall Road Garage", p: [-957.2, -791.2], yaw: -0.41, color: 0x2d4a2b, sign: "मॉल रोड गैराज",
    keeper: { nameHi: "डेविड", name: "David", seed: 123, body: "m" }, greet: ["ठोक-पीट के नई कर देंगे।", "रंग बदलवाना हो तो बोलो, कोई नहीं पहचानेगा।"] },
  { id: "shop_garage_kidwai", type: "garage", nameHi: "किदवई नगर गैराज", name: "Kidwai Nagar Garage", p: [-2512, 2168.6], yaw: -1.595, color: 0x2d4a2b, sign: "किदवई नगर गैराज",
    keeper: { nameHi: "लल्लन", name: "Lallan", seed: 124, body: "m" }, greet: ["ठोक-पीट के नई कर देंगे।", "रंग बदलवाना हो तो बोलो, कोई नहीं पहचानेगा।"] },
  { id: "shop_garage_cantt", type: "garage", nameHi: "छावनी मोटर वर्क्स", name: "Chhavni Motor Works", p: [1657.8, 1817.2], yaw: -2.312, color: 0x2d4a2b, sign: "छावनी मोटर वर्क्स",
    keeper: { nameHi: "फ़ौजी मिस्त्री", name: "Fauji mistri", seed: 125, body: "m" }, greet: ["ठोक-पीट के नई कर देंगे।", "रंग बदलवाना हो तो बोलो, कोई नहीं पहचानेगा।"] },
  { id: "shop_weapons_central", type: "weapons", nameHi: "स्टेशन रोड आर्म्स", name: "Station Road Arms", p: [519.3, 1573.4], yaw: -0.456, color: 0x7a2a1d, sign: "स्टेशन रोड आर्म्स",
    keeper: { nameHi: "ठाकुर साहब", name: "Thakur sahab", seed: 131, body: "m" }, greet: ["देख लो, सब सामान सामने है।", "चलाना आता है न? चलो बढ़िया।"] },
  { id: "shop_weapons_kakadev", type: "weapons", nameHi: "काकादेव स्पोर्ट्स", name: "Kakadev Sports", p: [-4757.1, 360.7], yaw: 2.557, color: 0x7a2a1d, sign: "काकादेव स्पोर्ट्स",
    keeper: { nameHi: "पिंटू", name: "Pintu", seed: 132, body: "m" }, greet: ["देख लो, सब सामान सामने है।", "चलाना आता है न? चलो बढ़िया।"] },
  { id: "shop_weapons_cantt", type: "weapons", nameHi: "छावनी गन हाउस", name: "Chhavni Gun House", p: [2014, 1407.5], yaw: 1.011, color: 0x7a2a1d, sign: "छावनी गन हाउस",
    keeper: { nameHi: "कैप्टन साहब", name: "The captain", seed: 133, body: "m" }, greet: ["देख लो, सब सामान सामने है।", "चलाना आता है न? चलो बढ़िया।"] },
  { id: "shop_dealership_kalyanpur", type: "dealership", nameHi: "कल्याणपुर मोटर्स", name: "Kalyanpur Motors", p: [-5151.5, 804.4], yaw: -1.514, color: 0x1d2f4f, sign: "कल्याणपुर मोटर्स",
    keeper: { nameHi: "अंकित (सेल्स)", name: "Ankit (sales)", seed: 141, body: "m" }, greet: ["कौन सी गाड़ी पसंद है? चाबी तैयार है।", "नकद दो, अभी ले जाओ।"] },
  { id: "shop_dealership_pbroad", type: "dealership", nameHi: "पीबी रोड मोटर्स", name: "PB Road Motors", p: [716.3, -903.1], yaw: 2.579, color: 0x1d2f4f, sign: "पीबी रोड मोटर्स",
    keeper: { nameHi: "नेहा (सेल्स)", name: "Neha (sales)", seed: 142, body: "f" }, greet: ["कौन सी गाड़ी पसंद है? चाबी तैयार है।", "नकद दो, अभी ले जाओ।"] },
];
/** The nearest place of one kind. */
export const shopNear = (type: ShopType, x: number, z: number) => SHOPS.filter(s => s.type === type).reduce((a, b) => (Math.hypot(a.p[0] - x, a.p[1] - z) <= Math.hypot(b.p[0] - x, b.p[1] - z) ? a : b));
/** Local (shop-space) → world. Local +z faces the door/road. */
export function shopLocalToWorld(s: ShopSite, lx: number, lz: number): [number, number] { const c = Math.cos(s.yaw), n = Math.sin(s.yaw); return [s.p[0] + lx * c + lz * n, s.p[1] - lx * n + lz * c]; }
/** Where the player stands to talk to the keeper (in front of the counter, inside). */
export const shopCounterPoint = (s: ShopSite) => shopLocalToWorld(s, 0, -0.9);
export const shopDoorPoint = (s: ShopSite) => shopLocalToWorld(s, 0, SHOP_SIZE.d / 2);
/** Where a bought or repaired vehicle is delivered (on the road side, beside the door). */
export const shopDeliveryPoint = (s: ShopSite) => shopLocalToWorld(s, 6.5, SHOP_SIZE.d / 2 + 3.5);
