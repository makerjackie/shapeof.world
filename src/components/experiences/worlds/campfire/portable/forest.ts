import { randomFrom } from './hearth'

/**
 * The far edge of the clearing, wrapped around the horizon. Not a picture:
 * red holds the dim body of the trees, green the parts that catch firelight,
 * and blue the open sky, which the shader fills with stars.
 */
export function forest() {
  const sheet = document.createElement('canvas')
  sheet.width = 4096
  sheet.height = 576
  const { width, height } = sheet
  const ctx = sheet.getContext('2d', { alpha: false })!
  const random = randomFrom(720)
  ctx.fillStyle = '#0000ff'
  ctx.fillRect(0, 0, width, height)
  const ground = height * .81
  // Far rows are paler and lower, near rows darker, taller and closer to the light.
  const rows = [{ body: 196, lit: 0, high: 92, count: 330 }, { body: 128, lit: 16, high: 142, count: 220 },
    { body: 74, lit: 40, high: 205, count: 128 }, { body: 34, lit: 74, high: 268, count: 62 }]
  rows.forEach(({ body, lit, high, count }, layer) => {
    const paint = (light: number) => 'rgb(' + body + ',' + Math.round(Math.min(255, lit * light)) + ',0)'
    ctx.fillStyle = paint(.25)
    ctx.fillRect(0, ground - 13 + layer * 4, width, height)
    for (let i = 0; i < count; i++) {
      const u = (i + random()) / count, x = u * width
      const h = high * (.42 + .82 * random() ** 1.3), w = h * (.12 + .10 * random())
      const foot = ground + layer * 5, tiers = Math.round(9 + h / 15)
      const sway = (random() - .5) * w * .3, seed = random() * 9
      for (const dx of [x, x < width * .5 ? x + width : x - width]) {
        if (dx < -w * 2 || dx > width + w * 2) continue
        ctx.fillStyle = paint(.35)
        ctx.beginPath()
        ctx.moveTo(dx - 1 - h * .012, foot + 6); ctx.lineTo(dx + sway, foot - h); ctx.lineTo(dx + 1 + h * .012, foot + 6)
        ctx.fill()
        // Each tier of boughs droops from the stem, ragged at its lower edge.
        for (let j = 0; j < tiers; j++) {
          const t = (j + .6) / tiers, y = foot - h + t * h * .9, reach = w * t ** .85
          for (const side of [-1, 1]) {
            const wave = Math.sin(seed + j * 2.4 + side) * .5 + Math.sin(seed * 3 + j * 5.1 - side) * .3
            const span = reach * (.78 + .34 * wave), drop = h * .9 / tiers * (1.15 + .5 * wave)
            const stem = dx + sway * (1 - t)
            ctx.fillStyle = paint(.45 + .75 * Math.max(0, wave + .35) * (.5 + .5 * t))
            ctx.beginPath()
            ctx.moveTo(stem, y - drop * .75)
            ctx.quadraticCurveTo(stem + side * span * .5, y - drop * .1, stem + side * span, y + drop * .62)
            for (let k = 1; k <= 6; k++) {
              const back = 1 - k / 6
              ctx.lineTo(stem + side * span * (back + .06), y + drop * (.18 + .52 * back))
              ctx.lineTo(stem + side * span * back, y + drop * (.52 * back - .02))
            }
            ctx.closePath()
            ctx.fill()
          }
        }
      }
    }
  })
  // Low brush along the edge of the clearing.
  for (let i = 0; i < 1500; i++) {
    const x = random() * width, h = 5 + 17 * random() ** 2
    ctx.fillStyle = 'rgb(30,' + Math.round(34 + 80 * random()) + ',0)'
    ctx.fillRect(x, ground + 14 - h, 1.3, h + 8)
  }
  const dark = ctx.createLinearGradient(0, ground + 8, 0, ground + 34)
  dark.addColorStop(0, 'rgba(12,10,0,0)')
  dark.addColorStop(1, 'rgb(12,10,0)')
  ctx.fillStyle = dark
  ctx.fillRect(0, ground + 8, width, height)
  return sheet
}
