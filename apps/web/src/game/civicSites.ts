/**
 * Kanpur's schools, colleges, hospitals, police stations, places of worship, picture houses and bus stations, where OpenStreetMap has them.
 * Each was set on the street nearest its mapped point by a script, clear of the carriageway, the railway and everything else that stands
 * there; `yaw` turns its front to that street. civicModels.ts builds them.
 */
import type { Say } from "@kanpurverse/shared";

/** Buildings with a face of their own (famousModels.ts). */
export type Famous = "kamla" | "post" | "bank" | "nigam" | "court" | "hbtu" | "dav" | "lic" | "glass" | "shivala" | "devi" | "mall" | "zoo";
export type Civic = "school" | "college" | "hospital" | "clinic" | "thana" | "temple" | "mosque" | "gurdwara" | "cinema" | "bus" | Famous;
/** Ground each takes up, and how far back from the street wall it stands. */
export const SIZES: Record<Civic, { w: number; d: number; yard: number }> = { school: { w: 38, d: 13, yard: 8 }, college: { w: 46, d: 16, yard: 8 }, hospital: { w: 40, d: 16, yard: 8 }, clinic: { w: 20, d: 12, yard: 4.5 }, thana: { w: 22, d: 11, yard: 4.5 }, temple: { w: 13, d: 16, yard: 2.5 }, mosque: { w: 24, d: 16, yard: 8 }, gurdwara: { w: 24, d: 20, yard: 8 }, cinema: { w: 26, d: 22, yard: 8 }, bus: { w: 44, d: 18, yard: 5 },
  kamla: { w: 40, d: 16, yard: 3 }, post: { w: 38, d: 20, yard: 6 }, bank: { w: 46, d: 20, yard: 10 }, nigam: { w: 54, d: 15, yard: 9 }, court: { w: 52, d: 18, yard: 12 }, hbtu: { w: 62, d: 14, yard: 16 }, dav: { w: 56, d: 18, yard: 10 }, lic: { w: 30, d: 16, yard: 3 }, glass: { w: 20, d: 20, yard: 2 }, shivala: { w: 20, d: 24, yard: 2 }, devi: { w: 14, d: 14, yard: 2.5 }, mall: { w: 64, d: 32, yard: 14 }, zoo: { w: 34, d: 5, yard: 3 } };

export interface CivicSite { id: string; kind: Civic; name: Say; p: [number, number]; yaw: number }
export const CIVIC: CivicSite[] = [
  { id: "school_mariampur", kind: "school", name: ["मरियमपुर स्कूल", "MARIAMPUR SCHOOL"], p: [-4137.7, 445.3], yaw: 2.373 },
  { id: "school_xaviers", kind: "school", name: ["सेंट ज़ेवियर्स हाई स्कूल", "ST. XAVIER'S HIGH SCHOOL"], p: [-2837.1, -39.4], yaw: 0.657 },
  { id: "college_khanna", kind: "college", name: ["हीरालाल खन्ना कॉलेज", "HIRALAL KHANNA COLLEGE"], p: [-2690.8, -22.4], yaw: 2.242 },
  { id: "school_methodist", kind: "school", name: ["मेथोडिस्ट हाई स्कूल", "METHODIST HIGH SCHOOL"], p: [1917.9, 619.9], yaw: 0.938 },
  { id: "school_udyan", kind: "school", name: ["कुमारी उद्यान विद्यालय", "KUMARI UDYAN VIDYALAYA"], p: [-3041.7, -362.2], yaw: -0.016 },
  { id: "college_textile", kind: "college", name: ["राजकीय केंद्रीय वस्त्र संस्थान", "GOVT. CENTRAL TEXTILE INSTITUTE"], p: [-1208, -1831.4], yaw: -0.566 },
  { id: "college_gsv", kind: "college", name: ["गणेश शंकर विद्यार्थी कॉलेज", "G.S.V. COLLEGE"], p: [-3676.2, -829.6], yaw: -0.861 },
  { id: "school_ccic", kind: "school", name: ["क्राइस्ट चर्च इंटर कॉलेज", "CHRIST CHURCH INTER COLLEGE"], p: [555.5, -209], yaw: 2.906 },
  { id: "college_ccc", kind: "college", name: ["क्राइस्ट चर्च कॉलेज", "CHRIST CHURCH COLLEGE"], p: [558.1, -126.4], yaw: -0.353 },
  { id: "college_dbs", kind: "college", name: ["डी.बी.एस. कॉलेज", "D.B.S. COLLEGE"], p: [-3680.1, 1972], yaw: -3.109 },
  { id: "school_diamond", kind: "school", name: ["डायमंड पब्लिक स्कूल", "DIAMOND PUBLIC SCHOOL"], p: [-4663.3, 482.3], yaw: -2.736 },
  { id: "school_govt", kind: "school", name: ["राजकीय विद्यालय", "GOVERNMENT SCHOOL"], p: [-4689.5, 57.3], yaw: 0.143 },
  { id: "college_csa", kind: "college", name: ["चंद्रशेखर आज़ाद कृषि विश्वविद्यालय", "C.S.A. UNIVERSITY OF AGRICULTURE"], p: [-4584.3, -2149.4], yaw: 0.938 },
  { id: "school_ddu", kind: "school", name: ["दीन दयाल उपाध्याय विद्यालय", "D.D.U. SCHOOL"], p: [-3486, -3209.3], yaw: -1.071 },
  { id: "hospital_llr", kind: "hospital", name: ["लाला लाजपत राय अस्पताल", "L.L.R. HOSPITAL"], p: [-3538.2, -949.1], yaw: 3.047 },
  { id: "hospital_ursala", kind: "hospital", name: ["उर्सला अस्पताल", "URSALA HOSPITAL"], p: [363.8, -250], yaw: 1.123 },
  { id: "clinic_uhm", kind: "clinic", name: ["यू.एच.एम. अस्पताल", "U.H.M. HOSPITAL"], p: [203.3, -253], yaw: -0.461 },
  { id: "college_gsvm", kind: "college", name: ["जी.एस.वी.एम. मेडिकल कॉलेज", "G.S.V.M. MEDICAL COLLEGE"], p: [-3928.4, -1237.8], yaw: -0.137 },
  { id: "hospital_mcrobert", kind: "hospital", name: ["मैकरॉबर्ट अस्पताल", "MCROBERT HOSPITAL"], p: [-356.8, -1254.4], yaw: -1.874 },
  { id: "hospital_cardio", kind: "hospital", name: ["हृदय रोग संस्थान", "INSTITUTE OF CARDIOLOGY"], p: [-4344.6, -1233.9], yaw: -0.538 },
  { id: "clinic_hamid", kind: "clinic", name: ["हामिद हॉस्पिटल", "HAMID HOSPITAL"], p: [-636.2, -235], yaw: 0.415 },
  { id: "clinic_bhargava", kind: "clinic", name: ["भार्गव हॉस्पिटल", "BHARGAVA HOSPITAL"], p: [311.7, -484.6], yaw: 0.968 },
  { id: "hospital_esi", kind: "hospital", name: ["ई.एस.आई. अस्पताल", "E.S.I. HOSPITAL"], p: [-4072.8, 580], yaw: -2.345 },
  { id: "clinic_rkm", kind: "clinic", name: ["रामकृष्ण मिशन अस्पताल", "RAMAKRISHNA MISSION HOSPITAL"], p: [-2858.9, 146], yaw: 0.756 },
  { id: "hospital_catherine", kind: "hospital", name: ["सेंट कैथरीन अस्पताल", "ST. CATHERINE'S HOSPITAL"], p: [1350.4, 1307.8], yaw: 2.139 },
  { id: "clinic_northstar", kind: "clinic", name: ["नॉर्थ स्टार हॉस्पिटल", "NORTH STAR HOSPITAL"], p: [1199.5, 710.6], yaw: 0.627 },
  { id: "clinic_manama", kind: "clinic", name: ["मनमा हॉस्पिटल", "MANAMA HOSPITAL"], p: [-1017.6, 378.5], yaw: 1.072 },
  { id: "clinic_excel", kind: "clinic", name: ["एक्सेल हॉस्पिटल", "EXCEL HOSPITAL"], p: [-921.3, -1249], yaw: 2.034 },
  { id: "hospital_regency", kind: "hospital", name: ["रीजेंसी हॉस्पिटल", "REGENCY HOSPITAL"], p: [-4515.3, -1064.3], yaw: 2.409 },
  { id: "thana_cantt", kind: "thana", name: ["थाना छावनी", "POLICE STATION CANTONMENT"], p: [1716.6, 1759], yaw: -2.273 },
  { id: "thana_rpf", kind: "thana", name: ["रेलवे सुरक्षा बल", "RAILWAY PROTECTION FORCE"], p: [346, 1863.8], yaw: 0.577 },
  { id: "thana_chauki", kind: "thana", name: ["पुलिस चौकी", "POLICE POST"], p: [-4853.7, 280.8], yaw: -0.404 },
  { id: "thana_colonelganj", kind: "thana", name: ["पुलिस थाना", "POLICE STATION"], p: [-409.9, -344.9], yaw: -1.066 },
  { id: "thana_kotwali", kind: "thana", name: ["कोतवाली", "KOTWALI POLICE STATION"], p: [1006.1, -492.4], yaw: -2.792 },
  { id: "gurdwara_gumti", kind: "gurdwara", name: ["गुमटी गुरुद्वारा", "GUMTI GURUDWARA"], p: [-2998.4, 84.8], yaw: 0.638 },
  { id: "mosque_humayon", kind: "mosque", name: ["मस्जिद शेख़ हुमायूँ", "MASJID SHEIKH HUMAYON"], p: [-1097.9, -571.7], yaw: 2.711 },
  { id: "mosque_bansmandi", kind: "mosque", name: ["बाँसमंडी मस्जिद", "BANSMANDI MASJID"], p: [-602, 855.5], yaw: -0.636 },
  { id: "temple_shiv", kind: "temple", name: ["॥ शिव मंदिर ॥", "SHIV MANDIR"], p: [-4372.5, -255.2], yaw: 0.178 },
  { id: "temple_shani", kind: "temple", name: ["॥ शनि देव मंदिर ॥", "SHANI DEV MANDIR"], p: [-3906.9, 652.3], yaw: -1.507 },
  { id: "temple_ashram", kind: "temple", name: ["॥ रामकृष्ण आश्रम ॥", "RAMAKRISHNA ASHRAMA"], p: [-2831.1, 169.8], yaw: -2.386 },
  { id: "temple_parade", kind: "temple", name: ["॥ हनुमान मंदिर ॥", "HANUMAN MANDIR"], p: [825.8, -648.9], yaw: 2.414 },
  { id: "temple_ghanta", kind: "temple", name: ["॥ दुर्गा मंदिर ॥", "DURGA MANDIR"], p: [408.5, 1279.5], yaw: 0.593 },
  { id: "temple_sirki", kind: "temple", name: ["॥ हनुमान मंदिर ॥", "HANUMAN MANDIR"], p: [188.5, -632.2], yaw: 1.198 },
  { id: "cinema_vasanth", kind: "cinema", name: ["न्यू वसंत सिनेमा", "NEW VASANTH CINEMA"], p: [-3373.1, 498.1], yaw: -2.381 },
  { id: "cinema_parade", kind: "cinema", name: ["गुलमोहर टॉकीज़", "GULMOHAR TALKIES"], p: [995.9, -402.5], yaw: -1.962 },
  { id: "bus_jhakarkati", kind: "bus", name: ["झकरकटी बस अड्डा", "JHAKARKATI BUS STATION"], p: [-611.7, 2131.7], yaw: 2.485 },
  { id: "bus_newbus", kind: "bus", name: ["नया बस अड्डा", "NEW BUS STATION"], p: [-4641.1, -3845.6], yaw: -2.691 },
  // the ones with a face of their own; where they stand was read off Google Maps and set on the street the same way
  { id: "post_post", kind: "post", name: ["प्रधान डाकघर, कानपुर", "KANPUR HEAD POST OFFICE"], p: [405.7, -390.8], yaw: 2.577 },
  { id: "bank_rbi", kind: "bank", name: ["भारतीय रिज़र्व बैंक", "RESERVE BANK OF INDIA"], p: [968.3, -217.9], yaw: -0.216 },
  { id: "court_court", kind: "court", name: ["ज़िला एवं सत्र न्यायालय, कानपुर नगर", "DISTRICT AND SESSIONS COURT"], p: [646.7, -688.6], yaw: 3.098 },
  { id: "shivala_shivala", kind: "shivala", name: ["॥ श्री प्रयाग नारायण शिवाला ॥", "PRAYAG NARAYAN SHIVALA"], p: [405.4, -170.3], yaw: -0.351 },
  { id: "kamla_kamla", kind: "kamla", name: ["कमला टावर", "KAMLA TOWER"], p: [624.6, 356.4], yaw: 1.216 },
  { id: "glass_glass", kind: "glass", name: ["॥ श्री जैन श्वेतांबर काँच मंदिर ॥", "JAIN GLASS TEMPLE"], p: [640.4, 311], yaw: 1.216 },
  { id: "lic_lic", kind: "lic", name: ["भारतीय जीवन बीमा निगम", "LIC BUILDING"], p: [1271.1, 500.5], yaw: -1.552 },
  { id: "devi_tapeshwari", kind: "devi", name: ["॥ माँ तपेश्वरी देवी मंदिर ॥", "TAPESHWARI DEVI MANDIR"], p: [1000.8, 561.7], yaw: -3.027 },
  { id: "nigam_nigam", kind: "nigam", name: ["कानपुर नगर निगम", "KANPUR MUNICIPAL CORPORATION"], p: [-3171.8, -659.5], yaw: -1.628 },
  { id: "hbtu_hbtu", kind: "hbtu", name: ["हरकोर्ट बटलर प्राविधिक विश्वविद्यालय", "HARCOURT BUTLER TECHNICAL UNIVERSITY"], p: [-3948.3, -2512.2], yaw: -0.033 },
  { id: "dav_dav", kind: "dav", name: ["डी.ए.वी. कॉलेज", "D.A.V. COLLEGE"], p: [101.7, -1164.9], yaw: 2.698 },
  { id: "mall_rave3", kind: "mall", name: ["रेव 3", "RAVE 3"], p: [-1932.4, -2466.7], yaw: 2.224 },
  { id: "zoo_zoo", kind: "zoo", name: ["कानपुर प्राणी उद्यान", "KANPUR ZOOLOGICAL PARK"], p: [-4363.2, -3661.6], yaw: 1.863 },
];
/** Which of the few colourings a building has. */
export const variant = (s: CivicSite) => { let h = 7; for (const c of s.id) h = (h * 31 + c.charCodeAt(0)) % 997; return h; };
/** Circles that cover its ground, for the street builder, the trees and the stalls to keep clear of. */
export function civicZones(): { x: number; z: number; r: number }[] {
  return CIVIC.flatMap(s => { const { w, d, yard } = SIZES[s.kind], deep = d + yard - 0.4, n = Math.max(1, Math.round(w / deep)), step = w / n, c = Math.cos(s.yaw), q = Math.sin(s.yaw), mid = (yard - 0.4) / 2; return Array.from({ length: n }, (_, i) => { const u = (i - (n - 1) / 2) * step; return { x: s.p[0] + u * c + mid * q, z: s.p[1] - u * q + mid * c, r: Math.hypot(step, deep) / 2 - 1 }; }); });
}
/** A spot in front of the gate, facing the street. */
export function civicGate(s: CivicSite, out = 1.6): { p: [number, number]; yaw: number } { const { d, yard } = SIZES[s.kind], l = d / 2 + yard + out; return { p: [s.p[0] + Math.sin(s.yaw) * l, s.p[1] + Math.cos(s.yaw) * l], yaw: s.yaw }; }
/** The four corners of each building, for whoever asks what stands where. */
export const civicOutlines = (): { pts: [number, number][] }[] => CIVIC.map(s => { const { w, d } = SIZES[s.kind], c = Math.cos(s.yaw), q = Math.sin(s.yaw); return { pts: ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]): [number, number] => [s.p[0] + (a * w / 2) * c + (b * d / 2) * q, s.p[1] - (a * w / 2) * q + (b * d / 2) * c]) }; });
