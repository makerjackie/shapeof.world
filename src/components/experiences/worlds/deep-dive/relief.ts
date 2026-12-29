/** The DEM uses eastings and northings in metres, centred on the summit.
 * Sample close to the native post spacing near the summit, then widen the
 * intervals smoothly. This keeps distant terrain in the same 257² mesh. */
export const POSTS = 257
export const MID = (POSTS - 1) / 2
export const POST_METRES = 27
export function offset(i:number) {
  const t = (i - MID) / MID
  return (i - MID) * POST_METRES + 8910 * t * Math.abs(t) ** 3
}

// Looking up the Western Cwm. The display reflects altitude about sea level.
// In this frame +x points screen right and +z towards the viewer.
const bearing = 242 * Math.PI / 180
export const TOWARDS = [Math.sin(bearing), Math.cos(bearing)] as const
export const RIGHT = [-TOWARDS[1], TOWARDS[0]] as const
export const INCIDENT = [-.81, -.223, .613] as const
