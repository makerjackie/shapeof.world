import { useCallback, useRef, useState, type RefObject } from 'react'
import { decodeShareState, encodeShareState, readOption } from '~/lib/share-state'
import { safeLocalStorage } from '~/lib/storage'
import type { Layout, Piece } from './layout'
import { hasLayout, publish, readLayout } from './codec'

export type Notice = { id: Piece; install: boolean; keyboard?: boolean; x: number; y: number }
export type Actions = { arrange(): void; restore(): void; skip(): void; recenter(): void }
export type Session = {
	layout: Layout
	save(layout: Layout): void
	actions: RefObject<Actions | null>
	tip: Notice | null
	closing: boolean
	setClosing(on: boolean): void
	invite: { current: boolean; seen?(): void }
	notify(tip: Notice | null): void
}

const key = 'oneworld:car-teardown:floor-v1'
const cue = 'oneworld:car-teardown:door-seen'
export function useFreeSession(incoming: Record<string, string>): Session {
	const actions = useRef<Actions | null>(null)
	const [closing, setClosing] = useState(false)
	const [invite] = useState(() => ({
		current: safeLocalStorage.get(cue) === null && safeLocalStorage.get(key) === null,
		seen() { safeLocalStorage.set(cue, '1') },
	}))
	const [tip, notify] = useState<Notice | null>(null)
	const [layout, set] = useState(() => {
		const link = readOption(incoming, 'step', ['free'], '') && hasLayout(incoming)
		const vertical = typeof window !== 'undefined' && window.innerWidth / window.innerHeight < .93
		return readLayout(link ? incoming : decodeShareState(safeLocalStorage.get(key)), vertical)
	})
	const save = useCallback((next: Layout) => {
		set(next)
		safeLocalStorage.set(key, encodeShareState(publish(next)))
	}, [])
	return { layout, save, actions, tip, notify, closing, setClosing, invite }
}
