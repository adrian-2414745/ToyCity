# Vector data, 3D models, street imagery, assets, tooling: 1 km² Crângași, Bucharest

Date: 2027-01-01. Research only, no code written. Scope revised mid-task: toy RC car game, textures will be generated (AI/procedural), so ground-level geometry and reference imagery get the weight; texture libraries are reduced to a short note.

"Verified" = I ran the query or fetched the page today. "Unverified" = could not test (token needed, JS-only page, search-result snippet only).

---

## 1. Area summary

- BBox: lat 44.450489–44.459473, lon 26.031813–26.044399 = 1000 m × 993 m = 0.993 km².
- Place: **Crângași / Giulești, Sector 6, Bucharest**. Confirmed from OSM street names in the bbox: Calea Crângași, Bulevardul Constructorilor, Calea Giulești, Str. Nucșoara, Str. Locotenent Saidac Gheorghe, Str. Mehadia, Str. Rușețu, Str. George Vâlsan, Str. Vintilă Mihăilescu, Aleea Lacul Morii.
- **West edge:** east shore of **Lacul Morii** (lake polygon centre is at lon 26.0277, outside the bbox; only the shore, a 2.15 km tartan running track, an embankment and sparse shrubbery are inside). Commons/Wikidata: Q1148231.
- **Core:** 60 blocks of flats (communist-era "blocuri", named "Bl. 37", "Bl. G14", etc., most built 1970–1989, 5/9/10/11 floors), with playgrounds, 7 five-a-side pitches, a dog park, a pump track, a bandstand and Parcul Crângași (south edge).
- **North:** industrial strip: ICEM–Grantmetal platform (Wikidata Q12729485), SCTA Giulești, a 110/10 kV Enel substation (Stația Crângași), a **chimney**, a **water storage tank**, and a **water tower** (centre-west, lat 44.45568 lon 26.03967).
- **South-east:** **Auchan Crângași** (Bd. Constructorilor 16A, 1 floor, retail), Mega Image, Profi, Pepco, car dealers/service (Asko: Mazda, Honda), 3 heat exchanger stations ("Punct termic"). 19 telecom masts (rooftop).
- **Nothing rail-bound inside the bbox** (verified, 0 railway nodes/ways). Just outside: tram tracks on the north edge (lat ~44.4596, Calea Giulești side), tram 41 south of the bbox (lat ~44.447), Metro M1 in tunnel to the east (Crângași station 44.452, 26.047, Wikipedia geosearch), and the mainline rail yard north-east (lon > 26.046).
- Bus routes in the bbox: 162, 163 (OSM route relations, TPBI network). 2 bus stops.
- Notable Wikipedia/Wikidata items near the bbox are all outside it: Crângași metro (0.78 km), Rapid-Giulești stadium (1.49 km), Calvinist cemetery (1.23 km). No major landmark inside. The identity of the place is blocs + Lacul Morii + Auchan + industrial strip.

---

## 2. OSM coverage numbers (Overpass, verified 2027-01-01, bbox above)

OSM base timestamp in the response: 2027-01-01T15:15Z.

### Buildings (136 total)

| Item | Count | % of 136 |
|---|---|---|
| `building=*` ways/relations | 136 | |
| total footprint area (Overture geometry of the same 136) | 148,581 m² (median 600 m²) | 15% of bbox |
| `building=apartments` | 60 | 44% |
| `building=industrial` | 37 | |
| `building=yes` | 31 | |
| school 2, retail 2, commercial 2, garage 1, static_caravan 1 | 8 | |
| `building:levels` | **95** | 70% |
| – apartments with levels | 58 of 60 | 97% |
| – industrial with levels | 21 of 37 | |
| – `yes` with levels | 10 of 31 | |
| apartment levels | 5 (31), 9 (11), 10 (6), 11 (8), 13 (1), 15 (1) | |
| `building:levels:underground=1` | 36 | |
| `height` | **2** (8 m, 10 m) | 1.5% |
| `roof:shape` | **1** (hipped, school) | 0.7% |
| `roof:levels` | 2 | |
| `roof:colour`, `building:colour`, `building:material`, `roof:material` | **0** | 0% |
| `start_date` | 44 (1970–1989 mostly) | 32% |
| `building:flats` | 39 | |
| `name` (nearly all "Bl. xx") | 68 | 50% |
| `addr:street` / `addr:housenumber` / `addr:postcode` | 69 / 65 / 61 | ~50% |
| `building:part` | 0 | |
| multipolygon relations | 1 (non-building) | |

Reading: footprints and floor counts are good for blocs. Heights, roof, colour are empty. Derive: height ≈ levels × 3 m (+ roof), roof default flat for blocs (by type), colour/materials from imagery reference (blocs: pastel plaster/paint over precast panel; to be confirmed visually).

### Roads and paths (136 highway ways, 22.9 km)

| Class | Ways | Length (m) |
|---|---|---|
| service | 84 (alley 9, parking_aisle 5, driveway 1, unspecified 69) | 9,667 |
| footway | 23 (2 `footway=crossing`, 1 `footway=sidewalk`) | 3,047 |
| tertiary | 8 (+1 tertiary_link) | 3,707 (+10) |
| pedestrian | 1 | 2,225 (one long way) |
| cycleway | 3 | 2,218 |
| residential | 10 | 1,826 |
| path 3, steps 3 | 6 | 198 |

| Tag | Count | Note |
|---|---|---|
| `lanes` | 50 of 136 | all tertiary/residential = 2; service: 28 = 2, 2 = 1 |
| `width` | **1** | |
| `surface` | 127 | 114 asphalt, paving_stones 3, concrete 3, gravel 2, dirt 2 |
| `oneway` | 21 | |
| `maxspeed` | 57 | `RO:urban` 38, 30, 50, 10, 5 |
| `lit` | 2 on highways (8 on all ways) | |
| `sidewalk=*` on roads | **2** (Str. Vintilă Mihăilescu both, Aleea Lacul Morii left) | |
| `cycleway=*` on roads | 0 | |
| `parking:lane` | 0 | |
| `bridge` | 0 | |
| `tunnel` | 1 (footway underpass, layer -1, lat 44.4534 lon 26.0398) | |

### Ground-level detail for the RC car (this is where OSM is thin)

| Feature | Count | Note |
|---|---|---|
| `area:highway=*` (carriageway/sidewalk polygons) | **0** | |
| sidewalks as separate `footway=sidewalk` ways | **1** | |
| `barrier=kerb` / kerb lines | **0** | |
| `kerb=*` on crossing nodes | 7 (lowered 5, flush 1, no 1; of 17 crossings) | |
| `highway=crossing` nodes | 17 (plus 2 `footway=crossing` ways) | 6 with `tactile_paving=no` |
| `highway=traffic_signals` | 0 | |
| `traffic_calming` (bumps) | 0 | |
| `highway=street_lamp` / `man_made=street_lamp` | **0** | |
| `natural=tree` nodes | **0** | also 0 `tree_row`, 0 `natural=wood`, 0 hedges |
| `natural=shrubbery` | 1 polygon (sparse, at the lake shore) | |
| `landuse=grass/forest` | 0 | only 1 `leisure=park` (Parcul Crângași), `landuse=residential` (1, outside) |
| `barrier=fence` | 3 ways (2 school, 1 substation) | |
| `barrier=gate` | 1 node | |
| `barrier=bollard`, `wall`, `hedge`, `retaining_wall`, `guard_rail` | 0 | |
| `amenity=bench` | 2 | |
| `amenity=waste_basket` | 1 | |
| `amenity=bicycle_parking` | 3 nodes + 1 way | |
| `amenity=drinking_water` | 7 | |
| `amenity=parking` | 6 ways (5 + 1 surface); `parking_entrance` 3 nodes; no `parking_space` | |
| `entrance=*` | **53** (yes 30, staircase 20, main 2, garage 1) | good for door placement on blocs |
| `highway=bus_stop` | 2 (+ 2 stop_position) | |
| `advertising=column` | 1 | |
| `man_made=mast` (communication) | 19 | no height |
| `power=pole/tower/line` | 0 (3 substations, 4 incl. heat exchanger stations) | |
| `railway=*` | **0** (bbox); `tram` 0 | tram/metro/rail lie just outside, see §1 |
| `leisure=playground` | 7 | |
| `leisure=pitch` | 7 (6 artificial turf, football) | |
| `leisure=track` | 1 (running track, 2.15 km, tartan) | |
| `natural=water` | 1 (Lacul Morii), `waterway=river` 1 (Dâmbovița, at the lake's west, off-centre) | |
| `man_made=water_tower` 1, `chimney` 1, `storage_tank` 1, `embankment` 1 | | landmarks for interaction |
| Shops/amenities (POI) | ~50 nodes/ways (supermarkets 4, convenience 4, car_repair 9, vet 2, cafe/pub/restaurant 3...) | |

### What this means

- **Buildings: good enough for footprints and floors.** Roofs/colours/heights need defaults + imagery reference.
- **Roads: centrelines with lane count and surface are good.** Width must be derived (Streets GL uses lanes × 3 m, 4 m for single lane, verified in `RoadBuilder`/`OSMPolylineQualifierFactory.ts`).
- **Sidewalks, kerbs, lamps, trees, fences, bollards, parking bays are almost absent.** They must be generated procedurally (sidewalks as offset bands around carriageways, plus rules per road class) and placed from other sources (see §8), or hand-placed.
- Buildings have 53 entrance nodes, useful for placing doors and collision gaps.

Queries (reproducible, run against `https://overpass-api.de/api/interpreter`, `[out:json][timeout:60]`): `way["building"](bbox)` with `out tags center`; `way["highway"](bbox)` with `out tags geom`; `node(bbox)` with `out tags`; `way(bbox)` with `out tags center`; `way["area:highway"]`; `node["natural"~"tree|shrub|scrub|wood"]`; kerbs; leisure/landuse/natural ways; railway.

---

## 3. Vector map data sources

| Source | URL | Contains | Quality in bbox | License / public redistribution | Access | Format | Effort |
|---|---|---|---|---|---|---|---|
| **OpenStreetMap** (Overpass) | https://overpass-api.de/api/interpreter | buildings, roads, POIs, landuse, entrances | see §2 (verified) | ODbL. Attribution required. Share-alike applies to a **derived database**; a baked mesh file of OSM footprints may count as one (see gaps). Redistribution in a public app allowed with attribution. https://www.openstreetmap.org/copyright | HTTP POST, small queries, or Geofabrik extract | JSON/XML/PBF | Low |
| **Overture Maps** 2026-12-16.0 | https://docs.overturemaps.org | buildings, places, transportation, base (OSM-derived plus MS, Esri, TomTom, Foursquare...) | Buildings: **179** vs OSM 136 (OSM 136 + Microsoft ML 36 + Esri 7). Extra 43 are tiny (Microsoft 36: 2,738 m² total, median 27 m²; Esri 7: 1,196 m²) = sheds/garages. `height` on only 2, `num_floors` 95 (same as OSM), roof/colour/material 0, `building_part` 0. Transportation: 151 segments (145 OSM + 6 TomTom), `road_surface` on 126, `width_rules` on 1. Infrastructure 77 nodes (same as OSM). Places: 129 (vs ~50 in OSM). All verified by parquet query on S3 (pyarrow, anonymous). | Buildings/Transportation/Base: ODbL (OSM-derived). Places: CDLA-Permissive-2.0 (Meta, Microsoft...), Foursquare part Apache-2.0. https://docs.overturemaps.org/attribution/ | S3 `s3://overturemaps-us-west-2/release/2026-12-16.0/`, `overturemaps-py` CLI (MIT) | GeoParquet | Low–Medium |
| Microsoft Global ML Building Footprints | https://github.com/microsoft/GlobalMLBuildingFootprints | ML footprints from imagery, height for some regions | Redundant: the 36 Microsoft polygons in Overture are small extras (median 27 m²). Height coverage for Romania not checked. | README says CDLA-Permissive-2.0; Overture's page lists it as ODbL (mismatch, check before shipping). Redistribution OK per either | Download by quadkey (dataset-links.csv) | GeoJSON lines / csv.gz | Low |
| Google Open Buildings 2.5D | https://sites.research.google/gr/open-buildings/ | footprints + height (raster) | **Not available**: covers Africa, South Asia, South-East Asia, Latin America/Caribbean only (verified from the page). | n/a | n/a | n/a | n/a |
| Esri Community Maps | inside Overture | 7 footprints in bbox | see Overture | CC BY 4.0 | via Overture | | |
| Romanian cadastre / gov data | other agent | | | | | | |

**Recommended:** OSM via Overpass (primary), Overture as a second check (adds 43 minor outbuildings, TomTom segments, more POIs).

---

## 4. Existing 3D buildings and models

| Source | URL | What | Fit | License / terms | Effort |
|---|---|---|---|---|---|
| OSM2World | https://github.com/tordanik/OSM2World (osm2world.org) | Java CLI/library + **web ES-module**; exports glTF/glb, OBJ, 3D Tiles. Repo active (push 2027-01-01), MIT. Default style textures from ambientCG (CC0) + OSM wiki PD. | Best one-shot OSM → 3D mesh. Web build converts OSM JSON to triangle meshes client side (docs say best for smaller data sets; 1 km² ≈ fine). Can place 3D models (glTF) and supports community models. | MIT code; output derives from OSM (ODbL); style/textures PD/CC0 | Low |
| Streets GL | https://github.com/StrandedKitty/streets-gl (branch `dev`) | WebGL2 OSM 3D renderer (own engine, not three.js). Geometry generators are TypeScript and reusable: `src/lib/road-graph/*` (road graph + intersection polygons), `tile3d/builders/RoadBuilder.ts`, sidewalk/cycleway generated from tags (sidewalk 2 m, cycleway 2 m, footway 2 m default, road width = lanes × 3 m, single lane 4 m). | Best reference for **road/intersection/sidewalk meshing**. Live site streets.gl is a demo only. Last push 2025-08-21. | MIT | Medium to port |
| blosm / blender-osm | https://github.com/vvoovv/blosm , https://prochitecture.gumroad.com/l/blender-osm | Blender add-on: OSM buildings, roads, terrain, Google 3D Tiles import. Free tier + paid premium (price not verified; a search snippet says $49; "enter zero to get it free"). Source branch `release`, license not shown on GitHub API (unverified). | Good for hand-tuning in Blender, export glb. | OSM data ODbL; Google tiles come under Google terms (see below) | Medium |
| BlenderGIS | https://github.com/domlysz/BlenderGIS | Blender add-on: OSM import, DEM, georeferenced imagery. GPL-3.0, 10k stars, push 2025-12-20. | Terrain/basemaps into Blender. OSM building import is basic. | GPL add-on; outputs not encumbered by GPL | Medium |
| OSM Buildings | https://osmbuildings.org , https://github.com/OSMBuildings/OSMBuildings | Viewer/service, repo last push 2021 | Not useful, stale | unclear | n/a |
| F4map | https://f4map.com | Proprietary OSM 3D viewer | Reference look only. No data export. | proprietary | n/a |
| **Google Photorealistic 3D Tiles** | https://developers.google.com/maps/documentation/tile/3d-tiles | Photogrammetry mesh tiles | **Not usable as the game model.** Map Tiles API policies (verified, fetched today): no pre-fetch/cache/store except as allowed by Service terms; **"Don't create content based on Google Maps Content ... build 3D or terrain models"**; no offline use; no machine interpretation (so no extracting collision meshes); attribution logo + per-tile copyright string required; you must not overlay own objects that are "derived by hand or machine from Photorealistic 3D Tiles". Streaming live as a backdrop is allowed only with a billed API key. Bucharest coverage not checked (unverified). | Google Maps Platform ToS; 3d-tiles-renderer is Apache-2.0 and supports it | High risk, no |
| Cesium ion | https://cesium.com/platform/cesium-ion/pricing/ | Hosting/streaming of 3D Tiles, Google tiles access | Community plan: "Evaluation only, individual use only", 1,000 Google tile root requests / month, 10 GB storage. Commercial $149/month ($1,788/year). Not needed for this project. | Cesium ToS + Google terms apply | Skip |
| NASA-AMMOS 3DTilesRendererJS | https://github.com/NASA-AMMOS/3DTilesRendererJS | three.js (also Babylon/PlayCanvas/r3f) 3D Tiles renderer, plugins for TMS/XYZ/WMS/WMTS, GeoJSON, vector tiles (PMTiles/MVT), quantized mesh, Google/Cesium ion | Only needed if we produce 3D Tiles (OSM2World can). For 1 km² a single glb is simpler. Apache-2.0, push 2026-12-31, 2.6k stars | Apache-2.0 | Low |
| Sketchfab | https://sketchfab.com (API `api.sketchfab.com/v3/search`, no auth, verified) | see below | | per model | |

### Sketchfab models near this place (searched today; downloadable only)

- Searches for Crângași, Giulești, Rapid stadium, Calea Giulești, Lacul Morii area returned **nothing** relevant except **"Novum Residence Lacul Morii 2"** (CC BY, 52,648 faces, https://sketchfab.com/3d-models/none-2b4489234c134161a1b11c8084828257). Location within the bbox is **unverified** (the Novum Residence is probably not inside the bbox; check).
- No landmark models exist in the bbox. The area has no distinctive single landmark, so this does not matter much.
- Generic communist-block models that fit Romanian/Eastern bloc look (all downloadable; check each for quality before use):
  - "Romanian / Russian Soviet Block [NO ROOF]", CC BY, 1,192 faces, https://sketchfab.com/3d-models/none-551c7699fbf34e5ab0cee83a895168a1
  - "Soviet Panel Building", CC BY, 2,836 faces, https://sketchfab.com/3d-models/none-54501c691e25441ca2894f3c15227a1b
  - "panelka", CC BY, 8,632 faces, https://sketchfab.com/3d-models/none-8878634b8c1a4691b2513437b1afc049
  - "[FREE] Panel Building", CC BY, 15,344 faces, https://sketchfab.com/3d-models/none-8b8574d54d954ebc8b0e1080f925a6f0
  - "Soviet Panel Apartment Block", CC BY, 83,460 faces (too heavy), https://sketchfab.com/3d-models/none-dcb907f2986b4b0c80a5f6606eaed576
  - "Soviet Panelki — Voxel Style", CC BY, 8,044 faces
  - "1Lg-600A (lite) USSR panel house from Leningrad", CC BY-SA, 1,646 faces (share-alike: avoid)
  - "Soviet building (хрущёвка)", "Free Standard" license (not CC; Sketchfab's own terms; skip)
- Use case: **shape/proportion reference**. The 60 real blocs have different footprints and heights (5/9/10/11 floors), so procedural extrusion from OSM footprints fits better than placing generic models. CC BY needs attribution in the app credits.
- CC0 on Sketchfab is sparse (searched: tree, bench, lamp, car...). Only "Street Bench – Free Low Poly" (CC0, 1,692 faces) and a chimney (CC0, 1,248 faces) came up. Use Kenney/Quaternius/Poly Haven instead.

### Wikimedia Commons photos (reference only)

- Geosearch (API, verified): within 1 km of the centre only ~6 distinct relevant files, all at the lake: "Lacul Morii, Crângași – panoramio (1–4)" (202 m from centre), "Lacul Morii 5.jpg", "Lacul Morii apus de soare 2.jpg", "Lake Morii, Bucharest.jpg", plus some Flickr uploads (Brînzei) at 236 m. Rest of the 50 results are unrelated microscope images geotagged at one point.
- Commons categories near: "Category:Giulești, Bucharest" (637 m), "Category:Crângași, Bucharest" (965 m), "Category:Crângași Station, Bucharest Metro". Browse these for bloc photos (Commons is CC BY/CC BY-SA/CC0 per file; check each file's licence page).
- Photogrammetry from Commons is not feasible (too few, unstructured). Use as colour/facade reference only.

---

## 5. Street-level imagery (reference only)

| Source | URL | Coverage in bbox | License | Access | Notes |
|---|---|---|---|---|---|
| **Mapillary** | https://www.mapillary.com | **Unverified** (API needs a client token: https://www.mapillary.com/dashboard/developers). Bucharest is well covered generally (unverified claim). | All images CC BY-SA (https://help.mapillary.com/hc/en-us/articles/115001770409-Licensing). Attribution + share-alike. OK for reference. Keep out of baked textures. | Graph API (`graph.mapillary.com`), bbox image search; **vector tiles of detected map features** (points: e.g. `object--fire-hydrant`, `object--bench`, traffic signs) at `tiles.mapillary.com/maps/vtp/mly_map_feature_*`. Tile zoom 14 only. | The map-feature points (poles, benches, lights, signs) could fill the OSM gaps in §2. Attributes: `value`, `first_seen_at`. **Unverified for this bbox.** |
| KartaView | https://kartaview.org , API `https://api.kartaview.org/2.0/photo/` (no auth, verified) | **None found**: 0 photos within 500 m of centre and within 400 m of each of 4 quadrant points. Sanity check: same API returns photos at central Bucharest and at Crângași metro (44.452, 26.047, 780 m east). Those are 2016 images flagged `BLURRED`. | CC BY-SA (per KartaView; not re-verified) | REST | Not useful for this bbox |
| Google Street View | https://developers.google.com/maps/documentation/streetview | Coverage exists in Bucharest generally (unverified in bbox). | Policies (fetched): no caching/storage beyond ToS, no derivative content, "construct a location index from Street View" forbidden; prints restricted; attribution. | Static API / Tiles API, billed | **Do not use as data.** Manually browsing Street View to see how blocs look is fine (human reference). Don't store screenshots in repo or assets. |
| Wikimedia Commons | see §4 | thin | per file | API | Reference only |

**Recommendation:** Browse street views manually as visual reference. Query Mapillary map-feature tiles if a free client token is acceptable (user needs to create one), to get lamp/pole/bench positions. Attribution text: "Mapillary, CC BY-SA".

---

## 6. Generic asset libraries (CC0/free); short, since textures will be generated

| Library | URL | License (verified) | Relevant content | Notes |
|---|---|---|---|---|
| Kenney | https://kenney.nl/assets | CC0. Confirmed on pages for City Kit (Suburban, 40 assets), City Kit (Commercial, 50), City Kit (Roads, 90, updated 2026-10-10), **Car Kit** (45 assets, v3.1 2026-04), Nature Kit (330 assets). Also City Kit (Industrial) listed. | Low-poly cars, roads, simple buildings, trees | Stylised low-poly. Good for a toy-car look and for performance. glb/fbx/obj in the packs. No Eastern-bloc blocs. |
| Quaternius | https://quaternius.com | Quaternius Asset License v1.0 (2026-08-28): free for personal/educational/commercial, no credit required, **can't redistribute assets as assets** (https://quaternius.com/license.html). A public web app that ships the glb files may count as redistribution; read full terms. | "Downtown City MegaKit" (modular city, urban, facade, sidewalk, intersections), "Stylized Nature MegaKit" (trees, bushes, birch, pine), others | Not CC0; check terms before shipping raw assets. |
| Poly Haven | https://polyhaven.com/license | CC0 (verified). API `https://api.polyhaven.com/assets?t=models` returned 522 models. | Relevant: `fire_hydrant`, `metal_trash_can`, `modular_chainlink_fence`, `modular_electricity_poles`, `modular_street_seating`, `planter_box_01-03`, `painted_wooden_bench`, shrubs (`shrub_01-04`), `fir_tree_01`, `pine_tree_01`, `jacaranda_tree`, `covered_car`. Heavy and photoreal; need decimating. | Good for hero props. |
| ambientCG | https://docs.ambientcg.com/license/ | CC0 (verified) | 3D/PBR materials; "Facade021A–025B", asphalt, paving, concrete. API `https://ambientcg.com/api/v2/full_json` works. | Only if generated textures aren't enough. |
| Sketchfab | see §4 | per model, mostly CC BY; CC0 sparse | Blocs for reference; tree/car/lamp CC0 hits are sparse | Low priority. |

Eastern European/communist-era blocs: only Sketchfab (CC BY) hits listed in §4, no packaged CC0 kit found. Given the 60 bloc footprints are in OSM, extrude + generate facade textures (window grids, panel seams, balconies, stair-tower entrances at the `entrance=staircase` nodes) instead of using a model.

---

## 7. Tooling pipeline options

All coordinates: pick local ENU/tangent plane at the centre (44.454981, 26.038106), metres, Y up. For sanity checks against Romanian sources use **EPSG:3844 (Stereo 70)**; for web-standard tooling **UTM 35N (EPSG:32635)** or Web Mercator. At 1 km scale a local ENU (or a simple equirectangular around the centre with cos(lat) scale, error < 0.1 m) is enough. `proj4js` and `pyproj` both support 3844 and 32635.

| Option | How | Pros | Cons |
|---|---|---|---|
| **A. OSM2World** (CLI or web module) | Overpass JSON → OSM2World → glb/OBJ or meshes in the browser | One step to buildings, roads, water, trees, barriers; MIT; PBR styles; supports glTF custom models; has web build; active | Output looks generic; limited control over sidewalks/kerbs when OSM lacks tags (it will not invent sidewalks, unverified); Java for CLI; web build is "recently introduced, may change"; unknown effect on collision-friendly geometry (you'd split meshes by material name). Export for the RC car needs separate collision proxies. |
| **B. Custom TypeScript generator (three.js)** | Overpass/Overture → earcut/poly-extrude → buildings, carriageway strips via offset curves, sidewalk bands, kerb meshes, instanced trees/lamps; roads from a road graph like Streets GL | Full control of ground-level geometry, collision proxies (simple boxes/polylines), LOD, instancing; no Java dependency. Uses `earcut` (mapbox), `three` | Most work; need to write intersection polygons (Streets GL `road-graph/` is a good MIT reference). |
| **C. Blender + blosm/BlenderGIS** | Import OSM → hand-fix → export glb | Hand tuning, baking AO; fine for one-off 1 km² | GUI step not reproducible in code; blosm premium tier; glb size; poor for collisions unless you model them |
| D. Vector tiles → extrusion (PMTiles/MVT + `3d-tiles-renderer` vector plugin, `geo-three`, MapLibre) | Tile OSM and render GeoJSON/MVT overlay in three | Fast for large area maps | Overkill for 1 km²; gives flat polygons and extrusions, not road surface detail. `geo-three` (MIT, push 2026-04-05) is a tile map for three, mostly terrain/imagery. |
| E. 3D Tiles via `3d-tiles-renderer` | OSM2World → 3D Tiles → renderer | LOD/streaming | Not needed at this size |
| F. Photogrammetry/photorealistic (Google) | | | Forbidden by Google terms (see §4) |

**Road/sidewalk meshing approaches (for the RC car):**

1. **Tag-driven (Streets GL style):** carriageway width = `width` tag, else `lanes` × 3 m (4 m for one lane); sidewalks only where `sidewalk=*` set (2 m); footway width 2 m; cycleway 2 m. With this bbox, sidewalk tags exist on only 2 roads, so the default would draw roads without pavements.
2. **Heuristic generation (recommended for this area):** add sidewalks by rule on `tertiary/residential` roads and along bloc frontages (1.5–2 m band + 0.15 m kerb step), none on `service` alleys unless adjacent to footways; use building footprints to clip sidewalks; place crossings at `highway=crossing` nodes (17) with 5 lowered kerbs.
3. **`area:highway` polygons:** 0 in this bbox; OSM2World and Simple Street Area mapping would use them if present, so nothing to read.
4. **Collision-friendly geometry:** buildings as extruded footprints (box/convex decomposition per footprint), sidewalks as raised slabs (kerb height 0.12–0.15 m), roads flat, fences/barriers as thin boxes, trees as capsules/cylinders (trunk only), lamps/poles as thin cylinders. Keep a separate low-poly collision mesh set; do not reuse render meshes. Libraries: `three-mesh-bvh` for raycasts, Rapier (`@dimforge/rapier3d`) or cannon-es for physics. (Not checked for versions here.)
5. **Heights:** terrain/DEM is from the other agent; Bucharest is flat here (lake embankment is the main relief).

**Tool verification table:**

| Tool | Version/date checked | License | Link |
|---|---|---|---|
| OSM2World | GitHub push 2027-01-01, 917 stars; docs mention 0.4.0 and 0.5.0-SNAPSHOT | MIT | https://github.com/tordanik/OSM2World |
| Streets GL | push 2025-08-21, 1147 stars | MIT | https://github.com/StrandedKitty/streets-gl |
| 3DTilesRendererJS | push 2026-12-31 | Apache-2.0 | https://github.com/NASA-AMMOS/3DTilesRendererJS |
| three-geospatial | push 2026-05-27, 1895 stars (clouds/atmosphere for three + 3DTilesRendererJS) | MIT | https://github.com/takram-design-engineering/three-geospatial |
| geo-three | push 2026-04-05 | MIT | https://github.com/tentone/geo-three |
| BlenderGIS | push 2025-12-20 | GPL-3.0 | https://github.com/domlysz/BlenderGIS |
| blosm | push 2026-12-30 | not shown | https://github.com/vvoovv/blosm |
| overturemaps-py | push 2026-12-30 | MIT | https://github.com/OvertureMaps/overturemaps-py |
| PMTiles | push 2026-12-21 | NOASSERTION shown | https://github.com/protomaps/PMTiles |
| iTowns | push 2026-12-15 | NOASSERTION shown | https://github.com/iTowns/itowns |

---

## 8. Other context data

| Data | Source | Coverage / notes | License | Access |
|---|---|---|---|---|
| Public transport GTFS | **TPBI** https://gtfs.tpbi.ro/regional (STB, Metrorex, STV, STCM, Regio; 201 routes) | Latest build 30 Dec 2026, 9.24 MB, version 134, services from 2026-10-07 (page verified). Direct zip: `https://gtfs.tpbi.ro/regional/BUCHAREST-REGION.zip` (HEAD 200, 9.7 MB). STB only: `https://gtfs.tpbi.ro/STB.zip`. | "Open Data Usage Terms": free use, no written agreement, "as is" (page text, truncated; read full terms before shipping) | HTTP download, plus GTFS-Realtime (page lists RT producer). Transitland mirror: https://www.transit.land/feeds/f-tpbi~ro |
| Bus routes in bbox | OSM | 162 (Gara de Nord ↔ Giulești Sârbi), 163 (Giulești Sârbi ↔ Vasile Pârvan). 2 bus stops. | ODbL | Overpass |
| POIs | OSM (~50) and Overture Places (129 in the bbox, e.g. Auchan, Pepco, Dr. Max, many car services) | Overture adds small businesses with categories | OSM ODbL; Overture Places CDLA-Permissive-2.0 / Apache-2.0 | Overpass, S3 |
| Addresses | OSM (72 with city, 69 with street) | Postcodes from Poșta Română (OGL v1.0) on some | ODbL | Overpass |
| Bloc names ("Bl. 37"...), construction year, flat counts | OSM (`name`, `start_date` 44, `building:flats` 39) | Good for interactive info labels ("Bl. 37, built 1970, 60 flats") | ODbL | Overpass |
| Trees (for placement) | OSM has **0**. Options: (a) **Meta/WRI 1 m canopy height map** on AWS (CC BY 4.0, https://registry.opendata.aws/dataforgood-fb-forests/, Maxar 2016 source imagery, verified page) to place trees by local maxima; (b) imagery-based detection (other agent); (c) **Registrul Spațiilor Verzi** (Primăria București green space register with mapped trees: https://www.pmb.ro/orasul/harti/static/registrul-spa-iilor-verzi and https://registrulspatiilorverzi.ro/; reuse/download terms **unverified**) | | see each | tiles / web map |
| Lamp posts, poles, benches | Mapillary map-feature tiles (token needed) | unverified | CC BY-SA | §5 |
| Historical | OSM `start_date`; Wikipedia ro "Crângași", "Lacul Morii" (Lacul Morii built 1986–87 per general knowledge, unverified); Commons categories | | CC BY-SA | |
| Sun position | `suncalc` (npm) or three.js `Sky` + manual date/time; local tz Europe/Bucharest | trivial | MIT | |
| Weather | Open-Meteo (no key, https://open-meteo.com) | not tested | CC BY 4.0 (stated on their site, unverified) | REST |

---

## 9. Recommended primary source per category

| Category | Primary | Why |
|---|---|---|
| Building footprints, floors, addresses, names, construction year | **OSM via Overpass** | 136 footprints, 70% have levels (97% for blocs), 60 named blocs |
| Extra small buildings | Overture (+43 tiny outbuildings) | Cheap extra; optional |
| Road centrelines, class, lanes, surface | **OSM** | lanes on 50 of 136, surface 127 of 136 |
| Road width, sidewalks, kerbs | **Derived by rules** (Streets GL defaults + custom sidewalk generator) | Tags almost absent (1 width, 2 sidewalks, 0 kerb lines, 0 area:highway) |
| Trees | **Meta/WRI canopy height** (or other agent's imagery) + procedural; OSM has 0 | only option with data; accuracy unverified |
| Street furniture | **Mapillary map features** (if token) + rules (lamps every ~30 m along roads, bins/benches at bus stops/playgrounds); OSM has 2 benches, 1 bin, 0 lamps | |
| 3D building model source | **Procedural extrusion in three.js (option B)**, OSM2World (A) as quick baseline | Google tiles are forbidden for this use; Sketchfab has no local models |
| Generic props / vehicles | **Kenney (CC0)** for toy look; Poly Haven CC0 for hero props | licence clear, low-poly |
| Street-level reference | Manual Street View browsing + Mapillary (CC BY-SA) + Commons | 0 KartaView coverage; Commons thin |
| Transit | TPBI GTFS | official, current |

---

## 10. Suggested pipeline, simplest working version first

**V1 (simplest that works):**
1. One Overpass query (buildings, highway, leisure, landuse, natural, barrier, entrance, amenity, man_made) for the bbox; save raw JSON in repo. (One file, ~300 KB.)
2. Project to local metres (centre 44.454981, 26.038106).
3. Generate with OSM2World web module or CLI → glb (A) **or** write the small generator (B): extruded buildings (height = levels × 3 m, default 3 m when missing), asphalt strips for roads (width = lanes × 3 m), flat polygons for pitches/playgrounds/water/park, default sidewalks 2 m along tertiary/residential.
4. three.js scene: flat ground, generated materials, RC car with box collision against extruded footprints and simple road edges.
5. Credits line: "© OpenStreetMap contributors (ODbL)".

**Optional, not included in V1:**
- Procedural sidewalks/kerbs with clipping against building footprints and crossings.
- Trees from the canopy height map; lamps/bins/benches by rules.
- Mapillary map-feature tiles for real furniture positions.
- Overture 43 extra outbuildings and places for POI labels.
- Bloc facade generator using `entrance=staircase` nodes and generated panel textures.
- Kenney/Poly Haven props, cars (traffic), playground equipment.
- GTFS-based bus routes 162/163 with moving buses; sun position by time of day.
- 3D Tiles export for LOD (unneeded at this size).
- Physics with Rapier, BVH for car–world contact.

---

## 11. Gaps and risks

1. **Ground-level detail missing in OSM** (sidewalks, kerbs, lamps, trees, bollards, parking bays). The game's feel depends on these; all must be generated or hand-placed. Biggest effort item.
2. **Building roofs/heights/colours missing** (2 heights, 1 roof shape, 0 colours). Use defaults per type; verify against imagery/Street View by eye.
3. **ODbL share-alike:** baked meshes/collision data derived from OSM may count as a derived database to be offered under ODbL; the game code and generated textures are not the database. Needs a decision. Attribution is mandatory. Not legal advice.
4. **Google 3D Tiles/Street View/Maps data:** do not ingest, trace, derive geometry from or cache. Manual viewing for orientation only.
5. **Quaternius asset licence** (v1.0, 2026-08-28) forbids redistributing assets as assets; a shipped web app may be treated as redistribution. Check before use. Kenney, Poly Haven, ambientCG are CC0, so safe.
6. **Microsoft footprint licence mismatch** (README: CDLA-Permissive-2.0; Overture page: ODbL). Only matters if we use those 36 polygons.
7. **Mapillary coverage unverified**; needs user-supplied token. KartaView has none in bbox.
8. **Overpass data drift:** OSM edits may change the data after our snapshot; save the raw JSON snapshot in the repo.
9. **OSM2World web module is new and "may change"**; pin the snapshot URL/version or vendor the module.
10. **Lake and river edges:** only the eastern shore of Lacul Morii is in the bbox; the "Dâmbovița" river way is at lat 44.45152 lon 26.0270, outside the bbox. Decide what to show at the western border (water plane + embankment).
11. Railway/tram/metro absent inside the bbox; adding tram lines from just outside would be an artistic choice.
12. Overture `building` data has no advantage over OSM here beyond tiny extras; do not spend time on it.

---

## 12. Open questions for the user

1. Is the area exactly this bbox, with hard edges (invisible walls) or should the car see context beyond (tram on the north, lake to the west)?
2. Is a Mapillary client token OK to create (free), to get furniture points? (Or skip and use rules.)
3. Look: stylised low-poly (Kenney-like) or realistic generated textures on real proportions? This decides whether Quaternius/Poly Haven props are used at all.
4. ODbL: OK to publish the derived geometry (footprints, roads) under ODbL alongside the app? Otherwise we need a more careful separation.
5. Should the game include traffic/pedestrians (needs vehicles, paths from OSM, possibly GTFS)?
6. Confirm the centre point: 44.454981, 26.038106 falls on the bloc cluster just east of the running track; is this the intended focus?

---

### Source list (fetched/verified today)

- Overpass API: https://overpass-api.de/api/interpreter (all counts in §2)
- Overture release notes: https://docs.overturemaps.org/blog/2026/12/16/release-notes ; attribution: https://docs.overturemaps.org/attribution/ ; S3: `s3://overturemaps-us-west-2/release/2026-12-16.0/`
- Google Map Tiles policies: https://developers.google.com/maps/documentation/tile/policies
- Cesium ion pricing: https://cesium.com/platform/cesium-ion/pricing/ ; Google tiles FAQ: https://cesium.com/learn/google-photorealistic-3d-tiles-with-cesium-ion-faq/
- 3DTilesRendererJS: https://github.com/NASA-AMMOS/3DTilesRendererJS
- OSM2World: https://github.com/tordanik/OSM2World , https://osm2world.org/docs/library-web , https://osm2world.org/docs/
- Streets GL: https://github.com/StrandedKitty/streets-gl (files `src/lib/tile-processing/tile3d/builders/RoadBuilder.ts`, `.../qualifiers/factories/osm/OSMPolylineQualifierFactory.ts`)
- Microsoft footprints: https://github.com/microsoft/GlobalMLBuildingFootprints ; Google Open Buildings: https://sites.research.google/gr/open-buildings/
- Mapillary API docs: https://www.mapillary.com/developer/api-documentation ; licence: https://help.mapillary.com/hc/en-us/articles/115001770409-Licensing
- KartaView API: https://api.kartaview.org/2.0/photo/
- Poly Haven: https://polyhaven.com/license ; API https://api.polyhaven.com/assets
- ambientCG: https://docs.ambientcg.com/license/
- Kenney: https://kenney.nl/assets , https://kenney.nl/support
- Quaternius: https://quaternius.com/license.html
- Sketchfab API: https://api.sketchfab.com/v3/search
- Commons geosearch API: https://commons.wikimedia.org/w/api.php
- TPBI GTFS: https://gtfs.tpbi.ro/regional ; Transitland: https://www.transit.land/feeds/f-tpbi~ro
- Meta/WRI canopy height: https://registry.opendata.aws/dataforgood-fb-forests/
- PMB green space register: https://www.pmb.ro/orasul/harti/static/registrul-spa-iilor-verzi (from search result, page not fetched)
