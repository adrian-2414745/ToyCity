# ToyCity

Realistic three.js (WebGPU) world of 2 × 2 km in Crângași, Bucharest, built offline from OSM. The player drives an RC car. pnpm workspace: `pipeline/` (OSM → glb), `game/` (Vite, three.js, Rapier).

## Always

- Read `agent-docs/lessons-learned.md` before starting. Append non-obvious fixes as `- problem -> solution`.
- Update `local-docs/progress.md` when a step changes status.
- Start sub-agents through T3 Code delegation (`delegate_task`), any provider including Claude, so each gets its own thread the user can talk to. No built-in subagents.
- Before starting an agent, reuse the system's thread from `local-docs/agents.md`.

## Read when needed

| When | Read |
|---|---|
| What is done, current step, open items, Later list | `local-docs/progress.md` |
| Decisions, sources, licences, tool versions (index first, then `decisions-<system>.md`) | `local-docs/decisions.md` |
| Build, run and check commands (`pnpm world`, `dev`, `typecheck`, `lint`, pyright, `run fetch`, `canopy`, `trees`, `car`), tool paths | `local-docs/tools.md` |
| Game tech terms; add new ones when a technique is introduced | `local-docs/glossary.md` |
| Culling, LOD and fps options | `local-docs/performance-optimisations.md` |
| Working on a step | Write a short spec in `local-docs/<date>-<slug>/` while working; when done, fold its decisions into `decisions-<system>.md` |
