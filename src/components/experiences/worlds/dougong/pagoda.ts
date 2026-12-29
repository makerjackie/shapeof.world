import * as T from 'three'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import tower from './art/tower.bin?url'
import canopy from './art/grove.webp?url'
import sunsetUrl from './art/horizon.webp?url'
import { courtTrees } from './garden'
import small from './art/tower-small.bin?url'
import vertexShader from './tower.vert?raw'
import fragmentShader from './tower.frag?raw'
import { Swifts } from './swifts'
import { anchor } from './framing'

type Section = { name: string; repeats: number; n: number; count: number; v: number; i: number }

export async function unpack(bytes: Uint8Array) {
	await MeshoptDecoder.ready
	const header = new DataView(bytes.buffer, bytes.byteOffset)
	let offset = 4 + header.getUint32(0, true)
	const sections: Section[] = JSON.parse(new TextDecoder().decode(bytes.subarray(4, offset)))
	return sections.map(({ name, repeats, n, count, v, i }) => {
		const idx = new Uint32Array(count),
			buffer = new ArrayBuffer(n * 20)
		MeshoptDecoder.decodeVertexBuffer(new Uint8Array(buffer), n, 20, bytes.subarray(offset, offset + v))
		offset += v
		MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), count, 4, bytes.subarray(offset, offset + i))
		offset += i
		const a = new Int16Array(buffer),
			color = new Uint8Array(buffer),
			b = new Int8Array(buffer)
		const pos = new Float32Array(n * 3),
			norm = new Int8Array(n * 3),
			ao = new Uint8Array(n)
		const stock = new Float32Array(n * 3),
			dye = new Float32Array(n * 4)
		for (let k = 0; k < n; k++) {
			const j = 20 * k
			for (let d = 0; d < 3; d++) {
				const axis = a[10 * k + d]
				pos[3 * k + d] = d === 1 ? axis * 2 + 32000 : name === 'court' ? axis * 10 : axis
				norm[3 * k + d] = b[j + 6 + d]
				dye[k * 4 + d] = color[j + 10 + d] / 255
				stock[k * 3 + d] = a[10 * k + d + 7] * (color[j + 13] === 10 ? 1 / 512 : 2)
			}
			dye[k * 4 + 3] = color[j + 13]
			ao[k] = color[j + 9]
		}
		const g = new T.BufferGeometry()
		g.setAttribute('position', new T.BufferAttribute(pos, 3))
		g.setAttribute('normal', new T.BufferAttribute(norm, 3, true))
		g.setAttribute('dye', new T.BufferAttribute(dye, 4))
		g.setAttribute('stock', new T.BufferAttribute(stock, 3))
		g.setAttribute('openness', new T.BufferAttribute(ao, 1, true))
		g.setIndex(new T.BufferAttribute(idx, 1))
		return { name, repeats, geometry: g }
	})
}

export class Pagoda {
	readonly group = new T.Group()
	private material: T.ShaderMaterial
	private birds = new Swifts()
	private canopy = new T.Texture()
	private twins!: T.InstancedMesh
	private target: T.WebGLRenderTarget
	readonly sun = new T.Vector3(0.974, 0.216, -0.066).normalize()
	static async make(
		phone: boolean,
		renderer: T.WebGLRenderer,
		noiseMap: T.Texture,
		horizon: T.Texture,
		signal: AbortSignal,
	) {
		const [r, image, sky] = await Promise.all([
			fetch(phone ? small : tower, { signal }),
			new T.ImageLoader().loadAsync(canopy),
			new T.ImageLoader().loadAsync(sunsetUrl),
		])
		if (!r.ok) throw Error('Missing pagoda')
		const meshes = await unpack(new Uint8Array(await r.arrayBuffer()))
		if (signal.aborted) return
		horizon.wrapS = T.RepeatWrapping
		horizon.image = sky
		horizon.needsUpdate = true
		return new Pagoda(phone, renderer, meshes, noiseMap, image)
	}
	private constructor(
		phone: boolean,
		renderer: T.WebGLRenderer,
		meshes: Awaited<ReturnType<typeof unpack>>,
		noiseMap: T.Texture,
		image: HTMLImageElement,
	) {
		const w = phone ? 1568 : 2560,
			h = phone ? 2048 : 3456
		const depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType)
		depthTexture.compareFunction = T.LessEqualCompare
		depthTexture.magFilter = depthTexture.minFilter = T.LinearFilter
		this.target = new T.WebGLRenderTarget(w, h, { depthTexture })
		const lamp = new T.OrthographicCamera(-29370, 29370, 36510, -36510, 1000, 191000)
		const mid = new T.Vector3(0, 32300, 0)
		lamp.position.copy(mid).addScaledVector(this.sun, 95000)
		lamp.lookAt(mid)
		lamp.updateMatrixWorld()
		const sunset = new T.Matrix4().multiplyMatrices(lamp.projectionMatrix, lamp.matrixWorldInverse)
		this.material = new T.ShaderMaterial({
			alphaToCoverage: !!renderer.getContext().getContextAttributes()?.antialias,
			vertexShader,
			fragmentShader,
			side: T.DoubleSide,
			uniforms: {
				noiseMap: { value: noiseMap },
				sunDepth: { value: depthTexture },
				pixel: { value: new T.Vector2(1 / w, 1 / h) },
				observer: { value: new T.Vector3() },
				light: { value: this.sun },
				sunset: { value: sunset },
				opacity: { value: 1 },
				showing: { value: 1 },
				viewport: { value: new T.Vector2(1, 1) },
			},
		})
		for (const { name, geometry, repeats } of meshes) {
			const surface = new T.InstancedMesh(geometry, this.material, repeats)
			surface.name = name
			for (let k = 0; k < repeats; k++)
				surface.setMatrixAt(k, new T.Matrix4().makeRotationY((repeats === 1 ? 0 : k + 1) * Math.PI * 0.25))
			if (name === 'brackets') this.twins = surface
			surface.computeBoundingSphere()
			this.group.add(surface)
		}
		// Fixed sundown direction. Bake this depth map once while streaming
		// the exterior, in its own local coordinates. No per-frame shadow pass.
		const scene = new T.Scene()
		scene.add(this.group)
		const shadow = new T.MeshDepthMaterial({ side: T.DoubleSide })
		scene.overrideMaterial = shadow
		renderer.setRenderTarget(this.target)
		renderer.render(scene, lamp)
		renderer.setRenderTarget(null)
		shadow.dispose()
		scene.remove(this.group)
		this.group.position.copy(anchor)
		this.twins.count = 7
		this.canopy.image = image
		this.canopy.needsUpdate = true
		const { opacity, observer } = this.material.uniforms
		this.group.add(this.birds.mesh, courtTrees(this.canopy, opacity, observer, this.sun))
	}
	frame(camera: T.Camera, time: number, opacity: number, t: number, viewport: T.Vector2, span: number) {
		const u = this.material.uniforms
		this.group.visible = opacity > 0
		if (!this.group.visible) return
		this.group.updateWorldMatrix(true, false)
		this.group.worldToLocal(u.observer.value.copy(camera.position))
		u.opacity.value = opacity
		u.showing.value = t
		u.viewport.value.copy(viewport)
		this.birds.update(time, span)
		this.birds.mesh.visible = opacity > 0.77
	}
	dispose() {
		this.target.dispose()
		this.canopy.dispose()
		this.group.traverse((o) => {
			if (o instanceof T.InstancedMesh) o.dispose()
		})
	}
}
