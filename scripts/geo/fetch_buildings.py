#!/usr/bin/env python3
"""Real building outlines and real street widths for central Kanpur.

Source: Microsoft Global ML Building Footprints, traced from satellite imagery, licensed ODbL 1.0
(https://github.com/microsoft/GlobalMLBuildingFootprints). OpenStreetMap outlines (fetch_kanpur_osm.py) win where both exist.

1. Every outline inside the map is projected to the game's metres and simplified.
2. The open gap between the buildings on either side of a lane gives its real width, so old-city gullies come out narrow.
   Widths (w) and footpaths (pw) are written back into kanpur.json. Main roads keep the width of their class.
3. Outlines are cut back from carriageways, footpaths and tracks (satellite outlines can be a metre or two off).
4. The result is stored compactly in buildings.json: decimetre integers, [height, x, z, dx, dz, dx, dz, ...].

Run after fetch_kanpur_osm.py, in CI or on the Mac: pip install shapely && python3 scripts/geo/fetch_buildings.py
"""
import csv, gzip, io, json, math, re, time, urllib.request
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union
from fetch_kanpur_osm import BBOX, OUT as OSM, ROAD_WIDTH, ROOT, proj

LINKS = "https://minedbuildings.z5.web.core.windows.net/global-buildings/dataset-links.csv"
OUT = ROOT / "apps/web/public/geo/buildings.json"
AUDIT = ROOT / "docs/buildings_provenance.json"
FIRST = re.compile(r"\[\[\[\s*([\d.]+),\s*([\d.]+)")
NARROW = {"residential": 3.0, "living_street": 2.4, "service": 2.6, "unclassified": 3.6, "tertiary": 6.0} # least carriageway per class

def get(url, tries=4):
    for i in range(tries):
        try: return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "KanpurVerse-geo/1.1"}), timeout=300)
        except Exception as e: # noqa
            print("retry", url[-60:], e); time.sleep(6 * (i + 1))
    raise SystemExit("unreachable: " + url)

def quadkey(lat, lon, z=9):
    s = math.sin(math.radians(lat)); n = 1 << z; x = int((lon + 180) / 360 * n); y = int((0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)) * n)
    return "".join(str(((x >> i) & 1) + 2 * ((y >> i) & 1)) for i in range(z - 1, -1, -1))

def footprints():
    south, west, north, east = BBOX; keys = {quadkey(a, b) for a in (south, north) for b in (west, east)}
    rows = [r for r in csv.DictReader(io.TextIOWrapper(get(LINKS), "utf-8")) if r["QuadKey"] in keys]; print("tiles", keys, [(r["Location"], r["Size"]) for r in rows])
    if not rows: raise SystemExit("no footprint tile for " + str(keys))
    seen = 0
    for r in rows:
        with gzip.GzipFile(fileobj=get(r["Url"])) as f:
            for line in io.TextIOWrapper(f, "utf-8"):
                seen += 1; m = FIRST.search(line)
                if not m or not (west <= float(m[1]) <= east and south <= float(m[2]) <= north): continue
                j = json.loads(line); g = j.get("geometry", j)
                if g["type"] == "Polygon": yield [proj(lat, lon) for lon, lat, *_ in g["coordinates"][0]], float((j.get("properties") or {}).get("height", -1) or -1)
    print("outlines scanned", seen)

def clean(p):
    p = p if p.is_valid else p.buffer(0)
    return [q for q in (p.geoms if hasattr(p, "geoms") else [p]) if q.geom_type == "Polygon" and q.area >= 14]

def gaps(line, tree, shapes, reach=15.0):
    """Open width between buildings, sampled every 8 m along a street."""
    out = []; L = line.length; d = min(6.0, L / 2)
    while d <= L - min(6.0, L / 2) + 1e-6:
        a, b = line.interpolate(max(0, d - 1)), line.interpolate(min(L, d + 1)); dx, dz = b.x - a.x, b.y - a.y; n = math.hypot(dx, dz) or 1; nx, nz = -dz / n, dx / n; p = line.interpolate(d); side = []
        for s in (1, -1):
            ray = LineString([(p.x, p.y), (p.x + nx * s * reach, p.y + nz * s * reach)]); best = reach
            for i in tree.query(ray):
                hit = shapes[i].intersection(ray)
                if not hit.is_empty: best = min(best, hit.distance(Point(p.x, p.y)))
            side.append(best)
        out.append(side); d += 8.0
    return out

def main():
    geo = json.loads(OSM.read_text(encoding="utf-8")); osm = [q for b in geo["buildings"] if len(b["pts"]) >= 4 for q in clean(Polygon(b["pts"]))]; osm_tree = STRtree(osm)
    # OpenStreetMap's polygon named "Ganga" is the whole flood plain, villages included; the water itself is two unnamed polygons, below and above the barrage
    plain, channel = {82296648, 755182407, 428778330}, {10406006, 148465258}
    geo["water"] = [{**w, "name": "Ganga", "river": True} if w["id"] in channel else w for w in geo["water"] if w["id"] not in plain]
    geo["water"].sort(key=lambda w: w["id"] != 10406006)  # the river past the ghats comes first
    rivers = [q for w in geo["water"] if len(w["pts"]) >= 4 and w.get("name") == "Ganga" for q in clean(Polygon(w["pts"]))]
    shapes, heights, total, doubled = [], [], 0, 0
    for pts, h in footprints():
        total += 1
        for q in clean(Polygon(pts).simplify(0.6)) if len(pts) >= 4 else []:
            if any(osm[i].intersection(q).area > 0.25 * min(q.area, osm[i].area) for i in osm_tree.query(q)): doubled += 1; continue
            if any(r.contains(q.centroid) for r in rivers): continue
            shapes.append(q); heights.append(h)
    print("in the map", total, "already in OSM", doubled, "kept", len(shapes))

    # real street widths from the gap between buildings
    every = shapes + osm; tree = STRtree(every); narrowed = 0
    for r in geo["roads"]:
        full = float(ROAD_WIDTH.get(r["cls"], 7)); r["w"] = full; r["pw"] = 0 if r["cls"] == "service" else 2.2
        if r["cls"] not in NARROW or len(r["pts"]) < 2: continue
        line = LineString(r["pts"])
        if line.length < 8: continue
        side = gaps(line, tree, every); half = sorted(min(a, b) for a, b in side); room = 2 * half[len(half) // 3]
        if room >= full + 4.4: continue
        w = max(NARROW[r["cls"]], min(full, room - (2.4 if room > 8 else 1.0))); r["w"] = round(w, 1); r["pw"] = round(max(0.0 if r["cls"] == "service" else 0.35, min(2.2, (room - w) / 2)), 2); narrowed += 1
    ways = [LineString(r["pts"]).buffer(r["w"] / 2 + min(r["pw"], 1.2) + 0.15, cap_style="flat") for r in geo["roads"] if len(r["pts"]) > 1] + [LineString(r["pts"]).buffer(2.4 * r.get("tracks", 1) + 0.6, cap_style="flat") for r in geo["rails"] if len(r["pts"]) > 1]
    way_tree = STRtree(ways); rows, cut = [], 0
    for q, h in zip(shapes, heights):
        near = [ways[i] for i in way_tree.query(q) if ways[i].intersects(q)]
        parts = clean(q.difference(unary_union(near)).simplify(0.4)) if near else [q]; cut += bool(near)
        for p in parts:
            if p.area < 0.3 * q.area and p.area < 30: continue
            ring = [(round(x * 10), round(z * 10)) for x, z in p.exterior.coords[:-1]]; ring = [c for i, c in enumerate(ring) if c != ring[i - 1]]
            if len(ring) < 3: continue
            row = [round(h * 10) if h > 0 else 0, *ring[0]]
            for (ax, az), (bx, bz) in zip(ring, ring[1:]): row += [bx - ax, bz - az]
            rows.append(row)
    rows.sort(key=lambda r: (r[1] // 2500, r[2] // 2500))
    OUT.write_text(json.dumps({"source": "Microsoft Global ML Building Footprints, ODbL 1.0", "unit": "dm", "b": rows}, separators=(",", ":")), encoding="utf-8"); OSM.write_text(json.dumps(geo, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    lanes = sorted(r["w"] for r in geo["roads"] if r["cls"] == "residential"); audit = {"fetchedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "source": LINKS, "license": "ODbL 1.0", "outlines": len(rows), "withHeight": sum(1 for r in rows if r[0]), "alsoInOsm": doubled, "cutBackFromStreets": cut, "streetsNarrowed": narrowed, "laneWidth": {"p10": lanes[len(lanes) // 10], "median": lanes[len(lanes) // 2], "p90": lanes[len(lanes) * 9 // 10]}, "kB": OUT.stat().st_size // 1024}
    AUDIT.write_text(json.dumps(audit, indent=1), encoding="utf-8"); print(json.dumps(audit))

if __name__ == "__main__": main()
