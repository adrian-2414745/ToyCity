# Pass 3 spec: buildings

Date: 2027-01-01. Inputs: [detail passes](../2027-01-01-3d-data-sources/detail-passes.md), [data plan](../2027-01-01-3d-data-sources/data-plan.md), [environment check](../2027-01-01-3d-data-sources/env-check.md), [OSM research](../2027-01-01-3d-data-sources/buildings-osm-models.md), [pass 1 spec](../2027-01-01-pass-1/spec.md), [pass 2 spec](../2027-01-01-pass-2/spec.md).

## Open decisions

The rest of this spec assumes the recommended option. Sections that change otherwise are marked "If D*n* changes".

### D1. Window grids

| Option | Trade-offs |
|---|---|
| A. Texture atlas: Blender bakes modelled window bays (reveal, frame, glass, sill) into albedo, normal and ORM. Generate maps one quad per bay per floor onto an atlas column. | About 90k facade triangles. No real depth, but the normal map and AO show the reveals. Per-floor quads allow mixed window types per apartment. |
| B. Geometry: recessed reveals and frames for every window. | True depth at street level. About 30k windows × 16 triangles = about 500k extra triangles. More generator code (openings on every wall). |
| C. A for upper floors, B for the ground floor only. | Depth where the car camera is closest. Two code paths. |

**Recommendation: A.** If D1 = B or C: add window cut-outs to the facade step and raise the triangle budget.

### D2. Balconies

| Option | Trade-offs |
|---|---|
| A. Generated boxes (slab, parapet, optional glazing) merged into the `facade_bloc` mesh. | About 8,000 balconies, about 200k triangles, no extra draw calls. Each balcony fits its bay width. Simplest. |
| B. One balcony module instanced with `EXT_mesh_gpu_instancing` (gltf-transform `dedup` + `instance`). | Smaller file. Needs 8,000 Blender objects in the round trip, non-uniform instance scale per bay width, `_COLOR_0` instance tint. Blender keeping linked meshes is unverified. One extra draw call per module. |
| C. Texture only (balcony painted into the atlas). | No triangles. Flat at street level; fails the "reads as a bloc" check. |

**Recommendation: A.** If D2 = B: balconies become a separate instanced node `balconies`, optimize keeps `--instance true`, and the game gains one instanced mesh.

### D3. LODs

| Option | Trade-offs |
|---|---|
| A. No LODs. All building geometry in three merged meshes. | Simplest. About 300k building triangles drawn twice (main and shadow pass). Fits the budget on the RTX 4070 target. Deviates from detail-passes.md ("Blender: building LODs"). |
| B. Generated detail cells: balconies, canopies, steps and towers split into 4 × 4 cells of 250 m, hidden when the camera is over 250 m from the cell. | Fewer far triangles. Up to 9 visible cells × 2 passes = +18 draw calls. Per-frame visibility code in the game. |
| C. Blender LODs (Decimate) per building with `THREE.LOD`. | Matches the original plan. Decimating boxes saves little. Per-building meshes mean 136 × 3 objects unless `BatchedMesh` is used. Most work. |

**Recommendation: A, fall back to B if the budget check fails.** If D3 = B: generate writes `facade_bloc_detail_<i>_<j>` meshes; `world.ts` toggles their `visible` each frame by camera distance.

### D4. Per-bloc facade style (no colour or material tags in OSM)

| Option | Trade-offs |
|---|---|
| A. Deterministic hash of the OSM way ID picks a tint from a 7-colour palette. Window type (new PVC or old wood) and balcony glazing are picked per bay and floor by hash. | No manual work. Reproducible. Colours are plausible, not the real ones. |
| B. Manual table `data/facades.json` (way ID → tint, glazing share) filled from Street View / Mapillary viewing (human reference only). | Closest to reality. User effort for 60 blocs. |
| C. Rules by `start_date` and levels (for example 9+ levels = grey panel). | No manual work. The rules are assumptions, not checked against the real blocs. |

**Recommendation: A.** B can be added later as overrides.

### D5. Entrances for blocs without OSM entrance nodes

41 of 60 apartment buildings have no entrance node.

| Option | Trade-offs |
|---|---|
| A. OSM nodes only. | Exact. 41 blocs get no door, canopy or stair column. |
| B. OSM nodes, plus a rule for blocs without any: `max(1, floor(L / 20 m))` entrances evenly spaced on the longest edge `L`. | 70 extra entrances (computed from the snapshot). Side choice is arbitrary. |
| C. As B, but use the long edge facing the nearest pass 2 road centreline. | Better guess for the side. More code. |

**Recommendation: B.**

## Goal

Replace the pass 1 building boxes with blocs that read as Crângași blocs at street level: window grids aligned to floors, balconies, entrances with canopies and steps, stair columns, roof parapets, stair towers on tall blocs, and the three industrial landmarks (chimney, water tower, storage tank). Keep 60 fps on the target desktop.

## Decisions

| Topic | Decision |
|---|---|
| Input | Saved snapshot, refreshed once with entrance nodes and `man_made` ways (see Snapshot). |
| Facades | Texture atlases, one quad per bay per floor (D1). |
| Balconies | Generated geometry merged by material (D2). |
| LODs | None (D3). |
| Style | Hash-based tint and variants (D4), carried in `COLOR_0` on one material. |
| Entrances | 52 OSM nodes on building outlines, plus the rule for blocs without any (D5). |
| Roofs | Flat for all buildings, with parapets. The one `roof:shape=hipped` (school) is rendered flat. |
| Collision | Building walls, landmark footprints and entrance steps added to the pass 2 blocking group of `collision.bin`. The runtime trimesh from the `buildings` mesh is removed. |
| Materials | Three new Blender-baked materials: `facade_bloc`, `facade_other`, `roofs`. |

## Environment (verified 2027-01-01 against installed files)

- three 0.188.0 (`game/node_modules/three`): `InstancedMesh`, `BatchedMesh` and `LOD` are exported from `three/webgpu`. `RenderObject.js` handles `isInstancedMesh` and `isBatchedMesh`. `GLTFLoader` registers `EXT_mesh_gpu_instancing` by default and builds `InstancedMesh` (with `_COLOR_0` as `instanceColor`). `COLOR_0` becomes the `color` attribute and sets `vertexColors = true`. `Texture.anisotropy` feeds the WebGPU sampler `maxAnisotropy`; `renderer.getMaxAnisotropy()` exists. `renderer.info` resets once per animation frame (`Animation.js`), so the overlay counts include the shadow pass.
- gltf-transform 4.5.1: `instance({ min })` and `EXTMeshGPUInstancing` exist; the `optimize` CLI has `--instance` (default true) and `--instance-min` (default 5). Not needed with D2 = A.
- earcut 3.3.0. clipper2-ts 3.0.1: `inflatePathsD(paths, delta, joinType, endType, miterLimit?, precision?, arcTolerance?)`, `JoinType`, `EndType`.
- fake-bpy-module-5.2 20261230 stubs in `pipeline/.venv`: `bpy.ops.object.bake` has `type` (`EMIT`, `NORMAL`, `AO`, `ROUGHNESS`, `DIFFUSE`, ...), `use_selected_to_active`, `cage_extrusion`, `max_ray_distance`, `margin`. `bpy.ops.export_scene.gltf` has `export_vertex_color` (`MATERIAL`, `ACTIVE`, `NAME`, `NONE`), `export_all_vertex_colors`, `export_gpu_instances`, `export_extras`. `bpy.ops.import_scene.gltf` has `merge_vertices` and `import_shading`, no instancing option. `bpy.ops.mesh.primitive_cube_add`, `primitive_cylinder_add`, `primitive_plane_add` and `ShaderNodeBevel`, `ShaderNodeTexBrick`, `ShaderNodeVertexColor`, `DecimateModifier`, `SolidifyModifier`, `BevelModifier` exist. Runtime behaviour of these in Blender 5.2.0 is not verified.
- Current code (pass 2 in progress): one `buildings` mesh (walls + flat roof, height = `height`, else levels × 3 m, else 3 m); `world.ts` builds a Rapier trimesh from it and sets `castShadow` by the name `buildings`. `collision.bin` holds 4 groups (ground, asphalt, concrete, curb faces); groups 0–2 are wheel support. `roads.ts` reads only crossing and kerb nodes from `points`.

## Repo layout changes

| Path | Change |
|---|---|
| `pipeline/src/fetch.ts` | Add entrance and `man_made` filters; print their counts. |
| `pipeline/src/osm.ts` | Keep way node IDs on polygons (`Polygon.nodes`). Treat closed `man_made` ways as areas. |
| `pipeline/src/geometry.ts` | `MeshBuilder` gains a `COLOR_0` array and a quad method with explicit UVs. |
| `pipeline/src/buildings.ts` (new) | Building layer: facades, roofs, balconies, entrances, towers, landmarks, collision triangles. |
| `pipeline/src/generate.ts` | Replace the `buildings` mesh with `facade_bloc`, `facade_other`, `roofs`; write `COLOR_0`; append building collision; add buildings to the ODbL export. |
| `pipeline/src/materials.py` | Bake two facade atlases and a roof tile; assign them; export vertex colours. |
| `game/src/world.ts` | Shadows by the new names, no building trimesh, anisotropic filtering on facade textures. |

## Pipeline

### 1. Snapshot

Verified in `data/osm.json` (308 elements: 291 ways, 17 nodes, 0 relations):

| Item | Count |
|---|---|
| `building=*` ways | 136 (0 relations, 0 nodes, 0 `building:part`) |
| `building=` | apartments 60, industrial 37, yes 31, school 2, retail 2, commercial 2, garage 1, static_caravan 1 |
| `building:levels` | 95. Apartments: 5 (31), 9 (11), 10 (6), 11 (8), 13 (1), 15 (1), none (2). Industrial: 21 of 37. Yes: 10 of 31. |
| `height` | 2 (industrial: 8 m, 10 m) |
| `roof:shape` | 1 (hipped, school, way 153410139) |
| `roof:levels` | 2 (`1`, on Bl. 13 and Bl. 13 ICEM) |
| `building:material`, `building:colour`, `roof:colour`, `roof:material`, `min_height`, `building:min_level` | 0 |
| `building:levels:underground=1` | 36 |
| `building:flats` | 39 |
| `man_made` | 2, both on building ways: `chimney` (455736417, `building=industrial`, footprint radius about 4.2 m, 20 nodes) and `storage_tank` (1082697082, `building=yes`, `content=water`, radius about 6 m) |
| `entrance=*` nodes | 0 |
| Buildings crossing the bbox edge | 21 (clipped) |
| Apartment footprints | 277–1,802 m², median 820 m²; longest edge 11–103 m, median 29 m |

Missing from the snapshot (live Overpass query, same bbox, 2027-01-01, base 18:16Z):

| Item | Live count | Note |
|---|---|---|
| `entrance=*` nodes | 53: yes 30, staircase 20, main 2, garage 1 | 52 are vertices of snapshot building ways (48 on 19 apartments, 2 on retail, 2 on `yes`). All 52 sit on straight runs (angle < 20°). Node 9925447749 (`main`) is on no building, 13.9 m from the nearest way; it is ignored. 35 carry `name` ("Sc. A"), 40 `ref`. |
| `man_made=water_tower` way | 1: 455740291, no `building` tag, footprint radius about 6.6 m, no height | Pass 1 also drops it: `isAreaWay` has no `man_made` key. |
| `man_made=mast` nodes | 19 (`tower:type=communication`, no height) | Not in scope. |
| `man_made=embankment` way | 1 (422414022) | Pass 4. |

The research doc's figures (136 buildings, 53 entrances, 1 chimney, 1 water tower, 1 tank) match.

Fetch changes (the implementer runs `pnpm run fetch` once, not this spec):

- Add `node["entrance"](bbox);`.
- Add `way["man_made"~"^(water_tower|chimney|storage_tank)$"](bbox);`.
- Add `entrance` and `man_made` to the printed count keys.
- The refresh also updates every other feature. Re-check the pass 2 counts (crossings, kerbs) after the refresh; expected at least 308 + 53 + 1 elements.

### 2. Generate

All values below are design values (no OSM data). Check them against Street View or Mapillary viewing as human reference.

**Heights.** `height` tag, else levels × 3 m, else type default: apartments 5 levels, industrial 6 m, others 3 m. Floor height in facades = `(height − plinth) / levels`. Plinth = 0.9 m if `building:levels:underground` is set, else 0.3 m. `roof:levels` is ignored.

**Facade bays.** For each wall edge of the clipped footprint: `n = round(L / 3 m)`, bay width `L / n`. Edges with `n = 0` get one blank quad. Per bay, emit one quad per band: plinth, each floor, parapet. UV `u` spans the chosen atlas column only (never repeats); `v` = 0–1 per floor. Outer wall quads are flat-shaded.

**Atlas columns.** Each atlas is 8 columns of 3 m × 3 m at 512 px per column (4096 × 512).

| `facade_bloc` column | Used for |
|---|---|
| 0 window_new (white PVC) | Apartment floors, 60% of bay-floors by hash |
| 1 window_old (brown wood) | Remaining bay-floors |
| 2 stair (narrow window at half-floor height) | Upper floors of entrance bays |
| 3 entrance (double door, sidelight) | Ground floor of entrance bays |
| 4 blank | Apartment edges with `n ≤ 2`, parapet bands, stair tower walls, bbox cut edges |
| 5 plinth (concrete, basement vent) | Plinth band, canopies, steps |
| 6 balcony_parapet | Balcony parapets |
| 7 balcony_glazing | Glazed balconies |

| `facade_other` column | Used for |
|---|---|
| 0 metal_panel | Industrial walls |
| 1 ribbon_window | Industrial, every third bay |
| 2 shop_front | Ground floor of retail and commercial |
| 3 window (plaster) | Upper floors of retail and commercial; school; `yes` with levels |
| 4 door | Ground floor bay at non-apartment entrances |
| 5 concrete | Chimney, water tower, tank walls |
| 6 blank plaster | `yes` and garage without levels, static_caravan, parapets |
| 7 spare | |

**Tint (D4).** `COLOR_0` per vertex, linear. Apartments: palette index = hash(way ID) mod 7 over sRGB `#E8DCC0`, `#E6D59A`, `#E5B999`, `#E0B8B4`, `#C9C7C2`, `#B9C2C8`, `#A8A49C`. Plinth, steps, canopies, glazing, landmarks and industrial: white (no tint). Other buildings: same palette hash.

**Roofs.** Roof slab at building height (earcut, with holes). Parapet: outer wall continues 0.9 m (apartments) or 0.5 m (others) above the roof; inner face from `inflatePathsD(outer, −0.25, JoinType.Miter, EndType.Polygon)`; cap between the two rings. Slab, inner face and cap use `roofs`. Landmarks have no parapet.

**Entrances.** Match OSM entrance node IDs to `Polygon.nodes`, project the point to the nearest clipped outline edge (≤ 0.5 m, else skip). Rule entrances (D5) at `(i + 0.5) · L / c` on the longest edge. Snap each entrance to its bay centre. Per entrance bay:

- Apartments: ground floor = `entrance` column, floors above = `stair` column, no balconies. Other buildings: ground floor = `door` column.
- Canopy: box (bay width − 0.4 m) × 1.2 m deep × 0.12 m, top at plinth + 2.7 m.
- Steps: 3 steps of 0.15 m × 0.3 m deep if the plinth is 0.9 m, else 1 step; width = bay width − 0.4 m. Skip steps whose footprint overlaps pass 2 asphalt.

**Balconies (D2).** Apartment edges with `n ≥ 4`: every second bay (even index), floors 1 to levels − 1, not entrance bays. Slab (bay width − 0.3 m) × 1.1 m × 0.15 m at floor level. Parapet 1.0 m high, 0.1 m thick, front and sides. 50% by hash also get glazing from parapet top to the slab above (top floor: to roof height). Back faces against the wall are not emitted. Snapshot estimate: about 8,000 balconies.

**Stair towers.** Apartments with ≥ 9 levels: one box per entrance on the roof, 3 m along the edge × 4 m inward, 0.5 m from the facade, 3 m high; skip if not inside the roof polygon. Walls `blank`, top `roofs`. Estimate: 39 towers (23 OSM, 16 rule).

**Landmarks.** Replace their pass 1 extrusions.

| Feature | Way | Geometry (design values) |
|---|---|---|
| Chimney | 455736417 | Footprint polygon tapered to 0.6 × its size about the centroid at 60 m; closed top. |
| Water tower | 455740291 | Shaft = footprint scaled 0.35, 0–20 m; cone 20–24 m to full footprint; tank 24–32 m; flat top. |
| Storage tank | 1082697082 | Footprint wall to 8 m; cone roof to 9 m at the centre. |

Walls `facade_other` column 5, tops `roofs`.

**Meshes.** `facade_bloc` (apartment walls, balconies, canopies, steps, tower walls), `facade_other` (all other walls, landmarks), `roofs` (all roofs, parapet inner faces and caps, tower tops, landmark tops). POSITION, NORMAL, TEXCOORD_0, COLOR_0.

**Collision.** Append to the pass 2 blocking group (group 3) of `collision.bin`: building outline walls from 0 to 3 m, landmark footprint walls (water tower: shaft footprint) from 0 to 3 m, step boxes. No balconies or canopies (above car height). Not wheel support.

**Export.** Add building footprints with derived `height`, `levels` and tint to `world.geometry.geojson`.

### 3. Bake and optimize

- In `materials.py`, for each atlas column build a 3 m × 3 m relief in Blender (wall, window reveal 0.15 m, frame, mullions, glass, sill; balcony parapet ribs; door; plinth with vent). Bake to a plane whose UVs cover that column with `bpy.ops.object.bake(use_selected_to_active=True, cage_extrusion=...)`: albedo and roughness via emission (as in pass 2), tangent-space `NORMAL`, AO packed into ORM red. Keep a 16 px wall-coloured margin at column edges so mipmaps do not bleed. Glass: dark albedo, roughness 0.1, metalness 0.
- `roofs`: reuse the pass 2 noise tile bake (dark grey bitumen, roughness 0.9), 1024 × 1024.
- Albedo textures are neutral so `COLOR_0` can tint them.
- Assign the maps to materials `facade_bloc`, `facade_other`, `roofs` by name (as `apply_maps` does).
- Export with `export_vertex_color="ACTIVE"` so `COLOR_0` survives the round trip.
- Optimize unchanged (UASTC normals, ETC1S albedo and ORM, meshopt, `--prune-attributes false`).

## Game

- `world.ts`: `castShadow = true` for `facade_bloc`, `facade_other`, `roofs`; remove `addTrimesh` on `buildings` (building collision now comes from `collision.bin`); set `anisotropy = min(8, renderer.getMaxAnisotropy())` on the map, normalMap and roughnessMap of the two facade materials.
- No other changes. Vertex colours are applied by `GLTFLoader`.

## Budget

Measured on the target desktop (RTX 4070, Chrome WebGPU), overlay values (main + shadow pass):

| Item | Budget | Estimate |
|---|---|---|
| Building draw calls per frame | ≤ 6 (3 meshes × 2 passes) | 6 |
| Whole-frame draw calls | ≤ 30 (pass 1 target) | pass 2 baseline + 4 |
| Building triangles in `world.glb` | ≤ 400k | about 300k (facades 90k, balconies 200k, roofs and parapets 8k, entrances 5k, towers and landmarks 1k) |
| Whole-frame triangles | ≤ 1.2M | pass 2 baseline + about 600k |
| Frame time | ≤ 16.7 ms while driving through the bloc area | |

Record the pass 2 baseline before the change. If over budget, apply D3 = B.

## Done when

1. `pnpm run fetch` (once, with the new filters), `pnpm world`, `pnpm dev`, `pnpm typecheck`, `pnpm lint` and pyright strict pass. Fetch prints 53 `entrance` nodes and 3 `man_made` ways.
2. The optimized GLB has `facade_bloc`, `facade_other` and `roofs` with baked maps and `COLOR_0`.
3. All 52 on-building entrance nodes and all 70 rule entrances show a door, canopy and stair column; steps render and block the car.
4. At car camera height, window rows align with floors on 5-, 9- and 11-level blocs, balconies (open and glazed) vary per bloc, parapets and stair towers show, and tints differ between neighbouring blocs. The user confirms the blocs read as Crângași blocs against their own Street View viewing.
5. Chimney, water tower and tank render at their design heights; the car stops at their bases and at all building walls.
6. Budget table values are recorded and met.

## Not verified

- Blender 5.2.0 importing `COLOR_0` and exporting it with `export_vertex_color="ACTIVE"`. Fallback: one material per tint (7 apartment materials, +12 draw calls with shadows).
- ETC1S quality on the window atlas. Fallback: UASTC for the facade albedo.
- All design values: floor height, plinth, parapet, balcony, canopy and step sizes; landmark heights (chimney 60 m, water tower 32 m, tank 8 m); palette colours; balcony glazing share.
- Live Overpass counts may differ from the refreshed snapshot.

## Optional, not included

- Hipped roof on the school (needs a straight skeleton).
- Manual facade overrides `data/facades.json` (D4 = B).
- Rooftop communication masts (19 nodes) and the chimney mast.
- Ground-floor shops on blocs from POI nodes.
- Red-white aviation bands on the chimney.
- Window geometry on the ground floor (D1 = C).
- Night lighting / emissive windows.
