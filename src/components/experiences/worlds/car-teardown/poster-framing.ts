/** The posters are captured from this world's own first frame (`?capture=1&explode=0`): desktop at
 * 1600×1000 CSS px, phones at 390×844. The shell shows them with `object-fit: cover`, so the idle,
 * assembled view reproduces that crop at any aspect ratio and the poster dissolves into the live car
 * without a jump. Offsets are where the capture's framing puts the subject centre. */
export const POSTER_FRAME = {
	desktop: {width: 1600, height: 1000, dx: -60, dy: 20},
	mobile: {width: 390, height: 844, dx: 0, dy: 40},
} as const
export function posterFraming(width: number, height: number, mobile: boolean) {
	const f = mobile ? POSTER_FRAME.mobile : POSTER_FRAME.desktop
	const cover = Math.max(width / f.width, height / f.height)
	return {cx: width / 2 + f.dx * cover, cy: height / 2 + f.dy * cover, scale: Math.max(1, (cover * f.height) / height)}
}
