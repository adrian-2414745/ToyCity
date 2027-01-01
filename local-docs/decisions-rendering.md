# Decisions: rendering

## Renderer

- three.js `WebGPURenderer` with the built-in WebGL2 fallback (verified: falls back without code changes when `navigator.gpu` is missing). Rapier physics.
- Import from `three/webgpu` everywhere (addons from `three/addons/...`). `await renderer.init()` once, then `render()`; `renderAsync()` is deprecated.
- KTX2Loader: serve the Basis transcoder from `three/examples/jsm/libs/basis`; `detectSupport(renderer)` after `init()`.
- `@types/three` 0.188 TSL typing gap: `color(..).add(uniform(color))` and similar fail strict tsc; `c.rgb.add(u.rgb)` and `mix(c, u, t)` type-check.
- `renderer.info` resets once per animation frame, so counts include the shadow pass.

## Lighting and post

- One realtime sun shadow map following the car (60 × 60 m, 2048²). Casters matched by mesh-name prefix (facades, roofs, bridges); grass and markings cast none; trees cast within 35 m.
- ACES tone mapping. Minimal post: AA + tone mapping.
- Baked lighting and AO: not built. "Rendering realism" step (sky IBL, AO, shadows, tone mapping) not started.
- Sky: three 0.188 `SkyMesh` following the camera, 2D clouds, sun at the directional light offset; output scaled × 0.4 (too bright for ACES at exposure 1). Volumetric clouds on the Later list.
- Anisotropic filtering (min(8, renderer max); max is 16 on the test GPU) on all maps (colour, normal, ORM) of facades and the ground-level materials seen at grazing angles: `roads`, `footways`, `curbs` (also bridge sides), `road_markings`, `grass`. `ground`, `water`, `pitches` have no textures.

## Camera and depth

- Chase camera; far plane 3000 m (area diagonal 2,830 m).
- Depth `depth24plus`, near 0.05 m: at 500 m the depth step (~0.3 m) exceeds cm layer offsets, so distant flat layers can z-fight. Options, not done: fog, `reversedDepthBuffer`.

## Minimap

- 100 × 100 m top-down view, bottom right, with E/N metres, lat/lon and nearest building ID. Redraws at 10 Hz into a 160 px target. Sky and trees hidden.
- Roofs look close to asphalt on the map (fix optional).
