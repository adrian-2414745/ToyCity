# Decisions

Read this index, then the system file you need.

## Project-wide

1. Realistic look, real proportions, generated PBR textures; photos as reference only.
2. Offline pipeline builds all assets; the browser only loads them.
3. TypeScript strict everywhere; typed Python only inside Blender.
4. three.js WebGPURenderer (WebGL2 fallback) and Rapier.
5. Desktop only, 60 fps minimum; performance first.
6. Detail in passes: big features first.
7. Hard stop at the 2 × 2 km bbox; no traffic or pedestrians.
8. OSM (ODbL) is the primary data source; derived geometry published under ODbL with attribution.

## Systems

| System | File |
|---|---|
| Data sources, licences, snapshot, exclusions, OSM gaps, research to revisit | `decisions-data.md` |
| Pipeline stages, languages, Blender, optimize, KTX2, quantization, verified versions | `decisions-pipeline.md` |
| Area, bbox, edges, scope, performance rules | `decisions-world.md` |
| Roads, sidewalks, curbs, crossings, bridges, markings | `decisions-roads.md` |
| Buildings, facades, entrances, landmarks | `decisions-buildings.md` |
| RC car model and physics | `decisions-car.md` |
| Grass, trees, hedges | `decisions-vegetation.md` |
| Textures and materials | `decisions-materials.md` |
| Renderer, lighting, sky, camera, minimap | `decisions-rendering.md` |
| Street furniture, signs, parked cars, props | `decisions-furniture.md` |
