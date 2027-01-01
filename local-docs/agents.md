# Agents

One agent per system. Send follow-up work to its thread with `t3_thread_send`. Start a new `delegate_task` only when the row says "new", the thread has compacted too often, or the user asks for another model; then replace the link here.

| System | Covers | Agent (model) | Thread |
|---|---|---|---|
| Car | Blender RC car model and export, car.ts, Rapier physics, tyre collision, jump, gears | Claude Opus 5.5 | [Car tyre collision](t3-thread://v2/60d05ac3-b3e8-45bc-a65d-de33cdb61b27/thread:delegated-task:command%3Amcp%3Ab458d53d-bb38-484a-bd1b-b51372ffc820%3Adelegate-task%3A956b945c-9033-4358-9e6c-4a79a9d4ad64) |
| Materials | textures, Poly Haven scans, Blender bake, KTX2 | Claude Opus 5.5 | [Poly Haven road + sidewalk textures](t3-thread://v2/60d05ac3-b3e8-45bc-a65d-de33cdb61b27/thread:delegated-task:command%3Amcp%3Ab458d53d-bb38-484a-bd1b-b51372ffc820%3Adelegate-task%3Ae67286a0-a6cc-4a12-83a5-57a62ec746c5) |
| Vegetation | trees, hedges, grass, canopy data | Claude Opus 5.5 | [Trees and hedges](t3-thread://v2/60d05ac3-b3e8-45bc-a65d-de33cdb61b27/thread:delegated-task:command%3Amcp%3Ab458d53d-bb38-484a-bd1b-b51372ffc820%3Adelegate-task%3A9de5600f-2491-412d-9eff-0fb5e5a677fc) |
| Buildings | facades, balconies, building types | Claude Opus 5.5 | [Balcony corner gaps](t3-thread://v2/60d05ac3-b3e8-45bc-a65d-de33cdb61b27/thread:delegated-task:command%3Amcp%3Ab458d53d-bb38-484a-bd1b-b51372ffc820%3Adelegate-task%3Ab24cfd13-b881-4491-8c89-9c47c9af75dd) |
| Roads | road mesh, markings, curbs, bridges | Claude Opus 5.5 | [Road lines, zebras and OSM refresh](t3-thread://v2/60d05ac3-b3e8-45bc-a65d-de33cdb61b27/thread:delegated-task:command%3Amcp%3Ab458d53d-bb38-484a-bd1b-b51372ffc820%3Adelegate-task%3Ae250ac83-85fd-4fa3-b744-1d37ed46e762) |
| Rendering | sky, lighting, minimap, culling, LOD, fps | Claude Opus 5.5 | new |
| Data and pipeline | OSM fetch, area, generate, optimize | Claude Opus 5.5 | new |
