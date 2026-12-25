"use client";
/** The one list of controls, shown by the start menu and the help panel in the game. Kept in step with docs/CONTROLS.md. */
import { useEffect, useState } from "react";
import { useStore } from "../state/store";
import { gamepad } from "../game/input";
import { isTouch } from "./phone";

type Row = [string, string, string];
const FOOT: Row[] = [["W A S D", "walk (arrow keys work too)", "चलो (ऐरो भी चलेंगे)"], ["Shift", "run", "दौड़ो"], ["Alt", "stroll", "टहलो"], ["X", "sneak", "दबे पाँव"], ["Space", "jump, climb, vault; while aiming, guarding or sneaking: roll", "कूदो, चढ़ो, फाँदो; निशाने, बचाव या दबे पाँव में: लुढ़को"], ["Mouse", "look (click once to lock it)", "देखो (एक क्लिक से लॉक)"], ["E", "talk, enter, take, catch a train", "बात, बैठो, उठाओ, ट्रेन पकड़ो"], ["F", "take the vehicle that has stopped in front of you", "सामने रुकी गाड़ी छीनो"], ["E (hold)", "open, load, sit", "खोलो, लादो, बैठो"], ["1–9, 0", "gestures: wave, dance, laugh, cheer, namaste, sit, clap, call, no idea, point. People answer", "इशारे: हाथ हिलाओ, नाचो, हँसो, जश्न, नमस्ते, बैठो, ताली, बुलाओ, का पता, उधर। लोग जवाब देते हैं"], ["C", "camera", "कैमरा"], ["Q (hold)", "look back", "पीछे देखो"]];
const FIGHT: Row[] = [["Click / K", "strike or shoot; hold it with a carbine or a rifle", "मारो या चलाओ; कार्बाइन और राइफ़ल में दबाए रखो"], ["Right click / Z", "guard, or aim", "बचाव, या निशाना"], ["Tab", "weapon wheel", "हथियार चुनो"], ["T", "next weapon", "अगला हथियार"], ["R", "reload", "फिर से भरो"]];
const DRIVE: Row[] = [["W S A D", "accelerate, brake, steer", "रफ़्तार, ब्रेक, स्टीयर"], ["Space", "handbrake", "हैंडब्रेक"], ["F", "get out", "उतरो"], ["H", "horn; the siren in a police jeep", "हॉर्न; पुलिस जीप में सायरन"], ["N", "radio: four stations, or off", "रेडियो: चार स्टेशन, या बंद"], ["Shift", "boost in the special vehicles, down in the flying cot", "ख़ास गाड़ियों में बूस्ट, उड़न खटोले में नीचे"], ["Right click + Click", "shoot from the window (T changes the weapon)", "खिड़की से गोली (T से हथियार बदलो)"], ["L", "headlamps", "हेडलाइट"], ["Z X B", "indicators, hazard lights", "इंडिकेटर, हैज़र्ड"], ["Y", "fill up at the pump", "पंप पर तेल भरो"], ["R", "back on its wheels", "गाड़ी सीधी करो"], ["C", "camera", "कैमरा"]];
const TASK: Row[] = [["Click · F", "photo: take it · put the camera away", "फ़ोटो: खींचो · कैमरा रखो"], ["Click · A D", "cricket: swing · lean", "क्रिकेट: घुमाओ · झुको"], ["Space · Esc", "scenes: next · skip", "सीन: आगे · छोड़ो"]];
const GAME: Row[] = [["M", "map", "नक्शा"], ["J", "story and missions", "कहानी और मिशन"], ["I", "inventory", "इन्वेंटरी"], ["`", "cheat code box", "चीट कोड का डिब्बा"], ["P", "photo mode", "फ़ोटो मोड"], ["F1", "this list", "यह सूची"], ["Esc", "pause", "रोको"]];
const TOUCH: Row[] = [["Left thumb", "a stick wherever it lands: walk, push past the rim to run, far up to keep running", "जहाँ रखो वहीं स्टिक: चलो, किनारे से आगे धकेलो तो दौड़, बहुत ऊपर तो दौड़ती रहे"], ["Right thumb", "drag to look round; double tap puts the camera behind her; two fingers zoom", "खींचकर देखो; दो बार छुओ तो कैमरा पीछे; दो उँगलियों से ज़ूम"], ["Buttons", "strike, guard or aim, jump, sneak; drag from any of them to look; whatever is near shows its own", "मारो, बचो या निशाना, कूदो, दबे पाँव; बटन से खींचकर भी देखो; पास की चीज़ का बटन ख़ुद आएगा"], ["Weapon picture", "tap it for the wheel: weapons, and gestures beside them. Jump while aiming or sneaking is a roll", "हथियार की तस्वीर छुओ: हथियार, और बग़ल में इशारे। निशाने या दबे पाँव में कूदने का बटन लुढ़कता है"], ["Driving", "slide the left thumb to steer, roll the right one between go and brake; two buttons or tilting the phone in Settings", "बायाँ अँगूठा सरकाकर मोड़ो, दायाँ चलो और ब्रेक के बीच; दो बटन या फ़ोन झुकाना सेटिंग्स में"]];
const PAD: Row[] = [["Left stick", "walk or steer", "चलो या मोड़ो"], ["Right stick", "look", "देखो"], ["RT · LT", "strike or accelerate · aim or brake", "मारो या रफ़्तार · निशाना या ब्रेक"], ["A", "jump, handbrake", "कूदो, हैंडब्रेक"], ["X · B", "use, enter · get out", "काम, बैठो · उतरो"], ["Y", "camera", "कैमरा"], ["LB · RB", "horn · headlamps", "हॉर्न · हेडलाइट"], ["Start · Back", "pause · map", "रोको · नक्शा"]];

export function ControlsGuide() {
  const en = useStore(s => s.settings.lang === "english"); const [pad, setPad] = useState(false);
  useEffect(() => { const i = setInterval(() => setPad(gamepad.connected), 1000); return () => clearInterval(i); }, []);
  const Section = ({ title, rows }: { title: string; rows: Row[] }) => <section className="ctl-sec"><h3>{title}</h3><div className="help-grid">{rows.map(([k, a, h]) => <div key={k}><kbd>{k}</kbd> {en ? a : h}</div>)}</div></section>;
  const thumbs = <Section title={en ? "Phone" : "फ़ोन"} rows={TOUCH} />, first = isTouch(); return <div className="controls-guide">
    {first && thumbs}
    <Section title={en ? "On foot" : "पैदल"} rows={FOOT} />
    <Section title={en ? "Fighting" : "लड़ाई"} rows={FIGHT} />
    <Section title={en ? "Driving and boats" : "गाड़ी और नाव"} rows={DRIVE} />
    <Section title={en ? "Tasks" : "काम"} rows={TASK} />
    <Section title={en ? "Game" : "गेम"} rows={GAME} />
    {!first && thumbs}
    <Section title={`${en ? "Gamepad" : "गेमपैड"}${pad ? (en ? " · connected" : " · जुड़ा है") : ""}`} rows={PAD} />
    <p className="muted small">{en ? "Every vehicle handles its own way: scooters are nimble, buses and trucks need room to turn, a rowing boat takes its time." : "हर गाड़ी अलग चलती है: स्कूटर फुर्तीला, बस-ट्रक को मोड़ने की जगह चाहिए, चप्पू वाली नाव आराम से चलती है।"}</p>
  </div>;
}
