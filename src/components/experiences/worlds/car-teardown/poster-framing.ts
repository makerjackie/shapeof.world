import { planCamera } from './camera-plan'

function opening(width: number, height: number) {
	return planCamera({ width, height, place: 'whole', selected: null, alternate: false, separation: 0, wheel: 0, clean: false })
}

// tools/render-arrival.mjs captures the same views with extra floor around
// the optical axis. Match the projected scale and principal point, including
// the extra headroom on short phones and the title column on wide screens.
const wide = { lens: opening(1440, 900), height: 900, w: 2520, h: 1620 }
const portrait = { lens: opening(390, 844), height: 844, w: 480, h: 1200 }

export function posterFraming(width: number, height: number) {
	const lens = opening(width, height)
	const tall = lens.cx === 0.5
	const ref = tall ? portrait : wide
	const k = (height * ref.lens.offset.length()) / (ref.height * lens.offset.length())
	return { tall, width: ref.w * k, height: ref.h * k, left: width * lens.cx - ref.w * k / 2, top: height * lens.cy - ref.h * k / 2 }
}
