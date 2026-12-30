// A cosine-weighted sky visibility bake for the seams where the shell plates meet.
// Render from evenly spaced points on a sphere into a reusable orthographic depth map.
export function bake(parts) {
	const width = 896,
		scale = width / 3.42
	const count = parts.reduce((s, p) => s + p.ao.length, 0)
	const xyz = new Float32Array(count * 3),
		norm = new Float32Array(count * 3),
		total = new Float32Array(count),
		lit = new Float32Array(count)
	const triangles = []
	let offset = 0
	for (const p of parts) {
		xyz.set(p.xyz, offset * 3)
		for (const v of p.ix) triangles.push(v + offset)
		offset += p.ao.length
	}
	for (let i = 0; i < triangles.length; i += 3) {
		const a = triangles[i] * 3,
			b = triangles[i + 1] * 3,
			c = triangles[i + 2] * 3
		const ux = xyz[b] - xyz[a],
			uy = xyz[b + 1] - xyz[a + 1],
			uz = xyz[b + 2] - xyz[a + 2]
		const vx = xyz[c] - xyz[a],
			vy = xyz[c + 1] - xyz[a + 1],
			vz = xyz[c + 2] - xyz[a + 2]
		for (const k of [a, b, c]) {
			norm[k] += uy * vz - uz * vy
			norm[k + 1] += uz * vx - ux * vz
			norm[k + 2] += ux * vy - uy * vx
		}
	}
	const depth = new Float32Array(width * width),
		x = new Float32Array(count),
		y = new Float32Array(count),
		z = new Float32Array(count)
	const samples = 136
	for (let sample = 0; sample < samples; sample++) {
		const angle = sample * 2.3999632297,
			ct = Math.cos(angle),
			st = Math.sin(angle)
		const h = ((sample + 0.5) / samples) * 2 - 1,
			r = Math.sqrt(1 - h * h)
		depth.fill(-4)
		for (let i = 0; i < count; i++) {
			const u = xyz[3 * i] - 0.45,
				v = xyz[3 * i + 1] + 0.16,
				w = xyz[3 * i + 2]
			x[i] = (u * ct - w * st) * scale + width / 2
			y[i] = (v * r - (u * st + w * ct) * h) * scale + width / 2
			z[i] = v * h + (u * st + w * ct) * r
		}
		for (let k = 0; k < triangles.length; k += 3) {
			const a = triangles[k],
				b = triangles[k + 1],
				c = triangles[k + 2]
			const x0 = x[a],
				y0 = y[a],
				z0 = z[a],
				dx = x[b] - x0,
				dy = y[b] - y0,
				ex = x[c] - x0,
				ey = y[c] - y0
			const d = 1 / (dx * ey - dy * ex)
			const xMin = Math.ceil(Math.min(x0, x[b], x[c])),
				yMin = Math.ceil(Math.min(y0, y[b], y[c]))
			const xMax = Math.max(x0, x[b], x[c]),
				yMax = Math.max(y0, y[b], y[c])
			for (let row = yMin; row <= yMax; row++)
				for (let col = xMin; col <= xMax; col++) {
					const t = ((col - x0) * ey - (row - y0) * ex) * d,
						s = ((row - y0) * dx - (col - x0) * dy) * d
					if (t >= 0 && s >= 0 && t + s <= 1) {
						const j = row * width + col
						depth[j] = Math.max(depth[j], z0 + t * (z[b] - z0) + s * (z[c] - z0))
					}
				}
		}
		for (let i = 0; i < count; i++) {
			const weight = Math.max(0, norm[3 * i + 1] * h + (norm[3 * i] * st + norm[3 * i + 2] * ct) * r)
			total[i] += weight
			if (depth[Math.round(y[i]) * width + Math.round(x[i])] <= z[i] + 0.006) lit[i] += weight
		}
	}
	offset = 0
	for (const p of parts)
		for (let i = 0; i < p.ao.length; i++, offset++) {
			if (total[offset]) p.ao[i] = Math.round((255 * lit[offset]) / total[offset])
		}
}
