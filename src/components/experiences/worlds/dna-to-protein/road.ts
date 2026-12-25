/** The one way a message takes: from the machine that writes it, out through the gate, to the ribosome that reads it. Nanometres, the writing machine at the origin. */
import { Vector3 } from 'three'
import type { Vec } from './molecules'

/** Where the ribosome stands (the place where the chain is joined), and the middle of the gate. */
export const YARD: Vec = [-440, 44, 10], GATE: Vec = [-250, 50, -34]
/** Nanometres from letter to letter once the message hangs free. */
export const GAP = 0.6
/** The last stretch, seen from the ribosome. The first point is the last measured letter. */
const near: Vec[] = [[1.66, -9.2, -8.5], [2.8, -10.2, -9.6], [5.5, -11.6, -10.4], [10.5, -12.2, -8.4], [16, -11, -2.5], [22, -9.6, 3], [34, -7, 5], [54, -1, -1], [84, 6, -16], [120, 8, -34]]
const out: Vec[] = [[-1.4, 1.5, -2.9], [-3.2, 1.9, -5.2], [-6.5, 3.6, -7.4], [-12, 7.5, -6.5], [-19, 10.5, -1.5], [-28, 11.5, 4], [-42, 13, 5], [-66, 20, -4], [-100, 32, -16], [-150, 43, -28], [-200, 49, -33], GATE, [GATE[0] - 36, GATE[1] + 1, GATE[2]]]
export const road = [...out.map(v => new Vector3(...v)), ...[...near].reverse().map(v => new Vector3(...v).add(new Vector3(...YARD)))]
/** Letters measured in the grip of the ribosome after the one that opens its middle place, and how many more are drawn there. */
export const HELD = 12, RIGHT = 140
