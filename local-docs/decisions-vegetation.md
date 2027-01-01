# Decisions: vegetation

Grass, trees, hedges. Canopy data facts: `decisions-data.md`.

## Grass

- Grass on open ground (not road, parking, sidewalk, footway, ramp, building, water, pitch, playground, low bridge ramp), except landuse industrial/commercial/retail/railway not covered by park/garden/grass/meadow, which stays bare (~1.5 km²). Rejected: only within 30 m of blocs plus parks (~0.67 km²) and all open ground (~1.64 km²).
- Grass and bare ground are two primitives of one `ground` mesh at y 0. Reason: separate meshes get separate 16-bit quantization grids and shared edges split by up to 1.5 cm.
- Look: Blender-baked grass / bare earth / leaf litter over a 4 m tile, blended in the shader by world noise with worn patches and shade to break tiling. Receives shadows, casts none, no collision.
- Later: parallax depth, instanced 3D tufts near the camera.

## Trees: placement

- From Meta/WRI canopy peaks, not rules. Reason: real layout; OSM has 0 trees. Rejected rule-only placement (loses real layout).
- Peaks: ~6 m window, ≥ 4 m, 3 m minimum spacing (was 4 m; 3 m gave +52% trees). Ties accepted (integer heights form plateaus).
- Dropped on buildings, water, pitches and bridge decks. Trunks need 0.75 m clear grass; pavement peaks moved ≤ 3 m or dropped.
- Species by rule: street (≤ 6 m from asphalt) poplar-weighted, bloc (≤ 20 m from apartments) linden-weighted, else locust-weighted. Variant and yaw by position hash.
- Height = peak × 1.3 (poplar 1.5), clamped per species. Reason: leaf-off winter imagery reads low.
- Later: fill the whole canopy area by crown size (~1.5–2.5× trees); undergrowth and shrubs near blocs.

## Trees: meshes

- Sapling Tree Gen 1.3.4 in headless Blender. Reason: tested headless, fits the Blender bake stage, many presets. Rejected: ez-tree (MIT but 4 species, textures of unknown source, outside the Blender flow), own space colonization (most work).
- Sapling code is GPL-3.0 (a Blender extension, installed in a scratch user dir); its bundled photo textures are not used. Own baked bark (one tileable texture per species) and leaf atlas.
- Species: linden, black locust, tree-of-heaven, poplar × 2 variants = 8 meshes. Survey suggested chestnut and maple; locust and tree-of-heaven chosen instead.
- 3–6k triangles per tree via Sapling parameters. Rejected Decimate: it flattened branches into blades.
- Leaves: alpha-cutout cluster cards, not leaf geometry.

## Trees: runtime

- InstancedMesh per variant and material, full meshes within 500 m, per-tree frustum culling; shadows only within 35 m.
- Billboards beyond ~80 m only if fps drops below 60 (original plan was billboards regardless).
- Trunk cylinder colliders. Hidden in the minimap (minimap trees planned).

## Hedges and bushes

- Hedges (trees stage 3): rule, outer edge of sidewalks bordering grass in residential blocs, gaps at paths and crossings. Geometry Nodes suits hedges and bushes.
- Optional: bushes from 2–4 m canopy peaks (~10k, thin by half).
- Remaining landscape: playgrounds, pitch details, embankment.
