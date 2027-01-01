import { Work, tau, pipe, samples } from './stock.mjs'
import { grid, upright, latheLoop } from './form.mjs'

// A thick, rounded heel and shoulder, a rolled thread and a dark cap
// with straight flutes recessed between two polished lands.
export function vial() {
  const vessel = new Work(1010),
    cap = new Work(1010),
    slip = new Work(1010)
  vessel.add(
    upright(
      [
        [0, -28.01],
        [6.2, -28.01],
        [9.81, -28.13],
        [11.56, -28.5],
        [12.215, -28.5],
        [12.87, -28.407],
        [13.44, -27.986],
        [13.84, -27.362],
        [14, -26.49],
        [14, 12.682],
        [13.861, 13.595],
        [13.62, 14.19],
        [13.153, 14.692],
        [11.519, 15.55],
        [11.206, 15.89],
        [11.08, 16.43],
        [11.08, 23.5],
        [10.04, 23.5],
        [10.04, 16.77],
        [12.156, 14.31],
        [12.453, 13.16],
        [12.453, -23.78],
        [12.226, -24.818],
        [11.638, -25.34],
        [0, -25.34],
      ],
      96,
    ),
    730,
  )
  vessel.add(latheLoop(11.283, 0.51, 17.052, 72), 730)
  cap.add(
    upright(
      [
        [0, 17.623],
        [12.342, 17.623],
        [13.191, 17.705],
        [13.618, 17.968],
        [13.741, 18.391],
        [13.741, 18.831],
        [13.629, 19.049],
        [13.298, 19.063],
        [13.298, 26.613],
        [13.633, 26.876],
        [13.709, 27.262],
        [13.548, 27.872],
        [13.255, 28.194],
        [12.538, 28.5],
        [11.839, 28.5],
        [11.542, 28.283],
        [0, 28.281],
      ],
      80,
    ),
    731,
  )
  const lip = [19.028, 19.237, 26.725, 26.882]
  cap.add(
    grid(
      138 * 6,
      3,
      (t, v, i, j) => {
        const a = t * tau
        const r = 13.29 + (j === 0 || j === 3 ? 0.134 : 0.518) * [0.04, 0.181, 0.879, 1, 0.88, 0.14][i % 6]
        return [Math.sin(a) * r, lip[j], Math.cos(a) * r]
      },
      true,
    ),
    731,
  )
  cap.add(latheLoop(11.672, 0.167, 27.971), 731)
  // A slip of ruled paper, trimmed a little out of square.
  slip.add(
    grid(40, 8, (u, v) => {
      const a = (u - 0.5) * 2.323 + 0.473
      const r = 14.056 + 0.021 * Math.sin(a * 17.1)
      return [Math.sin(a) * r, 1.84 + v * 10.83 + u * 0.289 + 0.041 * Math.sin(u * 91.1), Math.cos(a) * r]
    }),
    732,
  )
  return { vessel, cap, slip }
}
