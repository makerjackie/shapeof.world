import { Vector3, type Camera } from 'three'
import { ease, SIDES, type Flight } from './model'
import { cutawayHeight, fabric, filmPoint, foldRow, pallet } from './sunshield'
import { glow, type Ctx } from './starlight'

/** Project each real, moving edge. Show escaping IR only where two
 * neighbouring layers have separated. Intensity encodes no heat flux. */
export function thermalEdges(c: Ctx, w: number, h: number, camera: Camera, f: Flight) {
  const p = new Vector3()
  c.globalCompositeOperation = 'lighter'
  const strength = c.globalAlpha
  for (const side of SIDES) {
    const edges = f.tight.map((_, layer) => {
      const m = fabric(side, pallet(1, f), layer, f)
      const [x, y, z] = filmPoint(foldRow(m, 0), 1)
      p.set(x, cutawayHeight(y, layer, m.raised, 1), z).project(camera)
      return { x: w * (1 + p.x) * 0.5, y: h * (1 - p.y) * 0.5 }
    })
    const q = edges[0]
    const scale = Math.min(w * 0.117, h * 0.211)
    c.globalAlpha = strength
    glow(c, q.x, q.y + scale * 0.12, scale * 0.94, '250,102,47', 0.151)
    for (let i = 0; i < 4; i++) {
      const a = edges[i],
        b = edges[i + 1]
      const open = ease(0.07, 1, f.tight[i])
      if (open <= 0) continue
      const x = (a.x + b.x) / 2,
        y = (a.y + b.y) / 2
      const gap = Math.abs(a.y - b.y),
        len = scale * (1.1 - i * 0.09) * (0.3 + 0.7 * open)
      c.save()
      c.globalAlpha *= open * Math.pow(0.7, i)
      c.translate(x, y)
      c.scale(side, 1)
      c.rotate(0.059 * side + 0.076 - 0.048 * i)
      c.scale(1, (gap / len) * 1.3)
      glow(c, 0.067 * len, 0, len * 1.17, '255,116,47', 0.294)
      c.scale(1, 0.314)
      glow(c, 0.074 * len, 0, len * 0.868, '255,128,52', 0.464)
      c.scale(1, 0.417)
      glow(c, 0.042 * len, 0, len * 0.735, '255,171,81', 0.698)
      c.restore()
    }
  }
  c.globalAlpha = strength
}
