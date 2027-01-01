# Tools

Versions and checks: `2027-01-01-3d-data-sources/env-check.md`.

| Tool | Version | Access | Use |
|---|---|---|---|
| Node | 24.11.0 | `node`, `C:\Program Files\nodejs` | Pipeline and game runtime |
| pnpm | 10.33.0 | `pnpm` (pinned in root `package.json`) | Workspace, scripts below |
| TypeScript | 6.0.3 | `pnpm typecheck` | Strict typecheck; 6.x for typescript-eslint |
| ESLint + typescript-eslint | 10.17.0 / 8.79.0 | `pnpm lint` | Typed lint |
| tsx | 4.23.18 | via pipeline scripts | Runs pipeline TS |
| gltf-transform CLI | 4.5.1 | `pnpm optimize` (`pipeline/node_modules/.bin`) | meshopt, KTX2 |
| KTX-Software | 4.4.2 | `ktx`, `C:\Program Files\KTX-Software\bin` (`assets.ts` prepends it to PATH) | KTX2 textures, called by gltf-transform |
| Blender (batch) | 5.2.0 | `BLENDER_BIN`, default `D:\blender-5.2.0-windows-x64\blender.exe`; `-b --factory-startup --python-exit-code 1` | Materials, bakes |
| Blender (interactive) | 5.2.4 WSL | Blender MCP, port 9876 | Live inspection only |
| Python + pyright | venv `pipeline/.venv`, pyright 1.1.414 | `pip install -r pipeline/requirements-dev.txt`; `pipeline/.venv/Scripts/pyright -p pipeline` | Strict typing of `pipeline/src/materials.py` |
| Vite | 8.4.6 | `pnpm dev`, port 5173; refuses to start if another dev server runs for the project | Game dev server |
| Chrome | 159 | T3 preview browser | WebGPU run and tests |
| Overpass API | | `pnpm run fetch` (not `pnpm fetch`) | Refresh `data/osm.json` |
| git | 2.42.0 | `origin` = `git@github.com:adrian-2414745/ToyCity.git` (SSH) | `gh` not installed |

## Scripts (root)

- `pnpm run fetch`: Overpass → `data/osm.json`. `OVERPASS_URL` overrides the endpoint (default overpass-api.de; mirror `https://overpass.private.coffee/api/interpreter`).
- `pnpm world`: generate → bake (Blender) → optimize (KTX2, meshopt) → `game/public/world.glb`, then `pnpm car`.
- `pnpm car`: copy `assets/models/rc-car/rc-car.glb` → `game/public/rc-car.glb`.
- `pnpm bake`, `pnpm optimize`: single stages (`pipeline/src/assets.ts`).
- `pnpm dev`, `pnpm typecheck`, `pnpm lint`.
