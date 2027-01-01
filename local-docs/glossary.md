# Glossary: game tech used in ToyCity

Term: meaning. *Italic*: where ToyCity uses it.

# In the game

## Pipeline and assets

- **Offline pipeline / asset pipeline**: tools that build game assets ahead of time, not in the game. *`pnpm world`: fetch → generate → bake → optimize.*
- **Procedural generation**: creating content with code and rules instead of by hand. *Roads, sidewalks, facades, balconies, entrances from OSM data plus rules.*
- **glTF / glb**: standard 3D file format (glb = single binary file). *`world.glb`, `rc-car.glb`.*
- **Mesh**: a 3D shape made of vertices and triangles. *One merged mesh per material category, e.g. `roads`, `facade_bloc`.*
- **Mesh merging / batching**: combining many objects into one mesh to cut draw calls. *All buildings of one material are one mesh.*
- **Quantization**: storing vertex positions with fewer bits to shrink files. *16-bit positions (about 3 cm steps) after the area grew to 2 × 2 km; each mesh gets its own grid, so flat layers need more than 3 cm spacing or a check.*
- **Mesh compression (meshopt)**: lossless packing of mesh data in the glb. *gltf-transform `meshopt`; game uses `MeshoptDecoder`.*
- **Headless**: running a program without its window, from scripts. *Blender `-b` in `pnpm bake`; the car model build.*
- **Snapshot**: saved copy of source data so builds are repeatable. *`data/osm.json` from Overpass.*

## Rendering

- **Renderer / backend**: the code that draws the scene on the GPU. *three.js `WebGPURenderer`, WebGPU backend in Chrome.*
- **Draw call**: one command to the GPU to draw one mesh with one material. Fewer is faster. *~22 per frame with the world, 66 with the car model.*
- **Triangle count**: how many triangles are drawn per frame. *~2.5M per frame, 100 fps on an RTX 4070.*
- **Frame time / fps**: time to draw one frame; 16.7 ms = 60 fps. *User measured 10 ms.*
- **Frame budget**: the limit on draw calls, triangles and time per frame. *Targets: ≤ 30 draw calls, ≤ 1.2M triangles, 60 fps (world now exceeds the triangle target but runs at 100 fps).*
- **Far plane**: the maximum distance the camera draws. *3000 m.*
- **Tone mapping**: converting bright HDR light values to screen colours. *ACES Filmic.*
- **Shadow map**: a depth image from the sun used to draw shadows. *One directional sun shadow following the car.*
- **Render target**: drawing into an off-screen image instead of the screen. *Minimap renders into a 160 × 160 target at 10 Hz.*
- **Orthographic camera**: a camera without perspective (parallel lines stay parallel). *Minimap top-down view; car model comparison renders.*
- **Frustum culling (per instance)**: skipping objects outside the camera's view volume (frustum); per instance means each copy of an instanced mesh is tested, not the whole mesh. Does nothing for merged whole-world meshes (tiling would enable it). *Trees: 50 m cell grid, then each tree's bounding sphere, against the view widened by 8° per side; visible trees are written into the instance buffers.*
- **Screen-space quad**: a rectangle drawn directly on screen, used to show an image. *The minimap image each frame.*

## Materials and textures

- **PBR (physically based rendering)**: materials described by real properties: albedo (colour), normal, roughness, metallic, AO. *Asphalt, concrete, curb stone, facades.*
- **Albedo / base colour**: the surface colour without lighting.
- **Normal map**: an image that fakes small bumps and dents. *Window frames, tiles.*
- **ORM map**: one texture packing AO (R), roughness (G), metallic (B).
- **Baking**: rendering procedural materials or detail into textures once, offline. *Blender bakes albedo/normal/ORM in `pnpm bake`.*
- **UVs**: 2D coordinates telling where a texture lands on a mesh. *Metre-scale UVs: 1 texture unit = 1 m, so textures repeat at real size.*
- **Tiling texture**: a texture that repeats without visible seams. *Asphalt, concrete, plaster.*
- **Texture atlas**: many small images packed into one texture. *Window bay atlas for blocs.*
- **KTX2 / Basis (ETC1S, UASTC)**: GPU-compressed texture format; less GPU memory, fast loading. *ETC1S for colour/ORM, UASTC for normal maps.*
- **Vertex colour**: a colour stored per vertex, used for tinting. *Per-bloc facade tint (`COLOR_0`).*
- **Procedural material**: a material computed from math and noise, not from photos. *All materials except road asphalt; photos only as reference.*
- **Scanned (photoscanned) texture**: PBR maps captured from a real surface, sold or shared as a tiling set. *Road asphalt: Poly Haven `asphalt_pit_lane` (CC0), 2K diff / nor_gl / arm.*
- **Tile size / UV scaling**: the real-world size one texture repeat covers; metre UVs are divided by it. *Asphalt 2 m, grass 4 m.*
- **Mipmaps**: smaller pre-filtered copies of a texture used for distant or angled pixels; stops shimmer but blurs.
- **Anisotropic filtering**: samples a texture along the stretched direction at grazing angles, so ground far from a low camera stays sharp instead of blurring. *8× on roads, sidewalks, curbs, markings, grass and facades.*
- **Node material / TSL**: a three.js material whose shading is built from code nodes (Three Shading Language). *Grass colour: texture mixed with noise of the world position.*
- **Anti-tiling**: hiding texture repetition by mixing a second, rotated and rescaled sample of the same texture using a noise mask. *Grass: 4 m tile plus a 0.37× rotated sample.*
- **Low-frequency tint**: large-scale colour variation from world-position noise, independent of the texture tile. *Worn earth patches (~25 m) on the grass.*

## Car

- **Rigid body**: a physics object that does not bend. *The car chassis.*
- **Dynamic vs kinematic body**: dynamic is moved by forces; kinematic is moved by code. *Pass 1 kinematic box → now dynamic.*
- **Collider**: the invisible shape physics uses for contact. *Chassis cuboid plus a thin front lip.*
- **Raycast vehicle**: a car whose wheels are rays cast down to find the ground, with spring suspension. *Rapier `DynamicRayCastVehicleController`.*
- **Suspension (stiffness, damping, rest length, travel)**: the spring between wheel and body. *Wheel height follows `wheelSuspensionLength`.*
- **Arcade handling**: simplified, game-friendly physics instead of full simulation. *Pitch and roll locked, yaw set from speed and steering, no sideways slip.*
- **Yaw / pitch / roll**: turning left-right / nose up-down / tilting sideways.
- **Impulse**: an instant push to a body. *Space jump: 3.96 N·s up for ~0.2 m.*
- **Fixed timestep**: physics runs at a constant rate, independent of fps. *60 Hz.*
- **Interpolation**: blending between the last two physics states for smooth rendering. *Car pose and wheel spin.*
- **CCD (continuous collision detection)**: prevents fast objects passing through walls. *Enabled on the chassis.*
- **Sleeping**: physics stops simulating a resting body to save time. *Turned off for the chassis (it broke the jump).*
- **Pivot / origin**: the point an object rotates around. *Each wheel's pivot is at its hub.*
- **Rigid-part / hierarchical / procedural animation**: moving separate child objects from code. *Wheels spin, steer and bob from physics values.*
- **Chase camera**: a camera following behind the player. *1.5 m behind, 0.6 m above, smoothed.*

## Roads

- **Road graph**: roads as connected lines (edges) meeting at nodes. *OSM ways joined by shared node IDs.*
- **Centreline buffering / offsetting**: widening a road line into a polygon. *clipper2 inflate by half the width.*
- **Polygon union / boolean ops**: merging overlapping shapes. *Junction polygons without gaps or overlaps.*
- **Triangulation**: turning a polygon into triangles. *earcut.*
- **Z-fighting**: flicker where two surfaces sit at the same height. *Avoided with small height offsets (0.01–0.03 m).*
- **Curb / lowered curb / flush**: raised edge / ramped edge at a crossing / no step. *From OSM `kerb=*` on crossing nodes.*
- **Collision proxy**: a simple shape for physics instead of the detailed render mesh. *`collision.bin`: road, slabs, curb faces, ramps.*
- **Trimesh collider**: a physics collider made of triangles. *Buildings and road proxies in Rapier.*
- **Road markings (decal-style mesh)**: thin flat polygons laid just above a surface instead of painting a texture. *`road_markings`: centre and lane lines, zebras, 2 cm above the asphalt.*
- **Polyline offsetting**: shifting a line sideways by a fixed distance, mitring the corners. *Lane boundaries from the road centreline.*
- **Dash pattern**: repeating painted/gap lengths measured along a line. *3 m dash, 6 m gap.*

## Buildings

- **Massing**: simple box shapes showing building volume. *Pass 1.*
- **Extrusion**: raising a 2D footprint into a 3D shape. *Footprint × height from `building:levels` × 3 m.*
- **Facade / bay / floor**: building front / one vertical column of windows / one storey.
- **Hash-based variation**: picking a style from a number derived from an ID, so it is random but stable. *Way ID → one of 7 tints and window/balcony variants.*
- **Party wall**: a wall shared with a neighbouring building. *Left blank, no balconies.*
- **Landmark**: a unique, recognisable object. *Chimney, water tower, tank.*

## Water

- **Water plane**: a flat surface for lakes and rivers. *Lacul Morii, Dâmbovița.*
- **Barrier collision**: invisible or visible walls stopping the player. *1 m fence with thin collision boxes; invisible bbox edge walls.*

## Sky and lighting

- **Skybox / sky dome**: a large shape around the camera showing the sky. *`SkyMesh` following the camera.*
- **Atmospheric scattering (Rayleigh, Mie)**: light scattering in air; Rayleigh makes blue sky, Mie makes haze around the sun. *rayleigh 2.5, mieCoefficient 0.002.*
- **Directional light / hemisphere light**: sun-like parallel light / sky-and-ground ambient light.

## UI and debug

- **HUD / overlay**: on-screen info over the game. *fps, frame time, draw calls, triangles; gear and speed.*
- **Minimap**: small map of the surroundings. *100 × 100 m, E/N metres, lat/lon, nearest building ID.*
- **Dev panel**: a debug panel for tools and toggles. *Backquote key, empty for now.*
- **Spatial index / grid lookup**: dividing space into cells for fast nearest-object search. *50 m grid over `buildings.json`.*

## Data and geo

- **OSM / Overpass**: OpenStreetMap data / its query API.
- **bbox**: the rectangle of the play area. *2 × 2 km.*
- **Projection (local ENU, tmerc)**: converting lat/lon to flat metres. *Origin at the area centre; x = east, y = up, z = −north.*
- **ODbL**: the OSM licence; derived geometry must be shared with attribution.

## Vegetation

- **Instancing**: drawing many copies of one mesh in one draw call, each with its own transform. *One `InstancedMesh` per tree variant and material (bark, leaves), split into a shadow-casting set (< 35 m) and a plain set; instance matrices come from `trees.json`, rebucketed every 0.25 s.*
- **Canopy height model (CHM)**: raster of tree heights from satellite or lidar. *Meta/WRI 1 m tile `120322103.tif`; `pnpm canopy` writes `data/tree-peaks.json`.*
- **Local maxima / peak detection**: finding pixels higher than all neighbours in a window, one per tree crown. *7 × 7 px (6 m) window, ≥ 4 m, then 3 m minimum spacing: 11,538 peaks, 8,783 trees.*
- **Scatter / placement rules**: distributing objects by rules (spacing, random offset, exclusion zones). *Peaks on buildings, water, pitches, decks dropped; peaks on pavement moved ≤ 3 m to grass with 0.75 m clearance; species by zone and position hash.*
- **Weber-Penn tree model**: parametric tree growth (levels of branches, angles, taper). *Sapling Tree Gen in headless Blender, 4 species × 2 variants.*
- **Alpha cutout (leaf cards)**: flat quads with a leaf texture where transparent pixels are discarded (alpha test), drawn double-sided. *Leaf clusters rendered in Blender to a 2 × 2 RGBA atlas; `alphaTest` 0.5 with alpha to coverage.*
- **Alpha to coverage**: with MSAA, turns alpha-tested edges into partial coverage so cutouts are antialiased. *Leaf material.*
- **Spherical (crown) normals**: leaf-card normals pointing out from the crown centre so a crown shades like one soft volume. *Set in Blender; the game uses the geometry normal on both sides (`normalViewGeometry`).*
- **Draw distance cap**: hiding objects beyond a radius to keep cost bounded. *Trees beyond 500 m hidden (`DRAW_RADIUS`).*

# Not yet

## Planned

- **Decal (textured)**: a thin textured layer on top of a surface. *Cracks, worn paint, arrows (road lines are plain meshes now).*
- **Impostor / billboard**: a flat picture of a 3D object that faces the camera, used far away. *Distant trees (trees stage 2).*
- **Post-processing / AO**: effects applied to the finished image; ambient occlusion darkens corners. *Rendering realism step.*
- **IBL (image-based lighting)**: lighting the scene from an image of the sky. *Rendering realism step.*
- **Volumetric clouds**: 3D clouds rendered through a volume, not a flat layer. *Later list.*

## Known but not used

- **Tiling / chunks**: splitting the world into grid cells so parts can be culled or streamed. *Deferred; the fallback if fps drops.*
- **LOD (level of detail)**: simpler versions of a model used far from the camera. *Not used yet.*
- **Rigging / bones / skinning**: a skeleton that deforms a mesh. *Not used; no deforming parts.*
