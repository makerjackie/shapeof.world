import { useRef, type PointerEvent as Point } from 'react'

type Drag = {
	strip: HTMLElement
	pointer: number
	x: number
	y: number
	start: number
	moved: boolean
}

/** The shared navigation can page its five chapters. Some mobile WebGL
 * compositors cancel the horizontal pointer sequence without scrolling the
 * strip. Pan just that overflowing row. Leave taps and keyboard navigation
 * to StepBar, and never take a finger that started on the model. */
export function useChapterPan(reduced: boolean) {
	const state = useRef<Drag | null>(null)
	const end = (event: Point<HTMLDivElement>) => {
		const active = state.current
		if (active?.pointer !== event.pointerId) return
		state.current = null
		if (!active.moved) return
		const { strip } = active
		const limit = strip.scrollWidth - strip.clientWidth
		const tabs = Array.from(strip.querySelectorAll<HTMLElement>('.wk-steps-tab'))
		const current = strip.scrollLeft
		let left = 0
		for (const tab of tabs) {
			const x = Math.min(limit, tab.offsetLeft)
			if (Math.abs(current - x) < Math.abs(current - left)) left = x
		}
		delete strip.dataset.dragging
		strip.scrollTo({ left, behavior: reduced ? 'instant' : 'smooth' })
	}
	return {
		onPointerDownCapture(event: Point<HTMLDivElement>) {
			if (!event.isPrimary || event.button !== 0 || !(event.target instanceof Element)) return
			const strip = event.target.closest<HTMLElement>('.wk-steps-tabs[data-paged]')
			if (!strip || strip.scrollWidth <= strip.clientWidth + 1) return
			state.current = { strip, pointer: event.pointerId, x: event.clientX, y: event.clientY, start: strip.scrollLeft, moved: false }
		},
		onPointerMoveCapture(event: Point<HTMLDivElement>) {
			const active = state.current
			if (active?.pointer !== event.pointerId) return
			const dx = active.x - event.clientX
			const { strip } = active
			if (!active.moved) {
				if (Math.abs(dx) < 7 || Math.abs(dx) < Math.abs(active.y - event.clientY)) return
				active.moved = true
				strip.dataset.dragging = 'true'
				strip.setPointerCapture(event.pointerId)
			}
			strip.scrollLeft = active.start + dx
		},
		onPointerUpCapture: end,
		onPointerCancelCapture: end,
		onLostPointerCapture(event: Point<HTMLDivElement>) {
			if (event.target === state.current?.strip) end(event)
		},
	}
}
