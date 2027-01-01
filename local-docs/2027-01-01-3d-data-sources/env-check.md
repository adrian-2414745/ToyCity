# Environment check, 2027-01-01

Scope: tooling for the pipeline in `data-plan.md`. All tests ran in a session scratch directory. Nothing was installed globally. This file is the only repo change.

## Summary

| Tool | Version | Status | Notes |
|---|---|---|---|
| Node | 24.11.0 | OK | `C:\Program Files\nodejs` |
| npm / pnpm | 11.6.1 / 10.33.0 | OK | Latest pnpm is 12.31.0, not needed. corepack 0.34.0 |
| bun, volta | none | Missing | Not resolvable in Git Bash or PowerShell (PATH entries exist, no executables). Not needed |
| git / git-lfs | 2.42.0 / 3.3.0 | OK | `gh` not found on PATH |
| Python (Windows) | 3.10.6, 3.11 (Anaconda) | OK | Only needed for stubs and pyright |
| Blender Windows | 5.2.0 LTS, Python 3.13.13 | OK | `D:\blender-5.2.0-windows-x64`. Headless GLB export passed |
| Blender WSL | 5.2.4 LTS, Python 3.13.13 | OK | Headless GLB export passed. No OptiX, CUDA only |
| fake-bpy-module-5.2 | 20261230 | OK | pyright strict works |
| pyright | 1.1.414 (npm) | OK | |
| three / @types/three | 0.188.0 | OK, one typing gap | WebGPU and WebGL2 fallback verified in Chrome |
| Rapier (compat) | 0.21.0 | OK | Runs in Chrome |
| gltf-transform | 4.5.1 | OK | KTX2 needs the `ktx` CLI |
| KTX-Software | not installed | **Action needed** | 4.4.2 tested from an extracted copy |
| TypeScript | 7.1.2 | OK with caveat | typescript-eslint requires `<6.1.0` |
| Streets GL | MIT, last commit 2025-08-21 | Reference only | |
| GPU | RTX 4070, 12 GB, driver 610.88 | OK | i5-13600K, 32 GB RAM; WSL sees 15 GB |
| Chrome | 159.0.8154.113 | OK | WebGPU backend active, also headless |
| Disk | C: about 260 GB free | OK | |

## Blockers

None for starting pass 1. One item is needed before the optimize stage produces KTX2: install KTX-Software 4.4.x (not in winget or choco search results).

## Blender

### What ran

- Both builds: `-b --factory-startup` version print, then a script that creates a cube, assigns a Principled BSDF material, and exports GLB. Both wrote a valid 1936-byte `.glb`. Draco and meshopt libraries were found in both.
- WSL output went to `/tmp/toycity-envcheck` (removed afterwards) and also to a Windows path through `/mnt/c`. Both worked.
- The running WSL Blender was not touched. Port 9876 was still listening after the tests.
- New materials already have a node tree. `use_nodes` is not needed.
- AO bake test: 4096x4096, 256 samples, 400x400 grid plus 100 cubes, GPU only. Single machine, two runs each, with the user's desktop apps running.

| Build / device | Run 1 | Run 2 |
|---|---|---|
| Windows 5.2.0, OptiX | 12.6 s | 11.5 s |
| Windows 5.2.0, CUDA | 12.2 s | 12.2 s |
| WSL 5.2.4, CUDA | 12.9 s | 13.8 s |

The scene is small, so it does not show how OptiX and CUDA differ on heavy scenes.

### Comparison

| | Windows 5.2.0 | WSL 5.2.4 |
|---|---|---|
| Patch level | 5.2.0 (built 2026-07-14) | 5.2.4 (built 2026-11-10) |
| Paths from Node on Windows | Direct | `C:\x` must become `/mnt/c/x` |
| Launch | `spawn(blender.exe, ...)` | `spawn('wsl.exe', ['-e', blender, ...])` |
| GPU | OptiX and CUDA | CUDA only (OptiX init error 7804) |
| Live MCP inspection | No | Yes, port 9876 |

`spawnSync('wsl.exe', ['-e', ...])` from Windows Node passed a path with a space correctly and returned the `--python-exit-code` value.

### Recommendation

Use **native Windows Blender** for the batch pipeline: one filesystem, no path translation, OptiX available. To match the patch level of the interactive instance, a portable Windows 5.2.4 zip next to the 5.2.0 folder is the cleanest option (not downloaded or tested here). 5.2.0 passed every check, so it is fine for pass 1.

- Read the executable from config or `BLENDER_BIN`. Do not hardcode it.
- If WSL 5.2.4 is chosen instead: convert every path argument (a drive-letter rewrite or `wsl -e wslpath -a`), pass relative paths inside job JSON, keep inputs and outputs on `C:`, and call `wsl.exe -e` so no shell re-parses arguments. In Git Bash set `MSYS_NO_PATHCONV=1`. `/mnt/c` I/O is slower than native; not measured on large files.
- Always pass `--factory-startup --python-exit-code 1`, so addons do not load and script errors fail the build.

The user's `/usr/bin/blender` also exists (distro package, dated 2024). Do not use it; use the full 5.2.4 path.

## Python typing

- Setup: Python 3.10 venv, `pip install fake-bpy-module-5.2==20261230`, pyright with `typeCheckingMode: strict`, `pythonVersion: "3.13"`, `venvPath`/`venv`.
- The venv's Python version does not matter much: the package is stubs for pyright, which analyses as 3.13. Blender runs the scripts with its own 3.13.13.
- The stubs cover the 5.2 series, so they fit 5.2.0 and 5.2.4.
- Negative test passed: a wrong attribute and a wrong operator argument type were both reported.
- The cube script needed one fix (an `x or addon_utils.enable(...)` expression) and one `# pyright: ignore[reportUnknownMemberType]` on `addon_utils.enable`. The fixed script still ran in Blender. After that it had no errors.
- `reportMissingModuleSource` warnings for `bpy` and `addon_utils` are expected with stubs. Set `reportMissingModuleSource: false`.
- Do not `pip install` the stubs into Blender's Python.

## TypeScript runtime

### What ran

- Vite 8.4.6 app in headless Chrome: `WebGPURenderer` from `three/webgpu`, TSL from `three/tsl`, meshopt decoder and KTX2Loader loading a UASTC GLB, Rapier world with 60 steps and a vehicle controller (no wheels added).
- Default: WebGPU backend. `forceWebGL: true`: WebGL2. With `navigator.gpu` removed before load: fell back to WebGL2 without code changes. Read-back pixel was identical in all cases.
- `vite build` succeeded.

### Findings

- `renderAsync()` is deprecated: `await renderer.init()` once, then `render()`.
- Addons import from `three/addons/...`. Import `three/webgpu` everywhere, not `three`.
- KTX2Loader needs the files from `three/examples/jsm/libs/basis` served when using `setTranscoderPath`. `detectSupport(renderer)` must run after `init()`.
- `@types/three` 0.188 typing gap: `color(..).add(uniform(color))`, `add(colorA, colorB)` and `colorNode.mul(uniform(color))` fail under strict `tsc`. `c.rgb.add(u.rgb)` and `mix(c, u, t)` type-check.
- Set `skipLibCheck: true`. Without it, proj4's types fail on the missing optional `geotiff` types.
- TS 7.1.2 type-checked the test project (apart from the TSL gap above). If typed linting with typescript-eslint is wanted, use TypeScript 6.0.3.
- Test bundle was 5.4 MB (2.0 MB gzip) in one chunk, without code splitting. `rapier3d-compat` embeds its wasm; `@dimforge/rapier3d` with a Vite wasm setup is an option if load size matters.
- Also ran in Node: earcut, proj4 (a local tmerc at the area centre gave about 500 m to the bbox corner), clipper2-ts inflate and union.
- pnpm 10 test install worked. It skips `esbuild`'s build script: list it in `onlyBuiltDependencies`.

## KTX2

- gltf-transform `etc1s` and `uastc` fail without KTX-Software: `Command "ktx" not found. Please install KTX-Software 4.4.0+`. It calls `ktx`, not `toktx` or `basisu` (update the wording in `data-plan.md`).
- Tested KTX 4.4.2: downloaded the official installer, SHA-256 matched the GitHub asset digest (`1f323b0f...57fe`), extracted with 7z (not installed), put `bin` on PATH. `etc1s` and `uastc` both succeeded.
- 5.0.0 is at release candidate 2; stay on 4.4.2.
- `optimize --compress meshopt --texture-compress webp` works without KTX.
- Options: run the installer, or have the pipeline use an extracted copy in a gitignored `tools/` folder.
- Suggested use: UASTC for normal maps, ETC1S or UASTC for albedo and ORM after visual comparison.

## Packages

Latest versions from `npm view` on 2027-01-01.

| Package | Latest | Published | License | Pin for pass 1 |
|---|---|---|---|---|
| three | 0.188.0 | 2026-12-21 | MIT | `0.188.0` |
| @types/three | 0.188.0 | 2026-12-21 | MIT | `0.188.0` |
| @dimforge/rapier3d-compat | 0.21.0 | 2026-09-25 | Apache-2.0 | `0.21.0` |
| @dimforge/rapier3d | 0.21.0 | 2026-09-25 | Apache-2.0 | alternative |
| @gltf-transform/core, functions, extensions, cli | 4.5.1 | 2026-09-28 | MIT | `4.5.1` |
| earcut | 3.3.0 | 2026-12-22 | ISC | `3.3.0` (own types) |
| clipper2-ts | 3.0.1 | 2026-12-17 | BSL-1.0 | `3.0.1` |
| clipper2-js | 1.2.4 | 2024-01-01 | BSL | not used, stale |
| clipper2-wasm | 0.4.0 | 2026-05-18 | BSL-1.0 | fallback if speed matters |
| proj4 | 2.23.1 | 2026-12-26 | MIT | `2.23.1` (own types) |
| typescript | 7.1.2 | 2026-12-17 | Apache-2.0 | `7.1.2` |
| vite | 8.4.6 | 2026-12-24 | MIT | `8.4.6` |
| tsx | 4.23.18 | 2026-12-29 | MIT | `4.23.18` |
| meshoptimizer | 1.3.0 | 2026-09-25 | MIT | via gltf-transform |
| three-mesh-bvh | 0.10.1 | 2026-12-09 | MIT | not needed in pass 1 |
| pyright | 1.1.414 | 2026-09-09 | MIT | `1.1.414` |
| osmtogeojson | 3.0.0-beta.5 | 2022-10-18 | MIT | **do not use** |

- `osmtogeojson` is unmaintained and pulls vulnerable `@xmldom/xmldom` (critical) and `htmlparser2`/`domutils` (high). Write a small typed converter for Overpass JSON (`out geom`) instead.
- `npm audit` also reported moderate `glob`/`minimatch` issues in the test tree.
- Do not add `@types/earcut` or `@types/proj4` (stubs).

## Streets GL road graph

Source: GitHub API and raw files from `StrandedKitty/streets-gl`, branch `dev`.

- MIT. Last commit 2025-08-21. Not archived. Not published as a library as far as its `package.json` shows (an app, webpack build, TypeScript 4.9).
- `src/lib/road-graph`: six files, 526 lines. Depends on its own `Vec2` and `MathUtils` plus `rbush`. No road-graph tests seen in the tree.
- Code relies on non-strict null handling (`let closest: Vec2 = null`) and has fixed constants in the segment trimming.
- Verdict: small enough to port, not usable as a dependency. Use it as a reference for intersection polygons, or vendor and rewrite to strict TypeScript with tests, keeping the MIT notice. For pass 1 road strips, clipper2-ts inflate plus union is enough. Road graph work belongs to pass 2.

## Recommendations for pass 1

1. **pnpm 10.33.0** with `"packageManager": "pnpm@10.33.0"`, `"engines": {"node": ">=24.11"}`, exact versions, `@types/node` 24.x.
2. Workspace with pipeline and game packages; `tsconfig` with `strict` and `skipLibCheck`.
3. Blender: Windows 5.2 native, path from config (see above).
4. `fake-bpy-module-5.2==20261230` and `pyright==1.1.414` in a `requirements-dev.txt`.
5. KTX-Software 4.4.2 before the KTX2 step; the optimize stage should check `ktx --version` and fail clearly.
6. Use `clipper2-ts`, own Overpass converter, `three/webgpu` imports.

## Not verified

- Visible-window frame rate and performance in the game.
- Blender 5.2.4 for Windows.
- Large-scene bake times and WSL file I/O cost.
- typescript-eslint setup.
