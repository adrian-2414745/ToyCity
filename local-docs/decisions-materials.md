# Decisions: materials

## Source

- Textures are generated (Blender procedural, baked to PBR maps). Photos (orthophoto, Street View, Mapillary, Commons, `references/`) are visual reference only, never baked in.
- Blender PBR stage since pass 2 (pass 1 used flat colours): albedo and roughness baked through emission, tangent-space normals, AO from a displaced relief, packed ORM (AO, roughness, metalness 0).
- UVs in metres, repeat sampling. Seamless tiles for surfaces; 8-column atlases (4096 × 512, 3 m per column) for facades, with wall-coloured margins so mips do not bleed.
- Albedo neutral where a per-vertex `COLOR_0` tint applies (facades).

## Poly Haven scans (next step)

- Generic surfaces may use Poly Haven CC0 scans: asphalt, sidewalk concrete, curb stone, bare soil, bark. 1K–2K, KTX2, tiling breakup like the grass.
- First try: `asphalt_pit_lane` (roads, 2 m tile) and `cracked_concrete_02` (sidewalks, 2.23 m tile); 2K diff / nor_gl / arm in `assets/textures/polyhaven/`.
- Stay procedural (area-specific; may later be built from photo references): bloc facades and window atlas, balconies, per-bloc tints, road paint, grass/dirt/leaf mix, leaves, signage.
- ambientCG (CC0) is an alternative library.

## Planned

- Building-type dictionary with photo-referenced generated materials (see `decisions-buildings.md`).
- Road surface variants per street (OSM surface, road class, name hash) in one texture-array material, noise-blended at junctions (Later list).
