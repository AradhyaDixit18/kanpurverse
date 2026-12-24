"use client";
/**
 * Loading progress as a train: an electric locomotive and its coaches run toward the Kanpur Central name board, exactly as
 * far as the work has got. Inline SVG and CSS only (styles: ".ld" in globals.css).
 */
const STAGES: [number, string, string][] = [
  [0, "इंजन चालू हो रहा है", "Starting the engine"], [25, "सड़कें और गलियाँ बिछ रही हैं", "Laying streets and lanes"], [42, "लोग तैयार हो रहे हैं", "Waking the city's people"],
  [62, "कुर्ते और साड़ियाँ सिल रही हैं", "Stitching kurtas and sarees"], [86, "दुकानें खुल रही हैं", "Opening the shops"], [98, "सिग्नल हरा है", "The signal is green"],
];
export const loadingStage = (pct: number) => STAGES.reduce((at, s) => pct >= s[0] ? s : at, STAGES[0]);

function Wheel({ x, r = 13 }: { x: number; r?: number }) {
  return <g transform={"translate(" + x + " " + (150 - r) + ")"}><g className="ld-wheel"><circle r={r} fill="#24262b" stroke="#a5acb6" strokeWidth="2.4" />{[0, 45, 90, 135].map(a => <line key={a} x1={3 - r} x2={r - 3} y1={0} y2={0} stroke="#737a85" strokeWidth="2" transform={"rotate(" + a + ")"} />)}<circle r="3.2" fill="#cfd4da" /></g></g>;
}
function Bogie({ x }: { x: number }) { return <g><rect x={x - 34} y="122" width="68" height="12" rx="3" fill="#30333a" /><Wheel x={x - 20} /><Wheel x={x + 20} /></g>; }
function Coach({ x }: { x: number }) {
  return <g transform={"translate(" + x + " 0)"}>
    <path d="M4 58q0-12 12-14h268q12 2 12 14v64h-292z" fill="#b3202c" /><path d="M10 46h280l-6-5h-268z" fill="#8d949e" /><rect x="4" y="64" width="292" height="30" fill="#d9dde2" /><rect x="4" y="112" width="292" height="4" fill="#7d121c" />
    {Array.from({ length: 9 }, (_, i) => <rect key={i} x={36 + i * 26} y="69" width="18" height="19" rx="2.5" fill={i % 4 === 1 ? "#3a4654" : "#ffdc97"} />)}
    {[12, 272].map(d => <g key={d}><rect x={d} y="60" width="16" height="58" rx="2" fill="#971a25" /><rect x={d + 3} y="66" width="10" height="16" rx="2" fill="#2b3440" /></g>)}
    <Bogie x={56} /><Bogie x={244} /><rect x="296" y="104" width="10" height="7" fill="#1c1e22" />
  </g>;
}
function Loco({ x }: { x: number }) {
  return <g transform={"translate(" + x + " 0)"}>
    <path d="M120 38l26-22h38l-22-14M146 16l-14-14M120 2h64" stroke="#c9ced6" strokeWidth="3" fill="none" />
    <path d="M4 54q0-14 14-15h236q26 2 40 32l10 26v25h-300z" fill="#d7262f" /><path d="M4 88h298l3 9v9h-301z" fill="#f5efe2" /><path d="M4 108h301v3h-301z" fill="#8e1119" />
    <path d="M262 46q18 4 28 25l3 9h-38v-34z" fill="#16202b" /><path d="M266 50q12 4 19 20l-24 5z" fill="#7fb2d6" opacity=".55" /><rect x="226" y="52" width="20" height="24" rx="3" fill="#16202b" />
    {[30, 62, 94, 126, 158].map(l => <g key={l}>{[0, 5, 10, 15].map(k => <rect key={k} x={l} y={58 + k} width="22" height="2.6" fill="#8e1119" />)}</g>)}
    <text x="112" y="103" textAnchor="middle" fontSize="14" fontWeight="900" fill="#8e1119">कानपुर क्रॉनिकल्स</text>
    <circle cx="298" cy="96" r="5.5" fill="#fff8dc" /><path className="ld-beam" d="M302 92L560 46v98L302 101z" fill="url(#ld-light)" />
    <path d="M292 122h16l6 14h-22z" fill="#1c1e22" /><Bogie x={62} /><Bogie x={236} />
  </g>;
}
export function LoadingTrain({ pct, en }: { pct: number; en: boolean }) {
  const stage = loadingStage(pct);
  return <div className="ld-scene" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
    <div className="ld-board"><b>कानपुर सेंट्रल</b><b className="en">KANPUR CENTRAL</b><small>{en ? stage[2] : stage[1]} · {pct}%</small></div>
    <div className="ld-track"><div className="ld-masts" /><div className="ld-bed" />
      <svg className="ld-train" style={{ left: 18 + pct * 0.62 + "%" }} viewBox="0 0 1240 152" aria-hidden><defs><linearGradient id="ld-light" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#fff3c4" stopOpacity=".75" /><stop offset="1" stopColor="#fff3c4" stopOpacity="0" /></linearGradient></defs><Coach x={0} /><Coach x={308} /><Coach x={616} /><Loco x={924} /></svg>
    </div>
  </div>;
}
