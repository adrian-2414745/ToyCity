# Decisions: street furniture and props

Pass 5 and later. Most choices are still open.

## Decided

- Snapshot already holds the OSM furniture points (see `decisions-data.md` for counts).
- Road signs: own drawn faces following Vienna Convention shapes (~6 faces: pedestrian crossing, give way, stop, priority road, no parking, bus stop). Reason: the Romanian standard SR 1848-1 is paid and copyrighted, public-domain status under Law 8/1996 art. 9 unverified, Commons SVGs mix CC0 and CC BY-SA. Commons as reference only.
- Quaternius models excluded (see `decisions-data.md`).
- Parked cars: placed randomly along streets (and in parking areas).

## Open

- Placement: rules plus the few OSM points, or Mapillary detected positions (needs a user token, CC BY-SA 4.0 share-alike on the derived data).
- Parked car count and extent (parking polygons ~500 cars, plus kerbside by blocs ~700).
- Prop model source: Kenney (CC0, low-poly), Poly Pizza (filter CC0; CC-BY 3.0 needs credit), Poly Haven (CC0, photoreal, 10–300× the triangle budget, needs decimation and rebake), Sketchfab (per-model licence), or own procedural Blender props.

## Rough budget (survey estimate)

- Rules give ~1,200 lamps (every 30 m), ~470 benches, ~250 bins, ~175 signs, ~75 traffic lights, ~1,200 parked cars.
- Cars dominate triangles: use ≤ 800-triangle cars or distance culling (see `performance-optimisations.md`).
- Collision: poles and signs as thin boxes, benches and cars as boxes.
