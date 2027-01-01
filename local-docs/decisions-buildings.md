# Decisions: buildings

Pass 3 rules. All dimensions and landmark heights are design values (no OSM data); check against Street View by eye.

## Geometry

- Extruded from OSM footprints. Rejected generic bloc models (Sketchfab CC BY): real footprints and heights differ.
- Height: `height` tag, else `building:levels` × 3 m, else default (apartments 5 levels, industrial 6 m, others 3 m). Plinth 0.9 m if `building:levels:underground` is set, else 0.3 m. `roof:levels` ignored.
- Roofs flat with parapets for all buildings, including the 36 tagged pitched roofs. Pitched roofs need a straight skeleton; optional later.
- Party walls (edge midpoint 0.5 m outward lies inside another building): blank, no balconies or entrances.
- Landmarks from `man_made`: chimney (way 455736417, 60 m, tapered), water tower (455740291, 32 m), storage tank (1082697082, 8 m).
- Balconies: generated boxes merged into the facade mesh, on apartment edges with ≥ 4 bays, every second bay, 50% glazed by hash.
- Stair towers on apartments with ≥ 9 levels, one per entrance.
- No LODs. Fallback (not needed after measurement): 250 m detail cells hidden beyond 250 m.
- Not built: rooftop masts, ground-floor shops on blocs, night lighting.

## Facades

- Baked texture atlas, one quad per bay (≈ 3 m) per floor.
- Style: hash of the OSM way ID picks tint and window variants, carried in `COLOR_0` on one material (neutral albedo). Fallback if `COLOR_0` had not survived Blender: one material per tint. A manual per-bloc table from Street View is on the Later list.
- Building-type dictionary (e.g. bloc 4L type 1, supermarket) with photo-referenced generated materials: planned. Generic signage, no logos.

## Entrances

- OSM entrance nodes on outlines (≤ 0.5 m snap).
- Blocs without any: `max(1, floor(L / 20 m))` on the longest edge facing the nearest road (party walls excluded; longest candidate edge if none faces it).
- Each entrance: door column, canopy, steps; stair windows above on blocs; no balconies in that bay.

## Collision

- Building walls 0–3 m, landmark footprints and step sets in the blocking group of `collision.bin`. No balconies or canopies (above car height).
- Steps collide as one 0.3 m box. Reason: a 0.15 m riser leaves 3 mm against the 0.147 m chassis clearance.
