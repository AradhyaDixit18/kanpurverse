/**
 * What a mission asks for at each of its checkpoints beyond simply being there: drink the chai, tear the posters down, run the courier
 * down, slip past the watchmen, burst balloons at the fair, score off the last over. Only words and numbers live here; the game's side of
 * it is apps/web/src/game/Stage.tsx.
 */
import type { MissionDef } from "./world";
import type { VehicleKind } from "./protocol";

type P2 = [number, number];
/** Hindi first, English second. */
export type Say = [hi: string, en: string];
/** Who speaks (an NPC id or a name from SPEAKERS), then the line in Hindi and in English. */
export type Line = [who: string, hi: string, en: string];
/** Things made in code that can stand, lie or hang at a spot (goods.ts). */
export type Goods = "kulhad" | "poster" | "standee" | "clue" | "bale" | "parcel" | "crate" | "press" | "bag" | "laddoo" | "console" | "diya" | "sack";

export type Act =
  /** Be there. By metro no road is shown while the station is still far away. */
  | { do: "go"; metro?: true }
  /** Beat the men who turn up (MissionDef.enemies says how many and where). */
  | { do: "fight" }
  /** Hold the action key at the spot. */
  | { do: "hold"; verb: Say; secs?: number; goods?: Goods; at?: P2; yaw?: number; pose?: "drink" | "take" | "sit" }
  /** Find or clear several things round about: on the street's poles, or lying on open ground. */
  | { do: "gather"; verb: Say; goods: Goods; n: number; on: "poles" | "ground"; within: number; secs?: number }
  /** Speak to someone. With `stand` they wait at that spot; otherwise they are where they always are. */
  | { do: "talk"; who: string; stand?: P2 }
  /** Take a picture with something in the frame: east, height, south. */
  | { do: "snap"; target: [number, number, number]; what: Say; goods?: Goods; far?: number }
  /** Stop at the level crossing and let the train go by. */
  | { do: "train" }
  /** Run someone down on foot. The route follows the streets between these points. */
  | { do: "runner"; path: P2[]; who: string }
  /** Run a vehicle down: stay close until he gives up. On water the points are followed as they are. */
  | { do: "runaway"; path: P2[]; kind: VehicleKind; color: number; who: string; water?: boolean }
  /** Reach the spot without being seen by men walking between two points each, then hold the action key there. */
  | { do: "sneak"; beats: [P2, P2][]; verb: Say; secs?: number }
  /** Burst balloons at the fair's shooting stall. */
  | { do: "balloons"; hits: number; secs: number }
  /** Score at street cricket. */
  | { do: "cricket"; runs: number; balls: number; wickets: number }
  /** Stop beside someone and let them in; stop at the place and let them out. */
  | { do: "pickup"; who: string }
  | { do: "dropoff"; who: string }
  /** Reach a place on the water by boat. */
  | { do: "boat"; who?: string };
export type Step = Act & {
  /** The task in one line; a chapter's own objectives (story.ts) come first. */ say?: Say;
  /** Said when it is done. */ after?: Line[];
  /** Given when it is done. */ gift?: string[];
};

/** Voices of people who are not in the NPC list. */
export const SPEAKERS: Record<string, { hi: string; en: string; voice: string; female?: boolean }> = {
  k: { hi: "कनुप्रिया", en: "Kanupriya", voice: "female_young", female: true }, seth: { hi: "लालटेन सेठ", en: "Lalten Seth", voice: "shopkeeper" }, boy: { hi: "पोस्टर वाला लड़का", en: "Poster boy", voice: "male_young" }, courier: { hi: "कूरियर", en: "Courier", voice: "male_young" }, thief: { hi: "पर्स चोर", en: "Purse snatcher", voice: "male_young" }, carthief: { hi: "गाड़ी चोर", en: "Car thief", voice: "male_young" }, constable: { hi: "सिपाही", en: "Constable", voice: "police" }, guard: { hi: "चौकीदार", en: "Watchman", voice: "male_local" },
  brother: { hi: "छोटू मल्लाह", en: "Chhotu the boatman", voice: "auto_driver" }, amma: { hi: "दीये वाली अम्मा", en: "Diya seller", voice: "female_local", female: true }, porter: { hi: "कुली नंबर 7", en: "Porter No. 7", voice: "male_local" }, fare: { hi: "सवारी", en: "Passenger", voice: "english_male" }, stall: { hi: "मेले वाला", en: "Stall keeper", voice: "shopkeeper" }, bowler: { hi: "पिंटू बॉलर", en: "Pintu the bowler", voice: "male_young" }, crowd: { hi: "भीड़", en: "Crowd", voice: "male_local" },
};

export const STEPS: Record<string, Step[]> = {
  story_01_wapsi: [
    { do: "hold", verb: ["चाय पियो", "Drink the chai"], secs: 2.4, goods: "kulhad", at: [540.9, -281.4], pose: "drink", after: [["chai_munna", "ए लो बिटिया, अदरक वाली स्पेशल। पैसे की बात मत करना।", "Here, dear, the ginger special. Don't you dare talk of money."], ["k", "वही स्वाद, चाचा। चार साल में दिल्ली ने ऐसी चाय नहीं पिलाई।", "Same taste, chacha. Four years and Delhi never made one like it."]] },
    { do: "go", after: [["k", "ऑटो, ठेले, हॉर्न... सब वैसा ही है। बस ये पोस्टर नए हैं।", "Autos, carts, horns... all the same. Only these posters are new."]] },
    { do: "snap", target: [540.4, 1.5, -320.4], what: ["पोस्टर को फ़्रेम में लो", "Frame the poster"], goods: "standee", after: [["k", "'सुनहरा लड्डू लॉटरी'? गंगा मेले में लॉटरी कब से होने लगी?", "'Golden Laddoo Lottery'? Since when does the Ganga Mela run a lottery?"]] },
  ],
  story_03_mall_road: [
    { do: "gather", verb: ["पोस्टर फाड़ो", "Tear it down"], goods: "poster", n: 5, on: "poles", within: 85, secs: 0.5, after: [["k", "अरे! वो लड़का और चिपका रहा है। ए, रुको!", "Hey! That boy is pasting up more. You there, stop!"], ["boy", "भाग रे! मैडम आ गई!", "Run! The madam's here!"]] },
    { do: "runner", path: [[602, -202], [790, -208]], who: "boy", after: [["boy", "छोड़ दो दीदी! सेठ दो सौ रुपए रोज़ देता है, बस इतना ही जानते हैं।", "Let me go, didi! The Seth pays two hundred a day, that's all I know."], ["k", "पोस्टर कहाँ से उठाते हो? सच बोलो, चाय पिलाएँगे।", "Where do you pick the posters up? The truth, and chai is on me."], ["boy", "नवीन मार्केट... पिछली गली से।", "Naveen Market... from the back lane."]] },
    { do: "talk", who: "auto_raju" },
  ],
  story_04_railway: [
    { do: "go", after: [["police_singh", "(फ़ोन पे) फाटक बंद मिले तो रुकना, बिटिया। ट्रेन से कोई नहीं जीतता।", "(on the phone) If the gate is shut, wait, young lady. Nobody wins against a train."]] },
    { do: "train", after: [["k", "निकल गई! अब सीधे सेंट्रल।", "It's through! Straight to Central now."]] },
    { do: "hold", verb: ["बक्सा खोलो", "Open the crate"], secs: 2.2, goods: "crate", at: [441, 1826.5], gift: ["w_lathi"], after: [["k", "नकली पास... सैकड़ों! और रसीद पे 'एल. सेठ'।", "Fake passes, hundreds of them! And the receipt says 'L. Seth'."], ["porter", "बिटिया, पीछे देखो! सेठ के आदमी। ये लेओ हमरी लाठी!", "Behind you, dear! The Seth's men. Here, take my lathi!"]] },
    { do: "fight", after: [["porter", "वाह! कुली यूनियन को ऐसी ही नेता चाहिए।", "Wah! The porters' union needs a leader like you."]] },
  ],
  story_05_naveen: [
    { do: "gather", verb: ["सुराग़ उठाओ", "Pick up the clue"], goods: "clue", n: 3, on: "ground", within: 26, secs: 0.6, after: [["k", "ताज़ी स्याही, फटे पास, और ट्रक का पर्चा। रात को माल यहीं से निकलता है।", "Fresh ink, torn passes and a truck slip. The goods leave from here at night."]] },
    { do: "talk", who: "ped_sunita", after: [["ped_sunita", "मशीन? हाँ बेटा, लाल इमली की पुरानी दीवार के पीछे से आवाज़ आती है। दो लठैत बैठे रहते हैं।", "A machine? Yes, child, you hear it behind the old Lal Imli wall. Two watchmen sit there."]] },
    { do: "sneak", beats: [[[-822, -796], [-796, -797]], [[-776, -799], [-775, -783]]], verb: ["दीवार के छेद से देखो", "Look through the gap"], secs: 2.4, after: [["k", "मशीन चुन्नीगंज भेज दी गई है... दीवार पे पता लिखा छूट गया।", "They've moved the machine to Chunniganj... and left the address on the wall."]] },
    { do: "hold", verb: ["तिरपाल हटाओ", "Pull off the cover"], secs: 2, goods: "press", at: [-1003, -776], yaw: 2.2, after: [["k", "मिल गई! अभी भी गरम है। और ये पर्ची... 'मेले की शाम, घाट पे'।", "Found it! Still warm. And this slip... 'Mela evening, at the ghat'."]] },
  ],
  story_06_ghat: [
    { do: "boat", who: "brother", after: [["brother", "टॉमी दीदी! सेठ के आदमी रात में मोटर बोट से बोरे उतारते हैं, परमट घाट पे।", "Tommy didi! The Seth's men land sacks by motor boat at night, at Parmat Ghat."], ["k", "बोरे भर के पैसा... और भागने का रास्ता नदी से। समझ गई।", "Sacks of money... and a way out by the river. Got it."]] },
    { do: "snap", target: [-284, 5, -1911], what: ["मंच और स्क्रीन को फ़्रेम में लो", "Frame the stage and its screen"], far: 60, after: [["k", "इतनी बड़ी स्क्रीन... सेठ जी, शो तो हम भी दिखाएँगे।", "Such a big screen... Seth ji, we'll put on a show too."]] },
  ],
  story_07_danger: [
    { do: "talk", who: "shop_gupta", after: [["shop_gupta", "लिख दिया बिटिया, सब लिख दिया। दुकान रहे न रहे, सच रहना चाहिए।", "I've written it all down, dear. Shop or no shop, the truth must stand."]] },
    { do: "fight", after: [["courier", "रिकॉर्डिंग हमरे पास है! पकड़ सको तो पकड़ लो!", "I've got the recording! Catch me if you can!"], ["k", "भाग कहाँ जाओगे... गाड़ी चाहिए, अभी!", "And where will you run... I need a car, now!"]] },
    { do: "runaway", path: [[12, -1255], [1367, 307]], kind: "van", color: 0xf2f0ea, who: "courier", after: [["courier", "बस, बस! फ़ोन ले लो, हमको जाने दो!", "Enough, enough! Take the phone, just let me go!"], ["k", "फ़ोन भी, और तुम भी। सिंह साहब इंतज़ार कर रहे हैं।", "The phone, and you with it. Singh Saheb is waiting."]] },
    { do: "talk", who: "police_singh", stand: [1367, 307] },
  ],
  story_08_finale: [
    { do: "hold", verb: ["मुहर वाला लड्डू उठाओ", "Take the sealed laddoo"], secs: 1.4, goods: "laddoo", at: [523.1, -281.6], after: [["k", "असली मुहर, असली लड्डू। अब सेठ का कूरियर।", "The real seal on the real laddoo. Now for the Seth's courier."]] },
    { do: "fight", after: [["porter", "झोला छोड़ के भागे! इसमें तो लॉटरी के नकली टिकट भरे हैं।", "They dropped the bag and ran! It's stuffed with fake lottery tickets."]] },
    { do: "pickup", who: "shop_gupta", after: [["shop_gupta", "चलो बिटिया! आज पूरा कानपुर हमरी गवाही सुनेगा।", "Let's go, dear! Tonight all of Kanpur hears my testimony."]] },
    { do: "fight", after: [["shop_gupta", "रास्ता साफ़ है! जल्दी, मंच पे चढ़ो!", "The way is clear! Quick, up to the stage!"]] },
    { do: "hold", verb: ["सबूत चलाओ", "Play the evidence"], secs: 2.6, goods: "console", at: [-291.2, -1910.6], after: [["crowd", "अरे! ये तो सेठ की आवाज़ है! हमरा पैसा वापस करो!", "Hey! That's the Seth's own voice! Give us our money back!"], ["seth", "नाव... नाव स्टार्ट कर, जल्दी!", "The boat... start the boat, quick!"], ["k", "नदी से भागेगा? ये गंगा भी हमारी तरफ़ है, सेठ जी।", "Running by river? The Ganga is on our side too, Seth ji."]] },
    { do: "runaway", path: [[-253, -2000], [-179, -2051], [-96, -2077], [23, -2014], [183, -1931], [343, -1848], [502, -1765], [662, -1682], [822, -1599], [901, -1557]], kind: "motorboat", color: 0xe8e2d2, who: "seth", water: true, after: [["seth", "पेट्रोल... पेट्रोल ख़तम। मार डाला रे!", "Petrol... out of petrol. I'm finished!"], ["k", "मेला आपका इंतज़ार कर रहा है, सेठ जी। झाड़े रहो कलेक्टरगंज!", "The mela is waiting for you, Seth ji. Jhaade raho Collectorganj!"]] },
  ],
  tut_walk: [
    { do: "hold", verb: ["चाय पियो", "Drink the chai"], secs: 2, goods: "kulhad", at: [540.9, -281.4], pose: "drink", say: ["मुन्ना की चाय से दिन शुरू करो।", "Start the day with Munna's chai."] },
    { do: "snap", target: [630.5, 14, -167.4], what: ["चर्च की मीनार फ़्रेम में लो", "Frame the church tower"], far: 90, say: ["क्राइस्ट चर्च की तस्वीर लो।", "Take a picture of Christ Church."] },
    { do: "go", say: ["ज़ेड स्क्वायर तक पैदल चलो।", "Walk to Z Square."] },
  ],
  delivery_sweets: [
    { do: "hold", verb: ["डिब्बे उठाओ", "Load the boxes"], secs: 1.2, goods: "parcel", at: [-152, -446], say: ["नवीन मार्केट से मिठाई के डिब्बे उठाओ।", "Pick up the sweet boxes at Naveen Market."], after: [["shop_gupta", "संभाल के बिटिया, देसी घी के हैं! ठंडे हुए तो गए काम से।", "Careful, dear, they're pure ghee! Let them go cold and they're ruined."]] },
    { do: "hold", verb: ["डिब्बे पहुँचाओ", "Hand over the boxes"], secs: 0.8, say: ["ठंडे होने से पहले ज़ेड स्क्वायर पहुँचाओ।", "Get them to Z Square while they're hot."] },
  ],
  photo_city: [
    { do: "snap", target: [-3270, 0.5, -720], what: ["झील को फ़्रेम में लो", "Frame the lake"], far: 120, say: ["मोती झील की तस्वीर लो।", "Photograph Moti Jheel."] },
    { do: "snap", target: [630.5, 14, -167.4], what: ["चर्च की मीनार फ़्रेम में लो", "Frame the church tower"], far: 90, say: ["क्राइस्ट चर्च की तस्वीर लो।", "Photograph Christ Church."] },
    { do: "snap", target: [436, 9, 1813], what: ["स्टेशन की इमारत फ़्रेम में लो", "Frame the station building"], far: 90, say: ["कानपुर सेंट्रल की तस्वीर लो।", "Photograph Kanpur Central."] },
  ],
  park_photo: [
    { do: "snap", target: [1308.2, 6, -270.8], what: ["तात्या टोपे की प्रतिमा फ़्रेम में लो", "Frame the statue of Tatya Tope"], far: 100, say: ["नाना राव पार्क में तात्या टोपे की प्रतिमा की तस्वीर लो।", "Photograph the statue of Tatya Tope in Nana Rao Park."] },
    { do: "snap", target: [1367, 6, 342], what: ["फूल बाग़ को फ़्रेम में लो", "Frame Phool Bagh"], far: 90, say: ["फूल बाग़ की तस्वीर लो।", "Photograph Phool Bagh."] },
  ],
  taxi_station: [
    { do: "pickup", who: "fare", say: ["कैफ़े चौक पर सवारी के पास गाड़ी रोको।", "Stop beside the passenger at Cafe Chowk."], after: [["fare", "सेंट्रल, जल्दी! ट्रेन छूटने वाली है!", "Central, quick! My train's about to leave!"]] },
    { do: "dropoff", who: "fare", say: ["ट्रेन छूटने से पहले कानपुर सेंट्रल पहुँचाओ।", "Reach Kanpur Central before the train leaves."], after: [["fare", "कमाल कर दिया! छुट्टा रख लो।", "You're a wonder! Keep the change."]] },
  ],
  station_taxi: [
    { do: "pickup", who: "fare", say: ["सेंट्रल पर सवारी के पास गाड़ी रोको।", "Stop beside the passenger at Central."], after: [["fare", "बड़ा चौराहा चलोगे? सामान ज़्यादा है, आराम से।", "Bada Chauraha? I've a lot of luggage, go easy."]] },
    { do: "dropoff", who: "fare", say: ["सवारी को बड़ा चौराहा छोड़ो।", "Drop the passenger at Bada Chauraha."], after: [["fare", "अरे वाह, ऑटो से आधे टाइम में!", "Oh wow, half the time of an auto!"]] },
  ],
  crossing_patience: [{ do: "train", say: ["फाटक पर रुको और ट्रेन को निकल जाने दो।", "Stop at the crossing and let the train go by."], after: [["police_singh", "शाबाश! सब लोग ऐसे रुकें तो हम दफ़्तर में चाय पी सकें।", "Well done! If everyone waited like that I could drink my chai in peace."]] }],
  sabzi_run: [
    { do: "hold", verb: ["बोरा उतारो", "Unload the sack"], secs: 1.2, goods: "sack", say: ["ग्रीन पार्क गेट पर सब्ज़ी का पहला बोरा उतारो।", "Unload the first sack at Green Park gate."] },
    { do: "hold", verb: ["बोरा उतारो", "Unload the sack"], secs: 1.2, goods: "sack", say: ["दूसरा बोरा फूल बाग़ में उतारो।", "Unload the second sack at Phool Bagh."] },
  ],
  lal_imli_hunt: [
    { do: "gather", verb: ["पर्ची उठाओ", "Pick up the slip"], goods: "clue", n: 1, on: "ground", within: 22, secs: 0.8, say: ["जहाँ लाल कपड़ा बुनता था, वहाँ ज़मीन पर पर्ची ढूँढो।", "Where red cloth was once woven, search the ground for a slip."], after: [["k", "'जहाँ चुन्नी रँगी जाती थी...' यानी चुन्नीगंज!", "'Where the scarves were dyed...' That's Chunniganj!"]] },
    { do: "gather", verb: ["पर्ची उठाओ", "Pick up the slip"], goods: "clue", n: 1, on: "ground", within: 24, secs: 0.8, say: ["चुन्नीगंज में दूसरी पर्ची ढूँढो।", "Find the second slip in Chunniganj."], after: [["k", "'मोती पानी में मिलते हैं।' झील! मोती झील!", "'Pearls are found in water.' The lake! Moti Jheel!"]] },
    { do: "gather", verb: ["थैली उठाओ", "Pick up the pouch"], goods: "bag", n: 1, on: "ground", within: 24, secs: 1, say: ["झील के किनारे बबलू की थैली ढूँढो।", "Find Babloo's pouch by the lake."], after: [["guide_babloo", "(फ़ोन पे) मिल गई? शाबाश! आधा तुम्हरा, आधा हमरी चाय का।", "(on the phone) Found it? Shabash! Half for you, half for my chai."]] },
  ],
  evening_jheel: [{ do: "hold", verb: ["किनारे बैठो", "Sit by the water"], secs: 4, pose: "sit", say: ["सनसेट पॉइंट पर कुछ पल बैठो।", "Sit for a moment at Sunset Point."], after: [["k", "शहर भागता रहता है... और झील चुपचाप देखती रहती है।", "The city keeps running... and the lake just watches."]] }],
  cafe_date: [{ do: "hold", verb: ["चाय पियो", "Drink the chai"], secs: 2.4, goods: "kulhad", at: [540.9, -281.4], pose: "drink", say: ["मुन्ना के यहाँ आराम से चाय पियो।", "Take your time over a chai at Munna's."] }],
  side_ghat_guard: [
    { do: "fight", say: ["सेठ के गुंडों को घाट से भगाओ।", "Drive the Seth's goons off the ghat."] },
    { do: "gather", verb: ["दीया सीधा करो", "Set the lamp upright"], goods: "diya", n: 4, on: "ground", within: 16, secs: 0.4, say: ["अम्मा के बिखरे दीये उठाओ।", "Pick up Amma's scattered lamps."], after: [["amma", "जीती रहो बिटिया। आज का पहला दीया तुम्हरे नाम का।", "Bless you, child. Tonight's first lamp is in your name."]] },
  ],
  side_stolen_goods: [
    { do: "fight", say: ["पिछली गली में चोरों से भिड़ो।", "Face the thieves in the back lane."] },
    { do: "gather", verb: ["थान उठाओ", "Pick up the bale"], goods: "bale", n: 3, on: "ground", within: 16, secs: 0.7, say: ["बिखरे हुए थान समेटो।", "Gather the scattered bales."] },
    { do: "hold", verb: ["थान लौटाओ", "Hand the cloth back"], secs: 1, say: ["कपड़ा गुप्ता जी को लौटाओ।", "Take the cloth back to Gupta ji."], after: [["shop_gupta", "एक भी थान कम नहीं! बिटिया, तुम्हरे लिए सूट मुफ़्त।", "Not a bale missing! Dear, your next suit is free."]] },
  ],
  gali_cricket: [{ do: "cricket", runs: 20, balls: 9, wickets: 2, say: ["आखिरी ओवर: 9 गेंद में 20 रन चाहिए।", "Last over: 20 runs from 9 balls."], after: [["ped_vikas", "क्या मारा है दीदी! ग्रीन पार्क वालों को ख़बर करनी पड़ेगी।", "What a hit, didi! Someone tell the Green Park selectors."]] }],
  mela_nishana: [{ do: "balloons", hits: 14, secs: 45, say: ["गुलेल उठाओ: 45 सेकंड में 14 गुब्बारे फोड़ो।", "Pick up the slingshot: burst 14 balloons in 45 seconds."], after: [["stall", "अरे बाप रे! इनाम ले जाओ, पर कल मत आना!", "Good heavens! Take the prize, but don't come back tomorrow!"]] }],
  purse_snatcher: [{ do: "runner", path: [[404, 1858], [90, 2010]], who: "thief", say: ["पर्स चोर को पकड़ो!", "Catch the purse snatcher!"], after: [["thief", "लो दीदी, लो पर्स! पैर नहीं, रॉकेट हैं आपके!", "Take it, didi, take the purse! Those aren't legs, they're rockets!"]] }, { do: "talk", who: "ped_rekha", say: ["पर्स रेखा को लौटाओ।", "Give the purse back to Rekha."], after: [["ped_rekha", "भगवान भला करे! ट्रेन का टिकट इसी में था।", "God bless you! My train ticket was in there."]] }],
  stolen_car: [{ do: "runaway", path: [[463, -322], [1367, 307]], kind: "sedan", color: 0x15161a, who: "carthief", say: ["चोरी की काली सिडान का पीछा करो।", "Chase down the stolen black sedan."], after: [["carthief", "गाड़ी ले लो, हमरी साँस तो छोड़ दो!", "Take the car, just let me breathe!"], ["police_singh", "(वायरलेस पे) कानपुर पुलिस में भर्ती होना है क्या, बिटिया?", "(on the wireless) Thinking of joining the Kanpur police, young lady?"]] }],
  metro_ride: [
    { do: "go", say: ["बड़ा चौराहा मेट्रो स्टेशन पहुँचो।", "Go to Bada Chauraha metro station."], after: [["k", "ज़मीन के नीचे से झील तक। नया कानपुर!", "Under the ground to the lake. New Kanpur!"]] },
    { do: "go", metro: true, say: ["मेट्रो पकड़कर मोती झील उतरो।", "Take the metro and get off at Moti Jheel."] },
    { do: "talk", who: "ped_priya", say: ["झील के पास प्रिया से मिलो।", "Meet Priya by the lake."], after: [["ped_priya", "मेट्रो से आई? मैं तो बीस मिनट जाम में फँसी थी!", "You came by metro? I sat in traffic for twenty minutes!"]] },
  ],
  boat_race: [{ do: "boat", say: ["नाव लेकर पहले झंडे तक पहुँचो।", "Take a boat to the first flag."] }, ...Array.from({ length: 5 }, (_, i): Step => ({ do: "boat", say: [`झंडा ${i + 2} की ओर!`, `On to flag ${i + 2}!`] }))],
};

/** What is asked for at checkpoint `i`. Missions without steps of their own just want her there, with their goons beaten. */
export function stepOf(def: MissionDef, i: number): Step { return STEPS[def.id]?.[i] ?? { do: def.enemies?.some(e => e.index === i) ? "fight" : "go" }; }
/** Somebody she has picked up and not yet let out again: he is with her, and not where he is usually found. */
export function besideHer(def: MissionDef | undefined, index: number): string | null { let who: string | null = null; if (def) for (let i = 0; i < index; i++) { const s = stepOf(def, i); if (s.do === "pickup") who = s.who; else if (s.do === "dropoff") who = null; } return who; }
/** True when simply standing there (goons beaten) finishes the checkpoint. */
export const byPresence = (s: Step) => s.do === "go" || s.do === "fight";
