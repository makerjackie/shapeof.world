import type { Scene, WebGLRenderer } from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { prepareOutlines } from '../shadow-outline'
import { assemble } from './model'
import { studio } from './studio'

// One cache per mounted Canvas. A deep link may ask for the car partway
// through a slice. Finish the SAME generator, with no second copy of v4.
type Work = {
	source: GLTF
	engine: GLTF
	builder: ReturnType<typeof assemble>
	value?: ReturnType<typeof studio>
	used?: boolean
	cancel?: () => void
}
const jobs = new WeakMap<Scene, Work>()
function job(scene: Scene, source: GLTF, engine: GLTF) {
	const previous = jobs.get(scene)
	if (previous?.source === source && previous.engine === engine) return previous
	disposePrepared(scene)
	const work: Work = { source, engine, builder: assemble(source,engine) }
	jobs.set(scene,work)
	scene.userData.releaseWorkshop = () => disposePrepared(scene)
	return work
}
function step(work: Work, scene: Scene, gl: WebGLRenderer) {
	const result = work.builder.next()
	if (result.done) {
		if (!result.value) throw new Error('Car preparation interrupted')
		work.value = studio(scene,result.value,gl)
	}
}
export function prepare(scene: Scene, source: GLTF, engine: GLTF, gl: WebGLRenderer) {
	const work = job(scene, source, engine)
	if (work.value || work.cancel) return
	const schedule = () => {
		if (typeof window.requestIdleCallback === 'function') {
			const id = window.requestIdleCallback(slice, { timeout: 130 })
			work.cancel = () => window.cancelIdleCallback(id)
		} else {
			const id = requestAnimationFrame(() => slice())
			work.cancel = () => cancelAnimationFrame(id)
		}
	}
	const slice = (deadline?: IdleDeadline) => {
		const stop = performance.now() + 3
		try {
			do { step(work,scene,gl) } while (!work.value && performance.now() < stop && (!deadline || deadline.timeRemaining() > .75))
		} catch {
			// Drop an interrupted preload. The normal scene boundary handles a
			// persistent failure on the actual step.
			disposePrepared(scene)
			return
		}
		if (work.value) {
			work.cancel = prepareOutlines(work.value.car.root)
			work.value.prime(() => !work.used && jobs.get(scene) === work)
		} else schedule()
	}
	schedule()
}
export function prepared(scene: Scene, source: GLTF, engine: GLTF, gl: WebGLRenderer) {
	const work = job(scene,source,engine)
	if (!work.value) {
		work.cancel?.()
		while (!work.value) step(work,scene,gl)
	}
	work.used = true
	return work.value!
}
export function disposePrepared(scene: Scene) {
	const work = jobs.get(scene)
	work?.cancel?.()
	work?.value?.dispose()
	jobs.delete(scene)
	delete scene.userData.releaseWorkshop
}
