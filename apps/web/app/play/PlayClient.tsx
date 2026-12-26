"use client";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useStore } from "../../src/state/store";
import { howToStart } from "../../src/state/restart";
import { readSoloSave } from "../../src/state/soloSave";
import { net } from "../../src/net/client";
import { guessQuality, readDevice } from "../../src/game/deviceTier";
import { listenToScreen } from "../../src/game/screenBeat";
import { Title } from "../../src/ui/Brand";
import { EngineBoundary } from "../../src/ui/EngineBoundary";
import { MainMenu, LoadingScreen, ErrorScreen } from "../../src/ui/Menu";
import { loadGameEngine, preloadGameEngine } from "../../src/game/engineLoader";
import { StreetCapture } from "../../src/game/qa/StreetCapture";
import { ReviewControls } from "../../src/game/qa/ReviewControls";
const HUD = dynamic(() => import("../../src/ui/HUD").then(m => m.HUD), { ssr: false });
const PhoneCheck = dynamic(() => import("../../src/ui/PhoneCheck").then(m => m.PhoneCheck), { ssr: false });

const Game = dynamic(() => loadGameEngine().then(m => m.Game), { ssr: false, loading: () => null });

export default function PlayClient() {
  const screen = useStore(s => s.screen), ready = useStore(s => s.worldReady), [mounted, setMounted] = useState(false), [webgl, setWebgl] = useState(true), [check, setCheck] = useState(false);
  useEffect(() => {
    listenToScreen(); const device = readDevice(), s = useStore.getState(); setWebgl(!!device.gpu); if (s.settings.autoQuality === undefined && s.settings.quality === "medium" && !s.settings.gfx) s.setSettings({ quality: guessQuality(device), autoQuality: true });
    const trial = new URLSearchParams(window.location.search).has("check"); setCheck(trial); if (!trial && howToStart() === "resume" && device.gpu && readSoloSave()) { s.set({ screen: "loading", errorText: undefined, loadStage: "engine" }); preloadGameEngine(); net.connect(); } else s.set({ screen: "menu" }); setMounted(true);
  }, []);
  useEffect(() => { if (screen === "loading") void import("../../src/ui/HUD").catch(() => undefined); }, [screen]); // fetched behind the curtain, so it is there the moment that goes up
  // time stands still until the curtain goes up; the HUD then sets the clock going
  useEffect(() => { if (screen === "play" && !ready) useStore.getState().set({ paused: true }); }, [screen, ready]);
  // Language-neutral splash before mount: the real LoadingScreen reads the persisted language, which the server cannot know (hydration #418).
  if (!mounted) return <div className="screen center dusk" suppressHydrationWarning><Title /></div>;
  if (!webgl) return <div className="screen center dusk"><Title /><h2>WebGL is not available</h2><p className="muted">Enable hardware acceleration in your browser, or try Brave/Chrome/Safari on a newer device.</p></div>;
  if (check && (screen === "menu" || screen === "loading" || screen === "error")) return <>{screen === "loading" && <LoadingScreen />}<PhoneCheck key="check" /></>;
  if (screen === "menu" || screen === "character") return <MainMenu />;
  if (screen === "loading") return <LoadingScreen />;
  if (screen === "error") return <ErrorScreen />;
  // the loading screen stays in front of the city until its streets stand and it runs evenly
  return <>{!ready && <LoadingScreen />}<EngineBoundary><Game /></EngineBoundary>{ready && <HUD />}{check && <PhoneCheck key="check" />}{process.env.NODE_ENV === "development" && <QaOnly><ReviewControls /><StreetCapture /></QaOnly>}</>;
}

/** Development diagnostics stay off screen unless the page is opened with ?qa (they cluttered every dev session). */
function QaOnly({ children }: { children: React.ReactNode }) { const [on, setOn] = useState(false); useEffect(() => { setOn(new URLSearchParams(window.location.search).has("qa")); }, []); return on ? <>{children}</> : null; }
