import { useCallback, useRef, useState, type RefObject } from 'react'
import { decodeShareState, encodeShareState, readBoolean, readOption, readPattern } from '~/lib/share-state'
import { safeLocalStorage } from '~/lib/storage'
import { publish, readLayout, type Layout, type Piece } from './layout'

export type Notice = { id: Piece; install: boolean; x: number; y: number }
export type Actions = { arrange(): void; restore(): void; recenter(): void }
export type Session = {
	layout: Layout
	save(layout: Layout): void
	actions: RefObject<Actions | null>
	tip: Notice | null
	notify(tip: Notice | null): void
}

const key = 'oneworld:car-teardown:floor-v1'
export function useFreeSession(incoming: Record<string, string>): Session {
	const actions = useRef<Actions | null>(null)
	const [tip, notify] = useState<Notice | null>(null)
	const [layout, set] = useState(() => {
		const link = readOption(incoming, 'step', ['free'], '') &&
			(readPattern(incoming, 'loose', /^(?:none|[a-z0-9]{5,60})$/, '') || readBoolean(incoming, 'laid', false))
		return readLayout(link ? incoming : decodeShareState(safeLocalStorage.get(key)))
	})
	const save = useCallback((next: Layout) => {
		set(next)
		safeLocalStorage.set(key, encodeShareState(publish(next)))
	}, [])
	return { layout, save, actions, tip, notify }
}
