# Handoff: ToyCity, 2027-01-01

## Goal

Realistic 3D interactive world in three.js of a real 1 km² area in Bucharest. Player drives a toy RC car. Main session coordinates and plans; other agents do the work.

- Centre 44.454981, 26.038106 (Crângași / Giulești, Sector 6).
- BBox lat 44.450489–44.459473, lon 26.031813–26.044399.

## Status

- Done: data source research (2 agents), merged data plan, all key decisions.
- Not started: environment check, pass 1 spec, any code.
- Repo: https://github.com/adrian-2414745/ToyCity (push via SSH, `origin` = `git@github.com:adrian-2414745/ToyCity.git`). `gh` CLI is not logged in.

## Files

- `data-plan.md`: decisions, sources, pipeline, performance rules. Source of truth.
- `detail-passes.md`: what each pass 1–6 adds, sources, collision, Blender work, done-when.
- `terrain-imagery-gov.md`: DEM, orthophoto, gov data, land cover research.
- `buildings-osm-models.md`: OSM coverage counts, Overture, 3D models, street imagery, assets, tooling.

## Decisions (summary; details in data-plan.md)

- Hard stop at bbox edges. No traffic or pedestrians.
- Realistic look, real proportions, generated PBR textures.
- Progressive detail: passes 1–6 (massing → roads/sidewalks/kerbs → building detail → landscape → street furniture → decals).
- Nothing generated in browser. Offline pipeline: TypeScript (Node) fetch + generator → Blender headless (typed Python) for materials, bakes, LODs → gltf-transform / KTX2 optimize. Game only loads assets.
- Game: three.js WebGPURenderer + Rapier, TypeScript strict. Desktop, 60 fps minimum.
- Data: OSM primary (ODbL accepted; publish derived geometry, attribution in app). Mapillary at pass 5. Flat terrain in V1.
- Excluded: Google 3D Tiles / Street View / commercial imagery as data.

## Next steps

1. Environment check agent: Node version and package manager, Blender version and headless run, fake-bpy-module + pyright, current versions of three.js WebGPURenderer, Rapier, gltf-transform, earcut, Clipper2 TS port, proj4, KTX2 tools, Streets GL road-graph reuse. Model choice pending from user (`openai/gpt-6-luna` or `claude-agent/sonnet`).
2. Write pass 1 spec: fetch, generate ground/building boxes/road strips/water/parks/boundary/collision, optimize to glb, minimal WebGPU scene with drivable car and perf overlay.

## Notes

- Agents disagreed on tram 41: Overpass shows no rail/tram inside the bbox; tracks run just north and south.
- Realistic look: Poly Haven (CC0) props preferred over Kenney; data-plan.md V1 table still lists Kenney, pending update.
