# Decisions: world

Area, edges, scope, performance rules.

## Area

- 2 × 2 km, Crângași / Giulești, Sector 6. Extended from 1 × 1 km on 2027-01-01, before pass 4, same centre; each edge moved out 500 m.
- BBox lat 44.445989–44.463973, lon 26.025531–26.050681; projected rect ±1000.86 × ±999.16 m. Centre 44.454981, 26.038106.
- Projection: tmerc at the centre, metres; x = east, y = up, z = −north. Float32 precision is fine at 1.4 km (no origin rebasing).
- Contents: Lacul Morii (1.43 km², 36% of the area) in the west; Ciurel interchange (bridges, layer 1–2) over the Dâmbovița and Splaiul on the south edge; industrial strip (chimney, water tower, tank) in the north; most buildings in the east half.

## Scope

- Look: realistic, real proportions, generated PBR textures. Rejected stylised low-poly.
- Detail is progressive: big features first, then finer passes. Order after pass 3: area extension → road lines → grass → trees → street furniture → small details (passes renumbered).
- Edges: hard stop at the bbox, 2 m walls. The west wall runs through the lake, the south wall through the Ciurel interchange. No context beyond the bbox.
- No traffic or pedestrians.
- Terrain flat. Tram, rail yard and metro not built: trams run on road asphalt, the yard renders as bare ground.
- Lake: simple ~1 m fence (posts and rails) along the water outlines, thin collision boxes, gaps where highways cross. No embankment.
- Ciurel bridges: simple elevated decks (see `decisions-roads.md`). Piers, railings and interchange detail are on the Later list.

## Performance

- Desktop only, 60 fps minimum; performance is the priority.
- One glb, merged by material, no tiles or LODs; full detail everywhere. Measured 100 fps / 10 ms at 2.44M triangles per frame (RTX 4070). Add tiling only if fps drops below 60. Merged meshes span the area, so frustum culling never skips them.
- Merge by material, instance repeated objects, texture atlases.
- Collision from simple proxies only, never render meshes.
- Frame budget (draw calls, triangles, frame time) checked at every step. Hidden T3 tabs cannot measure frame time; the user checks fps in a visible window.
- Early budgets (≤ 30 draw calls, ≤ 1.2M triangles) are superseded by the measured 2.44M triangles at 100 fps.
- Culling and LOD options: `performance-optimisations.md`.
