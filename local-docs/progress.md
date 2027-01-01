# Progress: ToyCity

Plan: `2027-01-01-3d-data-sources/detail-passes.md`. Decisions: `2027-01-01-3d-data-sources/data-plan.md`.

| Step | Status | Docs | Commit |
|---|---|---|---|
| Data source research, data plan | Done | `2027-01-01-3d-data-sources/` | c732136 |
| Environment check | Done | `2027-01-01-3d-data-sources/env-check.md` | 11ff507 |
| Pass 1: massing | Done | `2027-01-01-pass-1/spec.md` | 11ff507 |
| Pass 2: road network | Done | `2027-01-01-pass-2/spec.md` | 83219eb |
| Pass 3: buildings | Implemented; street-view check by user pending; car checks skipped | `2027-01-01-pass-3/spec.md` | |
| Pass 4: landscape | Not started | | |
| Pass 5: street furniture | Not started | | |
| Pass 6: small details | Not started | | |

## Deferred from pass 1

- Blender stage (placeholder materials, AO bake) not used.
- Car is a kinematic box at fixed ride height; no car model.
- ODbL GeoJSON export, tiles, LODs. KTX-Software 4.4.2 installed 2027-01-01 (user PATH).

## Pass 2 decisions

- Car: Rapier raycast vehicle (dynamic chassis) replaces the kinematic box.
- Materials: Blender PBR stage added now.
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

## Open

- RC car model source not chosen.

## Later (FIFO: oldest first, add at the end)

1. Facade table: real colour and style per bloc from Street View, overriding the way-ID hash (pass 3).
