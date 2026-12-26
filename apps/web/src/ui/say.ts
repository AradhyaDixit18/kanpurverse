import { useStore } from "../state/store";
/** The words in the language the player reads. */
export const useSay = () => { const en = useStore(s => s.settings.lang === "english"); return (e: string, h: string) => (en ? e : h); };
