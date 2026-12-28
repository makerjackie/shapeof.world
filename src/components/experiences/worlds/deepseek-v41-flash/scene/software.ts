import type { Painter } from './hardware'
import { css, Letterpress } from './print'
import { add, dot, movingBlock, project, tint, type Assembly, type Block, type Frame, type V } from './space'

// The depth of a long backplate's centre can exceed that of its shortest fill.
// Keep substrates under their overlays at every angle. Within a rack, sort
// parallel, nonintersecting layers by height before their mounted contacts.
function order(b: Block) {
  return b.back ? -3 : b.surface === 'screen' ? -2 : b.carry ? 3
    : b.mark ? 2 : b.pick?.[0] === 'layer' ? -1 : 0
}
export function paintOrder(blocks: Block[], near: V) {
  const above = near[1] >= 0 ? 1 : -1
  return blocks.slice().sort((a, b) => {
    const i = order(a), j = order(b)
    if (i !== j) return i - j
    if (i === -1) {
      const dy = a.at[1] - b.at[1]
      if (dy) return above * dy
      if (a.surface !== b.surface) return Number(b.surface === 'board') - Number(a.surface === 'board')
    }
    return dot(a.at, near) - dot(b.at, near)
  })
}

/**
 * Low-end path. Project the same three-dimensional solids and rays into Canvas2D.
 * Occlusion is approximate (centre-depth sorting), while picking uses the same 3D ray.
 */
export function software(ctx: CanvasRenderingContext2D): Painter {
  let model: Assembly
  let picture: HTMLCanvasElement | null = null
  const press = new Letterpress()

  function poly(points: V[], color: string | CanvasGradient) {
    ctx.beginPath()
    ctx.moveTo(points[0][0], points[0][1])
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1])
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
  }

  function orb(x: number, y: number, r: number, b: Block, seconds: number) {
    const t = b.phase == null || seconds < 0 ? 1 : ((seconds * .34 - b.phase + 1.5) % 1 - .5)
    const glow = Math.exp(-144 * t * t) * .23
    const energy = .66 + .34 * (b.energy ?? .6)
    const gradient = ctx.createRadialGradient(x - r * .32, y - r * .38, 0, x, y, r)
    gradient.addColorStop(0, '#ecffff')
    gradient.addColorStop(.16, css(tint(b.color, 1.28 * energy + glow)))
    gradient.addColorStop(.67, css(tint(b.color, .83 * energy + glow)))
    gradient.addColorStop(.91, css(tint(b.color, .52 * energy + glow)))
    gradient.addColorStop(1, css(tint(b.color, 1.14 * energy + glow)))
    ctx.fillStyle = gradient
    ctx.beginPath()
    ctx.arc(x, y, r, 0, 2 * Math.PI)
    ctx.fill()
    if (!b.ring && !b.hot) return
    for (const [f, color] of [[.78, 0x102031], [.92, b.ring ?? 0xffce74]]) {
      ctx.strokeStyle = css(color)
      ctx.lineWidth = r * .16
      ctx.beginPath()
      ctx.arc(x, y, r * f, 0, 2 * Math.PI)
      ctx.stroke()
    }
  }

  function drawBlock(frame: Frame, source: Block, seconds: number) {
    const b = movingBlock(frame, source)
    const { at, size, color, photo } = b
    const [w, h, depth] = size
    const [cx, cy] = project(frame, at)
    if (b.surface === 'orb') return orb(cx, cy, .5 * w * frame.scale, b, seconds)
    const r = frame.scale * Math.max(w, h, depth)
    if (cx + r < 0 || cx - r > frame.width || cy + r < 0 || cy - r > frame.height) return
    const pos = (x: number, y: number, z: number) => project(frame, add(at, [w * x * .5, h * y * .5, depth * z * .5]))
    const ul = pos(-1, 1, 1), ur = pos(1, 1, 1), ll = pos(-1, -1, 1), lr = pos(1, -1, 1)
    const right = frame.near[0] >= 0, top = frame.near[1] >= 0
    const sx = right ? 1 : -1, sy = top ? 1 : -1
    const foil = b.surface === 'foil'
    const board = b.surface === 'board'
    const flash = b.phase != null && seconds >= 0 && Math.abs((seconds * .171) % 1 - b.phase) < .036
    const rim = flash ? 0xffdf9d : color
    if (r > 3) {
      poly([top ? ul : ll, top ? ur : lr, pos(1, sy, -1), pos(-1, sy, -1)], css(tint(rim, board ? .56 : 1.05)))
      poly([right ? ur : ul, right ? lr : ll, pos(sx, -1, -1), pos(sx, 1, -1)], css(tint(rim, .61)))
    }
    let face: string | CanvasGradient = css(tint(rim, b.hot ? 1.23 : .92))
    if (r > 38 && !photo) {
      face = ctx.createLinearGradient(ul[0], ul[1], lr[0], lr[1])
      face.addColorStop(0, foil ? '#ffe5a3' : css(tint(rim, 1.22)))
      face.addColorStop(.44, foil ? '#ffca6e' : css(tint(rim, .89)))
      face.addColorStop(1, foil ? '#ffad44' : css(tint(rim, .67)))
    }
    poly([ul, ur, lr, ll], face)
    if (board) {
      ctx.strokeStyle = css(tint(rim, 1.36))
      ctx.lineWidth = .85
      ctx.beginPath()
      ctx.moveTo(ul[0], ul[1])
      ctx.lineTo(ur[0], ur[1])
      const backEdge = pos(sx, 1, -1)
      ctx.moveTo(right ? ur[0] : ul[0], right ? ur[1] : ul[1])
      ctx.lineTo(backEdge[0], backEdge[1])
      ctx.stroke()
      if (r > 104 && (b.pick?.[1] === 19 || b.pick?.[1] === 39)) {
        // Top-side inlays follow the physical face. Most are hidden by the next plate.
        const a = pos(-1, 1, -1), c = pos(1, 1, -1)
        ctx.save()
        ctx.transform(c[0] - a[0], c[1] - a[1], ul[0] - a[0], ul[1] - a[1], a[0], a[1])
        ctx.strokeStyle = css(tint(rim, .87))
        ctx.lineWidth = .006
        ctx.fillStyle = '#0b2038'
        ctx.fillRect(.24,.24,.52,.52)
        for (const v of [.04,.1,.27,.32]) ctx.strokeRect(v,v,1-2*v,1-2*v)
        ctx.lineWidth = .004
        for (let i = 1; i < 12; i++) {
          const x = .273 + i * .038
          ctx.beginPath()
          ctx.moveTo(x,.27)
          ctx.lineTo(x,.73)
          ctx.moveTo(.27,x)
          ctx.lineTo(.73,x)
          ctx.stroke()
        }
        ctx.restore()
      }
    }
    if (!photo && !b.mark) return
    ctx.save()
    // Front plane maps (u, v) to the same world-space coordinates as the shader.
    ctx.transform(ur[0] - ul[0], ur[1] - ul[1], ll[0] - ul[0], ll[1] - ul[1], ul[0], ul[1])
    if (photo && picture) {
      const [u, v, du, dv] = photo.uv
      ctx.drawImage(picture, u * picture.width, v * picture.height, du * picture.width, dv * picture.height, 0, 0, 1, 1)
      if (photo.grid) {
        const size = photo.step === 0 ? 14 : 42
        ctx.fillStyle = '#08182078'
        const dx = Math.max(1, Math.ceil(size === 14 ? photo.grid.width / 14 / 320 : 1))
        const dy = Math.max(1, Math.ceil(size === 14 ? photo.grid.height / 14 / 320 : 1))
        for (let i = size * dx; i < photo.grid.width; i += size * dx) ctx.fillRect(i / photo.grid.width, 0, .78 / (w * frame.scale), 1)
        for (let i = size * dy; i < photo.grid.height; i += size * dy) ctx.fillRect(0, i / photo.grid.height, 1, .78 / (h * frame.scale))
      }
    } else if (b.mark) {
      ctx.lineWidth = .013
      ctx.strokeStyle = css(tint(color, foil ? .68 : 1.34))
      ctx.strokeRect(.033, .047, .934, .906)
      ctx.drawImage(press.canvas, ...press.rect(source, false), 0, 0, 1, 1)
    }
    ctx.restore()
  }

  return {
    update: (next, nextPicture) => {
      model = next
      picture = nextPicture
      press.update(next.blocks)
    },
    paint: (frame, seconds) => {
      const { width, height } = frame
      ctx.setTransform(ctx.canvas.width / width, 0, 0, ctx.canvas.height / height, 0, 0)
      ctx.clearRect(0, 0, width, height)
      for (const spot of model.lights) {
        const [x, y] = project(frame, spot.at), r = spot.size * frame.scale * .52
        const glow = ctx.createRadialGradient(x, y, 0, x, y, r)
        glow.addColorStop(0, css(spot.color))
        glow.addColorStop(1, css(spot.color) + '00')
        ctx.fillStyle = glow
        ctx.globalAlpha = spot.strength
        ctx.fillRect(x - r, y - r, r * 2, r * 2)
      }
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'destination-in'
      for (const shade of [ctx.createLinearGradient(0, 0, width, 0), ctx.createLinearGradient(0, 0, 0, height)]) {
        shade.addColorStop(0, 'transparent')
        shade.addColorStop(.09, '#fff')
        shade.addColorStop(.91, '#fff')
        shade.addColorStop(1, 'transparent')
        ctx.fillStyle = shade
        ctx.fillRect(0, 0, width, height)
      }
      ctx.globalCompositeOperation = 'source-over'
      const ordered = paintOrder(model.blocks, frame.near)
      const opacity = frame.carry?.amount ?? 1
      ctx.globalAlpha = .43 + .57 * opacity
      for (const block of ordered) if (!block.carry && !block.mark && block.surface !== 'orb') drawBlock(frame, block, seconds)
      ctx.globalAlpha = opacity
      ctx.lineCap = 'round'
      for (const path of model.paths) {
        ctx.globalAlpha = opacity * (path.opacity ?? 1)
        const projected = path.points.map(p => project(frame, p))
        ctx.beginPath()
        projected.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))
        const density = path.pick?.[0] === 'edge' || path.pick?.[0] === 'module' ? Math.max(.7, Math.min(1, .57 + .43 * height / 620)) : 1
        ctx.lineWidth = path.width * density
        ctx.strokeStyle = css(path.color) + 'bd'
        ctx.stroke()
        if (!path.moving || seconds < 0) continue
        const [first, last] = path.interval ?? [0, 1]
        const travel = (seconds * .34 + (path.phase ?? 0)) % 1
        if (travel < first || travel > last || last <= first) continue
        const f = (travel - first) / (last - first) * (projected.length - 1)
        const start = projected[Math.floor(f)], end = projected[Math.ceil(f)]
        const t = f % 1
        ctx.beginPath()
        ctx.arc((1 - t) * start[0] + t * end[0], (1 - t) * start[1] + t * end[1], (1 + path.width) * density, 0, Math.PI * 2)
        ctx.fillStyle = '#ffe4b7'
        ctx.fill()
      }
      for (const block of ordered) if (block.mark || block.carry || block.surface === 'orb') {
        ctx.globalAlpha = block.carry ? 1 : .44 + .56 * opacity
        drawBlock(frame, block, seconds)
      }
      ctx.globalAlpha = 1
    },
    dispose: () => {
      press.dispose()
      picture = null
    },
  }
}
