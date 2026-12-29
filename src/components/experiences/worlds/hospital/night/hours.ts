/** How the light changes from dusk to noon. Lamps carry the picture; the sky only sets the hour. */
type Row = [minute: number, value: readonly number[]]
function at(rows: readonly Row[], minute: number) {
  let i = 1
  while (i < rows.length - 1 && rows[i][0] < minute) i++
  const [a, from] = rows[i - 1], [b, to] = rows[i], k = Math.min(1, Math.max(0, (minute - a) / (b - a))), s = k * k * (3 - 2 * k)
  return from.map((v, n) => v + (to[n] - v) * s)
}
const DUSK = 0, NIGHT = 180, DAWN = 745, DAY = 860
// What lamps and sky add, in linear light. Order as in the bake: emergency, wards, nurses, theatre, services, sky.
const sky: Row[] = [[DUSK, [.66, .60, .64]], [104, [.40, .42, .54]], [NIGHT, [.095, .122, .175]], [DAWN - 80, [.095, .122, .175]], [DAWN, [.34, .42, .54]], [DAY, [1.02, 1.12, 1.16]], [1020, [1.3, 1.36, 1.34]]]
const wards: Row[] = [[DUSK, [1.75, 1.18, .70]], [195, [1.75, 1.18, .70]], [245, [.05, .036, .024]], [700, [.05, .036, .024]], [735, [1.3, .9, .54]], [DAY, [.75, .55, .36]]]
const nurses: Row[] = [[DUSK, [1.25, .98, .70]], [240, [1.5, 1.16, .80]], [720, [1.5, 1.16, .80]], [DAY, [.7, .58, .44]]]
const services: Row[] = [[DUSK, [1.35, 1.47, 1.55]], [270, [1.05, 1.16, 1.25]], [DAWN, [1.05, 1.16, 1.25]], [DAY, [1.35, 1.47, 1.55]]]
/** The colour behind the building, at the top and at the horizon. White words must stay readable on all of it. */
const above: Row[] = [[DUSK, [64, 77, 99]], [112, [40, 51, 72]], [NIGHT, [17, 22, 32]], [DAWN - 80, [17, 22, 32]], [DAWN, [52, 63, 78]], [DAY, [88, 103, 113]], [1020, [98, 112, 119]]]
const horizon: Row[] = [[DUSK, [198, 152, 124]], [112, [128, 106, 103]], [NIGHT, [38, 45, 59]], [DAWN - 80, [38, 45, 59]], [DAWN, [150, 132, 124]], [DAY, [134, 146, 150]], [1020, [142, 153, 155]]]

/** Share of the town's windows still lit. */
const awake: Row[] = [[DUSK, [.62]], [240, [.42]], [400, [.07]], [680, [.07]], [DAWN, [.3]], [DAY, [0]]]

export type Hour = { lamps: Float32Array; above: number[]; horizon: number[]; earth: number[]; day: number; awake: number }
export function hourAt(minute: number): Hour {
  const lamps = new Float32Array(18), night = at(sky, minute)
  lamps.set([1.32, 1.43, 1.47], 0); lamps.set(at(wards, minute), 3); lamps.set(at(nurses, minute), 6)
  lamps.set([1.55, 1.72, 1.74], 9); lamps.set(at(services, minute), 12); lamps.set(night, 15)
  const low = at(horizon, minute), day = Math.min(1, night[1])
  return { lamps, above: at(above, minute), horizon: low, earth: [22 + 30 * day, 22 + 27 * day, 24 + 23 * day], day, awake: at(awake, minute)[0] }
}
