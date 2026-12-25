/**
 * Sixty-four shop signs painted on one canvas with the device's own Devanagari and Latin fonts. Every shop name is invented.
 * Signs are grouped by trade (see STOCK in facadeMaterial.ts), so a cloth shop never hangs a chemist's board.
 */
import * as THREE from "three";

export const SIGN_SHEET = { cols: 4, rows: 16, w: 512, h: 128, perStock: [12, 12, 12, 8, 8, 12] };
const HI = '"Noto Sans Devanagari","Kohinoor Devanagari","Devanagari Sangam MN","Nirmala UI","Mangal",sans-serif', EN = '"Arial Narrow","Roboto Condensed","Helvetica Neue",Arial,sans-serif';
/** Hindi name, English line. */
export const SHOP_SIGNS: [string, string][] = [
  ["गुप्ता जनरल स्टोर", "GUPTA GENERAL STORE"], ["श्री राम किराना", "SHREE RAM KIRANA"], ["शिवम प्रोविज़न", "SHIVAM PROVISION"], ["अग्रवाल ट्रेडर्स", "WHOLESALE & RETAIL"], ["न्यू कानपुर स्टोर", "NEW KANPUR STORE"], ["मिश्रा किराना भंडार", "MISHRA KIRANA"], ["पंडित जी की दुकान", "DAILY NEEDS"], ["सिंह डेली नीड्स", "SINGH DAILY NEEDS"], ["बजरंग मसाला केंद्र", "SPICES & DRY FRUITS"], ["राजू पान भंडार", "RAJU PAAN BHANDAR"], ["त्रिवेदी अनाज भंडार", "GRAIN MERCHANT"], ["सक्सेना सुपर मार्ट", "SAXENA SUPER MART"],
  ["सुनहरी मिष्ठान", "SWEETS & NAMKEEN"], ["बाबा समोसा कॉर्नर", "BABA SAMOSA CORNER"], ["चाय अड्डा", "CHAI ADDA"], ["पंडित चाट भंडार", "CHAAT & GOLGAPPA"], ["शुक्ला लस्सी", "SHUKLA LASSI"], ["बन मक्खन", "BUN MAKKHAN CHAI"], ["रस मलाई भवन", "RASMALAI BHAWAN"], ["तिवारी कचौड़ी", "TIWARI KACHORI"], ["गंगा भोजनालय", "PURE VEG THALI"], ["मोती बेकरी", "MOTI BAKERY"], ["मलाई मक्खन वाले", "MALAI MAKKHAN"], ["जलेबी घर", "JALEBI GHAR"],
  ["मोहन वस्त्रालय", "MOHAN VASTRALAYA"], ["रूप साड़ी सेंटर", "ROOP SAREE CENTRE"], ["न्यू फ़ैशन पॉइंट", "NEW FASHION POINT"], ["सरदार टेलर्स", "SARDAR TAILORS"], ["राधा लहँगा हाउस", "BRIDAL COLLECTION"], ["गंगा क्लॉथ हाउस", "GANGA CLOTH HOUSE"], ["कान्हा गारमेंट्स", "KANHA GARMENTS"], ["लेदर पॉइंट", "BAGS • BELTS • WALLETS"], ["कानपुर शू पैलेस", "KANPUR SHOE PALACE"], ["शालीमार सूटिंग", "SUITING & SHIRTING"], ["जनता वस्त्र भंडार", "JANTA VASTRA BHANDAR"], ["चिकन कुर्ती घर", "KURTI & SUITS"],
  ["जीवन मेडिकल स्टोर", "JEEVAN MEDICAL STORE"], ["संजीवनी फ़ार्मेसी", "SANJEEVANI PHARMACY"], ["शर्मा मेडिकोज़", "CHEMIST & DRUGGIST"], ["आयुष औषधि केंद्र", "AYURVEDIC STORE"], ["वर्मा क्लीनिक", "DR. VERMA'S CLINIC"], ["नेत्र ज्योति", "OPTICALS & EYE TEST"], ["पैथोलॉजी लैब", "PATHOLOGY & X-RAY"], ["रूपश्री कॉस्मेटिक्स", "COSMETICS & GIFTS"],
  ["विश्वकर्मा हार्डवेयर", "VISHWAKARMA HARDWARE"], ["जय माता ऑटो पार्ट्स", "AUTO PARTS & TYRES"], ["रंगोली पेंट्स", "PAINTS & POLISH"], ["यादव बिल्डिंग मटेरियल", "CEMENT • SARIYA • SAND"], ["लक्ष्मी प्लाईवुड", "PLYWOOD & GLASS"], ["पप्पू साइकिल वाले", "CYCLE REPAIR"], ["भारत सैनिटरी", "PIPE & SANITARY"], ["स्टील फ़र्नीचर मार्ट", "ALMIRAH & FURNITURE"],
  ["मोबाइल वर्ल्ड", "SALES • REPAIR • RECHARGE"], ["बालाजी इलेक्ट्रॉनिक्स", "BALAJI ELECTRONICS"], ["फ़ोटो स्टूडियो", "DIGITAL PHOTO STUDIO"], ["साइबर पॉइंट", "ONLINE FORMS • XEROX"], ["कंप्यूटर ज़ोन", "COMPUTER ZONE"], ["रेडियो टीवी हाउस", "RADIO TV HOUSE"], ["समय वॉच हाउस", "SAMAY WATCH HOUSE"], ["पंखा कूलर हाउस", "FAN • COOLER • MOTOR"], ["ज्ञान कोचिंग", "IIT-JEE • NEET • SSC"], ["सरस्वती बुक डिपो", "BOOKS & STATIONERY"], ["कानपुर स्टेशनरी", "KANPUR STATIONERY"], ["प्रिंट पॉइंट", "FLEX • CARDS • STAMPS"],
];
const SCHEMES: [string, string, string, string][] = [["#c4161c", "#8e0f14", "#ffe45c", "#ffffff"], ["#0d4ea2", "#0a3677", "#ffffff", "#ffd83d"], ["#f6c90e", "#eda70c", "#b3121a", "#1d1d1b"], ["#0b7a3b", "#075427", "#fff6c2", "#ffffff"], ["#ffffff", "#e6e9ee", "#b3121a", "#0d4ea2"], ["#5b1b7a", "#3a0f52", "#ffe45c", "#ffffff"], ["#e8590c", "#b83f05", "#ffffff", "#fff1b8"], ["#12263f", "#0a1626", "#f4c542", "#ffffff"], ["#d61f69", "#9c1249", "#ffffff", "#ffe45c"], ["#f7f1df", "#e9dfc2", "#1b4d2e", "#8c1c13"]];

/** Texture corner coordinates of a sign for a trade; `r` (0..1) picks which one. */
export function signCell(stock: number, r: number): [number, number, number, number] {
  const S = SIGN_SHEET; let first = 0; for (let i = 0; i < stock; i++) first += S.perStock[i];
  const k = first + Math.min(S.perStock[stock] - 1, Math.floor(r * S.perStock[stock])), c = k % S.cols, w = Math.floor(k / S.cols);
  return [(c + 0.004) / S.cols, 1 - (w + 0.985) / S.rows, (c + 0.996) / S.cols, 1 - (w + 0.015) / S.rows];
}

function paint(x: CanvasRenderingContext2D, k: number) {
  const { w, h } = SIGN_SHEET, [hi, en] = SHOP_SIGNS[k]; let s = k * 7919 + 17; const r = () => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  for (let i = 0; i < 6; i++) r(); const [a, b, c1, c2] = SCHEMES[Math.floor(r() * SCHEMES.length)], g = x.createLinearGradient(0, 0, r() < 0.5 ? w : 0, h); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, w, h);
  const art = r() < 0.6, side = r() < 0.5, left = art && side ? 104 : 14, right = art && !side ? w - 104 : w - 14;
  if (art) { const ox = side ? 0 : w - 100; x.save(); x.beginPath(); x.rect(ox, 0, 100, h); x.clip(); x.fillStyle = "rgba(255,255,255,0.88)"; x.fillRect(ox, 0, 100, h); for (let i = 0; i < 9; i++) { x.fillStyle = "hsl(" + Math.floor(r() * 360) + ",68%," + Math.floor(38 + r() * 26) + "%)"; const px = ox + 10 + (i % 3) * 30, py = 12 + Math.floor(i / 3) * 38; if (r() < 0.5) x.fillRect(px, py, 22, 30); else { x.beginPath(); x.arc(px + 11, py + 15, 13, 0, 7); x.fill(); } x.fillStyle = "rgba(255,255,255,0.4)"; x.fillRect(px + 3, py + 4, 5, 20); } x.restore(); }
  const fit = (t: string, font: (n: number) => string, size: number, max: number) => { let n = size; do { x.font = font(n); n -= 2; } while (x.measureText(t).width > max && n > 12); };
  const cx = (left + right) / 2; x.textAlign = "center"; x.textBaseline = "middle"; fit(hi, n => "800 " + n + "px " + HI, 66, right - left);
  x.lineJoin = "round"; if (r() < 0.55) { x.strokeStyle = "rgba(0,0,0,0.55)"; x.lineWidth = 7; x.strokeText(hi, cx, h * 0.41); } x.fillStyle = c1; x.fillText(hi, cx, h * 0.41);
  fit(en, n => "700 " + n + "px " + EN, 27, right - left - 10); x.fillStyle = "rgba(0,0,0,0.35)"; const tw = x.measureText(en).width; x.fillRect(cx - tw / 2 - 8, h * 0.72, tw + 16, 31); x.fillStyle = c2 === "#1d1d1b" ? "#ffffff" : c2; x.fillText(en, cx, h * 0.845);
  x.strokeStyle = "rgba(20,20,20,0.7)"; x.lineWidth = 5; x.strokeRect(2, 2, w - 4, h - 4);
  for (let i = 0; i < 26; i++) { x.fillStyle = "rgba(70,55,35," + (0.03 + r() * 0.06).toFixed(3) + ")"; const px = r() * w; x.fillRect(px, r() * h * 0.5, 3 + r() * 14, h); } // rain and dust
}

let sheet: THREE.CanvasTexture | null = null;
export function signTexture() {
  if (sheet) return sheet; const S = SIGN_SHEET, c = document.createElement("canvas"); c.width = S.cols * S.w; c.height = S.rows * S.h; const x = c.getContext("2d")!;
  for (let k = 0; k < S.cols * S.rows; k++) { x.save(); x.translate((k % S.cols) * S.w, Math.floor(k / S.cols) * S.h); x.beginPath(); x.rect(0, 0, S.w, S.h); x.clip(); paint(x, k); x.restore(); }
  sheet = new THREE.CanvasTexture(c); sheet.colorSpace = THREE.SRGBColorSpace; sheet.anisotropy = 8; return sheet;
}
