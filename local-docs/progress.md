# Progress: ToyCity

Decisions: `decisions.md`. Performance: `performance-optimisations.md`. Commands: `tools.md`.

| Step | Status | Commit |
|---|---|---|
| Data source research, data plan | Done | c732136 |
| Environment check | Done | 11ff507 |
| Pass 1: massing (ground, building boxes, road strips, water, parks, edge walls, drivable box) | Done | 11ff507 |
| Pass 2: road network (junctions, sidewalks, curbs, crossings, parking, underpass, Blender PBR, raycast vehicle) | Done | 83219eb |
| Pass 3: buildings (facades, balconies, entrances, towers, landmarks) | Implemented; street-view check by user pending; car checks skipped | 90757f2 |
| Area extension to 2 × 2 km (bridge decks, lake fence) | Done; user measured 100 fps, 10 ms | ddfea18 |
| Minimap | Done; user checked fps | b2a4991 |
| RC car model (Blender, from `references/rc-car.png`) | Done; v2 in the game; user checked look | 1853329, edad1a7 |
| Sky and clouds (`SkyMesh`) | Done; tuned after user feedback | 1853329 |
| Road lines and zebras | Done; user checked | a195e6a |
| Grass | Done; user checked, 100 fps / 10 ms | 5a9e2f4 |
| Trees and hedges | Stage 1 done (canopy peaks, 8 Sapling variants, instancing, culling, trunk colliders). User fps check pending. Stage 2: billboards (only if < 60 fps), minimap trees. Stage 3: hedges | e90afe7, 4408345, 944de02 |
| Poly Haven scanned materials (CC0) | Roads done (sidewalk scan reverted); user fps check pending | |
| Building-type dictionary and photo-referenced materials | Not started | |
| Rendering realism (sky IBL, AO, shadows, tone mapping) | Not started | |
| Pass 4: landscape remainder (playgrounds, pitch details, embankment) | Not started | |
| Pass 5: street furniture, including parked cars | Not started; model source to pick | |
| Pass 6: small details (manholes, cracks, puddles, decals) | Not started | |

## Open

- Pass 3: user street-view check of blocs.
- Trees: user fps check in a visible window.
- Poly Haven roads: user fps check in a visible window.
- Car: issues in `car-issues-for-latter.md`; hard 15 cm impacts can pitch or flip the chassis; crossing 6294122868 needs a ~0.4 m offset in the opening for reliable return trips.
- RC car v1 kept in `assets/models/rc-car-v1/` (uses `MIN_VISUAL_SUSPENSION` 0.01).
- Roads: lake footbridge 23605470 stays at grade; grade road 77869486 runs partly under the low side wall of ramp 541818153.
- Water shows shadow banding near the car.
- Minimap: roofs look close to asphalt (fix optional).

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
