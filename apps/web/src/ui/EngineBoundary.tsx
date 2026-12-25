"use client";
import { Component, type ReactNode } from "react";
import { useStore } from "../state/store";
import { net } from "../net/client";
import { comeBack, leaveToMenu } from "../state/restart";
/** If the city cannot start, say so and offer the two ways out. The save is on the device, so nothing is lost. */
export class EngineBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { console.warn("KanpurVerse city startup failed", error); }
  render() {
    if (!this.state.failed) return this.props.children; const en = useStore.getState().settings.lang === "english";
    return <div className="screen center engine-fail"><h2>{en ? "The city could not finish loading" : "शहर लोड नहीं हो पाया"}</h2><p>{en ? "Try again with lighter graphics. Your saved character is safe." : "हल्के ग्राफ़िक्स के साथ फिर कोशिश करो। आपका किरदार सुरक्षित है।"}</p>
      <button className="btn btn-accent" onClick={() => { net.save(); comeBack(); }}>{en ? "Try again" : "फिर कोशिश"}</button><button className="btn" onClick={() => { net.disconnect(); leaveToMenu(); }}>{en ? "Back to menu" : "मेन्यू पर वापस"}</button></div>;
  }
}
