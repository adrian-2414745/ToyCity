# Decisions: pipeline

Offline build, languages, tools. Commands: `tools.md`.

## Shape

- No generation in the browser. An offline pipeline writes prebuilt assets; the game only loads them (runtime bookkeeping such as instance culling is fine).
- Stages: fetch (Overpass → `data/osm.json`) → generate (TypeScript: `world.raw.glb`, `collision.bin`, `buildings.json`, trees placement, ODbL GeoJSON `pipeline/out/world.geometry.geojson`) → bake (Blender) → trees (Blender) → optimize (gltf-transform + KTX-Software) → `game/public`.
- Each detail step adds a generator layer module; earlier layers are not rewritten.
- Custom TypeScript generator chosen. Rejected: OSM2World (MIT, generic look, no sidewalk/curb control without tags), Blender blosm/BlenderGIS (GUI step, not reproducible), vector tiles (flat extrusions only), Google tiles (forbidden).
- Streets GL road graph (MIT): reference only, not a dependency (app, non-strict nulls, no tests).
- Libraries: clipper2-ts (not stale clipper2-js), earcut, proj4, gltf-transform API, own typed Overpass converter. Do not add `@types/earcut` or `@types/proj4` (stubs; both ship types).

## Languages

- TypeScript strict for fetch, generator and game. TypeScript 6.0.3, not 7.x: typescript-eslint 8.79.0 needs `<6.1.0`.
- Python (typed, pyright strict, `fake-bpy-module-5.2` stubs) only inside Blender. Stubs go in `pipeline/.venv`, never into Blender's Python. Set `reportMissingModuleSource: false`.
- `skipLibCheck: true` (proj4 types reference missing optional `geotiff` types).
- pnpm 10: list `esbuild` in `onlyBuiltDependencies`.

## Blender

- Native Windows Blender 5.2.0 for batch, path from `BLENDER_BIN`. Reason: one filesystem, no path translation, OptiX available. Rejected WSL 5.2.4 for batch (path conversion, CUDA only, slower `/mnt/c` I/O); WSL Blender is for live MCP inspection only. Do not use `/usr/bin/blender` (2024 distro build).
- Always `-b --factory-startup --python-exit-code 1` so addons do not load and script errors fail the build.
- Blender bakes materials to PBR maps (albedo, normal, ORM). No lightmaps yet.

## Optimize

- KTX2 via KTX-Software 4.4.2 `ktx` (gltf-transform calls `ktx`, not `toktx`). Stay on 4.4.x; 5.0 was a release candidate.
- UASTC for normal maps, ETC1S for albedo and ORM. Encode KTX2 before the meshopt step (texture subcommands decode meshopt geometry).
- `optimize --compress false --join-named false --palette false`, then `meshopt --quantize-position 16`. Reason: default 14-bit positions give a 12.2 cm step at 2 km, as large as curbs and parapets; 16-bit gives ~3 cm. Quantization grids are per mesh, so coplanar meshes that must line up share one glb mesh (see grass, markings).
- Collision stays float32 in `collision.bin`, unaffected by quantization.

## Verified environment (2027-01-01)

- Node 24.11.0, pnpm 10.33.0, Chrome 159 (WebGPU), RTX 4070 12 GB, i5-13600K, 32 GB.
- Pinned: three / @types/three 0.188.0, @dimforge/rapier3d-compat 0.21.0, gltf-transform 4.5.1, earcut 3.3.0, clipper2-ts 3.0.1, proj4 2.23.1, vite 8.4.6, tsx 4.23.18, pyright 1.1.414, fake-bpy-module-5.2 20261230, geotiff 3.0.5.
- `rapier3d-compat` embeds its wasm (bundle ~5.4 MB). `@dimforge/rapier3d` with Vite wasm setup is the option if load size matters.
- clipper2-wasm 0.4.0: fallback if clipper speed matters.
- Not verified: Blender 5.2.4 for Windows, large-scene bake times.
