# Global flight network data notice

`nonstop-2014.bin` and the legacy `global-routes.json` derive from the OpenFlights airport
and route databases. OpenFlights makes those databases available under the
Open Database License 1.0 (ODbL-1.0); individual contents are under the
Database Contents License. Both derived databases are made available under the same
ODbL-1.0 terms.

- Source and current license statement: https://openflights.org/data
- ODbL-1.0 legal text: https://opendatacommons.org/licenses/odbl/1-0/
- DbCL-1.0 legal text: https://opendatacommons.org/licenses/dbcl/1-0/
- Snapshot limitation: route updates stopped in June 2014; this is historical
  network data, not current schedules, frequencies, traffic, or navigation
  information.

## Directed historical network

- [Pinned data](https://github.com/jpatokal/openflights/tree/2e38b7b630b1ad1341e36357ede6eb8b8247d544/data).
  Rebuild with `node scripts/build-openflights-data.mjs`. For an offline build
  append a local folder with the original `airports.dat` and `routes.dat`.
  The script verifies the SHA-256 digests before running the transformation.
- Join the 67,663 route rows to both endpoint IDs in the airport directory.
  Omit 892 unmatched rows, 11 rows with a stop and one self-loop. Group the
  remaining 66,759 rows by ordered pair of historical route codes. Keep each
  direction separately. Of 36,906 unique directed links between 3,214 airports,
  3,052 have only codeshare rows. A link records a listed connection, never a
  count of actual flights. A missing link cannot rule out service.
- Airport names, places and coordinates come from a newer directory. The
  country field is a source grouping and does not define sovereign borders.
- OFL1 binary layout. Integers are little-endian. Strings are UTF-8 with a
  one-byte length prefix. Four ASCII magic bytes OFL1, airport count u16,
  region count u8, then region strings. Each airport, sorted by historical
  route code, has a three-byte ASCII code, latitude and longitude (i32 each,
  in ten-thousandths of a degree), region index u8, city and name strings,
  outgoing link count u16 and that many u16 destinations. Bits 0–14 give
  the zero-based airport index. Bit 15 flags codeshare-only evidence.
- The legacy JSON aggregates both directions, includes stops, and keeps
  1,800 high-record-count pairs. Old public links remain available.

`countries.geojson` is the Natural Earth 1:110m Admin 0 Countries dataset.
Natural Earth states that all versions of its raster and vector map data are
in the public domain. Source: https://www.naturalearthdata.com/about/terms-of-use/
