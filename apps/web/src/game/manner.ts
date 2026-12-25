/**
 * Hands that go with the words. A greeting is folded palms, a warning an arm flung up, a yes a wobble of the head; a question opens both
 * palms, a list is counted off on the fingers. Everyone in the story speaks this way, Kanupriya too. Pure; see tests/manner.test.ts.
 */
export interface Manner { /** Goes round while the line lasts. */ loop: string; /** Once, as it begins. */ act?: string }
const FIRST: [RegExp, string][] = [
  [/नमस्ते|प्रणाम|राम[- ]राम|हर हर|\bnamaste\b/i, "Namaste"],
  [/अरे|रुको|रुक जा|हटो|खबरदार|धत्|\b(hey|oh ho|watch it|get back)\b/i, "Arre"],
  [/पता नहीं|का पता|मालूम नहीं|कौन जाने|का करें|\b(no idea|who knows|don't know)\b/i, "Shrug"],
  [/उधर|वहाँ|वहीं|उहाँ|सामने|की ओर|की तरफ|उस पार|\b(over there|that way)\b/i, "Point_Way"],
  [/^(हाँ|हां|अच्छा|ठीक|बिलकुल|पक्का|चलो|जी)|\b(all right|of course)\b/i, "Head_Wobble"],
  [/आओ|सुनो|इधर|चलिए|\b(come here|come on)\b/i, "Beckon"],
];
const LOOPS = ["Idle_Talking_Loop", "Talk_B_Loop", "Talk_C_Loop"];
/** `n` is which line it is, so nobody says two things running with the same hands. */
export function mannerOf(text: string, n = 0): Manner {
  const act = FIRST.find(([r]) => r.test(text))?.[1], loop = /[?？]/.test(text) ? LOOPS[1] : /\d|पहिले|फिर|और फिर|first|then/i.test(text) && text.length > 40 ? LOOPS[2] : LOOPS[((n % 3) + 3) % 3]; return act ? { loop, act } : { loop };
}
/** Seconds each way of talking is kept up before the hands find another. */
export const talkLoop = (seconds: number, seed = 0) => LOOPS[Math.floor(seconds / 6.6 + seed) % 3];
