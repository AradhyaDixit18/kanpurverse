/**
 * Geographic anchors for KanpurVerse. World space = OpenStreetMap extract projected about GEO_CENTER
 * (equirectangular; +X east, +Z south, metres). Coordinates marked `osm` were read from the OSM extract
 * (docs/geo_provenance.json); `approx` ones are published/known coordinates typed by hand and still need OSM confirmation.
 */
export const GEO_CENTER: [number, number] = [26.47, 80.347];
const M_LAT = 111_320, M_LON = 111_320 * Math.cos((GEO_CENTER[0] * Math.PI) / 180);
export function ll(lat: number, lon: number): [number, number] { return [Math.round((lon - GEO_CENTER[1]) * M_LON), Math.round(-(lat - GEO_CENTER[0]) * M_LAT)]; }
export function toLatLon(x: number, z: number): [number, number] { return [GEO_CENTER[0] - z / M_LAT, GEO_CENTER[1] + x / M_LON]; }

export interface Anchor { id: string; name: string; nameHi: string; p: [number, number]; source: "osm" | "approx"; note: string }
export const ANCHORS: Record<string, Anchor> = {
  bada_chauraha: { id: "bada_chauraha", name: "Bada Chauraha", nameHi: "बड़ा चौराहा", p: [538, -299], source: "osm", note: "OSM metro station node" },
  z_square: { id: "z_square", name: "Z Square Mall", nameHi: "ज़ेड स्क्वायर मॉल", p: [568, -384], source: "osm", note: "OSM building footprint centroid" },
  mall_road_spawn: { id: "mall_road_spawn", name: "The Mall Road", nameHi: "मॉल रोड", p: [472, -330], source: "osm", note: "OSM way 'The Mall Road' nearest Z Square" },
  naveen_market: { id: "naveen_market", name: "Naveen Market", nameHi: "नवीन मार्केट", p: [-155, -453], source: "osm", note: "OSM metro station node 'Naveen Market'" },
  phool_bagh: { id: "phool_bagh", name: "Phool Bagh", nameHi: "फूल बाग़", p: [1367, 307], source: "osm", note: "OSM park 'Phool Bagh Park' centroid" },
  nana_rao_park: { id: "nana_rao_park", name: "Nana Rao Park", nameHi: "नाना राव पार्क", p: [1351, -206], source: "osm", note: "OSM park centroid" },
  green_park: { id: "green_park", name: "Green Park Stadium", nameHi: "ग्रीन पार्क स्टेडियम", p: [80, -1340], source: "osm", note: "OSM leisure=stadium centroid" },
  kanpur_central: { id: "kanpur_central", name: "Kanpur Central", nameHi: "कानपुर सेंट्रल", p: [423, 1797], source: "osm", note: "OSM railway=station node" },
  anwarganj: { id: "anwarganj", name: "Kanpur Anwarganj", nameHi: "कानपुर अनवरगंज", p: [-1883, 1576], source: "osm", note: "OSM railway=station node" },
  christ_church: { id: "christ_church", name: "Christ Church", nameHi: "क्राइस्ट चर्च", p: [639, -168], source: "osm", note: "OSM building" },
  lal_imli: { id: "lal_imli", name: "Lal Imli Mills", nameHi: "लाल इमली मिल", p: [-800, -800], source: "osm", note: "OSM building cluster 'Lal Imli Complex'" },
  anandeshwar: { id: "anandeshwar", name: "Baba Anandeshwar Temple", nameHi: "बाबा आनंदेश्वर मंदिर", p: [-400, -1942], source: "osm", note: "OSM place_of_worship (Parmat, Ganga bank)" },
  moti_jheel: { id: "moti_jheel", name: "Moti Jheel", nameHi: "मोती झील", p: [-3270, -820], source: "osm", note: "centre of the northern of the two mapped reservoirs, beside Kargil Park; position checked against Google Maps" },
  jheel_pier: { id: "jheel_pier", name: "Moti Jheel Boat Club", nameHi: "मोती झील बोट क्लब", p: [-3222, -747], source: "osm", note: "mapped pier on the east bank of the northern reservoir" },
  kargil_park: { id: "kargil_park", name: "Kargil Park", nameHi: "कारगिल पार्क", p: [-3285, -670], source: "osm", note: "OSM park around both reservoirs" },
  japani_garden: { id: "japani_garden", name: "Japani Garden", nameHi: "जापानी गार्डन", p: [-3022, -880], source: "osm", note: "OSM garden" },
  gumti: { id: "gumti", name: "Gumti No. 5", nameHi: "गुमटी नंबर पाँच", p: [-3100, 200], source: "osm", note: "cluster of mapped shops around Gumti Gurudwara" },
  rave_moti: { id: "rave_moti", name: "Rave@Moti", nameHi: "रेव मोती", p: [-4684, -1284], source: "osm", note: "OSM building footprint centroid" },
  zoo: { id: "zoo", name: "Kanpur Zoological Park", nameHi: "कानपुर प्राणी उद्यान", p: [-4633, -3379], source: "osm", note: "OSM tourism=zoo node" },
  ganga_barrage: { id: "ganga_barrage", name: "Ganga Barrage", nameHi: "गंगा बैराज", p: [-2821, -4460], source: "osm", note: "middle of the mapped barrage bridge" },
  atal_ghat: { id: "atal_ghat", name: "Atal Ghat", nameHi: "अटल घाट", p: [-2800, -3575], source: "osm", note: "OSM park polygon beside the barrage" },
  ghantaghar: { id: "ghantaghar", name: "Ghantaghar", nameHi: "घंटाघर", p: [299, 1348], source: "osm", note: "mapped outline just north of the Ghantaghar roundabout; position checked against Google Maps" },
  kem_hall: { id: "kem_hall", name: "Kanpur Sangrahalaya (KEM Hall)", nameHi: "कानपुर संग्रहालय", p: [1494, 348], source: "osm", note: "OSM building, Phool Bagh" },
  gurudwara_gumti: { id: "gurudwara_gumti", name: "Gumti Gurudwara", nameHi: "गुमटी गुरुद्वारा", p: [-2986, 85], source: "osm", note: "OSM place of worship" },
  jk_temple: { id: "jk_temple", name: "JK Temple", nameHi: "जे.के. मंदिर", p: [-4152, -396], source: "osm", note: "OSM building footprint centroid" },
  chunniganj: { id: "chunniganj", name: "Chunniganj", nameHi: "चुन्नीगंज", p: [-990, -784], source: "osm", note: "OSM metro station node" },
  nayaganj: { id: "nayaganj", name: "Nayaganj", nameHi: "नयागंज", p: [1246, 650], source: "osm", note: "OSM metro station node" },
};
/** Playable extent (metres across, centred on the origin). The mapped city runs from Geeta Nagar in the west to the Cantonment in the east. */
export const GEO_WORLD_SIZE = 11_400;
