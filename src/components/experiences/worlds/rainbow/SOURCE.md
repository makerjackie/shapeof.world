# Rainbow · where the picture comes from

## Computed
- `rainbow-optics.ts` traces sunlight through a spherical drop: Snell's law, Fresnel losses, one or two inner reflections, the refractive index of water by wavelength (Hale & Querry 1973), the Sun's 0.53° width and an approximate diffraction blur for small drops. The result is a strip of colour by angle from the antisolar direction.
- `weather.ts` looks that strip up for every pixel, every falling drop and every puddle. The bows sit at 42° and 51° around the shadow of your head, sink as the Sun rises, and are cut off where the rain curtain ends. The light just inside the primary and the darker band between the two bows come from the same strip.
- A puddle shows the bow mirrored about the horizon. The light in it comes from other drops than the bow above: it goes down to the water first and then up to your eye.
- Your shadow is cast by the same Sun direction. Its edge softens with distance because the Sun is half a degree wide.

## Shown, not measured
- Storm clouds, distant rain, hills, trees, meadow, track and puddles are drawn from noise in the shader; no pictures are used. Water is a little shinier than real water so that the mirrored bow can be seen.
- The secondary bow is about 2.5 times brighter than traced, and the broad glow inside the primary is turned down by about half.
- Falling drops are enlarged. The rain that carries the bow is a flat curtain 60 m ahead, 220 m wide and 100 m high.
