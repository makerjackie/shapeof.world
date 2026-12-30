import { useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import type { SceneProps } from './Scene'
import type { Place } from './journey'
import { MathUtils } from 'three'
import { coupeOffset } from './coupe-layout'
import { systemOffset } from './parts'

/** All of these cuts travel within the same metre-scale car. Keep the
 * wider assembly around the detail until it fills the viewing frustum.
 * No snapshot or pre-rendered layer is needed for the move. */
const hold: Partial<Record<Place, Partial<Record<Place, number>>>> = {
	bay: { spark: 0.46 },
	layers: { spark: 0.6 },
	bank: { gear: 0.84 },
	gear: { bank: 0.32 },
	shaft: { diff: 0.59, tyre: 0.66 },
	diff: { tyre: 0.77 },
	turn: { brake: 0.65 },
	spring: { workshop: 0.4 },
}
export function useContinuity(p: SceneProps) {
	const phase = useRef(1)
	const [done, setDone] = useState(0)
	const last = useRef(-1)
	const from = p.previous
	const pull = from === 'layers' && p.place === 'workshop' && p.selected === 'powertrain'
	const seat = from === 'workshop' && p.departure.bench === 'powertrain' && p.place === 'restore'
	const until = !p.reducedMotion && !p.captureMode && done !== p.shot && (pull ? 0.61 : seat ? 0.57 : hold[from]?.[p.place])
	const pulling = !!until && pull
	const seating = !!until && seat
	let rebase: [number, number, number] | undefined
	useFrame(() => {
		if (until && last.current !== p.shot && (phase.current >= until || p.interactionRef.current)) {
			last.current = p.shot
			setDone(p.shot)
		}
	}, -0.9)
	let view = p
	if (until) {
		switch (from) {
			case 'layers': {
				const [x, y, z] = coupeOffset('Mounts', p.departure.explode)
				rebase = [-x, -y, -z]
				view = { ...p, place: 'layers', selected: null, explode: p.departure.explode }
				break
			}
			case 'workshop': {
				rebase = [...systemOffset('powertrain', 1)]
				view = {
					...p,
					selected: 'powertrain',
					engineView: 'assembly',
					partsExplode: p.departure.parts * MathUtils.smoothstep(p.explode, 0.84, 1),
				}
				break
			}
			case 'bay':
				view = { ...p, place: 'bay', engineView: 'bay' }
				break
			case 'bank':
			case 'gear':
				view = { ...p, place: 'shaft', engineView: 'section', cutaway: 'bank', selected: 'drivetrain' }
				break
			case 'shaft':
				view = { ...p, place: 'shaft', engineView: 'section', cutaway: 'bank', selected: 'drivetrain', transmissionView: 'path' }
				break
			case 'diff':
				view = { ...p, place: 'turn', mechanisms: { ...p.mechanisms, steeringView: 'perspective' } }
				break
			case 'turn':
				view = { ...p, place: 'turn', selected: 'steering', mechanisms: { ...p.mechanisms, steeringView: 'perspective' } }
				break
			case 'spring':
				view = { ...p, place: 'spring', selected: 'chassis', explode: 0 }
				break
		}
	}
	return { view, phase, rebase, pulling, seating }
}
