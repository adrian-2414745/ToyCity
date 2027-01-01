# Performance optimisations

Baseline 2027-01-02: 100 fps / 10 ms on the user's RTX 4070, with 8,783 trees (500 m draw radius), one merged world glb.

## Current state

- World (buildings, roads, grass, markings): a few merged meshes spanning 2 × 2 km. No frustum or occlusion culling has any effect; all triangles are processed every frame, in the main and shadow pass.
- Trees: one InstancedMesh per species-variant and material. Trees within `DRAW_RADIUS` (500 m, `game/src/trees.ts`) are drawn if their bounding sphere meets the camera frustum widened by 8° per side (50 m cell grid, then per tree); trees within 35 m are always drawn and cast shadows. Rebuilt when the camera moves 1 m or turns 5°.
- Minimap: redraws the whole world at 10 Hz into a 160 px target; trees hidden.
- The GPU depth test skips shading hidden pixels, but vertices are still processed.

## Options

| # | Optimisation | Effort | Gain | Status |
|---|---|---|---|---|
| 1 | Per-tree frustum culling: draw only trees inside the camera view cone (grid lookup on CPU every few frames) | Low | Measured: start view 7.32M → 2.56–6.15M triangles (avg 4.09M, tree triangles −68%); dense area (300, −640) 15.5M → 5.2–8.4M (avg 7.06M, −54% total). Draw calls unchanged. Rebuild 0.06–0.16 ms CPU | Done |
| 2 | Occlusion culling for tree cells: ~50 m cells with three's `occlusionTest` / `renderer.isOccluded()`; result is one frame late, may pop briefly | Medium | Most cells hidden between tall blocs | Later |
| 3 | World tiling plus occlusion: split buildings, roads and grass into tiles so tiles behind the camera or behind blocs are skipped | High (pipeline and glb layout) | Large for the world meshes | Later |
| 4 | GPU-driven culling: compute shader tests every instance against the view and a depth buffer (Hi-Z) | High | Largest, scales to many objects | Later |
| 5 | Billboards / impostors for trees beyond 80 m (trees stage 2) | Medium | Far trees to 2 triangles each | Later |
| 6 | Merge each car wheel's 4 parts into one mesh | Low | ~24 fewer draw calls | Later |
| 7 | Tree shadows only near the car (done: within 35 m) | Low | Shadow pass cost | Done |

Do 2-5 when density option A, street furniture or parked cars push fps below 60.
