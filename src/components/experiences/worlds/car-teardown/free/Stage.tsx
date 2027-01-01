import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as T from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import { useOwnedResource } from '../resource-lifetime'
import { displayBatches } from '../display-batches'
import type { SceneProps } from '../Scene'
import { studioFloor } from './floor'
import { buildCar } from './model'
import { Rig } from './rig'
import { compose, frameAt, halfPi } from './camera'
import type { Session } from './session'
import { listen } from './hands'

type Props = { asset: GLTF; engine: GLTF | null; session: Session; sceneProps: SceneProps }

export default function FreeStage({ asset, engine, session, sceneProps: p }: Props) {
	const { scene, camera, gl, size, invalidate } = useThree()
	const car = useMemo(() => buildCar(asset), [asset])
	const floor = useMemo(studioFloor, [])
	useOwnedResource(car)
	useOwnedResource(floor)
	const rig = useRef<Rig | null>(null), batches = useRef<ReturnType<typeof displayBatches> | null>(null)
	const props = useRef(p)
	props.current = p
	const resize = useRef<() => void>(() => {})
	useLayoutEffect(() => {
		if (!(camera instanceof T.PerspectiveCamera)) return
		const canvas = gl.domElement, host = canvas.closest('.experience-page')
		const format = () => {
			const width = canvas.clientWidth, height = canvas.clientHeight
			const clean = p.captureMode || host?.getAttribute('data-overlays-hidden') === 'true'
			if (clean || width / height >= .93) return { width, height, clean }
			const title = host?.querySelector<HTMLElement>('.ct-world .wk-title')
			const hint = host?.querySelector<HTMLElement>('.ct-world .wk-hint')
			const pad = height < 710 ? 13 : 19
			const top = (title ? title.offsetTop + title.offsetHeight : .25 * height) + pad
			const bottom = (hint?.offsetTop || height - 90) - pad
			return { width, height, clean, top, bottom }
		}
		const saved = camera.clone()
		const r = rig.current = new Rig(car, camera, format(), {
			layout: session.layout, save: session.save, notify: session.notify,
			invalidate, interact: () => props.current.onInteract(),
		})
		session.actions.current = r
		const off = listen(canvas, r), quiet = r.sound.listen()
		const refresh = () => r.repaint()
		const stop = subscribeWorldPlayback({ onResume: refresh })
		resize.current = () => r.resize(format())
		const observer = new MutationObserver(resize.current)
		if (host) observer.observe(host, { attributes: true, attributeFilter: ['data-overlays-hidden'] })
		canvas.addEventListener('webglcontextrestored', refresh)
		document.addEventListener('visibilitychange', refresh)
		if (import.meta.env.DEV) scene.userData.free = r
		r.repaint()
		return () => {
			off()
			quiet()
			stop()
			r.clearHint()
			observer.disconnect()
			canvas.removeEventListener('webglcontextrestored', refresh)
			document.removeEventListener('visibilitychange', refresh)
			session.actions.current = rig.current = null
			camera.copy(saved)
			gl.shadowMap.needsUpdate = true
			if (import.meta.env.DEV) delete scene.userData.free
		}
	}, [gl, car, scene, camera, invalidate, session.actions])
	useLayoutEffect(() => {
		resize.current()
		const observer = new ResizeObserver(() => resize.current())
		const world = gl.domElement.closest('.ct-world')
		for (const el of world?.querySelectorAll('.wk-title, .wk-hint') ?? []) observer.observe(el)
		return () => observer.disconnect()
	}, [size.width, size.height, gl, session.layout.arranged])
	useLayoutEffect(() => {
		if (engine) car.install(engine)
		if (gl.extensions.has('WEBGL_multi_draw')) batches.current = displayBatches(scene, car.root, true)
		rig.current?.repaint()
		return () => {
			batches.current?.dispose()
			batches.current = null
		}
	}, [engine, car, scene, gl])
	function render(cam: T.Camera) {
		if (batches.current) batches.current.draw(() => gl.render(scene, cam))
		else gl.render(scene, cam)
	}
	useEffect(() => {
		const capture = p.captureRef
		if (!capture || !(camera instanceof T.PerspectiveCamera)) return
		capture.current = () => {
			const r = rig.current
			if (!r || gl.getContext().isContextLost()) return null
			const copy = camera.clone(), { yaw, pitch } = r.view
			const photo = r.layout.arranged
			// The link already describes the finished photograph, including
			// when the share button is hit during the move to the ceiling.
			if (photo && r.busy) {
				const calm = r.calm
				r.calm = true
				r.tick(0)
				r.calm = calm
				floor.expose(gl, scene, r.lift)
			}
			const frame = compose({ width: 1080, height: 918, clean: true, card: true }, r.layout, photo ? 0 : yaw, photo ? halfPi : pitch)
			const ratio = r.format.width / r.format.height
			const k = Math.min(1, ratio * 918 / 1080)
			frame.span /= k
			frame.cy = .5 - .052 * k
			frameAt(frame, r.format.width, r.format.height, copy)
			try {
				render(copy)
				return gl.domElement.toDataURL('image/jpeg', .94)
			} finally { render(camera) }
		}
		return () => { capture.current = null }
	}, [camera, gl, p.captureRef, scene, floor])
	const shown = useRef(0)
	useFrame((_, delta) => {
		const r = rig.current
		if (!r || !size.width || !size.height || document.hidden || gl.getContext().isContextLost()) return
		r.calm = p.reducedMotion || p.captureMode
		if (!isWorldPaused()) r.tick(Math.min(delta, .047))
		if (import.meta.env.DEV) gl.info.reset()
		if (r.dirty) {
			floor.expose(gl, scene, r.lift)
			r.dirty = false
		}
		render(camera)
		if (import.meta.env.DEV) {
			scene.userData.frameInfo = { calls: gl.info.render.calls, triangles: gl.info.render.triangles }
			scene.userData.carInspection = { place: 'free', carLoaded: true, engineLoaded: !!engine }
		}
		// The shell samples consecutive frames before lifting its poster.
		if (++shown.current === 1) p.onFirstFrame()
		if (shown.current < 12) invalidate()
	}, 1)

	return <>
		<color attach="background" args={['#cbc9c5']} />
		<hemisphereLight args={['#fffbf3', '#b6ada4', .25]} />
		<directionalLight color="#fff8ed" position={[-3.8, 8.7, -3.2]} intensity={1.94}
			castShadow onUpdate={o => o.layers.enable(3)} shadow-mapSize={[1024, 1024]}
			shadow-camera-left={-6} shadow-camera-right={6} shadow-camera-bottom={-6} shadow-camera-top={6}
			shadow-normalBias={.012} shadow-bias={-.00023} shadow-radius={3} />
		<primitive object={car.root} dispose={null} />
		<primitive object={floor.root} dispose={null} />
	</>
}
