# ToyCity

Realistic three.js (WebGPU) world of 2 × 2 km in Crângași, Bucharest, built offline from OSM. The player drives an RC car. pnpm workspace: `pipeline/` (OSM → glb), `game/` (Vite, three.js, Rapier).

## Always

- Read `agent-docs/lessons-learned.md` before starting. Append non-obvious fixes as `- problem -> solution`.
- Update `local-docs/progress.md` when a step changes status.

## Read when needed

| When | Read |
|---|---|
| What is done, current pass, open items | `local-docs/progress.md` |
| Running a tool, CLI or script | `local-docs/tools.md` |
| Scope of a pass | `local-docs/2027-01-01-3d-data-sources/detail-passes.md` |
| Decisions, sources, licences | `local-docs/2027-01-01-3d-data-sources/data-plan.md` |
| Tool versions and verified APIs | `local-docs/2027-01-01-3d-data-sources/env-check.md` |
| Implementing a pass | `local-docs/<date>-pass-<n>/spec.md` |
