# Area extension plan: 1 × 1 km → 2 × 2 km

Date: 2027-01-01. Status: decisions made (see Decisions); implemented 2027-01-01, results in `../progress.md`. Inputs: [data plan](../2027-01-01-3d-data-sources/data-plan.md), [detail passes](../2027-01-01-3d-data-sources/detail-passes.md), [env check](../2027-01-01-3d-data-sources/env-check.md), [pass 1](../2027-01-01-pass-1/spec.md), [pass 2](../2027-01-01-pass-2/spec.md) and [pass 3](../2027-01-01-pass-3/spec.md) specs, code in `pipeline/src` and `game/src` (pass 3 mid-change).

## New bbox

Each edge moves out 500 m, measured in the existing tmerc projection (`pipeline/src/project.ts`) and converted back to degrees.

| | Current | New | Change |
|---|---|---|---|
| South | 44.450489 | **44.445989** | −0.004500° |
| North | 44.459473 | **44.463973** | +0.004500° |
| West | 26.031813 | **26.025531** | −0.006282° |
| East | 26.044399 | **26.050681** | +0.006282° |
| Projected rect (x, north) | ±500.86 × ±499.16 m | ±1000.86 × ±999.16 m | |
| Size | 1001.7 × 998.3 m (1.0 km²) | 2001.7 × 1998.3 m (4.0 km²) | |

The centre (44.454981, 26.038106) and projection stay the same. Existing coordinates and the start position do not move. `geometry.ts:7-10` builds the clip rect from the edge midpoints, so the lat/lon corners differ from the rect by about 0.3 m, as they do now.

## 1. What is in the new area

Overpass, 2027-01-01. I ran the `fetch.ts` query (same filters) on both bboxes, plus an `out tags center` query for railway, man_made, leisure, natural, waterway, bridge, tunnel and landuse. The results are in a scratch folder outside the repo. Way counts include every way that intersects the bbox. Lengths count only segments with at least one end inside the bbox (so this method gives 16.6 km for the current highways; the research doc's full-way total is 22.9 km).

| Feature | Current 1 km² | New 4 km² | × |
|---|---|---|---|
| Snapshot (`fetch.ts` query) | 368 elements, 331 KB | 2,374 elements (2 relations), 1.91 MB | 5.8 |
| Buildings | 136 | 1,432 | 10.5 |
| – yes / apartments / house+detached+semidetached+residential / industrial | 31 / 60 / 0 / 37 | 898 / 239 / 205 / 52 | |
| – other | school 2, retail 2, commercial 2, garage 1, static_caravan 1 | commercial 13, school 6, retail 4, garage 4, construction 2, church, kindergarten, dormitory, public, roof, kiosk, shed, stable, static_caravan | |
| – `building=yes` median footprint | | 111 m² (376 under 100 m²: garages, sheds) | |
| Footprint area | 149,331 m² | 490,887 m² | 3.3 |
| Apartment facade area (perimeter × height) | 208,000 m² | 777,000 m² | 3.7 |
| Other facade area | 63,000 m² | 281,000 m² | 4.5 |
| Apartments ≥ 9 levels | 27 | 108 | 4.0 |
| `building:levels` / `height` / `roof:shape` | 95 / 2 / 1 | 464 / 10 / 36 (skillion 15, hipped 9, gabled 8) | |
| `building:part` | 0 | 0 | |
| Highway ways / length | 136 / 16.6 km | 689 / 78.1 km | 4.7 |
| – service / residential / footway | 8.3 / 1.2 / 1.9 km | 25.1 / 16.3 / 12.9 km | |
| – tertiary / secondary / primary (+links) | 2.6 / 0 / 0 km | 6.7 / 4.6+0.1 / 2.8+0.8 km | |
| – oneway primary/secondary ways | 0 | 43 (dual carriageways) | |
| – named major roads | | Calea Giulești, Calea Crângași, Șos. Virtuții, Splaiul Independenței, Podul Ciurel, Pasajul Ciurel | |
| – other | | proposed 1.4 km, track 0.8 km, elevator 1 | |
| Bridges (highway) | 0 | 14 ways, layer 1–2, all at the Ciurel interchange on the south edge, except one footway bridge (Aleea Lacul Morii, north-west) | new |
| Layer > 0 without bridge tag | 0 | 4 (Ciurel ramps) | new |
| Tunnels (highway) | 1 footway | 13: footway 5, steps 4, pedestrian 2, building_passage 2 (Crângași metro underpasses) | new |
| Layer −1 service | 1 | 11 (10 underground parking aisles, south-east) | |
| `highway=crossing` nodes | 17 | 97 | 5.7 |
| `kerb` on nodes | 7 | 8 (one `raised`) | |
| `footway=crossing` / `footway=sidewalk` ways | 2 / 1 | 22 / 16 | |
| `entrance` nodes | 53 | 86 (33 new, all `yes`) | 1.6 |
| Water | Lacul Morii shore only | Lacul Morii 1.43 km² inside the bbox (36% of the area), Dâmbovița river 21,000 m², dam, weir | new |
| Parks (park, garden, grass) | 1 (Parcul Crângași) | 7 (~198,000 m²: Giulești, Codreanu, Crângași, Insula Lacul Morii) | |
| Pitch / playground | 7 / 7 | 22 / 12 (+ 7 swimming pools, 2 water parks, marina) | |
| Parking polygons | 6 (6,400 m²) | 13 (18,200 m²) | |
| Landuse | industrial, commercial, residential | + residential 7, retail, meadow, grass, flowerbed, railway | |
| Railway | 0 | tram 4.9 km (+2 tram bridges, 6 stops, 24 level crossings); rail 3.3 km + yard 2.5 km + sidings 0.8 km (north-east); metro M1 in tunnel 3.3 km; 8 platforms; 5 subway entrances | new |
| man_made | mast 19, chimney, water tower, tank, embankment | mast 31, embankment 3, bridge 3, tower 2, works, quay, same chimney, water tower, tank | |

Where the new buildings are (outside the old 1 km², by quadrant): the east half holds most of them. North-east has 102 apartments, 89 houses and 407 `yes`; south-east has 62 apartments and 280 `yes`. The west is mostly lake.

Estimated building triangles per 500 m tile, scaled from the measured pass 3 output (rows north → south, columns west → east):

```
   3k   53k   89k   68k
   0k    5k  118k  327k
   0k    0k  146k  143k
   7k   13k   15k   46k     total ≈ 1.03M (+ roofs ≈ 40k)
```

Features that need new handling:

- **Ciurel interchange** (south edge, lat 44.4458–44.4475): layer 1–2 bridges and ramps over the Dâmbovița and Splaiul. `roads.ts:80` only skips layer < 0, so these ways become grade-level asphalt, unioned with the roads below and the river.
- **Several footway tunnels**: `roads.ts:133` takes the first `tunnel=yes` footway in data order. With 5 footway tunnels, it may pick a different way than the verified pass 2 underpass, 1083024658.
- **Primary and secondary roads** (7.4 km, dual carriageways): `roads.ts:93` gives default sidewalks only to tertiary and residential roads, so the main boulevards get no sidewalks or curbs.
- **Lake**: 1.43 km² of flat water. The ground proxy (`roads.ts:253`) covers it, so the car can drive on it.
- **Tram, rail yard, metro**: not in the fetch filters. They are ignored in the minimal plan (trams run in the road asphalt; the rail yard renders as bare ground).
- **Houses** (205) and 36 tagged pitched roofs: rendered with flat roofs and parapets under pass 3 rules.
- **`building=roof`, `construction`**: extruded as solid 3 m boxes. This is minor.

## 2. Impact per stage

"Now" values are measured from the pass 3 output in `pipeline/out` and `game/public` (run 2027-01-01 21:14–21:15). Estimates scale by the ratios above.

| Stage | Now (1 km², pass 3) | 4 km² estimate | Note |
|---|---|---|---|
| Snapshot `data/osm.json` | 331 KB | 1.9 MB (measured query) | |
| Generate time | not recorded | unknown, likely 10–25× in two loops | `roads.ts:200-237` runs clipper ops over the whole band for every crossing opening (openings ×5, band size ×5). `buildings.ts:262-272` checks every road centreline per candidate edge (blocs ×4, paths ×5). Measure before and after. |
| `world.raw.glb` | 37.0 MB | ~150 MB | |
| Blender bake | 40 s (raw → baked file times) | ~1.5–2 min | Texture bakes do not depend on area; only glTF import and export scale. |
| Textures | 6 materials: 1024² tiles, two 4096 × 512 atlases; 5.5 MB KTX2 | unchanged | Tiled at metre UVs |
| KTX2 + optimize steps | ~10 s | ~20 s | |
| `world.glb` | 10.2 MB (5.5 textures + 4.7 geometry) | ~24 MB (~19 MB geometry) | |
| `collision.bin` | 237,500 B; ground 14, asphalt 2,421, concrete 1,527, blocking 5,848 triangles | ~1.2 MB, ~60k triangles | Blocking grows with outline edges (1,407 → 9,191) |
| Rapier | 4 fixed trimeshes | same 4, ~60k triangles | BVH build and per-step cost not a concern at this size (not measured) |
| ODbL geojson | 254 KB | ~1.2 MB | |

Frame budget: pass 1 ≤ 30 draw calls; pass 3 ≤ 1.2M triangles per frame (main + shadow pass, overlay values), 16.7 ms.

| | Pass 2 measured | Pass 3 now (est. from glb) | 4 km², one glb as now | 4 km², 500 m building tiles + fog |
|---|---|---|---|---|
| Draw calls | 12 | ~15 | ~15 | ~25–35 (flat layers 7 + ~6 tiles × 3 main + ~2 tiles × 3 shadow + car) |
| Triangles / frame | 14,466 | ~570k (276k buildings × 2 passes) | **~2.2M** (1.1M main + 1.08M shadow) | ~0.5–1.1M (worst: east-central tiles) |

- **Why one glb fails**: each category is one merged mesh whose bounds always meet the view and shadow frustums, so three.js draws all of it in both passes. Frustum culling has no effect.
- **Vertex quantization (largest hidden risk)**: `gltf-transform optimize` runs meshopt with 14-bit positions, scaled uniformly to the mesh's largest half-extent (verified in `@gltf-transform/functions` 4.5.1; `game/public/world.glb` nodes have scale 499 m). The step is half-extent / 8191: **6.1 cm now, 12.2 cm at 2 km**. That is as large as the 12–15 cm curbs, the 0.1 m balcony parapets and the 0.15 m window reveals. Flat meshes at a constant y stay exact; curbs, footways ramps and facades do not. Collision is unaffected (`collision.bin` is float32). The `optimize` CLI has no quantize option. The separate `meshopt` command has `--quantize-position` (verified). 16 bits gives about 3 cm at 2 km.
- **Float32 precision**: ULP is 6.1e-5 m at 1,000 m and 1.2e-4 m at the 1,414 m corner. This is fine for rendering and Rapier; no origin rebasing is needed.
- **Depth buffer**: the default is `depth24plus` (verified in the three build), with near 0.05 m. At 500 m the depth step is about 0.3 m, much larger than the 1–3 cm layer offsets, so distant ground, parks and roads z-fight at grazing angles. Longer views make this worse. Fog hides it. `reversedDepthBuffer` exists as an option.
- **Far plane**: `camera.ts:11` far = 2000 m, while the new diagonal is 2,830 m. From a corner, the opposite corner is clipped abruptly, and the lake gives long open views.
- **Shadow map**: `main.ts:18` SHADOW_EXTENT 30 gives a 60 × 60 m map at 2048² (2.9 cm/texel) that follows the car. It does not depend on area. Its cost comes only from the caster meshes it draws (above).
- **Start position**: `generate.ts:41-51` picks the centreline vertex nearest the origin. The centre is unchanged, so the start stays at [1.68, 2.06] (check after the refresh).
- **Edge walls**: `world.ts:64-89` sizes them from the ground mesh bounds, so they move out by themselves. The west wall then runs through the lake, and the south wall cuts through the Ciurel interchange and the Dâmbovița.

## Decisions

| # | Topic | Decision |
|---|---|---|
| D1 | Budget | One glb as now, merged meshes, no tiles. Measure the result. Do not add tiling; if the frame is below 60 fps, report it. |
| D2 | Timing | Extend now, before pass 4. Pass 3 is committed (90757f2); the user measured 10 ms frame time on the 1 km² world. |
| D3 | Detail | Full detail everywhere, no reduced-detail fallback. |
| D4 | Lake | Simple fence, about 1 m high, posts and rails, along the water outlines; thin collision boxes block the car. Cheap: one merged mesh. No embankment. |
| D5 | Ciurel bridges | Simple elevated decks at the OSM layer/bridge height, ramps where ways connect to grade, collision for deck and ramps. No piers or railings (queued under Later). |

## 3. What must change

| Where | Limit | Change |
|---|---|---|
| `pipeline/src/project.ts:3` | Hardcoded bbox | New values above. `fetch.ts:7` and `geometry.ts:7-17` derive from it. |
| `pipeline/src/roads.ts:80` | Skips only layer < 0 | Skip layer > 0 and `bridge` ways at grade; build them as decks (D5). |
| `pipeline/src/roads.ts:133` | First `tunnel=yes` footway | Select way 1083024658 by ID. |
| `pipeline/src/roads.ts:87,93` | Default sidewalks on tertiary and residential only; 2 m only for tertiary | Add primary and secondary: 2 m, 0.15 m curb (design value). |
| `pipeline/src/generate.ts:91` | Blocking group = curb faces + buildings | Add fence boxes and deck side faces. |
| `pipeline/src/assets.ts:22-24` | `optimize --compress meshopt` (14-bit positions) | `optimize --compress false`, then `meshopt --quantize-position 16`. |
| `game/src/world.ts:17-18,68-70` | `SHADOW_CASTERS`, `FACADES` by exact name | Prefix match, including the new `bridges` mesh. |
| `game/src/camera.ts:11` | Far 2000 m | Far 3000 m (diagonal 2,830 m). |
| Docs | "1 km²" in `AGENTS.md` | "2 × 2 km". |

Design values for D4 and D5 (no OSM data): fence 1 m, posts 6 cm every ≤ 3 m, two 4 cm rails, 10 cm collision boxes from 0 to 1 m, gaps where a highway centreline crosses the outline; deck top 6 m per layer, ramps at most 6 % from grade connections, deck 1 m thick.

## 4. Minimal plan

1. Set the new bbox. Run `pnpm run fetch`. Expect about 2,374 elements: 1,432 buildings, 689 highway ways, 97 crossings, 86 entrances. If `building:part` > 0, stop.
2. Road fixes: elevated ways out of the grade network, underpass by ID, default sidewalks on primary and secondary.
3. Bridge decks and ramps (D5); lake fence (D4).
4. 16-bit position quantization; camera far plane; shadow prefix matching.
5. Run `pnpm world`, `pnpm typecheck`, `pnpm lint` and pyright strict. Record generate, bake and optimize times.
6. Check in Chrome with WebGPU: draw calls and triangles at the old centre, the east bloc district and the lake/bridges; start pose, underpass, curbs and crossings, fence, bridge decks and the roads below.
7. Update `AGENTS.md`, `progress.md`.

## Optional, not included

- Fog to hide the distant view and z-fighting.
- Building tiles with frustum culling (only if the user's frame check misses 60 fps).
- Tram tracks in the road and tram stops; rail yard ballast and tracks.
- Metro underpasses beyond the pass 2 underpass.
- Pitched roofs from `roof:shape` on houses (36 tagged).
- `reversedDepthBuffer` for distant z-fighting.
- Distance-hidden 250 m balcony cells (pass 3 fallback) on top of the tiles.
- Per-tile glb files and streaming; LODs.
- Spatial index for the generate hot loops (only if step 8 shows minutes).
- Lake water surface, embankment and shore path (pass 4).

## Not verified

- Generate time; Blender import and export time for a ~150 MB glb.
- Triangle and draw-call estimates; they are scaled from the pass 3 output mid-change.
- Fog and shadow-pass frustum culling behaviour in three 0.188 WebGPU at runtime.
- `gltf-transform meshopt --quantize-position 16` output in the game.
- The live snapshot differing from these counts at refresh time.
