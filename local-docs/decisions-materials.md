# Decisions: materials

## Source

- Textures are generated (Blender procedural, baked to PBR maps), except the Poly Haven scans below. Photos (orthophoto, Street View, Mapillary, Commons, `references/`) are visual reference only, never baked in.
- Blender PBR stage since pass 2 (pass 1 used flat colours): albedo and roughness baked through emission, tangent-space normals, AO from a displaced relief, packed ORM (AO, roughness, metalness 0).
- UVs in metres, repeat sampling. Seamless tiles for surfaces; 8-column atlases (4096 × 512, 3 m per column) for facades, with wall-coloured margins so mips do not bleed.
- Albedo neutral where a per-vertex `COLOR_0` tint applies (facades).

## Poly Haven scans

- Done: `roads` material uses `asphalt_pit_lane` (2 m tile), 2K diff / nor_gl / arm from `assets/textures/polyhaven/`; arm is used as ORM as is.
- `materials.py` loads the jpgs in `apply_maps` (no procedural bake for roads); `generate.ts` divides the road metre UVs by 2, like grass (÷ 4). KTX2 through `pnpm optimize`: diff and arm ETC1S (~0.65 / 0.42 MB), normal UASTC (~4.8 MB); world.glb 33.3 → 37.9 MB.
- Sidewalks: `cracked_concrete_02` (2.23 m tile) tried and reverted by user choice; `footways` stays procedural. The files stay in `assets/textures/polyhaven/`.
- No tiling breakup yet; no obvious repetition seen at car height or top-down at 25 m and 90 m.
- Other generic surfaces may follow: curb stone, bare soil, bark. 1K–2K, KTX2.
- Stay procedural (area-specific; may later be built from photo references): bloc facades and window atlas, balconies, per-bloc tints, road paint, grass/dirt/leaf mix, leaves, signage.
- ambientCG (CC0) is an alternative library.

## Planned

- Building-type dictionary with photo-referenced generated materials (see `decisions-buildings.md`).
- Road surface variants per street (OSM surface, road class, name hash) in one texture-array material, noise-blended at junctions (Later list).
