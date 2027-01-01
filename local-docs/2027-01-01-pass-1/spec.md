# Pass 1 spec: massing world + drivable box

Date: 2027-01-01. Inputs: `../2027-01-01-3d-data-sources/data-plan.md`, `../2027-01-01-3d-data-sources/env-check.md`.

## Goal

Flat 1 km² world from OSM: ground, building blocks, road strips, water, parks, pitches, edge walls. A kinematic box you drive around with collision. Perf overlay. Empty dev panel on the right. 60 fps minimum in Chrome with WebGPU.

## Decisions

| # | Topic | Decision |
|---|---|---|
| 1 | Scope | Massing only. No sidewalks, kerbs, textures, props, roof shapes. |
| 2 | Blender | Not used in pass 1. |
| 3 | Output | One `world.glb` for the whole area. Tiles later. |
| 4 | Car | Kinematic box, Rapier `KinematicCharacterController`. |
| 5 | Dev panel | Empty shell. |
| 6 | TypeScript | 6.0.3 + typescript-eslint 8.79.0 (peer `typescript <6.1.0`, verified). |
| 7 | Collision | Built at runtime from the glb building mesh as one fixed Rapier trimesh, plus ground cuboid and 4 edge-wall cuboids. No separate collision file. |
| 8 | Materials | Flat-colour `MeshStandardMaterial` per category. One merged mesh per category. |

## Environment (verified)

- Windows 11, Node 24.11.0, pnpm 10.33.0, Chrome 159 (WebGPU on RTX 4070 confirmed in T3 Code browser panel).
- three 0.188.0: import from `three/webgpu`. `await renderer.init()` once, then `render()`. `renderer.info.render.drawCalls` / `.triangles` exist, reset each frame.
- @dimforge/rapier3d-compat 0.21.0: `world.createCharacterController`, `computeColliderMovement`, `enableSnapToGround` exist.
- gltf-transform 4.5.1: `meshopt` works without KTX. Game needs `MeshoptDecoder` on `GLTFLoader`.
- tsconfig needs `skipLibCheck: true` (proj4 types).
- pnpm: add `esbuild` to `onlyBuiltDependencies`.

## Repo layout

```
package.json              workspace root, packageManager pnpm@10.33.0, engines node >=24.11
pnpm-workspace.yaml
tsconfig.base.json        strict, skipLibCheck
eslint.config.js          typescript-eslint, typed
.gitignore                node_modules, dist, pipeline/out, game/public/world.glb
data/osm.json             committed Overpass snapshot
pipeline/
  src/fetch.ts
  src/osm.ts              typed Overpass JSON -> polygons/lines (own converter, no osmtogeojson)
  src/project.ts          proj4 tmerc at centre -> metres
  src/generate.ts         writes pipeline/out/world.raw.glb
game/
  index.html
  src/main.ts
  src/world.ts            load glb, build colliders
  src/car.ts
  src/camera.ts
  src/perf.ts
  src/devpanel.ts
  public/world.glb        output of pnpm world
```

## Pipeline

### 1. Fetch (`pnpm run fetch`)

- Overpass, bbox 44.450489,26.031813,44.459473,26.044399, `out geom`.
- Features: `building`, `building:part`, `highway`, `natural=water`, `water`, `landuse`, `leisure=park|pitch|playground|garden`.
- Writes `data/osm.json`. Run by hand; the build reads the snapshot only.
- Print feature counts per tag. If `building:part` count > 0, stop and report before generate handles it.

### 2. Generate (`pnpm generate`)

- Projection: tmerc at 44.454981, 26.038106. Three axes: x = east, y = up, z = -north. Metres.
- Clip every polygon and line to the bbox rectangle (clipper2-ts).
- Buildings: height = `height` tag, else `building:levels` × 3 m, else 3 m. Walls as quads, flat roof via earcut, inner rings as holes. Flat normals.
- Roads: width = `lanes` × 3 m if tagged, else by type:

| highway | width |
|---|---|
| primary, secondary, tertiary | 7 m |
| residential, unclassified, living_street | 6 m |
| service | 4 m |
| footway, path, pedestrian, cycleway, steps | 2 m |

  Inflate centrelines with clipper2-ts, union per group (roads, footways), triangulate with earcut. y = 0.02 m (roads), 0.03 m (footways), to avoid z-fighting.
- Water, park/grass, pitch/playground: polygons at y = 0.01 m.
- Ground: projected bbox rectangle (1001.7 × 998.3 m) at y = 0.
- Meshes, one per category, named: `ground`, `buildings`, `roads`, `footways`, `water`, `parks`, `pitches`.
- Writes `pipeline/out/world.raw.glb` via gltf-transform core API.

### 3. Optimize (`pnpm optimize`)

- `gltf-transform optimize pipeline/out/world.raw.glb game/public/world.glb --compress meshopt --texture-compress false --join-named false --palette false` (creates `game/public` first).
- Keep the named meshes (no merge across categories).

`pnpm world` = generate + optimize.

## Game (`pnpm dev`, Vite 8.4.6)

- Renderer: `WebGPURenderer({ antialias: true })`, ACES tone mapping. Fullscreen canvas.
- Lights: `HemisphereLight`, `DirectionalLight` sun with one shadow map (2048², ~60 m frustum) that follows the car.
- Load `world.glb` with `GLTFLoader` + `MeshoptDecoder`. Assign flat colours by mesh name.
- Physics: Rapier world, fixed step 1/60 s.
  - Colliders: trimesh from `buildings` mesh, ground cuboid, 4 edge walls (2 m high) on the bbox edges.
- Car: box 0.45 × 0.15 × 0.25 m (RC scale), cuboid collider, kinematic position body.
  - W forward, S reverse, A/D turn, R reset, `[` / `]` gear down/up (1–6).
  - Forward 8 m/s × gear, reverse 4 m/s, turn rate 2 rad/s. Fixed height (bottom at 0.02 m), no gravity.
  - Own mover with `world.intersectionWithShape` (5 cm sub-steps, 1 cm margin, slide by trying rotated directions, rotation checked before turning). Rapier `KinematicCharacterController` not used: it sank into the ground cuboid and tunnelled through walls at angles.
  - Render position and yaw interpolated between physics steps.
  - Gear and speed shown bottom-left above attribution.
  - Start: generate finds the road centreline vertex nearest the world centre and stores it in the glb scene `extras.start` as `[x, z]`. The game reads it.
- Camera: chase, 1.5 m behind, 0.6 m above the car, smoothed follow.
- Perf overlay, top-left: fps, frame time (ms), draw calls, triangles. Updated every 0.5 s.
- Attribution, bottom-left: "© OpenStreetMap contributors".
- Dev panel: right side, 320 px wide, full height, hidden by default, toggled with the backquote key. Empty. `devpanel.ts` exports the content element for later controls.

## Done when

1. `pnpm run fetch`, `pnpm world`, `pnpm dev` run without errors.
2. `pnpm typecheck` (tsc strict, both packages) and `pnpm lint` pass.
3. In Chrome (T3 Code browser panel), the game runs on the WebGPU backend and shows the world with buildings at their heights.
4. The box drives on the ground, stops at buildings and at the edge walls.
5. Fps stays at 60 or above while driving across the whole area; overlay shows draw calls < 30.
6. Dev panel opens and closes with the backquote key.

## Optional, not included

- ODbL GeoJSON export of generated geometry (needed once the app is published).
- WebGL2 fallback check via `forceWebGL` query parameter.
- Tiles, LODs, frustum tuning.
- Rapier vehicle controller, car model, gamepad.
- Dev panel controls (wireframe, collision debug, teleport).
