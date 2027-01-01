# Decisions: car

Known issues: `car-issues-for-latter.md`.

## Model

- Own Blender model from `references/rc-car.png`, `assets/models/rc-car/` (v2: body clears tyres). v1 kept in `assets/models/rc-car-v1/`.
- Body + 4 wheels replace the box; physics unchanged by the model. Visual wheels follow suspension length and spin; visual steer smoothed.
- Optional: merge each wheel's 4 parts (~24 fewer draw calls).

## Physics

- Rapier raycast vehicle with a dynamic chassis (pass 2), replacing the pass 1 kinematic box. Rejected Rapier `KinematicCharacterController`: the cuboid sank into the ground and tunnelled through walls at angles.
- Handling: arcade. Pitch and roll locked, yaw rate from speed and steering, no lateral slip.
- RC scale: chassis 0.45 × 0.15 × 0.25 m, wheels 0.16 m diameter.
- Curbs: 12 cm climbable at speed, 15 cm blocks. Tyre collision boxes (massless, 12.7 cm above ground, 1 cm contact skin) stop tyres entering 15 cm curbs and walls.
- Space = jump (~0.2 m) to get onto sidewalks: one impulse per press with ≥ 2 wheels touching, none until landed. Chassis cannot sleep (stale velocity skewed jumps).
- Gears 1–10 with a speed limit per gear; reverse limited. R resets to the start pose.
- Fixed 60 Hz physics, render pose interpolated between steps.
- Known: hard 15 cm impacts can pitch or flip the chassis.
