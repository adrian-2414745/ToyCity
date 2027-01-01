# Details survey: road lines, grass, trees, street furniture

Date: 2027-01-01. Scope: the current 2 × 2 km bbox (`pipeline/src/project.ts`: S 44.445989, W 26.025531, N 44.463973, E 26.050681; projected rect ±1000.86 × ±999.16 m). Inputs: `detail-passes.md` (passes 4–6), `data-plan.md`, `buildings-osm-models.md` §8, `area-extension/plan.md`, `pipeline/src/{roads,generate,fetch,geometry,osm}.ts`, `pipeline/out/world.geometry.geojson` (last `pnpm world` output), `game/src/{main,world}.ts`.

Method: live Overpass (2027-01-01 20:27Z; `overpass-api.de`, later `overpass.private.coffee` after the main server refused TLS from this IP), compared with `data/osm.json`. Areas computed with shapely from the geometry export; canopy read from the Meta/WRI COG. Scripts and downloads are in the session scratch folder, not the repo. Frame reference: 66 draw calls, ~2.5M triangles, 100 fps (RTX 4070); sun shadow box 60 × 60 m (`SHADOW_EXTENT = 30`), casters `facade_`, `roofs`, `bridges`.

## 1. Key counts

| Item | Live OSM | `data/osm.json` | Note |
|---|---|---|---|
| Highway ways | 689 | 689, tags identical | all highway tags already in the snapshot |
| Roads with `lanes` (excl. service) | 26.4 of 29.4 km (90%) | same | `lanes=2` 237 ways, `1` 22, `3` 8, `4` 7 |
| `oneway=yes` | 118 ways | same | dual carriageways: primary 15, secondary 28 ways |
| `turn:lanes*` | 4 ways (324 m) | same | |
| `lane_markings=no` | 15 ways (1.9 km) | same | residential 10, tertiary_link 3 |
| `divider`, `placement`, `change:lanes`, `width:lanes` | 0 | 0 | |
| `highway=crossing` | 97 | 97, tags identical | see §2 |
| `highway=traffic_signals` / `give_way` / `stop` | 6 / 4 / 0 | 0 / 0 / 0 | not in fetch filter |
| `traffic_sign=*` | 0 | 0 | |
| `traffic_calming=bump` | 3 | 0 | |
| `parking:*` street-side tags (any form) | 0 | 0 | |
| `amenity=parking` | 13 ways (18,180 m²) + 1 node | 13 ways | 5 surface, 5 underground nodes |
| `natural=tree` / `tree_row` / `wood` / `landuse=forest` | 0 / 0 / 0 / 0 | 0 | |
| `natural=scrub` / `grassland` / `barrier=hedge` | 0 / 0 / 0 | 0 | `natural=heath` 1, `natural=shrubbery` 1 relation (not in snapshot) |
| `leisure=park` / `garden` / `landuse=grass` | 6 (198,337 m²) / 0 / 1 (21 m²) | same | `landuse=meadow` 1 (90,543 m²), `flowerbed` 1 (91 m²) |
| `leisure=playground` / `pitch` | 12 ways + 2 nodes / 22 | 12 / 22 | |
| `area:highway` | 0 | 0 | |
| `amenity=bench` | 12 nodes (11 with backrest) | 0 | + `bench=yes` on 6 stop nodes, 5 platform ways |
| `amenity=waste_basket` | 4 | 0 | |
| `highway=street_lamp` / `man_made=street_lamp` | 3 / 0 | 0 | `lit=yes` on 42 ways, `lit=no` 13 |
| `highway=bus_stop` / `public_transport=platform` | 13 / 13 nodes + 8 ways | 0 | 20 `stop_position` |
| `barrier=*` | nodes: gate 12, lift_gate 6, block 1, bollard 1; ways: fence 11, wall 6, retaining_wall 1 | 0 | |
| `man_made` poles/masts | mast 31 nodes, tower 1 node + 1 way | towers/chimney only | `power=pole` 1, `power=tower` 1 |
| Open ground, no green tag | 1.47 km² (37% of the rect) | | §3 |
| Canopy ≥ 3 m (Meta/WRI, Feb 2019) | 0.37 km² | | ~5,300 tree peaks on open ground, §4 |

The snapshot holds every highway tag and the 97 crossings. It lacks all point furniture, `natural=*` other than water, `barrier=*`, bus stops and signals, because `fetch.ts` does not ask for them (§9, decision D1).

## 2. Road lines and crossing stripes

### Crossings (97 nodes)

| `crossing` | `crossing:markings` | Count |
|---|---|---|
| uncontrolled | none | 34 |
| uncontrolled | yes | 33 |
| uncontrolled | zebra | 5 |
| traffic_signals | none | 19 |
| marked | yes / none | 1 / 1 |
| none | none | 4 |

Road type at the node: residential 32, tertiary 29, secondary 15, service 9, primary 6, primary_link 4, secondary_link 1, none 1. The 22 `footway=crossing` ways give the crossing axis (`roads.ts` already uses them for ramps); other nodes use the road normal.

In OSM `crossing=uncontrolled` means marked without lights. In Romania all urban crossings are painted zebras, so all 97 can get stripes (rule). Only the 38 nodes with `crossing:markings` state it in data.

### Line types

| Line | From data | Needs rules | Length (estimate) |
|---|---|---|---|
| Centre line | two-way roads (`oneway` absent/no) with `lanes ≥ 2` or no `lanes`; skip `lane_markings=no` | solid vs dashed (rule: solid on primary/secondary, dashed elsewhere); service roads none | 13.4 km on 99 ways |
| Lane lines | `lanes` on oneway ways (n − 1 lines), `lanes=4` two-way (1 per side) | dash pattern (e.g. 3 m dash / 6 m gap), lane width = `halfWidth` / lanes | 13.5 km |
| Edge lines | none | on primary/secondary only (rule) | 15.3 km (both sides) |
| Stop lines | 6 `traffic_signals` nodes + 19 signal crossings; 4 `give_way` nodes | position (rule: 1–2 m before the crossing or junction), side from `direction` (absent) or both approaches | ~50 lines |
| Give-way / junction lines | 4 `give_way` nodes | minor-road approach at junctions with a higher class road (rule) | optional |
| Turn arrows | 4 ways with `turn:lanes` | arrow placement (rule: 20 m before the way end) | 4 ways |
| Zebra stripes | 97 nodes | stripe width 0.5 m, gap 0.5 m, length 4 m (unverified RO values), across `2 × halfWidth` | ~97 × 8–14 stripes |

Lines on the 18 elevated ways need the deck height from `bridges.ts`; the 24 tram level crossings on Calea Giulești run in the asphalt (tram not rendered).

### Recommended method

1. Simplest: one `markings` mesh in generate: thin quads offset from each road centreline (`pathOf` + `halfWidth`), clipped to `asphaltRoad` so lines stop at junction polygons, plus zebra rectangles at crossing nodes (reuse `axis`/`rectangle` from `roads.ts`). White, unlit-looking material, y = roadY + 0.005, no collision, `castShadow` off.
2. Later: stop lines, arrows, worn-paint texture, decal atlas.

Cost: ~42 km of lines at 2 triangles per segment, dashes ~1,500 quads, stripes ~1,100 quads: about 15–30k triangles, +1 draw call (no shadow pass). Z-fighting: use polygonOffset or y + 5 mm (check at 0.05 m camera near plane).

## 3. Grass around buildings

Tags: `landuse=grass` 21 m², `leisure=garden` 0, `natural=grassland/scrub` 0, `area:highway` 0; `surface` on non-highway ways only on sports areas (artificial_turf 10, tartan 13, clay 5). Today `generate.ts` draws `parks` (park, garden, grass minus pitches and water) at y 0.01 and leaves the rest as grey `ground` at y 0.

Open ground = rect − (roads, parking, cycleways, sidewalks, footways, crossing ramps, bridges, underpass, buildings from the geometry export) − water − pitches/playgrounds:

| Part | m² |
|---|---|
| Rect | 4,000,077 |
| Hard surfaces + buildings | 887,804 |
| Water | 1,456,434 |
| Pitches + playgrounds | 20,607 |
| **Open ground** | **1,637,085** |
| – inside park/grass polygons (green today) | 171,822 |
| – **no green tag** | **1,465,263** |
| – of which in `landuse=residential` | 926,476 |
| – in `landuse=meadow` (not drawn today) | 88,760 |
| – in industrial / commercial / retail / railway | 78,542 / 24,168 / 4,885 / 32,492 |
| – in no landuse polygon (lake shore, river banks, school grounds) | ~310,000 |
| Untagged open within 30 m / 15 m of apartment/residential buildings | 502,728 / 371,136 |

The open ground is 490 pieces; 232 over 200 m² hold 99.6% of it; slivers under 20 m² total 390 m². 1.15 km² survives a 1.5 m inward erosion. Vertex count 26.7k, so a flat mesh is ~30k triangles.

### Proposed rule

1. Simplest: grass = open ground that lies inside `landuse=residential`, `leisure=park`, `landuse=meadow` or `landuse=grass`, or inside no landuse polygon; bare ground (current grey) inside industrial, commercial, retail and railway. ≈ 1.50 km² grass. Same Clipper difference as `parkShapes`, one more `flatMesh`, reuse the `parks` material or a new baked `grass` PBR set (pass 2 bake). +0–1 draw call, ~30k triangles.
2. Later: 0.3–0.5 m dirt border along curbs and building plinths, worn paths, grass blade cards near the camera.

## 4. Trees: data

OSM: 0 trees, 0 tree rows, 0 woods, 0 forests (verified live).

### Meta/WRI 1 m canopy height (checked)

- Access: anonymous HTTPS works (`https://dataforgood-fb-data.s3.amazonaws.com/forests/v1/alsgedi_global_v6_float/...`, S3 listing open).
- Tile: quadkey zoom 9, the bbox is fully inside `chm/120322103.tif` (176.8 MB). Also `metadata/120322103.geojson` (acquisition dates), `msk/` cloud masks, `tiles.geojson`.
- Format: GeoTIFF, EPSG:3857, uint8 metres, 65,536² px, 1.194 m Mercator pixel = **0.85 m on the ground** here, deflate, stripped (not tiled), no overviews. A windowed read over HTTP still worked: 2,348 × 2,344 px in one quick rasterio `/vsicurl/` call.
- Licence: CC BY 4.0 (registry page, per `buildings-osm-models.md` §8; not re-fetched).
- Imagery date over the whole bbox: **2019-02-19** (leaf-off winter). Max height 17 m; Bucharest lindens and chestnuts are often taller, so heights look low (unverified against ground truth).

Results in the bbox:

| Measure | Value |
|---|---|
| Pixels ≥ 1 / 3 / 5 / 10 m | 20.8% / 9.1% / 4.0% / 0.2% |
| Canopy ≥ 3 m | 0.366 km², of which 0.077 km² over building footprints |
| Local maxima, 6 m window, ≥ 4 m | 7,251: 1,410 on buildings (false positives or overhang), 313 over roads/parking, 151 over sidewalks, **5,336 on open ground** (1,028 in parks, 2,152 within 30 m of blocs) |
| Local maxima, 6 m window, ≥ 6 m | 3,417 (2,500 on open ground) |
| Local maxima, 4 m window, ≥ 4 m | 13,741 (10,053 on open ground) |
| Shrub-height maxima, 4 m window, 2–4 m | 16,384 (10,575 on open ground) |

Tree count depends on the peak window; 6 m / ≥ 4 m gives a plausible ~5,300 + ~460 street trees over pavement.

### Urban Atlas Street Tree Layer 2021

- Exists for Bucharest: `CLMS_UA_STL_S2021_V005ha_RO001L1_BUCURESTI_03035_V01_R02_20251121` (FlatGeobuf, 1.47 MB zip, 7.7 MB in CDSE), release 2025-11, reference years 2020–2021.
- Content: tree patches ≥ 500 m², minimum width 10 m, over artificial surfaces only. No single trees.
- Access: CDSE (EODATA S3, OData, Browser) or the CLMS portal; both need a free account. Not downloaded.
- Licence: Copernicus full, free and open; credit the source, state modifications, no EU endorsement implied.
- Use: at best a check on CHM patches; adds nothing the CHM does not give.

### Recommended placement

1. Simplest: CHM peaks (6 m window, ≥ 4 m) on open ground and pavement, dropped if inside a building or on asphalt centre; position from the peak, crown radius from the region ≥ 50% of peak height, height = max(peak, 6 m) × 1.3 (leaf-off correction, guess). Species by rule: street-side (within 6 m of a road) → linden/plane/maple mix; bloc yards → mixed; parks → mixed + poplar/birch. ~5,800 trees.
2. Rule-only alternative (no CHM): trees every 8–12 m along residential/tertiary sidewalks and random in bloc yards with Poisson-disc spacing. Simpler code, but loses the real layout.
3. Later: bushes from the 2–4 m peaks (~10k; thin by half), hedges by rule.

Collision: trunk cylinders (r 0.15–0.3 m) as thin boxes in `blocking` or Rapier cylinders: ~5,800 × 12 triangles if merged into `collision.bin`.

## 5. Procedural vegetation (offline only)

### Generators checked

| Option | Status (checked 2027-01-01) | Headless | Licence | Verdict |
|---|---|---|---|---|
| **Sapling Tree Gen** (Weber-Penn) | Not bundled with Blender 5.2 (`addons_core` has none). Extension `sapling_tree_gen` 1.3.4 on extensions.blender.org, `blender_version_min = 5.2.0`; 29 presets incl. acer, small_maple, lombardy_poplar, silver_birch, white_birch, quaking_aspen, weeping_willow, cambridge_oak, black_oak | **Yes, tested.** Installed into a scratch `BLENDER_USER_RESOURCES` with `blender -b --factory-startup --command extension install-file -r user_default --enable sapling.zip`, then `addon_utils.enable("bl_ext.user_default.sapling_tree_gen")` and `bpy.ops.curve.tree_add(preset=..., preset_pending=True, do_update=True)`. 0.1–0.8 s per tree; glTF export worked (acer 7.1 MB) | GPL-3.0 (code). Bundled bark JPGs and leaf PNGs are photos shipped under the add-on; redistributing them in `world.glb` is a licence question → use our own textures | **Recommended** |
| Blender Geometry Nodes tree by script | Possible (Curve to Mesh, Instance on Points, Distribute Points); Blender 5.2 ships no tree node asset (only essentials, hair, dynamics) | Yes (bpy) | own code | More work than Sapling; good for hedges and bushes |
| Own space colonization / L-system (TS or Python) | None in the repo | Yes | own code | Most control, most work; ~300–500 lines plus meshing |
| **ez-tree** (`@dgreenheck/ez-tree` 1.1.0, 2026-01-15, MIT, peer `three >= 0.167`, 2,006 stars) | Presets Ash / Aspen / Oak / Pine × Small / Medium / Large | **Node: works with a one-line `document` stub** (it loads inlined textures via `TextureLoader` at import). Oak Medium: 3,166 branch + 10,640 leaf triangles; Aspen Medium 5,088 + 2,112; 3–12 ms each. GLB export from Node not tested | MIT; inlined bark/leaf textures have no stated source | Lighter meshes out of the box; fewer species; not in Blender bake flow |
| Other extensions seen | Modular Tree 5.6.0 (native binaries), Space colonization tree generator 1.0.0, Easy Tree 1.0.1, IvyGen 0.1.5 (all GPL) | not tested | GPL | Alternatives if Sapling falls short |

Sapling preset meshes are heavy: acer 51,776 trunk + 30,808 leaf triangles (15,404 leaf cluster quads), 14 m tall, 14–18 m crown; silver_birch 82,832 + 236,988. A Decimate (collapse) modifier brought the acer trunk only to 18,934 (separate tube pieces). Lower `curveRes`, `levels`, `leaves`, `bevelRes` and use cluster leaves instead of decimation (not tested).

### Species and parameter sets (from general knowledge, unverified for these streets)

| Species (RO) | Sapling preset base | Height | Notes |
|---|---|---|---|
| Linden, *Tilia* (tei) | acer, rounder crown (`shape` 4 → 3/ellipsoid), leaf heart-shaped | 12–20 m | most common street tree |
| Horse chestnut, *Aesculus* (castan) | acer / cambridge_oak, broad dense crown, palmate leaf cluster | 12–18 m | parks, bloc yards |
| Norway maple, *Acer platanoides* (arțar) | acer / small_maple | 10–18 m | streets, yards |
| Plane, *Platanus* (platan) | cambridge_oak, wide, mottled bark | 15–25 m | boulevards |
| Black locust, *Robinia* (salcâm) | quaking_aspen, open sparse crown, small pinnate leaves | 10–18 m | yards, rail edges |
| Poplar, *Populus nigra* 'Italica' | lombardy_poplar | 20–30 m | lake shore, parks |
| Birch, *Betula* (mesteacăn) | silver_birch / white_birch, white bark | 10–18 m | yards |
| Hedge: privet *Ligustrum*, boxwood *Buxus* | GN box with leaf cards | 0.8–1.5 m | bloc fronts, parks |

Start with 4 species (linden, chestnut, maple, poplar) × 2 variants = 8 trees, plus 2 bushes and 1 hedge module.

### Leaves and textures

- Alpha-cutout cards (leaf clusters: 5–15 leaves per quad) vs leaf geometry: cards are far cheaper (2 triangles per cluster); geometry leaves only for hero close-ups. **Cards.**
- Textures: generated in Blender like passes 2 and 3: bark from noise/Voronoi baked to albedo/normal/ORM per species; leaf clusters drawn from procedural leaf outlines (curves or GN) rendered top-down to an RGBA atlas. One atlas for all species' bark + leaves lets one material serve all trees (alphaTest).

### Distance handling

- Near (< ~80 m): InstancedMesh per variant, ~3–6k triangles (trunk + main branches 1–2k, 500–1,500 leaf cards). Casts shadows (shadow box 60 × 60 m holds ~10–20 trees).
- Far: impostor. Simplest: two crossed quads (4 triangles) with a side-view bake per variant in the same atlas; later octahedral impostors. No shadow casting.
- Runtime: re-bucket instance matrices between near and far InstancedMeshes every ~0.5 s by distance to the car (5,800 distance checks: cheap). This is placement bookkeeping, not generation, so it fits decision 7. Random yaw 0–360°, scale 0.8–1.2, slight tint variation via instance colour.

Estimate (5,800 trees): near ~40–100 trees × 5k = 0.2–0.5M triangles, far ~5,700 × 4 = 23k; shadow pass adds ~20 near trees × 5k = 0.1M. Draw calls: 8 near (one shared atlas material) + 8 shadow + 1 far = ~17. Without LOD (all near at 5k) it would be ~29M triangles: not viable.

## 6. Street furniture

### OSM data (live; none in the snapshot)

See §1: benches 12, waste baskets 4, street lamps 3, traffic_signals 6, give_way 4, stop 0, traffic_sign 0, bus stops 13 (+13 platform nodes, 8 platform ways), gates 12, lift gates 6, bollard 1, block 1, fences 11, walls 6, masts 31, bumps 3, street-side parking tags 0.

### Mapillary (not queried)

Needs a free client token from a Mapillary developer app (not requested). Map features API gives points detected from imagery: street lights, poles, benches, trash cans, fire hydrants, manholes, traffic signs by class (e.g. regulatory stop, give way, pedestrian crossing, no parking), traffic lights. Would add real lamp and sign positions. Licence CC BY-SA 4.0: attribution plus share-alike on the derived placement data. Crângași coverage and accuracy unverified.

### Placement and counts

| Item | Simplest method | Estimated instances |
|---|---|---|
| Street lamps | Rule: every 30 m along residential/tertiary/secondary/primary centre lines (28.4 km), one side, offset to the sidewalk outer edge; both sides on primary/secondary; + 3 OSM | ~1,200 |
| Benches | OSM 12 + rule: 1 per bloc staircase entrance (85 OSM + 319 rule entrances exist in generate) + 4 per playground (14) | ~470 |
| Bins | OSM 4 + 1 per 2 benches + 1 per bus stop | ~250 |
| Road signs | Rule from data: pedestrian-crossing sign both sides at 78 unsignalled crossings; give-way at 4 nodes; bus stop sign at 13 stops | ~175 |
| Traffic lights | 6 `traffic_signals` nodes + 19 signal crossings, 2–4 heads each | ~75 |
| Parked cars | Rule: fill mapped parking polygons (18,180 m², ~25 m² per space, 70% full ≈ 500) + kerbside along 30% of residential/service frontage by blocs, one car per 6 m (≈ 700) | ~1,200 |
| Bollards, gates | OSM (2 + 18); fences/walls 17 ways: low priority | ~20 |

Cost (instanced, one shared prop atlas material, one InstancedMesh per model): lamps 1,200 × 300 = 0.36M, benches 470 × 400 = 0.19M, bins 250 × 250 = 0.06M, signs 250 × 100 = 0.03M, cars 1,200 × 1,200 = 1.4M triangles. Three.js culls an InstancedMesh only as a whole, so spread instances are always drawn. Cars are the problem: use ≤ 800-triangle cars, or split props into 250 m cells and hide cells beyond 250 m (~1/6 drawn → ~0.35M for all props). Draw calls: ~9 models + ~9 shadow = ~18 (cells: × visible cells).

Collision: lamps and sign poles as thin boxes (0.1 m), benches and cars as boxes, into `blocking` in `collision.bin`: ~3,400 × 12 = ~41k triangles.

## 7. Models (CC0 first)

Checked via Poly Haven API (`api.polyhaven.com/assets?t=models`, 522 models, CC0), Poly Pizza model pages (API needs a key: 401) and Kenney pages. Triangle counts: Poly Haven `polycount` field; Poly Pizza `Tris`.

| Need | Poly Haven (CC0) | Poly Pizza (CC0 only) | Kenney (CC0) |
|---|---|---|---|
| Trees | `jacaranda_tree` 312k, `island_tree_01..03` 1.8–4.8M, `tree_small_02` 4.7M, `fir_tree_01` 7.9M; shrubs `shrub_01..04` 17k–282k | Quaternius "Trees" 32,220, "Birch Trees" 27,158 (packs) | Nature Kit (330 assets) |
| Benches | `painted_wooden_bench` 630, `modular_street_seating` 25,156, `wooden_picnic_table` 10,210 | Quaternius "Bench" 376 | Furniture Kit (140) |
| Bins | `metal_trash_can` 13,960 | Quaternius "Trashcan Small" 260, "Trashcan" 380; CreativeTrio "Trash Bin" 238 | |
| Street lamps | `street_lamp_01` 30,610, `street_lamp_02` 20,338 | Kay Lousberg "Streetlight" 176; Quaternius "Street Light" 292/336, "Streetlight" 520/646 | City Kit Roads (90) |
| Signs, lights | none | CreativeTrio "Stop Sign Shield" 276; Quaternius "Traffic Light" 1,369, "Traffic Cone" 168 | City Kit Roads |
| Cars | `covered_car` 12,592 only | Kay Lousberg "Car Hatchback" 1,194, "Stationwagon" 1,234; Quaternius "Car" 2,102/2,274, "SUV" 2,444 | Car Kit (45, v3.1) |
| Other | `fire_hydrant` 86k, `concrete_road_barrier` 80k, `modular_chainlink_fence` 89k, `modular_electricity_poles` 200k, `planter_box_01..03` | "Hedge" 956, "Bush" 180–900 | |

Licence flags:
- Quaternius models show "CC0 1.0" on Poly Pizza, but Quaternius' own licence (v1.0, 2026-08-28) bars redistributing assets as assets (`data-plan.md` Excluded). CC0 grants are normally irrevocable, but the conflict is unresolved: **avoid Quaternius items** or check with the user.
- Poly Pizza mixes CC0 and CC-BY 3.0 (most "Poly by Google" items). Use its licence filter; CC-BY needs credit.
- Poly Haven photoreal props are 10–300× the triangle budget; usable only after Blender decimation and texture rebake.
- Sapling bundled textures: see §5.

Romanian / EU road signs:
- Wikimedia Commons: `Category:SVG road signs in Romania` and `Diagrams of ... road signs of Romania` (priority, prohibitory, mandatory, warning, information, additional). Licences vary per file: e.g. `RO Road Sign C40.svg`, `Romania road sign F05.svg` CC0; `RO road sign B02.svg` (Stop) CC BY-SA 3.0; `Prioritate.svg` CC BY-SA 4.0.
- Official design: SR 1848-1 (ASRO standard, paid and copyrighted text) and the traffic regulation annex (HG 1391/2006). Whether the sign designs are public domain under Law 8/1996 art. 9 is unverified.
- Simplest: draw the ~6 needed faces ourselves (pedestrian crossing, give way, stop, priority road, no parking, bus stop) as vector shapes in code or Blender, following the Vienna Convention shapes; Commons as reference only.

## 8. Frame budget

| Layer | Draw calls | Triangles per frame | Method |
|---|---|---|---|
| Today | 66 | ~2.5M | |
| Road lines + stripes | +1 | +15–30k | merged strip mesh, no shadow |
| Grass | +0–1 | +30k | flat mesh, baked grass PBR |
| Trees (5,800, near/far) | +~17 | +0.3–0.6M | InstancedMesh near + crossed-quad impostors |
| Furniture (~3,400 incl. 1,200 cars) | +~18 | +0.35M with 250 m cell culling; +2M without | InstancedMesh, shared atlas |
| **Total** | **~100–105** | **~3.2–3.5M** | |

At 2.44M triangles the user measured 10 ms; if triangle cost is roughly linear, ~3.5M ≈ 14 ms, still under 16.7 ms (estimate; alpha-tested leaf overdraw is extra).

## 9. User decisions

1. **D1. Snapshot refresh.** Extend `fetch.ts` with nodes `amenity=bench|waste_basket`, `highway=street_lamp|traffic_signals|give_way|stop|bus_stop`, `traffic_sign`, `public_transport=platform`, `barrier`, `natural`, `traffic_calming`, and ways `natural`, `barrier`.
   - A: refresh once before pass 4 with all these filters (recommended).
   - B: refresh per pass.
   - C: keep the snapshot and place all by rules.
2. **D2. Pass order.** The user's order (lines → grass → trees → furniture) differs from passes 4–6 (landscape → furniture → markings).
   - A: follow the user's order; renumber passes (recommended).
   - B: keep the pass numbers and only reorder the work.
3. **D3. Road lines scope.**
   - A: centre + lane lines + zebras only (recommended first).
   - B: A + edge lines + stop lines.
   - C: B + turn arrows and worn-paint decals.
4. **D4. Zebra on untagged crossings** (59 of 97 lack `crossing:markings`).
   - A: stripes on all 97 (Romanian practice) (recommended).
   - B: only on the 38 nodes tagged `yes`/`zebra`, plus signal crossings.
5. **D5. Grass extent.**
   - A: residential + park + meadow + no-landuse open ground; bare in industrial/commercial/retail/railway (~1.50 km²) (recommended).
   - B: only within 30 m of blocs plus parks (~0.67 km²).
   - C: all open ground (~1.64 km²).
6. **D6. Tree placement.**
   - A: Meta/WRI CHM peaks (6 m window, ≥ 4 m), ~5,800 trees (recommended).
   - B: rules only (sidewalk spacing + Poisson in yards).
   - C: CHM in yards/parks + rule street rows.
7. **D7. Tree generator.**
   - A: Sapling Tree Gen in headless Blender with own baked textures (recommended: tested, fits the Blender bake stage, many species presets).
   - B: ez-tree in Node (MIT, lighter, 4 species).
   - C: own space colonization in TS.
8. **D8. Species set.**
   - A: 4 species × 2 variants (linden, chestnut, maple, poplar) (recommended).
   - B: 2 species × 2 variants.
   - C: 7 species as in §5.
9. **D9. Tree distance handling.**
   - A: near mesh < 80 m + crossed-quad impostors, runtime re-bucketing (recommended).
   - B: near + mid LOD (~800 triangles) + impostor.
   - C: octahedral impostors.
10. **D10. Lamp and furniture placement.**
    - A: rules + the few OSM points (recommended now).
    - B: get a Mapillary token and use detected positions (CC BY-SA 4.0 share-alike on derived data).
11. **D11. Parked cars.**
    - A: parking polygons + kerbside by blocs, ~1,200, with 250 m cell culling (recommended).
    - B: parking polygons only (~500), no culling.
    - C: kerbside only on residential streets.
12. **D12. Prop models.**
    - A: Kenney / Poly Pizza CC0 low-poly (non-Quaternius), retextured to the realistic look in Blender (recommended).
    - B: Poly Haven photoreal props, decimated and rebaked in Blender.
    - C: model props procedurally in Blender (boxes and cylinders: lamps, bins, benches, sign poles).
13. **D13. Quaternius items listed as CC0 on Poly Pizza.**
    - A: exclude (recommended).
    - B: use the CC0 Poly Pizza copies.
14. **D14. Road sign faces.**
    - A: draw our own from Vienna Convention shapes (recommended).
    - B: Commons SVGs with CC0 only.
    - C: Commons SVGs including CC BY-SA (credit, share-alike).

## 10. Unverified

- Romanian marking dimensions (line widths, dash/gap, zebra stripe width 0.5 m, length 4 m) and the statement that all RO crossings are painted.
- CHM accuracy: leaf-off February 2019 imagery, max 17 m, 20% of peaks on building footprints; no ground check. Tree height correction × 1.3 is a guess.
- Meta/WRI licence CC BY 4.0 taken from the earlier research doc, not re-fetched.
- Urban Atlas STL Bucharest file not downloaded (needs CDSE or EU Login account).
- Sapling: leaf and bark texture licence; reducing presets to 3–6k triangles by parameters (not tested); glTF export checked only for size.
- ez-tree GLB export from Node; texture provenance.
- Kenney pack triangle counts (not shown on pages); whether Kenney City Kit Roads includes lamps and signs in the needed form.
- Poly Pizza `Tris` counts are as shown on model pages.
- Three.js 0.188 WebGPU: BatchedMesh per-instance culling as an alternative to cell splitting (not checked).
- Species list for Crângași streets (general knowledge; the PMB green space register was not checked).
- Mapillary coverage in the bbox.
- Frame time estimate assumes linear triangle cost.

## Optional, not included

- Bushes from 2–4 m CHM peaks (~10k, thin to ~5k) and hedges by rule along bloc fronts.
- Grass blade cards near the camera; dirt borders and worn paths.
- Octahedral impostors; wind animation in the vertex shader.
- Manholes, cracks, puddles (pass 6 remainder).
- Fences, walls and gates from the 17 OSM barrier ways and 20 nodes.
- Masts (31 nodes) as poles.
- Overture or PMB green register as a second tree source.
