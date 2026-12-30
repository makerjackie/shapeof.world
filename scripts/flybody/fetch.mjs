import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

/** Public data only. The local cache is disposable and stays out of the bundle. */
export async function sources(folder, prefix, keys) {
	const dir = 'out/' + folder
	await mkdir(dir, { recursive: true })
	const queue = keys.filter((k) => !existsSync(dir + '/' + k))
	const before = queue.length
	let saved = 0
	async function collect() {
		while (queue.length) {
			const k = queue.shift()
			for (let i = 0; ; i++) {
				try {
					const r = await fetch(prefix + k, { signal: AbortSignal.timeout(45000) })
					if (!r.ok) throw Error(k + ': ' + r.status)
					await writeFile(dir + '/' + k, new Uint8Array(await r.arrayBuffer()))
					break
				} catch (e) {
					if (i === 3) throw e
					await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** i))
				}
			}
			if (++saved % 100 === 0 || saved === before) console.log(folder, saved, '/', before)
		}
	}
	await Promise.all(Array.from({ length: 5 }, collect))
	return (key) => readFile(dir + '/' + key)
}
