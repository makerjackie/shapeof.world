# Rainbow · where the picture comes from

## Computed
- `rainbow-optics.ts` traces sunlight through a spherical drop: Snell's law, Fresnel losses, one or two inner reflections, the refractive index of water by wavelength (Huibers 1997, Eq. 3), the Sun's 0.53° width and an approximate diffraction blur for small drops. The result is a strip of colour by angle from the antisolar direction.
- `weather.ts` looks that strip up for every pixel, every falling drop and every puddle. The bows sit at 42° and 51° around the shadow of your head, sink as the Sun rises, and are cut off where the rain curtain ends. The light just inside the primary and the darker band between the two bows come from the same strip.
- A puddle shows the bow mirrored about the horizon. The light in it comes from other drops than the bow above: it goes down to the water first and then up to your eye.
- Your shadow is cast by the same Sun direction. Its edge softens with distance because the Sun is half a degree wide.

## Shown, not measured
- Storm clouds, distant rain, hills, trees, meadow, track and puddles are drawn from noise in the shader; no pictures are used. Water is a little shinier than real water so that the mirrored bow can be seen.
- The secondary bow is about 2.5 times brighter than traced, and the broad glow inside the primary is turned down by about half.
- Falling drops are enlarged. The rain that carries the bow is a flat curtain 60 m ahead, 220 m wide and 100 m high.


## Fixed sightline
- [Huibers, Applied Optics 36 (1997), 3785–3787](https://doi.org/10.1364/AO.36.003785) reduces the [Quan & Fry (1995) formula](https://doi.org/10.1364/AO.34.003477) to wavelength alone. The existing coefficients correspond to fresh water at 25 °C. The model uses nm, air index 1, unpolarized light and spherical drops. The visible profile integrates 26 equal-width samples from 400 to 700 nm with a flat source spectrum. It omits solar absorption lines.
- [Met Office](https://weather.metoffice.gov.uk/learn-about/weather/optical-effects/rainbows) describes the continuous colour band and its reversal in the second bow. A drop redirects existing light. The 430 nm square and the 660 nm circle mark two geometric caustics within that band. They are not emission lines or measurements of brightness. The markers are offset sideways for legibility. The smaller angular distance to the two sampled intervals selects which bow is labelled.
- The eye stays still. A sightline 20° above horizontal points down the symmetry plane. Each crest elevation is the antisolar radius for that wavelength and reflection count minus solar elevation. The ring fills when the sightline lies in the inclusive interval between the two sample crests. A finite solar disc and our approximate diffraction blur can still give the window light outside that interval. A crest with negative elevation lies below the geometric horizon.
- The world opens on the bows alone. The sightline is its own step, after the one that raises the Sun. Older links to the opening that carry a Sun height lead to that step.
- The starting height of 12°, the 20° sightline and a 0.1° input step are teaching choices. At 22° solar elevation the primary straddles the sightline. At 31° the secondary straddles it in the opposite order. At 55° both crests lie below the horizon. The model rounds displayed degrees to tenths.
- The short Web Audio drop sound is an original interaction cue on entering an interval by hand. Its pitch is arbitrary. No recorded audio, images, or third-party assets were added. Code and original content follow the repository licensing.
- When WebGL 2 is absent or lost, `sky-diagram.ts` computes the same camera rays, intersections with the finite curtain, and angular lookup on a CPU grid of about 170,000 pixels or fewer. In that mode the background is a schematic sky and ground. Clouds, puddles, grass, shadows and individual falling drops are omitted.

The weather renderer asks WebGL 2 to decline major performance caveats. If a moving sky still takes over 100 ms per frame for five consecutive frames (gaps of 2 s or more excluded), this visit uses the same simplified sky as the no-WebGL path. This is a rendering budget only. The sightline and the two wavelength samples continue to use the original optical model.
