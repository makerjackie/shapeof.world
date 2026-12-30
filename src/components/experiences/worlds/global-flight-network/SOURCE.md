# A historical flight network

## Data

The [OpenFlights airport and route databases](https://openflights.org/data)
are available under ODbL-1.0 and DbCL-1.0. See the [distribution notice](../../../../../public/assets/flow/NOTICE.md)
for the pinned sources, transformations, the binary layout and terms of reuse.
The input hashes are checked by [the builder](../../../../../scripts/build-openflights-data.mjs).
A route records one direction. Some airport labels and coordinates postdate
the last route updates in June 2014. Region names and groupings follow the
directory. The Chinese city labels are display names indexed by historical code.

One dot moving along a line indicates direction. It cannot tell you when a
plane flew, how often, how full it was or whether a ticket was available.
The opening is a deterministic sample of 1,162 of the 36,906 links. It
oversamples long routes for readability. Airport selection, routing and
connection counts use the complete filtered data, including the 3,052
codeshare-only links unless the demonstration explicitly filters them out.

## Experiments

- The destination count excludes the origin and counts an airport once across
  all qualifying paths. The one-change count includes nonstop destinations.
  Reachable regions include the origin region when a link stays within it.
- The search expands outgoing links in layers. Every way to make the minimum
  number of changes contributes to the tie count. The shortest total arc length
  breaks the tie. Removing an airport excludes all its incoming and outgoing
  links. A failed search only describes connectivity in these records.
- Each great circle uses a spherical Earth of radius 6,371 km. Interpolate
  the central angle in the plane through the centre and the two airports.
  The ruler changes longitude and latitude linearly on a plate carrée map,
  choosing the short interval across the date line. Its surface distance is
  the integral of `R sqrt(dφ² + cos²φ dλ²)` in radians, evaluated with
  512 midpoint samples. Projection background is in the
  [USGS map projections manual](https://pubs.usgs.gov/gip/70047422/report.pdf).
- The globe raises arcs for separation except during the ruler comparison.
  Heights, pulses, lighting, camera moves and map sounds are illustrative.
  The absence of wind, airspace constraints, schedules and transfer times
  makes this unsuitable for travel planning.
- Example checks cover the Enshi feeder, six single-change choices between
  Wuhan and New York JFK, and the loss of one choice when Beijing Capital
  closes. Removing codeshare-only links isolates Albany, Georgia (ABY) on
  this graph. These are reproducible network queries.

## Imagery

The surface reuses existing images documented in
[Earth, Sun and seasons](../earth-spin-orbit/SOURCES.md).
The day map is NASA Blue Marble Next Generation. NASA Earth Observatory
and NOAA VIIRS provide the 2016 Black Marble lights. The clouds use NASA
Goddard's Blue Marble cloud composite. Dates differ across these layers.
City brightness is independent of the airport symbols and route sample.

The same points, globe camera and clipped arcs drive both the WebGL2 and
software views. The software path uses a smaller grid while dragging.
OpenAI Sound generated the quiet contact sound for a selected point.
No timetable, recorded flight video, location service or map API is queried.

## 声音来源

本轮新增的拟音和环境声音由 OpenAI Sound 生成。生成提示词和剪辑区间见 [声音清单](../../../../../scripts/sound/prompts.json) 中的 `global-flight-network`。成品随站点及离线应用提供，按仓库 `LICENSING.md` 的原创内容条款使用。
