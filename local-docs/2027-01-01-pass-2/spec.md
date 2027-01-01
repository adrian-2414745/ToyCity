# Pass 2 spec: road network

Date: 2027-01-01. Inputs: [detail passes](../2027-01-01-3d-data-sources/detail-passes.md), [data plan](../2027-01-01-3d-data-sources/data-plan.md), [environment check](../2027-01-01-3d-data-sources/env-check.md), [pass 1 spec](../2027-01-01-pass-1/spec.md).

## Goal

Replace the massing strips with a continuous road network, raised sidewalks, curb transitions, parking surfaces, footways, cycleways and the mapped footway underpass. The RC car drives across junctions and uses curb ramps to reach sidewalks. Keep the 60 fps desktop target.

## Decisions

| Topic | Decision |
|---|---|
| Input | Build offline from the committed snapshot. Use shared OSM node IDs to identify junctions and crossing legs. |
| Intersections | Union same-level asphalt footprints before triangulation. Use the resulting junction polygons and edges for both surface generation and collision layout. |
| Widths | Keep pass 1 type defaults. Use 4 m for a tagged single lane, otherwise 3 m per tagged lane. |
| Sidewalks | 2 m on tertiary roads and 1.5 m on residential roads by default. Honor explicit side tags and use mapped sidewalk geometry where present. |
| Curbs | Use a 0.15 m curb on 2 m sidewalks and 0.12 m on 1.5 m sidewalks. Use tagged curb heights and short concrete ramps at mapped crossings. |
| Output | One optimized KTX2-textured `world.glb`, a separate road collision payload and an updated ODbL geometry export. |
| Car and materials | Dynamic Rapier raycast vehicle and Blender-baked road materials. |

## Environment (verified)

- Windows 11, Node 24.11.0, pnpm 10.33.0, TypeScript 6.0.3 strict. The environment check records Chrome 159 and WebGPU on RTX 4070.
- Installed Clipper2 3.0.1 exposes `inflatePathsD`, `rectClipLinesD` and `booleanOpDWithPolyTree`. Reuse earcut 3.3.0 for polygons with holes.
- Installed gltf-transform 4.5.1 supports scene extras and primitive attributes. Reuse the workspace meshopt command with `--join-named false --palette false --texture-compress false`.
- Installed three 0.188.0 uses `three/webgpu`, `GLTFLoader.loadAsync` and `setMeshoptDecoder`. Rapier compat 0.21.0 provides `World.createVehicleController` and `ColliderDesc.trimesh`.
- Native Blender executable exists at `D:\blender-5.2.0-windows-x64\blender.exe`. The environment check records headless GLB export with Blender 5.2.0 and strict checking with fake-bpy-module-5.2 20261230 and pyright 1.1.414.
- KTX-Software 4.4.2 is installed in `C:\Program Files\KTX-Software\bin`. Prepend that directory to PATH when an existing shell cannot resolve `ktx`.

## Repo layout changes

| Path | Change |
|---|---|
| `pipeline/src/osm.ts`, `pipeline/src/fetch.ts` | Preserve way node IDs, retain tagged point features and recognize parking polygons. The manual fetch includes `node["highway"="crossing"]`, `node["kerb"]` and `node["barrier"="kerb"]` in the same bbox. |
| `pipeline/src/roads.ts`, `pipeline/src/generate.ts` | Generate the road layer, collision proxies and ODbL export. |
| `pipeline/src/materials.py`, pipeline scripts | Bake and export materials before optimization. Publish the collision payload alongside the optimized GLB. |
| `game/src/world.ts`, `game/src/car.ts` | Load road collision and baked materials and drive the dynamic chassis. |
| `game/public/world.glb`, `game/public/collision.bin` | Generated runtime assets. |
| `pipeline/out/world.geometry.geojson` | Generated ODbL geometry export with OSM attribution. |

## Pipeline

### 1. Snapshot and normalization

Counts below are raw element counts before clipping. The refreshed snapshot contains 308 elements: 291 ways, 17 nodes and zero relations. The 136 building ways and 136 highway ways are unchanged. The highway-tagged total rose from 136 to 153. Preserve way node IDs and standalone node coordinates during normalization.

| Feature | Saved snapshot |
|---|---|
| Crossings | 2 `highway=footway + footway=crossing` ways, 672135034 and 672135039. Both connect the two mapped carriageways of Bulevardul Constructorilor. 17 `highway=crossing` nodes. |
| Kerbs | Seven crossing nodes carry `kerb`: five `lowered`, one `flush` and one `no`. Zero `raised` or `barrier=kerb` nodes. |
| Parking | 0 `amenity=parking` polygons or other parking-tagged elements. 5 `service=parking_aisle` ways. |
| Cycleways | 3 `highway=cycleway` ways and 1 tertiary way with `cycleway:both=shared_lane`. |
| Sidewalks | 6 ways with `sidewalk` or `sidewalk:*` keys, including 2 with the literal `sidewalk` key. One additional `footway=sidewalk` way. |
| Underpass | 1 `highway=footway + tunnel=yes + layer=-1` way, 1083024658. It connects footway ways 984092173 and 1083024657. One other `layer=-1` way is private service driveway 993996393 with no tunnel tag. |
| Other paths | 23 footway ways total, including the two crossings, the sidewalk and the tunnel. Also 3 paths, 3 steps and 1 pedestrian way. |

Keep fetch manual and generation offline.

### 2. Generate

- **Roads and intersections.** Use the existing metre projection and bbox. Join same-level road legs at shared nodes. Buffer road centrelines by half-width, union the leg footprints through each junction, clip the result to the bbox and triangulate once, preserving holes and median islands. Use one road surface at y = 0.02 m. Keep below-grade ways out of grade-level junctions.
- **Sidewalks and curb faces.** Generate side bands from road edges. Wrap bands around junction corners, subtract asphalt, building footprints and water, and merge overlaps. Prefer explicit mapped side and sidewalk geometry over the default. Use no default sidewalk along service roads. Form curb faces along road-facing raised edges. Also close exposed slab edges where the car can approach from the surrounding ground.
- **Crossings.** Match each crossing node to its road by shared node ID. On every matched road with sidewalks, project across the road perpendicular to its local centreline and open each existing sidewalk edge. Use `kerb=lowered` or an absent tag for a 0.02 m beveled lip, `flush` or `no` for zero lip, and `raised` for the regular curb height. Ramp from the lip to sidewalk height over 1 m within a 2 m-wide opening. Keep both crossing ways and use their axes to find curb intersections, extending to outer sidewalk edges where needed. Where the features overlap, use one opening and give the crossing node's height priority. Use identical edges and heights for render geometry and collision.
- **Parking.** Use mapped polygons when supplied. For the saved snapshot, generate asphalt aprons by widening each of the five parking aisles by 2.5 m per side beyond its road footprint. Clip against buildings, water and sidewalks and union with adjoining asphalt. These are generated parking surfaces with approximate extents.
- **Footways and cycleways.** Keep the pass 1 path widths and merge adjoining concrete paths with sidewalk surfaces where they meet. Trim independent paths and cycleways at asphalt boundaries. Use asphalt for standalone cycleways. The shared-lane tag uses the existing roadway surface.
- **Underpass.** Use the tagged tunnel alignment and place its floor 2.5 m below grade as a design value. Ramp the two connected footway approaches down to the portals. Cut their footprints from the ground render and collision, line the cut with simple walls, and keep the tunnel span covered. Use the matching deck and floor as distinct support surfaces. The separate private driveway stays out of the surface road network.
- **Meshes and collision.** Merge render geometry by material. Write UVs in metres (1 UV unit per metre), using ground-plane coordinates on horizontal surfaces and distance along the curb and height on curb faces. Generate separate low-poly fixed proxies for asphalt, raised slabs, curb faces, ramp wedges and underpass surfaces. Derive their boundaries from the same clipped polygons. Write metre-space indexed proxy triangles to `collision.bin`, grouped by drivable surfaces and blocking faces. Use simple ground proxies with approach cutouts in place of the full ground cuboid. Keep the existing building and boundary collisions.
- **Export.** Keep the scene start position on grade-level asphalt with enough chassis clearance. Export the new generated geometry with ODbL attribution.

### 3. Bake and optimize

- Run native Windows Blender from `BLENDER_BIN`, defaulting to `D:\blender-5.2.0-windows-x64\blender.exe`. Run with `-b --factory-startup --python-exit-code 1 --python pipeline/src/materials.py`. Use typed Python with pyright 1.1.414 in strict mode, targeting Python 3.13. Install `fake-bpy-module-5.2==20261230` in the checking venv and use Blender's bundled Python at runtime. Follow the environment check for pyright's venv and `reportMissingModuleSource` settings.
- Import `pipeline/out/world.raw.glb` with `bpy.ops.import_scene.gltf`. Assign procedural asphalt, concrete and curb stone to their named meshes. Use concrete for sidewalks and footways. Keep placeholder materials for the other meshes.
- Use `bpy.ops.object.bake` in Cycles to bake one seamless 1 m × 1 m tile per material on a separate bake mesh with UVs spanning 0–1. Bake albedo and roughness through emission, tangent-space normals from surface relief and AO from the tile relief. Use 1024 × 1024 lossless PNGs, sRGB for albedo and linear for data maps. Pack AO in red, roughness in green and zero metalness in blue of one data PNG. Embed the textures in the GLB with repeat sampling on the original metre-scale UVs.
- Export `pipeline/out/world.baked.glb` with `bpy.ops.export_scene.gltf`, using GLB format. Preserve named meshes, world coordinates, material slots and scene `extras.start`. Restore the scene extra after export if the round trip drops it.
- Run generate → bake → optimize via `pnpm world`. Encode normals as UASTC using `uastc --slots normalTexture`, then encode the remaining albedo and ORM textures as ETC1S. Run these slot-specific KTX2 commands before `optimize` so they cannot decode final meshopt geometry. Use `--join-named false --palette false --texture-compress false` for the meshopt optimize step. Publish the GLB and matching `collision.bin` in `game/public`.

## Game

- Keep the GLB materials for asphalt, concrete and curb stone in the loader. Initialize KTX2Loader after WebGPU initialization and serve the Basis transcoder JavaScript and WASM from Three's `examples/jsm/libs/basis` via Vite's public directory. Load the road collision payload as fixed Rapier trimeshes. Use the node world matrix when extracting building vertices from the GLB because mesh quantization can add node transforms.
- Replace the kinematic mover in `game/src/car.ts` with a 0.45 × 0.15 × 0.25 m (X/Y/Z), 2 kg dynamic cuboid chassis with continuous collision detection. Use `world.createVehicleController(chassis)`, `indexUpAxis = 1` and `setIndexForwardAxis = 0`. Add four wheels with `addWheel` at local X = +0.23 m in front and −0.19 m in back, Y = 0 and Z = ±0.12 m. Suspension points down (0, −1, 0), and the axle vector is (0, 0, 1).
- Each wheel is 0.16 m in diameter and has a 0.08 m radius. Use 0.15 m suspension rest length and 0.14 m maximum travel. Set stiffness 80 and compression and relaxation damping 4. Use chassis angular damping 4 and eight CCD substeps. Place a massless 4 × 3 × 25 cm front lip collider at local X = 0.24 m and Y = −0.06 m to put chassis contact ahead of the front wheel rays.
- W drives forward and S brakes before reversing (W likewise brakes if moving backward). Use up to 12 N per rear wheel and 0.35 N·s braking per wheel. Set the drive force to 4 N per rear wheel to keep the chassis stable from rest. A/D steer the front wheels up to ±0.45 rad. Neutral throttle coasts. Use `[` and `]` for gears 1–10, with forward speed limits of 2, 4, 6, 8, 10, 12, 14, 20, 25 and 30 m/s. Reverse is limited to 3 m/s. Cut drive force at the gear limit and brake above it using the chassis velocity along its forward axis. Show selected gear and speed limit.
- Use solid curb faces. The chassis must clear a 0.12 m curb face before the front rays can sample the top at speed and stop against a 0.15 m curb. Lowered and flush crossings must remain traversable at low speed.
- Call `updateVehicle(1 / 60, ...)` before `world.step()` on each fixed tick. Filter wheel rays to ground and road support colliders. Interpolate chassis position and rotation between physics ticks with `acc / STEP` and use the interpolated pose for the chase camera. R resets to the start pose at road height plus 0.202 m and clears linear and angular velocity. Reset both interpolation poses together.

## Done when

1. `pnpm world`, `pnpm dev`, `pnpm typecheck`, `pnpm lint` and pyright strict pass using the saved snapshot. The optimized GLB retains the baked maps and repeating metre UVs, and the game displays the loaded materials.
2. Same-level junction polygons share boundaries without gaps, duplicate surface area or visible flicker. The car traverses representative junctions, including a divided-road crossing, without snagging.
3. The car climbs full-height 12 cm curbs at speed in a direct approach and stops at 15 cm curbs. It traverses lowered and flush openings at low speed in both directions, including both crossing ways wherever they meet sidewalks. Check every eligible crossing node for the tagged or default curb profile. Buildings and bbox walls block the chassis, and reset and gear changes work while driving.
4. The five source aisles contribute parking surfaces, three standalone cycleways render, and the tunnel connects both approaches beneath a continuous surface above. The car can follow the tunnel floor without snapping onto the deck. Overhead driving remains on the surface.
5. The ODbL export includes pass 2 geometry and the game displays attribution. Visible Chrome with WebGPU sustains 60 fps on the target desktop while driving. Record draw calls, triangles and frame time.

## Optional, not included

- Tiles and LODs.
- Crosswalk paint and parking bay markings.
