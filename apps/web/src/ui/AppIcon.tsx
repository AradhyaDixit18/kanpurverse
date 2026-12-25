/** The game's badge, drawn: the clock tower against a low sun. Used by app/icon.tsx and app/apple-icon.tsx, which turn it into a picture when the site is built. */
export function AppIcon({ px }: { px: number }) {
  return <div style={{ width: "100%", height: "100%", display: "flex", background: "linear-gradient(180deg, #2a1430 0%, #8d2f3a 46%, #f0913a 78%, #f7c25a 100%)" }}>
    <svg width={px} height={px} viewBox="0 0 512 512">
      <circle cx="256" cy="300" r="136" fill="#ffd777" /><circle cx="256" cy="300" r="112" fill="#fff0bd" />
      <path d="M0 512V404H40V372H92V420H120V356H158V404H196V512ZM512 512V396H470V350H424V404H396V372H352V420H316V512Z" fill="#1b0d17" />
      <path d="M206 512V214H196V196H206V120L256 52L306 120V196H316V214H306V512Z" fill="#12080f" /><path d="M250 20H262V60H250Z" fill="#12080f" />
      <circle cx="256" cy="164" r="33" fill="#fff3cf" /><path d="M253 140H259V165L276 176L272 181L253 168Z" fill="#12080f" />
      <path d="M232 304V266Q256 236 280 266V304ZM232 384V346Q256 316 280 346V384ZM228 512V440Q256 402 284 440V512Z" fill="#f0913a" />
    </svg></div>;
}
