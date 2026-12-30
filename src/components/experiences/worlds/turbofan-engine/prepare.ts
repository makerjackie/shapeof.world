import * as T from 'three'

type Part = T.Mesh | T.Points

function warmPart(gl: T.WebGLRenderer, camera: T.Camera, part: Part) {
	const g = part.geometry
	const { start, count } = g.drawRange
	const { visible, frustumCulled } = part
	const clear = gl.autoClear
	// Even an empty draw range binds the real buffers and attribute state.
	// Only leaf meshes are queued. This pass never samples or clears a pixel.
	try {
		gl.autoClear = false
		part.visible = true
		part.frustumCulled = false
		g.setDrawRange(0, 0)
		gl.render(part, camera)
	} finally {
		g.setDrawRange(start, count)
		part.visible = visible
		part.frustumCulled = frustumCulled
		gl.autoClear = clear
	}
}

// Start a family of shader variants per frame, after the first picture.
// A material can occur on both regular and instanced meshes. Check every
// new linked program before querying attributes, not just the last variant
// used by a material. Poll on draws only, so nothing outlives the scene.
export function prepare(groups: T.Object3D[]) {
	const waiting: { earliest: number; ready: () => boolean; parts: Part[] }[] = []
	const pending: Part[] = []
	let frame = 0
	return (gl: T.WebGLRenderer, scene: T.Scene, camera: T.Camera) => {
		if (!frame++ || (!groups.length && !waiting.length && !pending.length)) return
		const next = groups.shift()
		if (next) {
			const ctx = gl.getContext()
			const ext = ctx.getExtension('KHR_parallel_shader_compile')
			const start = gl.info.programs?.length ?? 0
			gl.compile(next, camera, scene)
			const programs = gl.info.programs?.slice(start) ?? []
			const parts: Part[] = []
			next.traverse(o => {
				if ((o instanceof T.Mesh || o instanceof T.Points) && !o.children.length) parts.push(o)
			})
			const ready = () =>
				!ext || programs.every(p => ctx.getProgramParameter(p.program as WebGLProgram, ext.COMPLETION_STATUS_KHR))
			waiting.push({ earliest: frame + 4, ready, parts })
		}
		const first = waiting[0]
		if (first && frame >= first.earliest && first.ready()) {
			pending.push(...first.parts)
			waiting.shift()
		}
		if (!pending.length) return
		const until = performance.now() + 1.35
		let bytes = 0
		for (let i = 0; i < 6 && pending.length; i++) {
			const part = pending[0]
			const g: T.BufferGeometry = part.geometry
			const size = Object.values(g.attributes).reduce((n, a) => n + a.array.byteLength, g.index?.array.byteLength ?? 0)
			if (i && (bytes + size > 780_000 || performance.now() > until)) break
			pending.shift()
			bytes += size
			warmPart(gl, camera, part)
		}
	}
}
