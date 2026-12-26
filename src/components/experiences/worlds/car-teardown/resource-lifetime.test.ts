import { expect, it, vi } from 'vitest'
import { retain } from './resource-lifetime'

it('keeps uploaded geometry through an effect teardown and immediate reattach', async () => {
	const resource = {}
	const release = vi.fn()
	const detach = retain(resource, release)
	detach()
	const final = retain(resource, release)
	await Promise.resolve()
	expect(release).not.toHaveBeenCalled()
	final()
	await Promise.resolve()
	expect(release).toHaveBeenCalledExactlyOnceWith(resource)
})

it('releases replaced objects independently after the last user detaches', async () => {
	const previous = {},
		next = {}
	const dispose = vi.fn()
	const one = retain(previous, dispose)
	const two = retain(previous, dispose)
	one()
	const three = retain(next, dispose)
	await Promise.resolve()
	expect(dispose).not.toHaveBeenCalled()
	two()
	await Promise.resolve()
	expect(dispose).toHaveBeenCalledExactlyOnceWith(previous)
	three()
	await Promise.resolve()
	expect(dispose).toHaveBeenLastCalledWith(next)
	expect(dispose).toHaveBeenCalledTimes(2)
})
