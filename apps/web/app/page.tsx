import Link from "next/link";
import { MISSIONS, STORY_CHAPTERS, VEHICLE_SPECS } from "@kanpurverse/shared";
import { Title } from "../src/ui/Brand";
import { LandingScene } from "../src/ui/LandingScene";

const boats = Object.values(VEHICLE_SPECS).filter(v => v.cls === "boat").length, wheels = Object.keys(VEHICLE_SPECS).length - boats, side = MISSIONS.length - STORY_CHAPTERS.length;
const FACTS: [string, string, string, string][] = [
  ["असली सड़कें", "Real streets", `मॉल रोड, बड़ा चौराहा, रेलवे लाइनें और फाटक, मेट्रो और गंगा, सब नक्शे के हिसाब से अपनी जगह पर। ज़ेड स्क्वायर, कानपुर सेंट्रल, ग्रीन पार्क, लाल इमली, जेके मंदिर, मोती झील और परमट घाट अलग-अलग गढ़े गए हैं।`,
    "The Mall Road, Bada Chauraha, the railway lines and their crossings, the metro and the Ganga, all where the map has them. Z Square, Kanpur Central, Green Park, Lal Imli, JK Temple, Moti Jheel and Parmat Ghat are modelled one by one."],
  ["खेली जाने वाली कहानी", "A story you play", `${STORY_CHAPTERS.length} अध्याय और ${side} साइड मिशन: पैदल, गाड़ी और नाव से पीछा, दबे पाँव घुसना, लड़ाई, फ़ोटो, सवारी, गली क्रिकेट और मेले का निशाना।`,
    `${STORY_CHAPTERS.length} chapters and ${side} side missions: chases on foot, by road and on the river, sneaking in, fights, photographs, fares, street cricket and the shooting stall at the fair.`],
  ["चलाओ जो मन करे", "Drive anything", `साइकिल रिक्शा से बस तक ${wheels} तरह की गाड़ियाँ, ${boats} तरह की नावें, और बड़ा चौराहा से मेट्रो।`,
    `${wheels} kinds of vehicles from a cycle rickshaw to a bus, ${boats} kinds of boats, and the metro from Bada Chauraha.`],
  ["सब कुछ कोड से", "Made of code", "एक भी तस्वीर, मॉडल या रिकॉर्डिंग नहीं। लोग, इमारतें, आसमान और आवाज़ें चलते-चलते बनती हैं, इसलिए कुछ डाउनलोड नहीं करना पड़ता।",
    "Not one picture, model or recording. People, buildings, sky and sounds are made while you play, so there is nothing to download."],
];

export default function Landing() {
  return <main className="lp">
    <section className="lp-hero m3"><LandingScene /><div className="m3-veil" />
      <div className="lp-head"><Title /><p className="lp-line">कानपुर की कहानी अभी बाकी है।</p>
        <p className="lp-sub">चार साल बाद कनुप्रिया टॉमी घर लौटी है, और कोई गंगा मेले के नकली पास बेच रहा है।<span>A single-player story on the real streets of Kanpur. Free, in the browser, nothing to download.</span></p>
        <Link className="lp-play" href="/play">खेलो · Play</Link></div>
    </section>
    <section className="lp-facts">{FACTS.map(([hi, en, text, english]) => <div key={en}><h2>{hi}<small>{en}</small></h2><p>{text}</p><p className="en">{english}</p></div>)}</section>
    <section className="lp-note"><p>The streets, railways and building outlines are the real ones, taken from open maps. Landmarks are modelled one by one; ordinary buildings stand in the right place and shape but their fronts are invented, as are all shops, people and events. It gets closer to the city with every update.</p>
      <p className="small">Map © OpenStreetMap contributors · building outlines © Microsoft · both under the ODbL · no login, no tracking, no real money</p></section>
    <footer className="lp-foot"><span>© {new Date().getFullYear()} Velto Studios, Kanpur</span><Link href="/play">Play</Link></footer>
  </main>;
}
