# Progress: ToyCity

Plan: `2027-01-01-3d-data-sources/detail-passes.md`. Performance: `performance-optimisations.md`. Decisions: `2027-01-01-3d-data-sources/data-plan.md`.

| Step | Status | Docs | Commit |
|---|---|---|---|
| Data source research, data plan | Done | `2027-01-01-3d-data-sources/` | c732136 |
| Environment check | Done | `2027-01-01-3d-data-sources/env-check.md` | 11ff507 |
| Pass 1: massing | Done | `2027-01-01-pass-1/spec.md` | 11ff507 |
| Pass 2: road network | Done | `2027-01-01-pass-2/spec.md` | 83219eb |
| Pass 3: buildings | Implemented; street-view check by user pending; car checks skipped | `2027-01-01-pass-3/spec.md` | 90757f2 |
| Area extension to 2 × 2 km | Done; user measured 100 fps, 10 ms frame time (2.44M triangles per frame) | `2027-01-01-area-extension/plan.md` || ddfea18 |
| Minimap (100 × 100 m, bottom right; E/N metres, lat/lon, nearest building ID) | Done; user checked fps in visible window. Roofs look close to asphalt on the map (fix optional) | | b2a4991 |
| RC car model (Blender, from `references/rc-car.png`) | Done; in the game; `pnpm car` copies `assets/models/rc-car/rc-car.glb` to `game/public` (also last step of `pnpm world`). Body + 4 wheels replace the red box; physics unchanged. Wheels: height from `wheelSuspensionLength` (corrected by the chassis rise since the step when in contact), spin from `wheelRotation`, visual steer ±0.45 rad smoothed. Visual offset 0. 20 → 66 draw calls, +59k triangles (main + shadow pass). user checked look | | 1853329 |
| Sky and clouds | Done; `SkyMesh` (three 0.188) following the camera, sun at the DirectionalLight offset (40, 80, 30), coverage 0.4, cloud scale 0.0003, output × 0.4; hidden in the minimap. +1 draw call, +12 triangles; ~0.05 ms per frame at 1280 × 800 (synchronous renders, hidden T3 tab). rayleigh 2.5, mieCoefficient 0.002 after user feedback | | 1853329 |
| Building-type dictionary and photo-referenced materials | Not started; after minimap. Photos as reference only, generated textures; types like bloc 4L type 1, supermarket; generic signage, no logos | | |
| Rendering realism (sky IBL, AO, shadows, tone mapping) | Not started | | |
| Poly Haven scanned materials (CC0) | Next after trees stage 1: try `asphalt_pit_lane` (roads, 2 m tile) and `cracked_concrete_02` (sidewalks, 2.23 m tile); 2K diff/nor_gl/arm in `assets/textures/polyhaven/`. Generic surfaces: asphalt, sidewalk concrete, curb stone, bare soil, bark; 1K-2K, KTX2, tiling breakup like the grass. Area-specific, keep procedural (may be built differently later, e.g. from photo references): bloc facades and window atlas, balconies, per-bloc tints, road paint, grass/dirt/leaf mix, leaves, signage | | |
| Road lines and zebras | Done; user checked. `pipeline/src/markings.ts`, one mesh `road_markings` (6,702 triangles), Blender-baked white paint (albedo noise, roughness 0.6), no shadow, no collision. Centre lines on two-way non-service roads with ≥ 2 lanes (missing `lanes` = 2), solid on primary, else dashed 3 m / 6 m; lane lines from `lanes`, `oneway`, `lanes:forward/backward`; skip `lane_markings=no` (15 ways). Lines 0.15 m, zebra bars 0.5 m / gap 0.5 m × 4 m across the carriageway (design values, RO SR 1848-7 not checked). Lines clipped to grade asphalt, cut by other roads' footprints + 1 m, zebras + 1 m and low decks; none on decks. 96 of 97 crossings (302968108 is in a median, not on a road). Painted: centre solid 126 m, dashed 4,081 m, lane 3,387 m, 583 bars (1,159 m²). Main pass 68 → 69 draw calls, +6,702 triangles; +1 in the minimap render. Markings at y 0.04 m (roadY + 0.02) | `2027-01-01-details-survey/survey.md` | |
| Grass | Done; user checked, 100 fps / 10 ms. One `ground` glb mesh with two primitives (`ground` bare grey, `grass`) at y 0, so both share one quantization grid; grass = rect − roads, parking, cycleways, sidewalks, footways, crossing ramps, underpass, buildings, water, pitches/playgrounds, low bridge ramps (< 2 m) and landuse industrial/commercial/retail/railway not covered by park/garden/grass/meadow; replaces the `parks` mesh. 1,504,578 m², 23,490 triangles (ground 20,997). Blender bake `grass_*` 2048 px over a 4 m tile (UV = metres / 4): grass, bare earth, leaf litter. Game: `MeshStandardNodeMaterial` blends a second rotated texture sample (uv × 0.37) by world noise and tints worn earth patches (~25 m) and shade (~2 m). Receives shadows, casts none; collision unchanged. Start view: 106 → 106 draw calls (parks −1, grass +1), 3,795,989 → 3,884,477 triangles. `world.glb` 33.4 MB. Screenshots `2027-01-01-grass/` | `2027-01-01-grass/` | |
| Trees and hedges | Stage 1 done (not committed): `pnpm canopy` → `data/tree-peaks.json` (7,389 Meta/WRI peaks); generate places 5,772 trees (linden 1,611, locust 1,718, heaven 1,152, poplar 1,291; 343 moved off pavement, 97 pavement peaks dropped); `pnpm trees` builds 8 Sapling variants (2,860–4,706 triangles) with own baked bark and leaf atlas → `trees.glb` 2.2 MB; game: 16 InstancedMesh pairs (shadow < 35 m / plain), per-tree frustum culling (50 m cells, frustum + 8° margin, rebuilt on 1 m move or 5° turn, 0.06–0.16 ms; trees < 35 m always drawn with shadows), trunk cylinder colliders, attribution. Draw cap 500 m (`DRAW_RADIUS` in `game/src/trees.ts`): start 5.67M triangles / 85 draw calls, dense area 11.14M / 117; no cap 27.1–27.4M. Frustum culling (4 directions, synchronous renders): start 7.32M → avg 4.09M, dense (300, −640) 15.5M → avg 7.06M; screenshots `frustum-cull-before/after.png`. Trees hidden in the minimap. User fps check pending. Stage 2: billboards (only if < 60 fps), minimap trees. Stage 3: hedges | `2027-01-01-trees/` | |
| Pass 4: landscape | Split into the rows above; remaining: playgrounds, pitch details, embankment. Survey done. Trees, bushes, hedges and plants procedurally generated offline (Blender or own generator), instanced | | |
| Pass 5: street furniture | Not started; includes parked cars placed randomly along streets (model source to pick: Poly Haven CC0, Poly Pizza CC0/CC-BY, Sketchfab per-model licence) | | |
| Pass 6: small details | Not started | | |

## Deferred from pass 1

- Blender stage (placeholder materials, AO bake) not used.
- Car is a kinematic box at fixed ride height; no car model.
- ODbL GeoJSON export, tiles, LODs. KTX-Software 4.4.2 installed 2027-01-01 (user PATH).

## Pass 2 decisions

- Car: Rapier raycast vehicle (dynamic chassis) replaces the kinematic box.
- Materials: Blender PBR stage added now.
- Car handling (after pass 2): arcade; pitch and roll locked, yaw rate from speed and steering, no lateral slip.
- Curbs: 0.16 m wheels (0.08 m radius); 12 cm curbs climbable at speed, 15 cm curbs block.
- Crossings: use the refreshed OSM snapshot. Generate beveled and flush profiles at the mapped sidewalk edges.

## Pass 2 verification

- `pnpm world`, `pnpm typecheck`, `pnpm lint` and strict pyright pass. Chrome WebGPU loaded the three PBR materials and Basis transcoder.
- Synchronous Chrome physics drove through four ordinary junctions and both mapped divided-road crossings in both directions. Checked all 13 crossing nodes on roadway types with sidewalks, with no slab on one side at a junction. Four service-road-only nodes have no default sidewalk.
- At 5 m/s, 20 sampled 12 cm curb approaches climbed and 20 sampled 15 cm approaches were blocked. Synthetic checks at 3, 5, 9 and 13 m/s also passed. Hard 15 cm impacts can pitch or flip the chassis. Crossing 6294122868 needed an offset of about 0.4 m within the opening for reliable return trips from both sidewalks.
- Buildings and bbox walls blocked the car. Reset and gear selection worked. The car drove through the underpass at a chassis height of −2.308 m and stayed above grade on a separate deck run.
- All five parking aisles and all three mapped cycleways contributed asphalt. The ODbL GeoJSON includes the road layer and OpenStreetMap attribution.
- The T3 preview tab was hidden. Recorded 12 draw calls and 14,466 triangles while driving. Its throttled frame times cannot establish the 60 fps visible-window target.

## Pass 3 decisions

- Windows: baked texture atlas, one quad per bay per floor.
- Balconies: generated boxes merged into the facade mesh.
- LODs: none; fallback is 250 m detail cells hidden beyond 250 m if the budget fails.
- Facade style: hash of OSM way ID (manual table queued under Later).
- Entrances: OSM nodes where present; otherwise max(1, floor(L/20 m)) on the longest edge facing the nearest road (party walls excluded; longest edge if none faces it).
- Re-fetch OSM with entrance nodes and man_made water_tower/chimney/storage_tank.

## Pass 3 verification

- Fetch: 368 elements (was 308): +53 entrance nodes, +1 water tower, +6 `amenity=parking` polygons missing from the pass 2 snapshot. No other element changed. Pass 2 curbs unchanged (2,356 triangles); roads 2,468 -> 2,421 and footways 1,543 -> 1,527 from the mapped parking.
- `pnpm world`, `pnpm typecheck`, `pnpm lint`, strict pyright pass. GLB has `facade_bloc`, `facade_other`, `roofs` with baked maps and `COLOR_0` (linear tints survive Blender).
- 134 buildings and 3 landmarks. 52 of 52 OSM entrances matched; 66 rule entrances on 41 blocs, on the longest road-facing edge (9 blocs on edges under 15 m). 118 step sets (0 skipped), 38 stair towers (1 skipped), 7,262 balconies (3,650 glazed), 76 party-wall edges.
- Building triangles 275,657 (bloc 243,380, other 26,190, roofs 6,087). Chrome overlay: 16 draw calls (pass 2: 12), 557,793 triangles per frame. Frame time 10 ms in the user's visible browser (2027-01-01), so the 16.7 ms target is met. Detail-cell fallback not needed.
- Facades viewed at 1 m on 5- and 11-level blocs and landmarks. 16 of 78 neighbouring apartment pairs (< 25 m) share a tint.
- Car checks skipped (main session owns the car). Synchronous test (before the entrance-rule change): 109/109 step sets and 122/125 sampled walls stopped the car; 3 industrial-area runs stopped early, before the target wall.

## Area extension decisions

- Area: 2 × 2 km, same centre; extend now, before pass 4.
- Budget: one glb as now, no tiles (estimated ~2.2M triangles per frame, over the 1.2M budget). Measure; if below 60 fps, report (no tiling added).
- Detail: full everywhere, no reduced-detail fallback.
- Lake: simple fence (posts and rails, ~1 m) along the water outline, with thin collision boxes.
- Ciurel bridges: simple elevated decks now.

## Car

- Space = jump (~0.2 m) to get onto sidewalks. One impulse per press when at least 2 wheels touch; no new jump until landed. Chassis cannot sleep.
- Tyre collision boxes (massless, 12.7 cm above ground, 1 cm contact skin) stop tyres entering 15 cm curbs and walls; 12 cm curbs still climbable (ee09eb0).

## Area extension verification

- Fetch: 2,374 elements; 1,432 buildings, 689 highway ways, 97 crossings, 86 entrances, 0 `building:part`. All 368 old elements unchanged.
- `pnpm world`: generate 7 s, bake 47 s, optimize 14 s. `world.glb` 26.4 MB (16-bit positions), `collision.bin` 1.76 MB (ground 14, asphalt 11,703, concrete 14,053, blocking 46,906 triangles). `pnpm typecheck`, `pnpm lint`, strict pyright pass.
- Generate: 1,430 buildings (bloc 978,980, other 157,688, roofs 42,090 triangles); 85 OSM + 319 rule entrances; 29,847 balconies; 160 towers. 18 elevated ways (max deck 12 m, lowest underside over a grade road 1.44 m). Fence 7.5 km, 2,816 posts, 25,840 triangles, 12 gaps at highway crossings. Start unchanged at [1.68, 2.06].
- Chrome (hidden T3 tab): 19 draw calls and 2,437,158 triangles per frame at the old centre, the east bloc district and on Podul Ciurel (merged meshes are never culled). Frame time not measurable in a hidden tab; the user must check it.
- Synchronous physics: 4 of 4 fence approaches stopped 0.3 m from the fence. Ramp 541818153 climbed from grade to 2.4 m; deck 746164612 held the car at 6.22 m. A grade run along 847854853 under deck 350827667 (underside 1.44 m) was unobstructed. Underpass 1083024658: car drove from the floor (−2.30 m) up both approaches. Primary crossing 302964404 traversed both sides; a primary 15 cm curb blocked at 5 m/s; a residential 12 cm curb climbed at 5 m/s.
- Known: the lake footbridge 23605470 stays at grade (a grade footway joins its middle node). Grade road 77869486 runs beside ramp 541818153 and partly under its low side wall. Water shows shadow banding near the car (not checked against pass 3).

## Detail decisions (survey `2027-01-01-details-survey/survey.md`)

- Snapshot: refresh OSM once with furniture, signal, barrier and nature filters.
- Order: road lines -> grass -> trees -> furniture (renumbers passes 4-6).
- Road lines: centre lines, lane lines, zebras at all 97 crossings; one merged mesh.
- Grass: open ground except industrial/commercial/retail/railway (~1.5 km²), grass/dirt/leaf-litter mix.
- Trees: Meta/WRI canopy peaks (~5,800), Sapling (Blender) tuned to 3-6k triangles, own textures; black locust, tree-of-heaven, poplar, linden × 2 variants, plus trimmed hedges; billboards beyond 80 m.
- Road signs: own drawn faces.
- Street furniture placement, parked cars, prop model source: decide later.

## Snapshot refresh (road lines step)

- Fetch adds furniture, signals, barriers, bus stops/platforms, nature and parking filters; `OVERPASS_URL` overrides the endpoint (overpass-api.de refused TLS; used `https://overpass.private.coffee/api/interpreter`).
- 2,466 elements (was 2,374): all 2,374 old elements unchanged, +92 new: nodes traffic_signals 6, give_way 4, bus_stop+platform 13, bench 12, waste_basket 4, street_lamp 3 (1 also man_made=mast), traffic_calming=bump 3, gate 12, lift_gate 6, block 1, bollard 1, amenity=parking 1; ways public_transport=platform 8, barrier=fence 11 (3 on schools, 1 dog park), wall 6, retaining_wall 1. 0 natural=tree/tree_row/wood/scrub/grassland, 0 `parking:*`, 0 traffic_sign, 0 stop.
- Generate stats identical before and after the refresh.

## Open

- RC car model: v2 (body clears tyres) in `assets/models/rc-car/`, in the game, commit edad1a7; v1 (original) kept in `assets/models/rc-car-v1/`, used with `MIN_VISUAL_SUSPENSION` 0.01.

## Later (FIFO: oldest first, add at the end)

1. Facade table: real colour and style per bloc from Street View, overriding the way-ID hash (pass 3).
2. Bridges: piers, railings, proper ramps and interchange detail for the Ciurel decks (area extension).
3. Sky: more detail, possibly volumetric clouds (current: SkyMesh 2D clouds).
4. Road markings: edge lines and stop lines.
5. Ground: parallax occlusion mapping for grass/dirt depth.
6. Grass tufts: instanced 3D grass near the camera.
7. Tyre marks: wheel tracks on the ground (decals or a trail texture).
8. Flying leaves: leaves kicked up when the car passes at speed (particles).
9. Road surface variants per street (OSM surface, road class, street-name hash), one texture-array material, blended at junctions (3-5 m noise blend).
10. Tree density A: fill the whole canopy area (pixels >= ~3 m) with trees packed by crown size, peaks set the tallest; ~1.5-2.5x trees.
11. Tree density B: undergrowth, young trees and shrubs on grass near blocs by rule (with stage 3 hedges/bushes).
