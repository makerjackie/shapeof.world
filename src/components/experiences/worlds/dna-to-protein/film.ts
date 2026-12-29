/**
 * One shot, from the exchanged letter to the stiff fibre: where the eye is, how far the copy has been written and how
 * far the chain has grown at every second. Everything follows from the second alone, so the shot can be dragged to and fro.
 */
export const FILM = 23

type Row = readonly (readonly [number, number])[]
/** Second, and place on the way (see `keys` in theatre.ts): 0 the letter, 1 the writing machine, 1.5 the gate, 2 to 3 the ribosome, 3.2 the chain let go, 3.45 four chains together, 3.7 the fibre. */
const way: Row = [[0, 0], [0.7, 0], [3.9, 0.92], [5, 1.04], [7.3, 1.42], [8.4, 1.6], [9.6, 1.82], [10.8, 2], [15.6, 3], [16.9, 3.17], [18.2, 3.3], [19.8, 3.45], [21, 3.56], [FILM, 3.7]]
/** The letter of the gene that has just been copied; the exchanged one is number 70. */
const wrote: Row = [[0, -26], [0.5, -26], [4.8, 82], [FILM, 82]]
/** Amino acids joined; the exchanged one is number 7 when the first is counted. */
const made: Row = [[0, 4], [10.6, 4], [15.6, 8.6], [FILM, 8.6]]

/** A smooth line through all points that never overshoots. */
function line(row: Row, at: number) {
  if (at <= row[0][0]) return row[0][1]; if (at >= row[row.length - 1][0]) return row[row.length - 1][1]
  const i = row.findIndex(p => p[0] > at) - 1, gap = (k: number) => row[k + 1][0] - row[k][0], rise = (k: number) => (row[k + 1][1] - row[k][1]) / gap(k)
  const slope = (k: number) => { if (k === 0 || k === row.length - 1) return 0; const a = rise(k - 1), b = rise(k), h0 = gap(k - 1), h1 = gap(k); return a * b <= 0 ? 0 : 3 * (h0 + h1) / ((2 * h1 + h0) / a + (h1 + 2 * h0) / b) }
  const h = gap(i), t = (at - row[i][0]) / h, q = t * t, r = q * t
  return (2 * r - 3 * q + 1) * row[i][1] + (r - 2 * q + t) * h * slope(i) + (3 * q - 2 * r) * row[i + 1][1] + (r - q) * h * slope(i + 1)
}
export const placeAt = (second: number) => line(way, second), wroteAt = (second: number) => line(wrote, second), madeAt = (second: number) => line(made, second)

export const scenes = ['copy', 'gate', 'read', 'fold', 'fibre'] as const
export type Scene = typeof scenes[number]
const from: Record<Scene, number> = { copy: 0, gate: 6.4, read: 9.4, fold: 15.8, fibre: 20 }
/** What the page talks about at that second. */
export const sceneAt = (second: number): Scene => scenes.reduce((is, s) => second >= from[s] ? s : is, 'copy' as Scene)
