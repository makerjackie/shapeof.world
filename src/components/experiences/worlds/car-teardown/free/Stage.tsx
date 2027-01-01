import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as T from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import type { SceneProps } from '../Scene'
import { prepared } from './prepare'
import { Rig } from './rig'
import { compose, frameAt, halfPi } from './camera'
import type { Session } from './session'
import { listen } from './hands'

export { prepare } from './prepare'

type Props = { asset: GLTF; engine: GLTF; session: Session; sceneProps: SceneProps }

export default function FreeStage({ asset, engine, session, sceneProps: p }: Props) {
	const { scene, camera, gl, size, invalidate } = useThree()
	const room = useMemo(() => prepared(scene,asset,engine,gl), [scene,asset,engine,gl])
	const { car, floor, render } = room
	const rig = useRef<Rig | null>(null)
	const props = useRef(p)
	props.current = p
	const resize = useRef<() => void>(() => {})
	useLayoutEffect(() => {
		if (!(camera instanceof T.PerspectiveCamera)) return
		const canvas = gl.domElement, host = canvas.closest('.experience-page')
		const format = () => {
			const width = canvas.clientWidth, height = canvas.clientHeight
			const compact = navigator.maxTouchPoints > 0 && Math.min(width, height) < 710
			const clean = p.captureMode || host?.getAttribute('data-overlays-hidden') === 'true'
			if (clean || width / height >= .93) return { width, height, compact, clean }
			const title = host?.querySelector<HTMLElement>('.ct-world .wk-title')
			const hint = host?.querySelector<HTMLElement>('.ct-world .wk-hint')
			const pad = height < 710 ? 13 : 19
			const top = (title ? title.offsetTop + title.offsetHeight : .25 * height) + pad
			const bottom = (hint?.offsetTop || height - 90) - pad
			return { width, height, compact, clean, top, bottom }
		}
		const saved = camera.clone()
		const r = rig.current = new Rig(car, camera, format(), {
			layout: session.layout, save: session.save, notify: session.notify,
			invite: p.captureMode ? undefined : session.invite, setClosing: session.setClosing,
			invalidate, interact: () => props.current.onInteract(),
		})
		r.calm = p.reducedMotion || p.captureMode
		if (!r.calm && p.previous === 'workshop' && p.explode && !Object.keys(r.layout.floor).length) {
			r.fromBench(saved, p.distanceRef.current, p.explode, p.departure.bench === 'powertrain')
		}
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
			if (r.closing) session.setClosing(false)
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
	}, [size.width, size.height, gl, session.layout.arranged, session.closing])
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
			if (r.closing) r.skip()
			if (photo && r.busy) {
				const calm = r.calm
				r.calm = true
				r.tick(0)
				r.calm = calm
				floor.expose(gl, room.scene, r.lift, (r.arriving ? floor.blend.value : 1) * (1 - .89 * car.parts.tub.root.userData.spread))
			}
			// Render the card at its actual pixel size. A crop from a
			// portrait phone would throw away most of the available detail.
			const width = 1080, height = 918
			const frame = compose({ width, height, clean: true, card: true }, r.layout,
				photo ? r.layout.tall ? halfPi : 0 : yaw, photo ? halfPi : pitch)
			frameAt(frame, width, height, copy)
			const size = gl.getSize(new T.Vector2()), ratio = gl.getPixelRatio()
			try {
				gl.setDrawingBufferSize(width, height, 1)
				render(copy)
				return gl.domElement.toDataURL('image/jpeg', .96)
			} finally {
				gl.setDrawingBufferSize(size.x, size.y, ratio)
				render(camera)
			}
		}
		return () => { capture.current = null }
	}, [camera, gl, p.captureRef, room, car, render, floor])
	const shown = useRef(0)
	useFrame((_, delta) => {
		const r = rig.current
		if (!r || !size.width || !size.height || document.hidden || gl.getContext().isContextLost()) return
		r.calm = p.reducedMotion || p.captureMode
		if (!isWorldPaused()) {
			if (r.arriving) r.approach(p.explode)
			else r.tick(Math.min(delta, .047))
		}
		if (import.meta.env.DEV) gl.info.reset()
		floor.blend.value = r.arriving ? T.MathUtils.smoothstep(r.arriving.phase, 0, .6) : 1
		floor.pressure.copy(r.compression)
		if (r.dirty) {
			floor.expose(gl, room.scene, r.lift, (r.arriving ? floor.blend.value : 1) * (1 - .89 * car.parts.tub.root.userData.spread))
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

	return null
}
