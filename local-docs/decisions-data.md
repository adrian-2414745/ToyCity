# Decisions: data

Sources, licences, snapshot, attribution, exclusions. Research done 2027-01-01.

## Sources in use

| Need | Source | Licence | Rule |
|---|---|---|---|
| Buildings, roads, land use, water, parks, pitches, entrances, landmarks, furniture points | OSM, Overpass snapshot `data/osm.json` | ODbL | Primary source for all vector data |
| Tree positions and heights | Meta/WRI 1 m canopy height, tile `chm/120322103.tif` → `data/tree-peaks.json` | CC BY 4.0 | OSM has 0 trees |
| Sidewalks, curbs, grass, hedges, furniture placement | Rules | n/a | OSM tags too sparse |
| Terrain | Flat plane | n/a | Area is nearly flat; lake embankments are the main relief |
| Textures | Generated (Blender) and Poly Haven CC0 scans | own / CC0 | Photos are visual reference only |
| RC car | Own Blender model from `references/rc-car.png` | own | |
| Tree meshes | Sapling Tree Gen output with own textures | own output | See `decisions-vegetation.md` |

## Snapshot

- Raw Overpass JSON committed in the repo; the build reads only the snapshot. Reason: OSM edits drift.
- Fetch is manual (`pnpm run fetch`). Refresh only when a step needs new filters; after each refresh, compare element IDs and check old elements are unchanged.
- Refreshes so far: pass 2 (crossings, kerbs, parking), pass 3 (+entrance nodes, `man_made` water_tower/chimney/storage_tank), area extension (2,374 elements), road lines step (+furniture, signals, barriers, bus stops, platforms, nature, parking filters; 2,466 elements).
- If `building:part` count > 0, stop and report before generating (none so far).
- overpass-api.de refused TLS from this machine; `OVERPASS_URL=https://overpass.private.coffee/api/interpreter` works.

## Licences and attribution

- ODbL accepted: publish derived geometry (ODbL GeoJSON export) under ODbL, attribution in the app. Baked meshes and collision may count as a derived database. Game code and generated textures are not the database.
- In-app attribution: "© OpenStreetMap contributors"; Meta/WRI canopy (CC BY 4.0).
- Poly Haven (polyhaven.com), CC0, no attribution required; credited here: `asphalt_pit_lane` (roads), 2K jpg in `assets/textures/polyhaven/`.
- Mapillary images and map features are CC BY-SA 4.0: attribution plus share-alike on derived placement data; keep out of baked textures.
- Street View: browse manually as human reference only; do not store screenshots in the repo or assets.

## Excluded

- Google Photorealistic 3D Tiles, Street View data, Google/Bing/Esri imagery: terms forbid deriving models, caching, offline use and overlaying objects derived from them.
- Quaternius assets, including those listed as CC0 on Poly Pizza: Quaternius Asset License v1.0 (2026-08-28) bars redistributing assets as assets; a shipped web app may count. Conflict with the CC0 label unresolved, so excluded.
- Sapling Tree Gen bundled bark and leaf photos: redistribution is a licence question; use own textures.
- Copernicus EEA-10 DEM: restricted access.
- `osmtogeojson`: unmaintained, pulls vulnerable deps; own converter instead.
- ANCPI orthophoto as texture: no reuse licence found; view only.

## OSM coverage (2 × 2 km snapshot)

Gaps that drive rules:

- 0 `natural=tree`, `tree_row`, `wood`, `landuse=forest`, `scrub`, `grassland`, `barrier=hedge`.
- 0 `traffic_sign`, 0 `stop`; 6 `traffic_signals`, 4 `give_way` nodes.
- 0 `area:highway`, 0 `parking:*` street-side tags, few `sidewalk` tags; `kerb=*` only on crossing nodes (8, one `raised`).
- Furniture: 12 benches, 4 waste baskets, 3 street lamps, 13 bus stops, 12 gates, 6 lift gates, 1 bollard, 3 bumps; 31 masts (no height).
- Buildings: 1,432 footprints, `building:levels` 464, `height` 10, `roof:shape` 36, no colour or material tags. 86 entrance nodes.
- 97 crossings, 59 without `crossing:markings`. `lanes` on 90% of non-service road length.
- Rail: tram 4.9 km, rail and yard 6.6 km, metro M1 in tunnel 3.3 km; not fetched.

## Meta/WRI canopy

- Anonymous HTTPS on `dataforgood-fb-data.s3.amazonaws.com/forests/v1/alsgedi_global_v6_float/`. Tile `chm/120322103.tif` covers the whole bbox: 177 MB GeoTIFF, EPSG:3857, uint8 metres, 0.85 m on the ground, stripped (no tiles, no overviews), so download it whole once.
- Imagery 2019-02-19: leaf-off winter, max 17 m. Heights look low against real lindens and chestnuts, so tree height = peak × 1.3 (guess, no ground check). About 20% of peaks fall on building footprints (false positives or overhang).
- Licence CC BY 4.0 taken from the AWS registry page, not re-fetched.

## Research worth revisiting

| Source | What | Status |
|---|---|---|
| ANCPI MNT terrain | 2 m (some listings 0.5 m) DTM, OGL-ROU-1.0 reported | Tile, resolution, datum and licence text unverified. Only source with urban-scale terrain. Copernicus GLO-30 (30 m DSM) too coarse |
| Urban Atlas 2021 + Street Tree Layer | Land use; tree patches ≥ 500 m², width ≥ 10 m | Bucharest file `CLMS_UA_STL_S2021_V005ha_RO001L1_BUCURESTI_03035_V01_R02_20251121` exists; needs a free CDSE or CLMS account. Adds nothing the canopy map lacks |
| ESA WorldCover 2021 | 10 m land cover, CC BY 4.0 | Coarse vegetation fallback |
| Overture Maps | +43 small outbuildings (Microsoft/Esri), 129 POIs (OSM ~50) | Buildings ODbL; Places CDLA-Permissive-2.0 / Apache-2.0. Microsoft footprint licence mismatch (README CDLA, Overture ODbL) |
| TPBI GTFS | Bucharest transit, routes 162 and 163 in the bbox | `https://gtfs.tpbi.ro/regional/BUCHAREST-REGION.zip`; "Open Data Usage Terms" (read fully before shipping). For buses, if traffic is ever added |
| Mapillary map features | Lamps, poles, benches, signs detected from imagery | Needs a free client token from the user; CC BY-SA 4.0; bbox coverage unverified |
| PMB green space register | Municipal trees and green parcels | No reuse licence found; stale (2011), no download endpoint |
| Wikimedia Commons | Lake photos; `Category:Crângași, Bucharest`, `Category:Giulești, Bucharest` | Thin; per-file licences; reference only |
| KartaView | Street photos | None in the bbox |
| Sketchfab | Generic CC BY panel blocs | Shape reference only; real footprints vary, so blocs are extruded from OSM |
