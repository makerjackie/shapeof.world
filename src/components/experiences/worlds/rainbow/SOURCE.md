# Rainbow · where the picture comes from

## Computed
- `rainbow-optics.ts` traces sunlight through a spherical drop: Snell's law, Fresnel losses, one or two inner reflections, the refractive index of water by wavelength (Huibers 1997, Eq. 3), the Sun's 0.53° width and an approximate diffraction blur for small drops. The result is a strip of colour by angle from the antisolar direction.
- `weather.ts` looks that strip up for every pixel, every falling drop and every puddle. The bows sit at 42° and 51° around the shadow of your head, sink as the Sun rises, and are cut off where the rain curtain ends. The light just inside the primary and the darker band between the two bows come from the same strip.
- A puddle shows the bow mirrored about the horizon. The light in it comes from other drops than the bow above: it goes down to the water first and then up to your eye.
- Your shadow is cast by the same Sun direction. Its edge softens with distance because the Sun is half a degree wide.

- `drop/light.ts` traces the beam in the big drop with the same functions as the sky: Snell's law at each surface, equal angles at each bounce, the exit angle folded around the direction back to the Sun. The angles on the page (42.0° at most after one bounce, 51.1° at least after two) are for 550 nm.
- `drop/probe.ts` reads the colour of the carried drop from the same strip that paints the bows, at the angle between the drop and the shadow of your head.

## Changed in the big drop so that it can be seen
- **The colours part four times wider than in water.** The refractive index is moved away from its value at 550 nm by a factor of 4 (`WIDENED`). In water, red (640 nm) and violet (425 nm) leave less than 2° apart, which is a hair's breadth at this size. The page says so above the slider. The middle of the spectrum stays at its real angle, and the carried drop and the sky use the real spread.
- **Bounced light is drawn far too bright.** At the angle of the primary bow our Fresnel calculation reflects about 6 % at the back of the drop; the rest leaves there. The drawing keeps 80 % after one bounce and 52 % after two, and shows the light that escapes as a short fading beam. The strip that paints the sky uses the real losses.
- The picture is tilted: sunlight comes down at 20° in it and at 12° in the sky. The angles between the rays do not change.
- The path is drawn in the plane through the centre of the drop and is not bent again by the front of the drop on its way to the viewer. The beam is 11 % of the drop's radius thick, chosen for the drawing; sunlight covers the whole face, which is what “照亮整颗雨滴” shows: 24 thin rays at even steps from the middle to the edge, all equally bright as they arrive. Rays that enter far apart leave close together near 42°, and that crowding is traced, not painted. The thicker beam under the visitor's hand moves to 42° at half strength at the same time, so the edge looks somewhat brighter than the rays alone would make it. Rays already passed by hand stay on as thin lines.
- The meadow behind the drop is this world's own weather without its bow. The drop bends it with real refraction through a ball (index 1.331 to 1.340), mirrors by Schlick's approximation, and is lit by a Sun placed for the picture.
- In the sky, painting the bow by hand hides it where the drop has not been. That is a mask on the picture, not optics.

## Read for the drop, 2026-12-28
- [Met Office, Rainbows](https://weather.metoffice.gov.uk/learn-about/weather/optical-effects/rainbows), read in full: light bends on entering, part of it reflects off the inside, it bends again on leaving; the second bow comes from two reflections and has its colours reversed; the band between them is darker.
- [Atmospheric Optics, Primary Rainbow](https://atoptics.co.uk/blog/primary-rainbow/), read in full: red outermost, the sky inside the bow bright, the disk brightening strongly towards its rim.
- The angles are our own calculation from Snell's law with the index of Huibers 1997, checked by the unit tests against the closed form cos²i = (n² − 1)/(k² + 2k).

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
- A drop marks the moment the visitor enters the interval by hand. The pitch difference between the two orders is illustrative. Code and original content follow the repository licensing.
- When WebGL 2 is absent or lost, `sky-diagram.ts` computes the same camera rays, intersections with the finite curtain, and angular lookup on a CPU grid of about 170,000 pixels or fewer. In that mode the background is a schematic sky and ground. Clouds, puddles, grass, shadows and individual falling drops are omitted.

The weather renderer asks WebGL 2 to decline major performance caveats. If a moving sky still takes over 100 ms per frame for five consecutive frames (gaps of 2 s or more excluded), this visit uses the same simplified sky as the no-WebGL path. This is a rendering budget only. The sightline and the two wavelength samples continue to use the original optical model.

## A step toward the rain, checked 2026-12-29
- [Georgia State University, Primary and Secondary Rainbows](https://www.hyperphysics.phy-astr.gsu.edu/hbase/atmos/rbowpri.html) places the primary between about 40° and 42° from the antisolar point. [University of Kentucky, Rainbows](https://www.pa.uky.edu/sciworks/courses/light/rainbo.htm) explains why that direction runs through the shadow of the observer’s head.
- The side view follows one ray at the top of the primary. Using the existing 550 nm index and Snell calculation gives 41.955° from the shadow direction. The gold stroke marks the current path and the pale stroke records the path from the starting point. Their colours distinguish positions, not wavelengths.
- The Sun is 12° high in this example. The eye is 1.65 m high and the curtain starts 60 m away. After moving 8 m toward it, the point of return is 8 × tan(41.955° − 12°) ≈ 4.61 m lower. These distances set the scale of the illustration. No change to the optical constants or to the rain field.

## 声音来源

本轮新增的拟音和环境声音由 OpenAI Sound 生成。生成提示词和剪辑区间见 [声音清单](../../../../../scripts/sound/prompts.json) 中的 `rainbow`。成品随站点及离线应用提供，按仓库 `LICENSING.md` 的原创内容条款使用。
