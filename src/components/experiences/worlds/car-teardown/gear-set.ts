import { useEffect, useMemo } from 'react'
import * as T from 'three'
import { createAnnulus, createGearboxGear, GEARBOX_GEARS, type GearNode } from './transmission-geometry'
import { TRANSMISSION_GEOMETRY as G } from './vehicle-spec'
import { radialGeometry } from './repeated-geometry'
import { finishGear } from './gear-web'
import { useOwnedResource } from './resource-lifetime'
import type { Place } from './journey'

/** One car, one gear train. The sweep past the bell housing, the close-up
 * and the long view of the shaft all use the same eight-sample tooth flanks.
 * Only geometry is shared. Each shaft and sleeve keeps its own pose and load. */
export class GearSet {
	// The downhill comparison has no gearbox close-up. It still uses all
	// 13 gears with the same teeth, lead and dimensions.
	constructor(private readonly samples: 5 | 8 = 8) {}

	private readonly gears = new Map<GearNode, T.BufferGeometry>()
	private dogs?: { ring: T.BufferGeometry; teeth: T.BufferGeometry }

	gear(node: GearNode) {
		let part = this.gears.get(node)
		if (!part) {
			part = createGearboxGear(node, this.samples)
			this.gears.set(node, part)
		}
		return part
	}

	coupling() {
		return (this.dogs ??= {
			ring: finishGear(createAnnulus(G.dogRadius, G.gearBore, G.dogWidth), 0.91, 0.77),
			teeth: finishGear(
				radialGeometry(new T.BoxGeometry(G.dogWidth, G.sleeveGroove * 0.6, G.sleeveGroove * 0.7), G.dogTeeth, G.dogRadius, 'x'),
				0.96,
				1,
			),
		})
	}

	prepareOne() {
		const next = GEARBOX_GEARS.find((node) => !this.gears.has(node))
		if (next) this.gear(next)
		else this.coupling()
		return this.gears.size < GEARBOX_GEARS.length || !this.dogs
	}

	dispose() {
		for (const part of this.gears.values()) part.dispose()
		this.gears.clear()
		this.dogs?.ring.dispose()
		this.dogs?.teeth.dispose()
		this.dogs = undefined
	}
}

/** Spread the work over successive idle periods. A fast Next or a direct
 * link can claim a finished gear or build a missing one synchronously. */
export function useGearSet(place: Place, inspectingDrive: boolean) {
	const ahead = place === 'piston' || place === 'bank'
	const inUse = ahead || inspectingDrive
	const detail = place === 'descent' ? 5 : 8
	const train = useMemo(() => new GearSet(detail), [inUse, detail])
	useOwnedResource(train)
	useEffect(() => {
		if (!ahead) return
		let timer: number, idle: number | undefined
		const run = () => {
			if (train.prepareOne()) timer = window.setTimeout(queue, 36)
		}
		const queue = () => {
			if (typeof window.requestIdleCallback === 'function') idle = window.requestIdleCallback(run, { timeout: 130 })
			else run()
		}
		timer = window.setTimeout(queue, 240)
		return () => {
			window.clearTimeout(timer)
			if (idle !== undefined) window.cancelIdleCallback(idle)
		}
	}, [ahead, train])
	return train
}
