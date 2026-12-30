import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
// A truncated GLB can still parse its JSON, then fail much later inside the texture or Draco worker.
export function completeGlb(data: ArrayBuffer) {
	if (data.byteLength < 12) return false
	const header = new DataView(data)
	return header.getUint32(0, true) === 0x46546c67 && header.getUint32(4, true) === 2 && header.getUint32(8, true) === data.byteLength
}

const pending = new Map<string, Promise<ArrayBuffer>>()
async function bytes(url: string, progress?: (loaded: number, total: number) => void) {
	let task = pending.get(url)
	if (!task) {
		const fetchBuffer = async (cache: RequestCache) => {
			const response = await fetch(url, { cache })
			if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`)
			const total = Number(response.headers.get('content-length')) || 0
			const reader = response.body?.getReader()
			if (!reader) return response.arrayBuffer()
			const chunks: Uint8Array[] = []
			let loaded = 0
			while (true) {
				const { done, value } = await reader.read()
				if (done) break
				chunks.push(value)
				loaded += value.length
				progress?.(loaded, total)
			}
			const result = new Uint8Array(loaded)
			let offset = 0
			for (const chunk of chunks) {
				result.set(chunk, offset)
				offset += chunk.length
			}
			return result.buffer
		}
		task = (async () => {
			const data = await fetchBuffer('default')
			if (completeGlb(data)) return data
			const retry = await fetchBuffer('reload')
			if (!completeGlb(retry)) throw new Error(url + ' is incomplete')
			return retry
		})()
		pending.set(url, task)
		task.catch(() => pending.delete(url))
	}
	return task
}

// Keep a single immutable byte buffer for remounts. Each showroom owns
// its decoded geometries, moving parts, materials and short-lived worker.
export async function loadVehicle(url: string, decoder: string, progress?: (loaded: number, total: number) => void): Promise<GLTF> {
	const draco = new DRACOLoader().setDecoderPath(decoder)
	try {
		const loader = new GLTFLoader().setDRACOLoader(draco)
		const data = await bytes(url, progress)
		return await loader.parseAsync(data, url.slice(0, url.lastIndexOf('/') + 1))
	} finally {
		draco.dispose()
	}
}
