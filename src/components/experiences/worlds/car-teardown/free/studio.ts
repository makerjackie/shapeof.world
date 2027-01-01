import * as T from 'three'
import { displayBatches } from '../display-batches'
import { studioFloor } from './floor'
import type { FreeCar } from './model'

/** Both the background compiler and the live camera see exactly this
 * light count, layer mask, output colour space and set of batched meshes.
 * An isolated scene keeps every preview object out of the earlier shots. */
export function studio(owner: T.Scene, car: FreeCar, gl: T.WebGLRenderer) {
	const scene = new T.Scene()
	scene.environment = owner.environment
	scene.environmentIntensity = .58
	scene.background = new T.Color('#cbc9c5')
	const floor = studioFloor(car.body)
	const key = new T.DirectionalLight('#fff8ed', 1.94)
	key.position.set(-3.8, 8.7, -3.2)
	key.castShadow = true
	key.layers.enable(3)
	key.shadow.mapSize.set(1024,1024)
	Object.assign(key.shadow.camera, { left:-6, right:6, top:6, bottom:-6 })
	key.shadow.camera.updateProjectionMatrix()
	Object.assign(key.shadow, { normalBias: .012, bias: -.00023, radius: 3 })
	scene.add(new T.HemisphereLight('#fffbf3','#b6ada4',.25), key, car.root, floor.root)
	scene.updateMatrixWorld()
	const batches = gl.extensions.has('WEBGL_multi_draw') ? displayBatches(scene, car.root, true) : undefined
	const draw = (action: () => void) => {
		scene.environment = owner.environment
		if (batches) batches.draw(action)
		else action()
	}
	const render = (cam: T.Camera) => draw(() => gl.render(scene,cam))
	return {
		car, floor, scene, render,
		prime(active: () => boolean) {
			const camera = new T.PerspectiveCamera(36,1.6,.02,120)
			camera.layers.enable(2)
			camera.position.set(3,3,6)
			camera.lookAt(0,.6,0)
			camera.updateMatrixWorld()
			// Link the on-screen programs first. A scissored draw on a
			// discarded canvas can still replace the previous paused frame.
			// Upload the batches to a private framebuffer instead.
			draw(() => {
				void gl.compileAsync(scene, camera).then(() => {
					if (!active() || gl.getContext().isContextLost()) return
					const target = new T.WebGLRenderTarget(1, 1)
					const previous = gl.getRenderTarget(), face = gl.getActiveCubeFace(), level = gl.getActiveMipmapLevel()
					const shadow = gl.shadowMap.needsUpdate
					try {
						gl.setRenderTarget(target)
						gl.shadowMap.needsUpdate = false
						render(camera)
					} finally {
						gl.shadowMap.needsUpdate = shadow
						gl.setRenderTarget(previous, face, level)
						target.dispose()
					}
				}).catch(() => { /* The first real frame will compile any missing programs. */ })
			})
		},
		dispose() {
			batches?.dispose()
			key.dispose()
			floor.dispose()
			car.dispose()
			scene.clear()
		},
	}
}
