/** What a link to the game shows in a chat: the clock tower and the roofs of the city against a low sun, kites over them. Drawn; app/opengraph-image.tsx turns it into a picture when the site is built. */
export function ShareCard() {
  return <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "linear-gradient(180deg, #1d1030 0%, #5d2136 38%, #b8483a 62%, #f0913a 82%, #f7c25a 100%)" }}>
    <svg width={1200} height={630} viewBox="0 0 1200 630" style={{ position: "absolute", left: 0, top: 0 }}>
      <circle cx="872" cy="392" r="214" fill="#ffbf5e" opacity="0.35" /><circle cx="872" cy="392" r="172" fill="#ffd777" /><circle cx="872" cy="392" r="142" fill="#fff0bd" />
      <path d="M0 630V520H64V486H118V538H190V470H262V524H330V498H398V548H470V506H548V540H620V494H684V528H760V506H1200V630Z" fill="#7c2c36" opacity="0.75" />
      <path d="M0 630V566H92V540H170V582H258V552H352V592H452V560H560V586H664V548H742V580H790V630ZM954 630V572H1010V530H1078V566H1130V508H1200V630Z" fill="#241019" />
      <path d="M548 560V532H560V560ZM170 552V518H200V552ZM1010 542V506H1044V542Z" fill="#241019" />
      <path d="M800 630V262H786V238H800V140L872 46L944 140V238H958V262H944V630Z" fill="#12080f" /><path d="M864 8H880V62H864Z" fill="#12080f" />
      <circle cx="872" cy="198" r="46" fill="#fff3cf" /><path d="M868 164H876V199L900 214L894 222L868 205Z" fill="#12080f" />
      <path d="M838 392V340Q872 298 906 340V392ZM838 500V448Q872 406 906 448V500ZM832 630V566Q872 512 912 566V630Z" fill="#f0913a" />
      <path d="M612 96L640 122L624 156L592 132Z" fill="#ffd777" /><path d="M616 146Q600 210 640 262T630 372" fill="none" stroke="#ffe9b8" strokeWidth="2" opacity="0.6" /><path d="M1068 120L1092 140L1080 170L1052 152Z" fill="#7fd0c4" /><path d="M1070 162Q1086 230 1058 290" fill="none" stroke="#ffe9b8" strokeWidth="2" opacity="0.6" />
    </svg>
    <div style={{ display: "flex", flexDirection: "column", position: "absolute", left: 72, top: 92 }}>
      <div style={{ display: "flex", fontSize: 24, letterSpacing: 8, color: "#ffd9a0" }}>VELTO STUDIOS PRESENTS</div>
      <div style={{ display: "flex", fontSize: 128, lineHeight: 1.1, letterSpacing: 2, color: "#ffe2a4", marginTop: 14 }}>KANPUR</div>
      <div style={{ display: "flex", fontSize: 44, letterSpacing: 18, color: "#fff6e4" }}>CHRONICLES</div>
      <div style={{ display: "flex", fontSize: 28, color: "#fff1dc", marginTop: 34, maxWidth: 520, lineHeight: 1.4 }}>An open-world story on the real streets of Kanpur. Free, in your browser.</div>
    </div>
  </div>;
}
