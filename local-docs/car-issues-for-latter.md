**Deviations and known issues**

- **One-frame curb glitch:** when a wheel crosses a curb edge at 6 m/s, it shows up to 12 cm inside the curb for one physics step. The vehicle's ground check runs before the car moves, so the wheel catches up one step late.
- **Self-shadowing:** I also turned on `receiveShadow` so the car is shaded by buildings. I saw no shadow artefacts on the car.
- **Smoothness:** the hidden tab could not show smoothness or frame rate while driving for real. You will need to check that in a visible window.

Optional, not included: merging the wheel parts (4 meshes to 1 per wheel) would cut about 24 draw calls.