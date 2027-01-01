import * as T from 'three'
import { expect, it, vi } from 'vitest'
import type { FreeCar } from './model'
import { studio } from './studio'

it('never warms the workshop on the paused brake canvas, even if an upload fails', async () => {
	const host = new T.Scene()
	const car = { root: new T.Group(), body: new T.Group(), dispose() {} } as FreeCar
	const draws: (T.WebGLRenderTarget | null)[] = []
	const released = vi.fn()
	let bound: T.WebGLRenderTarget | null = null
	const renderer = {
		extensions: { has: () => false },
		shadowMap: { needsUpdate: true },
		compileAsync: () => Promise.resolve(),
		getContext: () => ({ isContextLost: () => false }),
		getRenderTarget: () => bound,
		getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0,
		setRenderTarget(target: T.WebGLRenderTarget | null) { bound = target },
		render() {
			draws.push(bound)
			bound?.addEventListener('dispose', released)
			throw new Error('Interrupted preload')
		},
	}
	const room = studio(host, car, renderer as unknown as T.WebGLRenderer)
	try {
		room.prime(() => true)
		await Promise.resolve()
		expect(draws).toHaveLength(1)
		expect(draws[0]).toBeInstanceOf(T.WebGLRenderTarget)
		expect(bound).toBeNull()
		expect(renderer.shadowMap.needsUpdate).toBe(true)
		expect(released).toHaveBeenCalledOnce()
		expect(host.children).toEqual([])
		room.prime(() => false)
		await Promise.resolve()
		expect(draws).toHaveLength(1)
	} finally {
		room.dispose()
	}
})
