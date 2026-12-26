/** The clean capture is centred. Reproduce the shell's object-fit: cover
 * crop as a camera view offset so that the poster and the first live frame
 * agree even on tall phones and wide landscape displays. */
export const POSTER_FRAME = {
	desktop: {width: 1600, height: 1000},
	mobile: {width: 390, height: 844},
} as const

export function posterFraming(width: number, height: number, mobile: boolean) {
	const f = mobile ? POSTER_FRAME.mobile : POSTER_FRAME.desktop
	const cover = Math.max(width / f.width, height / f.height)
	return {cx: width / 2, cy: height / 2, scale: Math.max(1, (cover * f.height) / height)}
}
