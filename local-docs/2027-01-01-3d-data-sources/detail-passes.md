# Detail passes

How the world gains detail in layers: big features first, finer each pass. Each pass adds or refines a generator layer module; earlier layers are not rewritten.

## Shared base (all passes)

- Input: saved OSM snapshot `data/osm.json`.
- Normalize step (TypeScript, Node): lat/lon → local ENU metres at centre 44.454981, 26.038106, Y up; clip to bbox; derive missing values (height = levels × 3 m, road width = lanes × 3 m or 4 m single lane, material class).
- Output: typed feature list, e.g. `{type: "building", footprint, height, levels, name}`.

Each layer module reads features and outputs:

1. Render meshes: geometry in real metres (UVs at real scale), instanced for repeated objects.
2. Material names: e.g. `asphalt`, `sidewalk_concrete`, `bloc_plaster`, `grass`, `curb_stone`. A material library maps names to PBR texture sets (albedo, normal, roughness, AO).
3. Collision shapes: simple separate proxies (boxes, slabs, cylinders), never render meshes.

Pipeline stages: Generate (TypeScript) → Blender (typed Python: materials, bakes, LODs) → Optimize (gltf-transform, KTX2) → game loads `.glb` tiles + `collision.bin` + `meta.json`.

## Passes

### Pass 1: Massing

- Adds: ground plane, extruded building boxes, flat road strips, water (lake shore), park/pitch/playground areas as flat polygons, hard boundary walls.
- Sources: OSM buildings, highways, landuse, leisure, natural.
- Collision: ground, building boxes, boundary walls.
- Blender: placeholder materials, AO bake.
- Game: WebGPU scene, drivable RC car, perf overlay.
- Done when: whole bbox loads, car drives and collides with buildings and boundary, 60 fps on target desktop.

### Pass 2: Road network

- Adds: road surfaces with intersection polygons, sidewalks (rule-based, 1.5–2 m), curbs (0.12–0.15 m), lowered curbs at 17 crossings, parking areas, footways, cycleways, footway underpass.
- Sources: OSM highways, crossings, kerb tags, parking; Streets GL road-graph as reference.
- Collision: curb steps, sidewalk slabs, road surfaces.
- Blender: asphalt, concrete, curb stone materials.
- Done when: car drives on roads, bumps over curbs, crosses at lowered curbs; no gaps or overlaps at intersections.

### Pass 3: Buildings

- Adds: roofs (flat for blocs, type defaults), facade materials, window grids, entrances at 53 OSM entrance nodes, balconies, stairwell towers, industrial landmarks (chimney, water tower, tank).
- Sources: OSM building tags, entrances, man_made; Street View / Mapillary / Commons as visual reference only.
- Collision: mostly unchanged; entrance steps if reachable by car.
- Blender: facade PBR materials, building LODs.
- Done when: blocs read as Crângași blocs at street level; draw calls within budget.

### Pass 4: Landscape

- Adds: trees, grass, hedges, shrubs, playground equipment, pitch details (goals, fences), lake embankment and water surface.
- Sources: Meta/WRI 1 m canopy height (tree placement), Urban Atlas Street Tree Layer, OSM leisure/natural, placement rules.
- Collision: tree trunks (cylinders), hedges (boxes), playground frames.
- Blender: tree/shrub assets, decimation, LODs, instancing.
- Done when: green areas look planted; tree instancing keeps 60 fps.

### Pass 5: Street furniture

- Adds: lamps, benches, bins, fences, bollards, signs, bus stops, masts.
- Sources: Mapillary map features (free token needed, CC BY-SA), OSM amenity/barrier, placement rules (e.g. lamp every ~30 m).
- Collision: thin poles and boxes.
- Blender: Poly Haven CC0 props, decimated, LODs.
- Done when: streets have realistic furniture density; car collides with poles.

### Pass 6: Small details

- Adds: road markings, crosswalk paint, manhole covers, cracks, puddles, litter, stains (decals).
- Sources: OSM crossings and lanes, rules.
- Collision: none.
- Blender: decal textures.
- Done when: street-level close-ups hold up from RC car camera height.

## Every pass

- Frame budget check: draw calls, triangles, frame time; 60 fps minimum on desktop.
- ODbL geometry export updated; attribution in app.
