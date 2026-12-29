/** Contact-shadow pass adapted from drei (MIT, see DREI-LICENSE.txt). */
import { shadowOutline } from './shadow-outline'
import { retain } from './resource-lifetime'
import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { HorizontalBlurShader } from 'three/examples/jsm/shaders/HorizontalBlurShader.js'
import { VerticalBlurShader } from 'three/examples/jsm/shaders/VerticalBlurShader.js'
import * as T from 'three'
import { STUDIO_SPEC as G } from './vehicle-spec'

export function StudioShadows({
	mobile,
	overview,
	revision,
	strength,
}: {
	mobile: boolean
	overview: boolean
	strength: number
	revision: RefObject<string>
}) {
	const captured = useRef(''),
		last = useRef(-Infinity),
		frame = useRef(0),
		lastFrame = useRef(-3)
	const { gl, scene } = useThree()
	const resources = useMemo(() => {
		const resolution = mobile ? 256 : 512
		const target = new T.WebGLRenderTarget(resolution, resolution),
			blur = new T.WebGLRenderTarget(resolution, resolution)
		target.texture.generateMipmaps = blur.texture.generateMipmaps = false
		const camera = new T.OrthographicCamera(-6, 6, 6, -6, 0, 4.5)
		camera.layers.set(3)
		camera.position.set(0, G.floorY + 0.004, 0)
		camera.up.set(0, 0, 1)
		camera.lookAt(0, 4, 0)
		camera.updateMatrixWorld()
		const depth = new T.MeshDepthMaterial()
		depth.onBeforeCompile = (shader) => {
			shader.fragmentShader = shader.fragmentShader.replace(
				'vec4( vec3( 1.0 - fragCoordZ ), opacity );',
				// Paint and rubber near the paper leave a brown shade; higher parts let the light back in.
				'vec4(0.0, 0.0, 0.0, pow(1.0 - fragCoordZ, 1.6));',
			)
		}
		const geometry = new T.PlaneGeometry(12, 12)
		const horizontal = new T.ShaderMaterial(HorizontalBlurShader),
			vertical = new T.ShaderMaterial(VerticalBlurShader)
		horizontal.depthTest = vertical.depthTest = false
		const plane = new T.Mesh(geometry, horizontal)
		plane.layers.set(3)
		plane.rotation.x = Math.PI / 2
		plane.position.copy(camera.position)
		plane.position.y += 0.01
		plane.updateMatrixWorld()
		return { target, blur, camera, depth, geometry, horizontal, vertical, plane, outline: shadowOutline(depth) }
	}, [mobile])
	useLayoutEffect(() => { captured.current = '' }, [resources])
	useLayoutEffect(
		() =>
			retain(resources, () => {
				resources.outline.dispose()
				for (const r of [resources.target, resources.blur, resources.depth, resources.geometry, resources.horizontal, resources.vertical])
					r.dispose()
			}),
		[resources],
	)
	useFrame(({ clock }) => {
		frame.current++
		// In wide shots the key and the contact shadow share one projection.
		// A close-up still casts the key from the actual moving components.
		const refreshKey = overview && gl.shadowMap.needsUpdate
		if (!refreshKey && (
			captured.current === revision.current ||
			frame.current - lastFrame.current < (mobile ? 6 : 3) ||
			clock.elapsedTime - last.current < (mobile ? 0.2 : 0.1)
		)) return
		lastFrame.current = frame.current
		captured.current = revision.current
		last.current = clock.elapsedTime
		const r = resources,
			oldTarget = gl.getRenderTarget(),
			background = scene.background,
			pending = gl.shadowMap.needsUpdate,
			clear = gl.autoClear
		r.outline.update(scene)
		scene.background = null
		gl.shadowMap.needsUpdate = refreshKey
		gl.autoClear = true
		gl.setRenderTarget(r.target)
		gl.render(scene, r.camera)
		const blur = (amount: number) => {
			r.plane.material = r.horizontal
			r.horizontal.uniforms.tDiffuse.value = r.target.texture
			r.horizontal.uniforms.h.value = amount / 256
			gl.setRenderTarget(r.blur)
			gl.render(r.plane, r.camera)
			r.plane.material = r.vertical
			r.vertical.uniforms.tDiffuse.value = r.blur.texture
			r.vertical.uniforms.v.value = amount / 256
			gl.setRenderTarget(r.target)
			gl.render(r.plane, r.camera)
		}
		blur(2.8)
		blur(2.8 * 0.4)
		gl.setRenderTarget(oldTarget)
		scene.background = background
		gl.shadowMap.needsUpdate = pending && !refreshKey
		gl.autoClear = clear
	}, 0.7)
	return (
		<group>
			<primitive object={resources.outline.solid} />
			<primitive object={resources.outline.soft} />
			<mesh position={[0, G.floorY + 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, -1, 1]} onUpdate={(mesh) => mesh.layers.set(2)}>
				<planeGeometry args={[12, 12]} />
				<meshBasicMaterial map={resources.target.texture} transparent opacity={strength} depthWrite={false} />
			</mesh>
		</group>
	)
}
