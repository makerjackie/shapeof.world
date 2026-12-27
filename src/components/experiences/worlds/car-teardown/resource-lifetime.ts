import { useLayoutEffect } from 'react'

type Disposable = { dispose(): void }
const leases = new WeakMap<object, number>()

/** The reconciler may detach and immediately reattach the same memoized
 * geometry. A shadow pass has sometimes already uploaded those attributes.
 * Keep them through that commit. A genuine removal still releases once. */
export function retain<T extends object>(owner: T, release: (value: T) => void) {
	leases.set(owner, (leases.get(owner) ?? 0) + 1)
	return () => {
		queueMicrotask(() => {
			const left = (leases.get(owner) ?? 0) - 1
			if (left > 0) leases.set(owner, left)
			else if (left === 0) {
				leases.delete(owner)
				release(owner)
			}
		})
	}
}

function releaseValues(group: Record<string, Disposable>) {
	for (const value of new Set(Object.values(group))) value.dispose()
}
export function useOwnedGroup(group: Record<string, Disposable>) {
	useLayoutEffect(() => retain(group, releaseValues), [group])
}
export function useOwnedResource(value: Disposable) {
	useLayoutEffect(() => retain(value, (item) => item.dispose()), [value])
}
