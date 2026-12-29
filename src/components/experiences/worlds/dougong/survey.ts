import { section } from './model.ts'

/** Measurements and the adopted registration of elevations, in mm.
 * See SOURCES.md for the datums and the survey discrepancies. */
export const apothem = (side: number) => side / (2 * Math.tan(Math.PI / 8))
export const stages = [
	// side at column head, central bay, floor, clear post, eave lip, roof seat, jumps, rafter, flyer
	[12554, 4443, 4400, 4193, 9900, 11630, 2, 1280, 630],
	[9553, 4158, 4400, 8812, 14640, 16760, 4, 1200, 690],
	[9148, 4164, 19050, 2843, 23360, 25480, 4, 1270, 560],
	[8800, 3749, 27890, 2798, 32070, 34100, 3, 1380, 700],
	[8439, 3680, 36740, 2802, 40760, 42130, 2, 1470, 590],
	[7974, 3655, 44140, 2690, 48320, 54890, 1, 1460, 610],
] as const
// Separate balcony column lines. Northern survey, figures 6 and 9.
export const galleries = [
	[9332, 4270],
	[8914, 3856],
	[8509, 3781],
	[8069, 3697],
] as const
export const platform = { square: 40650, octagon: 35470, top: 4400 }
export const ironTip = 66670
export const top = stages[stages.length - 1]
export const postNorth = { x: -top[1] * 0.5, y: top[2] + top[3], z: apothem(top[0]) }

/** The rafters in the loading study and those over W2 in the full tower
 * sit on the same two front bearing edges. Sloping lengths follow Liang;
 * the pitch of the flying rafter and the roof buildup are inferred. */
export const eave = {
	rafter: top[7],
	flyer: top[8],
	diameter: 160,
	cap: 150,
	pitch: 300,
	slope: Math.atan((2011.45 - 1703.9) / section.out),
	tip: 0.151,
}
export const lower = section.out + Math.cos(eave.slope) * eave.rafter
export const overhang = lower + eave.flyer * Math.cos(eave.tip)
export const under = (z: number) => 1703.9 + (section.out + 80 - z) * Math.tan(eave.slope)
export const shoulder = lower - 534
export const boardsDepth = 53
export const commonTop = (z: number) => under(z) + eave.diameter / Math.cos(eave.slope)
const boards = (z: number) => commonTop(z) + boardsDepth
export const deck = (z: number) => (z < shoulder ? boards(z) : boards(shoulder) - (z - shoulder) * Math.tan(eave.tip))
export const drip = deck(overhang)

/** The flying rafter starts as a feather edge, bears on the round
 * common rafter, then continues to the fascia at constant depth. */
export const flySeat = lower - 128
export const flyTop = (z: number) => deck(z) - boardsDepth
export const flyDepth = flyTop(flySeat) - commonTop(flySeat)
export const flyEnd = overhang - 157
export const seatX = [177, 457, 737] as const
