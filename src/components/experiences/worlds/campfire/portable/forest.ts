import { randomFrom } from './hearth'

/** A quiet, low-light panorama. Procedural trees wrap at the meridian. */
export function forest() {
  const sky = document.createElement('canvas')
  sky.width = 3072
  sky.height = 432
  const { width, height } = sky
  const ctx = sky.getContext('2d', { alpha: false })!
  const random = randomFrom(720)
  const air = ctx.createLinearGradient(0, 0, 0, height)
  air.addColorStop(0, '#080d18')
  air.addColorStop(.43, '#0f1f30')
  air.addColorStop(.72, '#34404a')
  air.addColorStop(1, '#090c10')
  ctx.fillStyle = air
  ctx.fillRect(0, 0, width, height)
  for (let i = 0; i < 580; i++) {
    const a = .08 + random() ** 4 * .61
    ctx.fillStyle = 'rgba(202,221,233,' + a + ')'
    ctx.fillRect(random() * width, random() * height * .56, .7 + a, .75 + a)
  }
  const hills = ['#1c2b38', '#101c24', '#0a1118', '#05090e']
  hills.forEach((color, layer) => {
    ctx.fillStyle = color
    ctx.strokeStyle = color
    const count = 230 - 41 * layer
    for (let i = 0; i < count; i++) {
      const u = (i + random()) / count
      const foot = Math.min(height, height * (.72 + .07 * layer) + 18 * Math.cos(u * Math.PI * 8 + layer))
      const h = (54 + layer * 65) * (.45 + .88 * random())
      const x = u * width, w = h * (.052 + .12 * random())
      const trunk = .65 + h * (.017 + .036 * random())
      const sway = (random() - .5) * w * .6
      const leaf = new Path2D()
      leaf.moveTo(sway, 0)
      for (let d = 1; d >= -1; d -= 2) {
        for (let j = 1; j <= 24; j++) {
          const t = (d === 1 ? j : 25 - j) / 24
          const stem = sway * (1 - t)
          const reach = w * d * t ** .77 * (.42 + random() * .8)
          leaf.lineTo(stem + reach * .44, t * h * .74)
          leaf.lineTo(stem + reach, t * h * .74 + Math.abs(reach) * .56)
        }
      }
      leaf.closePath()
      for (const dx of [x, x < width * .5 ? x + width : x - width]) {
        if (dx < -w * 2 || dx > width + w * 2) continue
        ctx.save()
        ctx.translate(dx, foot - h)
        ctx.lineWidth = trunk
        ctx.beginPath()
        ctx.moveTo(sway, 0)
        ctx.lineTo(0, h + 100)
        ctx.stroke()
        ctx.fill(leaf)
        ctx.restore()
        ctx.fillRect(dx - w, foot, w * 2, height - foot)
      }
    }
  })
  const dusk = ctx.createLinearGradient(0, height * .64, 0, height)
  dusk.addColorStop(0, 'rgba(3,6,9,0)')
  dusk.addColorStop(.75, 'rgba(4,6,9,.92)')
  dusk.addColorStop(1, '#040609')
  ctx.fillStyle = dusk
  ctx.fillRect(0, 0, width, height)
  return sky
}
