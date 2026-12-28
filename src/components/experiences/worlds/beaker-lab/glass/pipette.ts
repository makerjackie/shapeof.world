import { type Pen, type View, across, down, glow, mix, oval, rect, smooth, stroke } from './draw'

function tube(p: Pen, angle: number, height: number) {
  p.save()
  p.rotate(angle)
  // Axial projection of a drawn-out glass pipette, including the tapered hollow tip.
  p.beginPath()
  p.moveTo(-14, 0)
  p.bezierCurveTo(-18, -94, -18, -151, -41, -234)
  p.bezierCurveTo(-50, -266, -51, -278, -51, -314)
  p.lineTo(-51, -675)
  p.lineTo(51, -675)
  p.lineTo(51, -314)
  p.bezierCurveTo(51, -278, 50, -266, 41, -234)
  p.bezierCurveTo(18, -151, 18, -94, 14, 0)
  p.quadraticCurveTo(0, 7, -14, 0)
  p.fillStyle = across(p, -51, 51, [
    [0, '#d0faff'], [.025, '#62c1db'], [.064, '#102934'], [.116, '#c7f7ff'],
    [.18, '#448097'], [.256, '#173842'], [.37, '#26505c'], [.49, '#14323e'],
    [.61, '#0c212d'], [.714, '#011420'], [.787, '#33525b'], [.85, '#f4d29e'],
    [.899, '#765c44'], [.94, '#0a1b28'], [.98, '#acdfea'], [1, '#f5fad5'],
  ])
  p.fill()
  stroke(p, '#d8fff9c5', 2.8)
  p.save()
  p.clip()
  rect(p, -52, -660, 104, 660, down(p, -655, 0, [
    [0, '#0d151bf0'], [.14, '#08162177'], [.37, '#80f6fc17'], [.6, '#b7e0e340'],
    [.69, '#0120334f'], [.86, '#376b763a'], [1, '#e9f9ff6e'],
  ]))
  glow(p, -23, -256, 58, 33, '#c2ffff64')
  for (let i = 0; i < 10; i++) {
    const y = -317 - i * 29
    p.beginPath()
    p.moveTo(-44, y)
    p.quadraticCurveTo(-36, y + 4, i % 5 ? -14 : 13, y + 5)
    stroke(p, '#e5f5e8ba', 3.3)
  }
  p.restore()
  for (const [sign, scale, width, color] of [
    [-1, 1, 3.2, '#f8ffff'], [-1, .8, 6, '#aef7ff96'],
    [-1, .53, 3.8, '#daf9ffbf'], [1, .86, 3.7, '#ffdfbf'],
    [1, .52, 3.5, '#062534ce'], [1, 1, 1.4, '#e8f6ff'],
  ] as const) {
    const k = scale * sign
    p.beginPath()
    p.moveTo(14 * k, 0)
    p.bezierCurveTo(18 * k, -92, 18 * k, -151, 41 * k, -234)
    p.bezierCurveTo(50 * k, -266, 51 * k, -278, 51 * k, -314)
    stroke(p, color, width)
  }
  oval(p, 0, -2, 15.5, 5, '#1c4556', '#dbfffffb', 2.3)
  oval(p, 0, -2, 9.5, 2.6, '#051827')
  if (height > 500) {
    // Matte rubber sleeve, visible mainly on portrait screens.
    p.beginPath()
    p.roundRect(-78, -1050, 156, 428, 78)
    p.fillStyle = across(p, -78, 78, [
      [0, '#90bfcd'], [.03, '#376478'], [.22, '#294e65'], [.52, '#16364d'],
      [.83, '#091929'], [.97, '#5b4d3e'], [1, '#e2caa0'],
    ])
    p.fill()
    for (let i = 0; i < 5; i++) {
      const y = -650 - i * 17
      p.beginPath()
      p.roundRect(-83, y, 166, 17, 6)
      p.fillStyle = across(p, -83, 83, [
        [0, '#619caf'], [.15, '#487987'], [.43, '#213e50'], [.92, '#0e202b'], [1, '#d0ac7e'],
      ])
      p.fill()
      stroke(p, '#03101ecc', 2.1)
    }
    oval(p, 0, -631, 80, 9, '#09141b', '#81bbbf81', 2.4)
  }
  p.restore()
}

function bead(p: Pen, x: number, y: number, rx: number, ry: number, neck: number, angle: number) {
  if (rx < .5 || ry < .5) return
  p.save()
  p.translate(x, y)
  p.scale(rx, ry)
  const gradient = p.createRadialGradient(-.29, -.41, .03, .06, -.08, 1.14)
  gradient.addColorStop(0, '#6cd1f8')
  gradient.addColorStop(.22, '#357b98')
  gradient.addColorStop(.56, '#051522')
  gradient.addColorStop(.72, '#193856')
  gradient.addColorStop(.84, '#6dbcca')
  gradient.addColorStop(.95, '#e3fcff')
  gradient.addColorStop(1, '#357888')
  p.beginPath()
  if (neck > 0) {
    p.moveTo(-.43 * Math.cos(angle), -neck - .43 * Math.sin(angle))
    p.bezierCurveTo(-.33, -neck * .57, -1, -.72, -1, 0)
  } else {
    p.moveTo(1, 0)
    p.bezierCurveTo(1, -1.35, -1, -1.35, -1, 0)
  }
  p.bezierCurveTo(-1, 1.30, .97, 1.30, 1, 0)
  if (neck > 0) p.bezierCurveTo(.98, -.57, .29, -neck * .63, .43 * Math.cos(angle), -neck + .43 * Math.sin(angle))
  p.closePath()
  p.fillStyle = gradient
  p.fill()
  stroke(p, '#ddffffdb', .066)
  p.clip()
  glow(p, -.50, -.54, .78, .55, '#caffffc5')
  glow(p, .47, .65, .62, .35, '#ffbf72dd')
  oval(p, -.49, -.51, .205, .156, '#fcffff')
  oval(p, -.73, -.26, .064, .067, '#f2ffff')
  oval(p, .56, .52, .17, .067, '#fff3cd')
  p.beginPath()
  p.arc(.01, 0, .79, -.98, .08)
  stroke(p, '#fff1cbb8', .066)
  p.restore()
}

/** The hanging meniscus breaks first, then acceleration carries the drop to the impact. */
export function pipette(p: Pen, { cup, t, y }: View, stageWidth: number) {
  if (!cup.active) return
  const k = 1000 / cup.width
  const x = (cup.tip.x - cup.cx) * k
  const top = (cup.tip.y - cup.bottom) * k
  const angle = (cup.tilt ?? .291) + Math.sin(.77 * t) * .009
  const side = angle > 0 ? stageWidth - cup.tip.x : cup.tip.x
  const visible = k * Math.min(cup.tip.y / Math.cos(angle), side / Math.max(.001, Math.abs(Math.sin(angle))))
  const fall = cup.fall
  const lastAge = cup.impacts.at(-1)?.age ?? Infinity
  // Recharge over the end of one flight and the beginning of the next interval.
  const grow = fall === null ? .47 + .53 * smooth(0, .16, lastAge) : smooth(.32, 1, fall) * .47
  const sway = Math.sin(t * 2.8) + .34 * Math.sin(t * 4.2)
  p.save()
  p.translate(x, top)
  glow(p, 0, 34, 95, 98, '#98f5ff36')
  const bob = (44 + sway * 4.6) * grow
  if (fall !== null) {
    const release = smooth(.018, .19, fall)
    const dy = mix(44, y - top, fall * fall)
    const ry = 26 + 5.5 * release
    bead(p, 0, dy, 25.5 - 3 * release, ry, fall < .16 ? dy / ry : 0, angle)
  }
  if (grow > .03) {
    const r = (26.4 + sway * .34) * grow
    const ry = r * (1.06 + sway * .028)
    bead(p, 0, bob, r, ry, bob / ry + .12, angle)
  }
  tube(p, angle, visible)
  glow(p, -11, 1, 27, 10, '#deffffa8')
  p.restore()
}
